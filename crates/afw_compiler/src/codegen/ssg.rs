//! SSG codegen backend (ARCHITECTURE.md §6) — a pure consumer of the View IR,
//! sibling to `csr.rs`. Where CSR emits DOM operations + reactive effects, SSG
//! emits JS that **concatenates an HTML string** at build time. No DOM, no
//! `effect()`, no `connectedCallback`, no `onMount`/`$effect` — those are
//! client-runtime concerns and are simply never emitted here (so SSG can't run
//! client-only side effects). Dynamic values are still evaluated (the emitted JS
//! runs in Bun at build time), but only to read `.value` once into the string.
//!
//! Each page/layout compiles to `export default function(props){ return html; }`
//! and each component to `function Name_ssg(props, children){ return html; }` plus
//! `defineSSG("afw-name", …)`, so a parent renders `<afw-name>${inner}</afw-name>`
//! via the registry — mirroring how CSR composes by tag.
//!
//! Member-expression component names are unsupported by design (SPEC §4.0.1).

use std::collections::BTreeSet;

use afw_ir::reactivity::SignalKind;
use afw_ir::view::{transition_kind, Prop, PropValue, ViewNode};
use afw_ir::ExpressionId;

use crate::codegen::{static_tree, tags};
use crate::lower::{BodyItem, ExprTable, Lowered, SignalDecl};

/// HTML void elements (no closing tag).
const VOID: &[&str] = &[
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

/// The generated SSG module: imports + page factories / component renderers.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SsgModule {
    pub code: String,
    pub errors: Vec<String>,
}

impl SsgModule {
    pub fn is_complete(&self) -> bool {
        self.errors.is_empty()
    }
}

/// Emit a whole module (pages + co-located components + preserved top-level
/// statements) as SSG render functions under a shared import header.
pub fn emit_module(
    components: &[Lowered],
    module_stmts: &[BodyItem],
    module_exprs: &ExprTable,
) -> SsgModule {
    let mut server: BTreeSet<&str> = BTreeSet::new();
    let mut core: BTreeSet<&str> = BTreeSet::new();
    let mut errors = Vec::new();
    let mut bodies = Vec::new();

    for c in components {
        // Lowering diagnostics surface alongside codegen errors (CLI warnings).
        errors.extend(c.errors.iter().cloned());
        let mut e = Emitter::new(c);
        let body = if c.is_page { e.page(c) } else { e.component(c) };
        server.extend(e.server);
        core.extend(e.core);
        errors.extend(e.errors);
        bodies.push(body);
    }

    // Preserved module-level statements (shared data/consts; JSX-as-value).
    let mut module_code = String::new();
    {
        let mut e = Emitter::new_module(module_exprs);
        for item in module_stmts {
            e.emit_stmt(item, &mut module_code);
        }
        server.extend(e.server);
        core.extend(e.core);
        errors.extend(e.errors);
    }

    let mut code = String::new();
    if let Some(first) = components.first() {
        if !first.server_imports.is_empty() {
            code.push_str(&first.server_imports.join("\n"));
            code.push('\n');
        }
        code.push_str(&import_header(&core, &server, &first.runtime_imports));
    } else if let Some(own) = &module_exprs.imports {
        code.push_str(&own.server_imports.iter().map(|i| format!("{i}\n")).collect::<String>());
        code.push_str(&import_header(&core, &server, &own.runtime_imports));
    } else {
        code.push_str(&import_header(&core, &server, &[]));
    }
    // As in the CSR backend: a component used as a value is declared, tagged and named
    // ahead of the statements that use it.
    let values = components.iter().any(|c| c.used_as_value);
    if values {
        for (c, body) in components.iter().zip(&bodies).filter(|(c, _)| !c.is_page) {
            code.push_str(body);
            if c.used_as_value {
                code.push_str(&format!("const {0} = {0}_ssg;\n", c.name));
            }
        }
    }
    code.push_str(&module_code);
    for (_, body) in components.iter().zip(&bodies).filter(|(c, _)| !values || c.is_page) {
        code.push_str(body);
    }
    SsgModule { code, errors }
}

/// The module's server half for a **test build**, appended to its hydrate output so a test
/// can render as the server does and adopt the result, with one module graph (contexts,
/// stores and imports are the ones the client half uses). It sits in a block of its own,
/// because the server's helpers share names with the client's (`componentId`, `computed`).
/// A component's renderer registers under the tag both halves share; a page has no tag, so
/// its renderer is exported as `__afwServerRender`, next to `hydrateAt`.
pub fn emit_embedded(
    components: &[Lowered],
    module_stmts: &[BodyItem],
    module_exprs: &ExprTable,
) -> SsgModule {
    let mut names: BTreeSet<String> = BTreeSet::new();
    let mut errors = Vec::new();
    let mut code = String::new();
    let mut export = "";
    let mut collect = |e: Emitter| {
        names.extend(e.server.iter().chain(e.core.iter()).map(|n| n.to_string()));
        errors.extend(e.errors);
    };
    // Components first: a module-level JSX value below renders them right away.
    for c in components {
        let mut e = Emitter::new(c);
        e.embedded = true;
        if !c.is_page {
            code.push_str(&e.component(c));
        } else if c.ir.id.export == "default" {
            export = "export let __afwServerRender;\n";
            code.push_str(&e.page(c));
        }
        collect(e);
    }
    // JSX values and lazy components mean something else on the server, so their
    // statements are repeated here. Other module state is shared, not duplicated.
    let mut e = Emitter::new_module(module_exprs);
    for item in module_stmts {
        let source = match item {
            BodyItem::Jsx { template, .. } => template,
            BodyItem::Raw(source) if source.contains("lazyComponent(") => source,
            _ => continue,
        };
        let plain = crate::sourcemap::plain(module_exprs.source_map.as_deref(), source).trim().to_string();
        if plain.starts_with("export default") {
            continue;
        }
        let mut out = String::new();
        e.emit_stmt(item, &mut out);
        code.push_str(&if plain.starts_with("export ") { out.replacen("export ", "", 1) } else { out });
    }
    collect(e);
    if code.is_empty() {
        return SsgModule { code, errors };
    }
    let own = module_exprs.imports.as_ref().map(|i| i.runtime_imports.as_slice()).unwrap_or_default();
    for name in components.first().map_or(own, |c| &c.runtime_imports) {
        names.insert(name.replacen(" as ", ": ", 1));
    }
    let names: Vec<String> = names.into_iter().collect();
    SsgModule {
        code: format!(
            "import * as __afwServer from \"@opentf/afw/server\";\n{export}{{\nconst {{ {} }} = __afwServer;\n{code}}}\n",
            names.join(", "),
        ),
        errors,
    }
}

fn import_header(core: &BTreeSet<&str>, server: &BTreeSet<&str>, runtime: &[String]) -> String {
    let mut out = String::new();
    // Generated state/computed helpers must stay usable without a DOM. The
    // browser entry registers Custom Elements as soon as it is imported.
    if !core.is_empty() {
        let names: Vec<&str> = core.iter().copied().collect();
        out.push_str(&format!(
            "import {{ {} }} from \"@opentf/afw/signals\";\n",
            names.join(", ")
        ));
    }
    // Source bindings use server equivalents; preserving the browser barrel
    // here would load its Custom Element definitions at module scope.
    let runtime_names: Vec<&String> = runtime
        .iter()
        .filter(|name| !core.contains(name.as_str()))
        .collect();
    if !runtime_names.is_empty() {
        let names: Vec<&str> = runtime_names.iter().map(|name| name.as_str()).collect();
        out.push_str(&format!(
            "import {{ {} }} from \"@opentf/afw/server\";\n",
            names.join(", ")
        ));
    }
    if !server.is_empty() {
        let names: Vec<&str> = server.iter().copied().collect();
        out.push_str(&format!(
            "import {{ {} }} from \"@opentf/afw/server\";\n",
            names.join(", ")
        ));
    }
    out
}

struct Emitter<'a> {
    exprs: &'a ExprTable,
    errors: Vec<String>,
    server: BTreeSet<&'static str>,
    core: BTreeSet<&'static str>,
    is_page: bool,
    page_param: Option<String>,
    /// Sibling component names, so a same-module `<Sibling/>` resolves via its
    /// in-scope render fn (`{name}_ssg`) rather than a recomputed tag.
    module_components: Vec<String>,
    /// This component's own Custom Element tag — the label stamped on its `{children}`
    /// slot markers (`<!--c[afw-card-8e61e2ff-->`), so the parent can find *this* host's
    /// slot among the markers of the components nested around it. `None` for a page.
    self_tag: Option<String>,
    counter: u32,
    /// Emitting into a client module for a test build (see [`emit_embedded`]).
    embedded: bool,
}

impl<'a> Emitter<'a> {
    fn new(lowered: &'a Lowered) -> Self {
        Self {
            exprs: &lowered.exprs,
            errors: Vec::new(),
            server: BTreeSet::new(),
            core: BTreeSet::new(),
            is_page: lowered.is_page,
            page_param: lowered.page_param.clone(),
            module_components: lowered.module_components.clone(),
            self_tag: if lowered.is_page {
                None
            } else {
                Some(tags::def_tag(&lowered.name, &lowered.ir.id.module))
            },
            counter: 0,
            embedded: false,
        }
    }

    fn new_module(exprs: &'a ExprTable) -> Self {
        Self {
            exprs,
            errors: Vec::new(),
            server: BTreeSet::new(),
            core: BTreeSet::new(),
            is_page: false,
            page_param: None,
            module_components: Vec::new(),
            self_tag: None,
            counter: 0,
            embedded: false,
        }
    }

    fn fresh(&mut self) -> u32 {
        let n = self.counter;
        self.counter += 1;
        n
    }

    fn code(&self, id: ExpressionId) -> String {
        self.exprs.code(id).unwrap_or("undefined").to_string()
    }

    // ── page / component shells ──────────────────────────────────────────────

    fn page(&mut self, lowered: &Lowered) -> String {
        let param = self.page_param.clone().unwrap_or_default();
        let mut decls = String::new();
        for item in &lowered.body {
            self.emit_stmt(item, &mut decls);
        }
        let view = self.html_expr(&lowered.ir.view);
        let export = &lowered.ir.id.export;
        let header = if self.embedded {
            format!("__afwServerRender = function ({param}) {{\n")
        } else if export == "default" {
            format!("export default function ({param}) {{\n")
        } else {
            format!("export function {export}({param}) {{\n")
        };
        format!("{header}{decls}  return {view};\n}}\n")
    }

    fn component(&mut self, lowered: &Lowered) -> String {
        let name = &lowered.name;
        let tag = tags::def_tag(name, &lowered.ir.id.module);
        let mut decls = String::new();
        if lowered.uses_id {
            self.server.insert("componentId");
        }
        if lowered.children_local.is_some() {
            self.server.insert("ssgSlot");
        }
        self.emit_prop_setup(lowered, &mut decls);
        for item in &lowered.body {
            self.emit_stmt(item, &mut decls);
        }
        let view = self.html_expr(&lowered.ir.view);

        let mut out = String::new();
        out.push_str(&format!("function {name}_ssg(__props, __children) {{\n"));
        out.push_str("  try {\n");
        out.push_str(&indent(&decls, "  "));
        out.push_str(&format!("    return {view};\n"));
        // Fail soft: the host is served empty for the browser to render, and the error is
        // reported (a test build's reader fails the test with it).
        self.server.insert("ssgRenderFailed");
        out.push_str(&format!("  }} catch (e) {{ return ssgRenderFailed({}, e); }}\n", js_string(name)));
        out.push_str("}\n");
        self.server.insert("defineSSG");
        // Module-namespaced tag attached to the render fn so a parent that imports
        // this component addresses it via the binding's `.tag` (collision-free); the
        // stable `hostClass` is stamped on the rendered host so CSS can style it by a
        // readable name (mirrors the CSR `classList.add`).
        out.push_str(&format!("{name}_ssg.tag = {};\n", js_string(&tag)));
        out.push_str(&format!("{name}_ssg.hostClass = {};\n", js_string(&tags::css_hook(name))));
        // Its slot children arrive as a thunk it renders where `{children}` sits (`ssgSlot`),
        // so they render inside any `<ContextProvider>` it wraps them in.
        out.push_str(&format!("{name}_ssg.lazyChildren = true;\n"));
        // It has a place for them: `ssgComponent` marks the host when a render leaves them out.
        if lowered.children_local.is_some() {
            out.push_str(&format!("{name}_ssg.placesChildren = true;\n"));
        }
        out.push_str(&format!("defineSSG({name}_ssg.tag, {name}_ssg);\n"));
        if self.embedded {
            // The client class is the module's export.
        } else if lowered.is_default_export {
            out.push_str(&format!("export default {name}_ssg;\n"));
        } else if lowered.is_named_export {
            // `export function Badge()`: a page's `import { Badge }` and `<Badge/>` read
            // `Badge.tag` off this binding, as they do off the client build's
            // `export { BadgeElement as Badge }`. Without it the import is undefined and
            // every server render of the page throws.
            out.push_str(&format!("export {{ {name}_ssg as {name} }};\n"));
        }
        out
    }

    /// Bind a component's props as `{ value }` wrappers so the lowered body's
    /// `name.value` reads resolve (CSR backs them with signals; SSG passes plain
    /// props in and wraps them).
    fn emit_prop_setup(&mut self, lowered: &Lowered, out: &mut String) {
        // `children` read as a value is the slotted HTML; `ssgChildren` keeps it
        // trusted when it lands in a hole (a `{children}` slot uses `__children`). It
        // is lazy, so the call site's thunk renders only where the value is used — not
        // once more up front, outside any provider the component wraps its slot in. It
        // caches, since a hole may read it more than once.
        let children_value = "ssgChildren(__children)";
        if lowered.children_local.is_some() {
            self.server.insert("ssgChildren");
        }
        if let Some(local) = &lowered.props_object {
            let children = lowered.children_local.as_ref()
                .map(|_| format!("children: {children_value}"));
            if !lowered.props.is_empty() {
                let mut entries = Vec::new();
                for p in &lowered.props {
                    entries.push(format!(
                        "{}: {{ value: __props?.[{}] {} }}",
                        p.attr,
                        js_string(&p.attr),
                        p.default.as_ref().map(|d| format!("?? ({d})")).unwrap_or_default()
                    ));
                }
                entries.extend(children);
                out.push_str(&format!("const {local} = {{ {} }};\n", entries.join(", ")));
            } else {
                out.push_str(&format!("const {local} = {{ {} }};\n", children.unwrap_or_default()));
            }
        } else {
            if let Some(local) = lowered.children_local.as_ref().filter(|l| l.as_str() != "__children") {
                out.push_str(&format!("const {local} = {children_value};\n"));
            }
            for p in &lowered.props {
                out.push_str(&format!(
                    "const {} = {{ value: __props?.[{}] {} }};\n",
                    p.local,
                    js_string(&p.attr),
                    p.default.as_ref().map(|d| format!("?? ({d})")).unwrap_or_default()
                ));
            }
        }
        // Nested destructures: a one-time snapshot of the prop's value, as on the client.
        for s in &lowered.prop_snapshots {
            out.push_str(&format!("const {} = ({}.value ?? {});\n", s.pattern, s.source, s.empty));
        }
        // `...rest`: every prop the call site passed except the named ones and the slot —
        // what the client snapshots from the host's attributes. Spread onto an element,
        // `ssgAttrs` drops functions (event handlers are client-only).
        if let Some(rest) = &lowered.rest {
            let excl = rest
                .exclude
                .iter()
                .map(String::as_str)
                .chain(["children"])
                .chain(crate::lower::HOST_MARKER_ATTRS.iter().copied())
                .map(js_string)
                .collect::<Vec<_>>()
                .join(", ");
            out.push_str(&format!(
                "const {} = Object.fromEntries(Object.entries(__props ?? {{}}).filter(([__k]) => ![{excl}].includes(__k)));\n",
                rest.name
            ));
        }
    }

    // ── statements (decls / preserved code / JSX-as-value) ───────────────────

    fn emit_stmt(&mut self, item: &BodyItem, out: &mut String) {
        match item {
            BodyItem::Signal(decl) => self.emit_decl(decl, out),
            BodyItem::Raw(stmt) => out.push_str(&format!("{stmt}\n")),
            BodyItem::Jsx { template, nodes } => {
                let calls: Vec<String> =
                    nodes.iter().map(|n| self.markup(n)).collect();
                out.push_str(&format!("{}\n", substitute_branches(template, &calls)));
            }
        }
    }

    fn emit_decl(&mut self, decl: &SignalDecl, out: &mut String) {
        match decl.kind {
            SignalKind::State => {
                self.core.insert("signal");
                out.push_str(&format!("const {} = signal({});\n", decl.name, decl.init));
            }
            SignalKind::Ref => {
                self.core.insert("signal");
                out.push_str(&format!("const {} = signal(null);\n", decl.name));
            }
            SignalKind::Derived => {
                self.core.insert("computed");
                let body = super::derived_fn(decl);
                out.push_str(&format!("const {} = computed({});\n", decl.name, body));
            }
            SignalKind::Context => {
                // The nearest `<ContextProvider>` rendering around this one, else the
                // context default (the server has no DOM provider chain to walk).
                self.server.insert("ssgContext");
                out.push_str(&format!("const {} = ssgContext({});\n", decl.name, decl.init));
            }
            SignalKind::Prop => {
                self.errors.push(format!("prop signal not supported yet: {}", decl.name));
            }
        }
    }

    // ── the view: each node → a JS expression evaluating to an HTML string ────

    /// One node → a single JS expression evaluating to an HTML string.
    fn html_expr(&mut self, node: &ViewNode) -> String {
        let terms = self.html_terms(node);
        join_plus(&terms)
    }

    /// One node → the *flat* sequence of `+` terms it contributes.
    ///
    /// Nesting is deliberately not reflected here: an element splices its children's
    /// terms into its own list rather than embedding a pre-joined sub-expression. That
    /// keeps every static fragment in a subtree adjacent in one list, so the single
    /// `join_plus` at the top can fold the whole run into one literal. Joining per level
    /// instead would leave each child a compound expression, blocking the merge at every
    /// boundary and rebuilding the deep `+` chain this exists to avoid.
    fn html_terms(&mut self, node: &ViewNode) -> Vec<String> {
        match node {
            ViewNode::Text(text) => vec![js_string(&escape_text(text))],
            ViewNode::Element { tag, props, children } => self.element(tag, props, children),
            ViewNode::Dynamic { expr } => {
                self.server.insert("ssgText");
                // Hydration text-hole markers (docs/HYDRATION.md §3.1): bracket the value
                // with `<!--$-->…<!--/-->` so the client can claim the text node even when
                // it is empty or adjacent to static text (the HTML parser would otherwise
                // merge them). Inert for plain SSG output (just an HTML comment).
                vec![
                    "\"<!--$-->\"".to_string(),
                    format!("ssgText({})", self.code(*expr)),
                    "\"<!--/-->\"".to_string(),
                ]
            }
            ViewNode::Component { name, props, children } => {
                vec![self.component_use(name, props, children)]
            }
            ViewNode::DynamicNode { expr, branches } => {
                let calls: Vec<String> = branches
                    .iter()
                    .map(|b| self.markup(b))
                    .collect();
                let template = self.code(*expr);
                self.server.insert("ssgText");
                // Bracket the rendered branch with region markers (docs/HYDRATION.md §3.1) so
                // the client can find the region to adopt/swap it — the closing `<!--]-->`
                // becomes the swap anchor. An empty branch (falsy `&&`) renders nothing between
                // the markers, mirroring an empty list. Inert for static SSG output.
                vec![
                    "\"<!--[-->\"".to_string(),
                    format!("ssgText({})", substitute_branches(&template, &calls)),
                    "\"<!--]-->\"".to_string(),
                ]
            }
            ViewNode::Children => {
                if self.is_page {
                    // Bracket a page/layout's slot with region markers (docs/HYDRATION.md
                    // §3.1, 2.1c) so the hydrating layout can find the nested route's DOM,
                    // hand its cursor to the children adopt-thunk, and resume after it. Inert
                    // for static SSG output.
                    let inner = match &self.page_param {
                        Some(p) => format!("({p}?.children ?? \"\")"),
                        None => "\"\"".to_string(),
                    };
                    vec!["\"<!--[-->\"".to_string(), inner, "\"<!--]-->\"".to_string()]
                } else {
                    // A component's light-DOM `{children}` slot (2.1d): bracket it with the
                    // distinct `<!--c[…-->…<!--c]…-->` slot markers so the component can step
                    // over it and the parent can locate + adopt the slotted content (whose
                    // reactivity the parent owns). Inert for static SSG output.
                    //
                    // The markers carry **this component's own tag**. Slot regions nest —
                    // a component that forwards `{children}` into another component
                    // (`Card` → `<Link>{children}</Link>`) puts its markers inside that
                    // component's, and a parent that itself forwards adds a third pair at the
                    // same spot. Unlabeled, neither side could tell which pair was its own:
                    // the component's walk stopped at the first close it saw (a nested one)
                    // and the parent's `hydrateSlot` guessed by tree order and adopted against
                    // another component's region. The tag makes both lookups exact.
                    let tag = self.self_tag.clone().unwrap_or_default();
                    self.server.insert("ssgSlot");
                    vec![
                        format!("\"<!--c[{tag}-->\""),
                        "ssgSlot(__children)".to_string(),
                        format!("\"<!--c]{tag}-->\""),
                    ]
                }
            }
            ViewNode::List { source, source_branches, item_param, index_param, live_index, item, key: _, preamble } => {
                vec![self.list(*source, source_branches, item_param, index_param.as_deref(), *live_index, item, preamble)]
            }
            ViewNode::Fragment(children) => self.concat(children),
        }
    }

    fn element(&mut self, tag: &str, props: &[Prop], children: &[ViewNode]) -> Vec<String> {
        // Static attributes fold into the opening literal; dynamic ones append a
        // runtime `attr(name, value)` piece; on*/ref are dropped (no SSR meaning).
        let mut open = format!("<{tag}");
        let mut dyn_attrs: Vec<String> = Vec::new();
        if matches!(tag, "select" | "textarea")
            && props.iter().any(|p| p.name.is_empty() || static_tree::is_control_value(tag, &p.name))
        {
            let entries = self.attr_entries(props);
            let terms =
                if tag == "textarea" { self.raw_text(tag, children) } else { self.concat(children) };
            self.server.insert("ssgControl");
            return vec![format!("ssgControl(\"{tag}\", [{entries}], () => ({}))", join_plus(&terms))];
        }
        if props.iter().any(|p| p.name.is_empty()) {
            // A spread can carry any name, so a static attribute can't be folded into the
            // open tag: the spread might override it, or be overridden by it. Every
            // attribute goes through one runtime merge instead, in source order.
            self.server.insert("ssgAttrs");
            dyn_attrs.push(format!("ssgAttrs([{}])", self.attr_entries(props)));
            return self.finish_element(tag, open, dyn_attrs, children);
        }
        for p in props {
            if p.name == "ref" || is_event(&p.name) || transition_kind(&p.name).is_some() {
                continue;
            }
            match &p.value {
                PropValue::Static(v) => open.push_str(&format!(" {}=\"{}\"", p.name, escape_attr(v))),
                // Never produced for DOM elements (valueless attrs stay `Static("")`),
                // but render the presence attribute if it ever reaches here.
                PropValue::Boolean => open.push_str(&format!(" {}=\"\"", p.name)),
                PropValue::Dynamic(id) => {
                    self.server.insert("attr");
                    dyn_attrs.push(format!("attr({}, {})", js_string(&p.name), self.code(*id)));
                }
                PropValue::DynamicNode { expr, branches } => {
                    self.server.insert("attr");
                    let code = self.node_prop_code(*expr, branches);
                    dyn_attrs.push(format!("attr({}, {})", js_string(&p.name), code));
                }
            }
        }
        self.finish_element(tag, open, dyn_attrs, children)
    }

    /// The `ssgAttrs` entry list for an element with a spread: `[name, value]` per named
    /// attribute and the spread object itself, in source order.
    fn attr_entries(&mut self, props: &[Prop]) -> String {
        let mut entries: Vec<String> = Vec::new();
        for p in props {
            if p.name == "ref" || is_event(&p.name) || transition_kind(&p.name).is_some() {
                continue;
            }
            let value = match &p.value {
                PropValue::Static(v) => js_string(v),
                PropValue::Boolean => "true".to_string(),
                PropValue::Dynamic(id) => format!("({})", self.code(*id)),
                PropValue::DynamicNode { expr, branches } => {
                    format!("({})", self.node_prop_code(*expr, branches))
                }
            };
            if p.name.is_empty() {
                entries.push(value);
            } else {
                entries.push(format!("[{}, {value}]", js_string(&p.name)));
            }
        }
        entries.join(", ")
    }

    fn finish_element(
        &mut self,
        tag: &str,
        open: String,
        dyn_attrs: Vec<String>,
        children: &[ViewNode],
    ) -> Vec<String> {
        // `<tag static-attrs` + dynamic attr pieces + `>` + children + `</tag>`.
        let mut pieces: Vec<String> = vec![js_string(&open)];
        pieces.extend(dyn_attrs);
        pieces.push(js_string(">"));
        if VOID.contains(&tag) {
            return pieces;
        }
        // The parser drops one newline directly after `<pre>`/`<listing>`, so when the
        // content itself starts with one, write a second: the parser eats that one and
        // the content keeps its first line. Only literal text can start with a newline in
        // the served bytes — a hole is preceded by its `<!--$-->` marker, which is not a
        // newline, so the parser has nothing to eat and the value survives untouched.
        if static_tree::eats_leading_newline(tag)
            && matches!(children.first(), Some(ViewNode::Text(t)) if t.starts_with('\n'))
        {
            pieces.push(js_string("\n"));
        }
        if static_tree::is_raw_text(tag) {
            pieces.extend(self.raw_text(tag, children));
        } else if tag == "p" && static_tree::paragraph_is_region(children, !self.is_page) {
            // A recoverable region (see `paragraph_has_component`). `ssgParagraph` warns at
            // render time if a component's markup puts a block element in the paragraph,
            // and the marker after `</p>` bounds what the browser's parser makes of it, so
            // hydration can rebuild just this paragraph.
            let mut names = Vec::new();
            component_names(children, &mut names);
            let inner = join_plus(&self.concat(children));
            self.server.insert("ssgParagraph");
            pieces.push(format!("ssgParagraph({inner}, {})", js_string(&names.join(", "))));
            pieces.push(js_string("</p><!--p]-->"));
            return pieces;
        } else {
            pieces.extend(self.concat(children));
        }
        pieces.push(js_string(&format!("</{tag}>")));
        pieces
    }

    /// The content of a raw-text element (`<script>`, `<style>`, `<textarea>`, `<title>`).
    ///
    /// Two things are different in here. **No hydration markers**: the tokenizer does not
    /// parse markup inside these elements, so a `<!--$-->` would be served as those literal
    /// characters — visible in the textarea, in the page title, in the stylesheet — and the
    /// adopt walk would then look for a marker comment that is really text. The claim side
    /// takes the element's single text node directly instead (`claimRawText`). **Escaping
    /// follows the tokenizer**: `<textarea>`/`<title>` are *escapable* raw text and still
    /// resolve character references, so their content is escaped like any other text; in
    /// `<script>`/`<style>` an escape would show through literally (`a &gt; b` in a
    /// stylesheet), so the value is written verbatim — matching what the CSR path puts in
    /// the element's text node.
    fn raw_text(&mut self, tag: &str, children: &[ViewNode]) -> Vec<String> {
        let escapable = static_tree::is_escapable_raw_text(tag);
        children
            .iter()
            .map(|child| match child {
                ViewNode::Text(text) => {
                    js_string(&if escapable { escape_text(text) } else { text.clone() })
                }
                ViewNode::Dynamic { expr } => {
                    let code = self.code(*expr);
                    if escapable {
                        self.server.insert("ssgText");
                        format!("ssgText({code})")
                    } else {
                        self.server.insert("ssgRawText");
                        format!("ssgRawText({code})")
                    }
                }
                _ => {
                    self.errors.push(format!(
                        "SSG: <{tag}> can only contain text — its content is not parsed as \
                         markup, so anything else in it would be served as literal characters"
                    ));
                    js_string("")
                }
            })
            .collect()
    }

    fn component_use(&mut self, name: &str, props: &[Prop], children: &[ViewNode]) -> String {
        if name.contains('.') {
            self.errors.push(format!(
                "member-expression component <{name}> is not supported \
                 (components are addressed by a static tag — see SPEC §4.0.1)"
            ));
            return "\"\"".to_string();
        }
        let tag_expr =
            tags::use_tag_expr(name, &self.module_components, &format!("{name}_ssg"));
        let mut entries: Vec<String> = Vec::new();
        for p in props {
            if p.name == "ref" {
                continue;
            }
            // `{...rest}` spreads into the props object in source order, so a later named
            // prop overrides it and an earlier one is overridden, as on the client.
            if p.name.is_empty() {
                if let PropValue::Dynamic(id) = &p.value {
                    entries.push(format!("...({})", self.code(*id)));
                }
                continue;
            }
            let val = match &p.value {
                PropValue::Static(v) => js_string(v),
                // Valueless boolean prop (`<Foo disabled/>`): cross as JS `true`, not
                // the empty string (which would read falsy in the component's props).
                PropValue::Boolean => "true".to_string(),
                PropValue::Dynamic(id) => format!("({})", self.code(*id)),
                PropValue::DynamicNode { expr, branches } => {
                    format!("({})", self.node_prop_code(*expr, branches))
                }
            };
            entries.push(format!("{}: {}", js_object_key(&p.name), val));
        }
        let props_obj = format!("{{ {} }}", entries.join(", "));
        // A component boundary is a real call argument, so its children must be joined
        // into one expression here rather than spliced into the parent's term list.
        let children_terms = self.concat(children);
        let mut children_html = join_plus(&children_terms);
        // Children render where the component places them, not before it: passed as a
        // thunk, so a provider around them is in scope for their `$context` reads
        // (`ssgContext`) — a `<ContextProvider>` here, or one a component wraps its own
        // `{children}` slot in (`<Tabs>` providing to its `<Tab>`s). `ssgComponent` resolves
        // the thunk up front for a renderer that takes plain HTML (built-ins).
        if !children.is_empty() {
            children_html = format!("() => ({children_html})");
        }
        self.server.insert("ssgComponent");
        format!("ssgComponent({tag_expr}, {props_obj}, {children_html})")
    }

    /// JSX used as a value: its HTML string, marked as markup (`ssgHtml`) so a hole inserts
    /// it raw. Data cannot carry the mark, so `{ "__html": … }` from an API stays text.
    fn markup(&mut self, node: &ViewNode) -> String {
        self.server.insert("ssgHtml");
        format!("ssgHtml({})", self.html_expr(node))
    }

    /// A prop value embedding JSX (`PropValue::DynamicNode`): render each branch to
    /// its HTML string marked with `ssgHtml` and substitute the calls into the
    /// templated expression — mirroring how `ViewNode::DynamicNode` is emitted.
    fn node_prop_code(&mut self, expr: ExpressionId, branches: &[ViewNode]) -> String {
        let calls: Vec<String> = branches
            .iter()
            .map(|b| self.markup(b))
            .collect();
        let template = self.code(expr);
        substitute_branches(&template, &calls)
    }

    fn list(
        &mut self,
        source: ExpressionId,
        source_branches: &[ViewNode],
        item_param: &str,
        index_param: Option<&str>,
        live_index: bool,
        item: &ViewNode,
        preamble: &[String],
    ) -> String {
        let n = self.fresh();
        let item_html = self.html_expr(item);
        // A multi-node item (a fragment, or a conditional, which lowers to one) is bracketed
        // by its own region markers: the client tracks such an item as the nodes between
        // them, and the hydrate adopt walk claims them (`claimRegionStart`/`End`).
        let item_html = if matches!(item, ViewNode::Fragment(_)) {
            format!("\"<!--[-->\" + {item_html} + \"<!--]-->\"")
        } else {
            item_html
        };
        // JSX embedded in the data expression (`[{ icon: <b/> }].map(…)`) renders to an
        // `ssgHtml` marker in the data — `ssgText` splices it raw when an item reads it,
        // mirroring how a JSX-valued prop crosses to the server (see `node_prop_code`).
        let source_code = if source_branches.is_empty() {
            self.code(source)
        } else {
            self.node_prop_code(source, source_branches)
        };
        let idx_decl = match index_param {
            // The item view reads a live index as `.value`, like the item.
            Some(idx) if live_index => format!("const {idx} = {{ value: __idx{n} }}; "),
            Some(idx) => format!("const {idx} = __idx{n}; "),
            None => String::new(),
        };
        // Callback locals (`.value`-injected) run before the item view, after the
        // per-item signal shim, so the SSR item HTML can reference them.
        let preamble_decl = preamble.iter().fold(String::new(), |mut acc, l| {
            acc.push_str(l);
            acc.push(' ');
            acc
        });
        self.server.insert("ssgList");
        // Bracket the list with region markers (docs/HYDRATION.md §3.1) so the client can
        // find the variable region's boundary to reconcile from N. The closing `<!--]-->`
        // becomes the reconcile anchor on hydration; static SSG output treats them as inert
        // comments. A single-node item needs no separator (bare-text items keep their own
        // `<!--$-->…<!--/-->` markers); a multi-node item brings its own markers (above).
        format!(
            "\"<!--[-->\" + ssgList({}, (__it{n}, __idx{n}) => {{ const {item_param} = {{ value: __it{n} }}; {idx_decl}{preamble_decl}return {item_html}; }}) + \"<!--]-->\"",
            source_code,
            n = n,
            item_param = item_param,
            item_html = item_html,
            idx_decl = idx_decl,
            preamble_decl = preamble_decl,
        )
    }

    /// The flat `+` terms for a run of sibling nodes.
    fn concat(&mut self, children: &[ViewNode]) -> Vec<String> {
        children.iter().flat_map(|c| self.html_terms(c)).collect()
    }
}

/// Beyond this many terms, `join_plus` writes `[a, b, …].join("")` instead of `a + b + …`.
/// A `+` chain is a tree as deep as it is long, and the bundler's parser recurses into it: a
/// component with a few thousand holes overflowed its stack and crashed the build. An array is
/// one flat node, whatever its length. Every term is a string, so both give the same result.
const MAX_PLUS_TERMS: usize = 200;

/// Join JS expression pieces with `+`, dropping empty-string literals and merging
/// runs of adjacent string literals into one (`"<div" + ">"` → `"<div>"`).
///
/// The merge matters for more than output size. `element`/`concat` feed their result
/// back into a parent `join_plus`, so folding here collapses each fully static subtree
/// into a single literal recursively. Without it a page's markup becomes one expression
/// carrying a `+` per fragment — ~11k of them for a 1000-section docs page — and the
/// deeply left-nested tree that produces is what the downstream bundler chokes on: peak
/// RSS grows ~quadratically with page size, and past roughly 13k terms its parser
/// overflows its stack and crashes the build outright.
fn join_plus(parts: &[String]) -> String {
    let kept: Vec<&String> = parts.iter().filter(|p| p.as_str() != "\"\"").collect();
    if kept.is_empty() {
        return "\"\"".to_string();
    }
    // Carry each piece's literal-ness so a long run folds in linear time rather than
    // re-scanning the accumulated literal on every merge.
    let mut out: Vec<(String, bool)> = Vec::with_capacity(kept.len());
    for part in kept {
        let is_lit = is_string_literal(part);
        match out.last_mut() {
            // Both sides are already-escaped `js_string` literals, so they concatenate
            // textually: drop the left's closing quote and the right's opening one. The
            // result is itself such a literal, so a whole run collapses into one.
            Some((prev, true)) if is_lit => {
                prev.pop();
                prev.push_str(&part[1..]);
            }
            _ => out.push((part.clone(), is_lit)),
        }
    }
    let long = out.len() > MAX_PLUS_TERMS;
    let terms: Vec<String> = out.into_iter().map(|(s, _)| s).collect();
    if long { format!("[{}].join(\"\")", terms.join(", ")) } else { terms.join(" + ") }
}

/// True when `code` is exactly one string literal as emitted by `js_string`: double
/// quoted, with every interior `"` backslash-escaped. Compound expressions that merely
/// start and end with a quote (`"a" + x + "b"`) are rejected — their interior holds an
/// unescaped quote — so folding never reaches across a dynamic piece.
fn is_string_literal(code: &str) -> bool {
    let b = code.as_bytes();
    if b.len() < 2 || b[0] != b'"' || b[b.len() - 1] != b'"' {
        return false;
    }
    let end = b.len() - 1;
    let mut i = 1;
    while i < end {
        match b[i] {
            b'\\' => i += 2, // an escape consumes the next byte, whatever it is
            b'"' => return false,
            _ => i += 1,
        }
    }
    // `i > end` means the trailing quote was consumed as an escape (`"a\"`), leaving the
    // literal unterminated rather than complete.
    i == end
}

/// Replace NUL-delimited slot placeholders (`\u{0}i\u{0}`) with branch calls.
fn substitute_branches(template: &str, calls: &[String]) -> String {
    let mut out = template.to_string();
    for (i, call) in calls.iter().enumerate() {
        out = out.replace(&format!("\u{0}{i}\u{0}"), call);
    }
    out
}

fn is_event(name: &str) -> bool {
    name.len() > 2 && name.starts_with("on")
}

/// Indent every non-empty line of `s` by `pad`.
fn indent(s: &str, pad: &str) -> String {
    s.lines()
        .map(|l| if l.is_empty() { String::new() } else { format!("{pad}{l}") })
        .collect::<Vec<_>>()
        .join("\n")
        + if s.is_empty() { "" } else { "\n" }
}

/// HTML-escape static text content (build-time).
fn escape_text(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

/// HTML-escape a static attribute value (build-time).
fn escape_attr(s: &str) -> String {
    s.replace('&', "&amp;").replace('"', "&quot;")
}

/// A JS object key — bare when it's a valid identifier, else quoted.
fn js_object_key(s: &str) -> String {
    if !s.is_empty()
        && s.chars().next().is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$')
        && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
    {
        s.to_string()
    } else {
        js_string(s)
    }
}

fn js_string(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// The `<Name>` of every component in a paragraph, in order, for `ssgParagraph`'s warning.
fn component_names(nodes: &[ViewNode], out: &mut Vec<String>) {
    for node in nodes {
        match node {
            ViewNode::Component { name, children, .. } => {
                let label = format!("<{name}>");
                if !out.contains(&label) {
                    out.push(label);
                }
                component_names(children, out);
            }
            // The caller's content: the warning names what was slotted, not a component.
            ViewNode::Children => {
                if !out.iter().any(|l| l == "{children}") {
                    out.push("{children}".to_string());
                }
            }
            ViewNode::Element { children, .. } | ViewNode::Fragment(children) => component_names(children, out),
            ViewNode::DynamicNode { branches, .. } => component_names(branches, out),
            ViewNode::List { item, .. } => component_names(std::slice::from_ref(item), out),
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::parse::ParseSession;

    fn emit(source: &str, is_page: bool) -> SsgModule {
        let session = ParseSession::new();
        let path = if is_page { "/app/page.tsx" } else { "/app/App.tsx" };
        let parsed = session.parse(Path::new(path), source);
        assert!(parsed.is_clean(), "parse errors: {:?}", parsed.errors);
        let m = crate::lower::lower_module(path, &parsed.program, source, is_page)
            .expect("lowered module");
        emit_module(&m.components, &m.module_stmts, &m.module_exprs)
    }

    #[test]
    fn a_named_export_component_is_exported_under_its_name() {
        // `export function Other()`: a page's `import { Other }` reads `Other.tag` in
        // its server render. The SSG module used to export only default components.
        let m = emit(
            "export function Other(){ return <p>other</p>; }\nexport function Two(){ return <i>two</i>; }\nexport default function Main(){ return <b/>; }",
            false,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("export { Other_ssg as Other };"), "code:\n{}", m.code);
        assert!(m.code.contains("export { Two_ssg as Two };"), "code:\n{}", m.code);
        assert!(m.code.contains("export default Main_ssg;"), "code:\n{}", m.code);
        // A component that is not exported stays private.
        let m = emit("function Local(){ return <p/>; }\nexport default function P(){ return <Local/>; }", false);
        assert!(!m.code.contains("as Local }"), "code:\n{}", m.code);
    }

    #[test]
    fn jsx_as_an_arrow_body_returns_its_html_marker() {
        // `(item) => <li/>` became `(item) => { __html: … }`: a block with a label, which
        // returns undefined, so `items.map(row)` server-rendered nothing. The marker is
        // parenthesized, so it reads as an object literal in any expression position.
        let m = emit(
            "export default function P(){ const row = (item) => <li>{item.name}</li>; \
             const items = [{ name: \"a\" }]; return <ul>{items.map(row)}</ul>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("const row = (item) => ssgHtml(\"<li>"), "code:\n{}", m.code);
        let m = emit(
            "import { ErrorBoundary } from \"@opentf/afw\";\n\
             export default function P(){ return <ErrorBoundary fallback={(e) => <p>x</p>}><i>ok</i></ErrorBoundary>; }",
            true,
        );
        assert!(m.code.contains("fallback: ((e) => ssgHtml(\"<p>x</p>\"))"), "code:\n{}", m.code);
    }

    #[test]
    fn data_position_jsx_in_list_source_renders_as_html_marker() {
        // `[{ icon: <b/> }].map(…)`: JSX in the list's data expression crosses to the
        // server as an `ssgHtml` marker (like a JSX-valued prop), which `ssgText`
        // splices raw when the item reads it — never a raw JSX literal.
        let m = emit(
            "export default function P(){ return <ul>{[{icon: <b>ICON</b>}].map((t) => <li>{t.icon}</li>)}</ul>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(
            m.code.contains("ssgList([{icon: ssgHtml("),
            "source ssgHtml marker:\n{}",
            m.code
        );
        assert!(m.code.contains("ssgText(t.value.icon)"), "item reads the marker:\n{}", m.code);
    }

    #[test]
    fn raw_text_elements_carry_no_hole_markers() {
        // Their content is not parsed as markup, so a `<!--$-->` would be served as those
        // literal characters — visible in the textarea, in the title, in the stylesheet.
        let m = emit(
            "export default function P(){ let v=$state(\"a\"); return <form>\
             <textarea>{v}</textarea><title>{v}</title><style>{v}</style></form>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(!m.code.contains("<!--$-->"), "no markers in raw text:\n{}", m.code);
        // Escapable raw text still resolves character references, so it is escaped;
        // `<style>`/`<script>` content is written verbatim (an entity would show through).
        assert!(m.code.contains("<textarea>\" + ssgText(v.value)"), "code:\n{}", m.code);
        assert!(m.code.contains("<style>\" + ssgRawText(v.value)"), "code:\n{}", m.code);
    }

    #[test]
    fn element_spread_merges_every_attribute_at_runtime_in_source_order() {
        let m = emit(
            "export default function P(){ let o=$state({}); return <div id=\"a\" {...o} class=\"base\" onclick={() => 1}>x</div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(
            m.code.contains("\"<div\" + ssgAttrs([[\"id\", \"a\"], (o.value), [\"class\", \"base\"]]) + \">"),
            "code:\n{}",
            m.code
        );
        assert!(m.code.contains("ssgAttrs }") || m.code.contains("ssgAttrs,"), "import:\n{}", m.code);
    }

    #[test]
    fn component_spread_lands_in_the_props_object() {
        let m = emit(
            "function C(){ return <b/>; } export default function P(){ let o=$state({}); return <C a=\"1\" {...o} b=\"2\"/>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("{ a: \"1\", ...(o.value), b: \"2\" }"), "code:\n{}", m.code);
    }

    #[test]
    fn a_components_slot_in_a_paragraph_is_checked_and_closed_with_a_marker() {
        let m = emit("export default function Lead({ children }){ return <p>{children}</p>; }", false);
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("ssgParagraph(\"<!--c[afw-lead-"), "check:\n{}", m.code);
        assert!(m.code.contains("\"{children}\")"), "names:\n{}", m.code);
        assert!(m.code.contains("</p><!--p]-->"), "marker:\n{}", m.code);
        // A layout's slot is not a component slot: no region.
        let page = emit("export default function L({ children }){ return <p>{children}</p>; }", true);
        assert!(!page.code.contains("<!--p]-->"), "{}", page.code);
    }

    #[test]
    fn a_paragraph_with_a_component_is_checked_and_closed_with_a_marker() {
        let m = emit(
            "function Badge(){ return <span/>; } export default function P(){ return <div><p>a <Badge/> b</p><p>plain</p></div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("ssgParagraph(\"a \" + ssgComponent("), "check:\n{}", m.code);
        assert!(m.code.contains("\"<Badge>\")"), "names:\n{}", m.code);
        assert!(m.code.contains("</p><!--p]-->"), "marker:\n{}", m.code);
        // A paragraph without components is written as before: no check, no marker.
        assert_eq!(m.code.matches("<!--p]-->").count(), 1, "{}", m.code);
    }

    #[test]
    fn markup_inside_a_raw_text_element_is_rejected() {
        let m = emit(
            "export default function P(){ let v=$state(\"a\"); return <textarea><b>{v}</b></textarea>; }",
            true,
        );
        assert!(!m.is_complete());
        assert!(m.errors[0].contains("<textarea> can only contain text"), "{:?}", m.errors);
    }

    #[test]
    fn a_pre_hole_is_not_padded_with_a_newline() {
        // The parser eats one newline off a `<pre>` start tag, so serialized content that
        // begins with one gets a second (`ssg::element`). A hole never does: its `<!--$-->`
        // marker is what follows the tag, and a comment is not a newline. Padding anyway
        // would insert a blank first line into every server-rendered `<pre>`.
        let m = emit("export default function P(){ let v=$state(\"x\"); return <pre>{v}</pre>; }", true);
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("\"<pre><!--$-->\""), "code:\n{}", m.code);
    }

    #[test]
    fn page_emits_html_string_builder() {
        let m = emit(
            "export default function P(){ let n=$state(3); return <div class=\"box\"><h1>Count {n}</h1></div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("export default function ()"), "code:\n{}", m.code);
        assert!(m.code.contains("const n = signal(3);"), "code:\n{}", m.code);
        // Static markup is a string literal; the dynamic hole goes through ssgText.
        // Adjacent static fragments are folded, so the open tag carries the nested
        // static markup up to the hole rather than sitting in its own literal.
        assert!(m.code.contains("\"<div class=\\\"box\\\"><h1>Count "), "code:\n{}", m.code);
        assert!(m.code.contains("ssgText(n.value)"), "code:\n{}", m.code);
        // No DOM, no effects, no lifecycle in SSG output.
        assert!(!m.code.contains("document."), "no DOM:\n{}", m.code);
        assert!(!m.code.contains("effect("), "no effects:\n{}", m.code);
        assert!(!m.code.contains("addEventListener"), "no events:\n{}", m.code);
    }

    #[test]
    fn framework_bindings_and_aliases_use_the_server_entry() {
        let m = emit("import { router as route, Link, createContext, onMount } from '@opentf/afw'; export default function P(){ onMount(() => {}); return <Link href='/next'>{route.data?.message}</Link>; }", true);
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("router as route, Link, createContext, onMount } from \"@opentf/afw/server\""), "{}", m.code);
        assert!(!m.code.contains("from \"@opentf/afw\""), "{}", m.code);
        assert!(m.code.contains("route.data?.message"), "{}", m.code);
        assert!(m.code.contains("ssgComponent(\"afw-link\""), "{}", m.code);
    }

    #[test]
    fn namespace_framework_imports_use_the_server_entry() {
        for quote in ["'", "\""] {
            let src = format!("import * as Runtime from {quote}@opentf/afw{quote}; export default function P(){{return <h1>{{Runtime.router.data?.message}}</h1>;}}");
            let m = emit(&src, true);
            assert!(m.is_complete(), "errors: {:?}", m.errors);
            assert!(m.code.contains("\"@opentf/afw/server\""), "{}", m.code);
            assert!(!m.code.contains(&format!("{quote}@opentf/afw{quote}")), "{}", m.code);
        }
    }

    #[test]
    fn preserved_imports_remap_only_framework_module_paths() {
        let m = emit("import { \"@opentf/afw\" as label } from 'labels'; import * as Runtime from '@opentf/afw/runtime'; export default function P(){return <h1>{label}{Runtime.router.pathname}</h1>;}", true);
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("\"@opentf/afw\" as label"), "{}", m.code);
        assert!(m.code.contains("from 'labels'"), "{}", m.code);
        assert!(m.code.contains("from \"@opentf/afw/server\""), "{}", m.code);
        assert!(!m.code.contains("\"@opentf/afw/server\" as label"), "{}", m.code);
    }

    #[test]
    fn ssg_strips_dom_hooks() {
        // `onResize`/`onVisibilityChange`/`onMediaQuery` are dropped in lowering
        // (`is_lifecycle_stmt`), so nothing observer-shaped reaches SSG output.
        let m = emit(
            "export default function P(){ onResize((e) => console.log(e)); onVisibilityChange((v) => console.log(v)); onMediaQuery(\"(min-width: 768px)\", (q) => console.log(q)); return <div>hi</div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        for needle in ["ResizeObserver", "IntersectionObserver", "matchMedia", "onResize"] {
            assert!(!m.code.contains(needle), "{needle} leaked into SSG:\n{}", m.code);
        }
    }

    #[test]
    fn dynamic_text_hole_carries_hydration_markers() {
        // The value is bracketed by <!--$-->…<!--/--> so the client Hydrate backend can
        // claim the text node even when empty/adjacent to static text (docs/HYDRATION.md).
        let m = emit("export default function P(){ let n=$state(1); return <p>x {n}</p>; }", true);
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        // The opening marker folds into the preceding static text; the closing one folds
        // into the closing tag. What must survive is the bracketing around `ssgText`.
        assert!(
            m.code.contains("x <!--$-->\" + ssgText(n.value) + \"<!--/-->"),
            "markers:\n{}",
            m.code
        );
    }

    #[test]
    fn a_multi_node_list_item_brings_its_own_region_markers() {
        // A conditional item lowers to a fragment: bracketed per item, so the client can
        // track it as a range. A single-element item stays unbracketed.
        let m = emit(
            "export default function P(){ return <ul>{[1,2].map(x => x % 2 ? <li>a</li> : <li>b</li>)}</ul>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("return \"<!--[-->\" + \"<!--[-->\""), "item markers:\n{}", m.code);
        let single = emit("export default function P(){ return <ul>{[1,2].map(x => <li>{x}</li>)}</ul>; }", true);
        assert!(!single.code.contains("return \"<!--[-->\""), "single-node item:\n{}", single.code);
    }

    #[test]
    fn a_long_view_is_one_flat_array_not_a_deep_plus_chain() {
        // The bundler's parser recurses into a `+` chain and overflowed its stack.
        let holes = |n: usize| {
            emit(&format!("export default function P(){{ let n=$state(1); return <p>{}</p>; }}", "<i>{n}</i>".repeat(n)), true)
        };
        let long = holes(3000);
        assert!(long.is_complete(), "errors: {:?}", long.errors);
        assert!(long.code.contains("return [\"<p><i><!--$-->\", ssgText(n.value), "), "{}", &long.code[..600]);
        assert!(long.code.contains("\"<!--/--></i></p>\"].join(\"\")"), "closed by a join");
        assert!(!long.code.contains("\" + ssgText("), "no chain left");
        assert!(holes(3).code.contains("\" + ssgText(n.value) + \""), "a short view stays a plain expression");
    }

    #[test]
    fn a_live_index_reads_like_the_item_on_the_server() {
        let m = emit(
            "export default function P(){ return <ul>{xs.map((x, i) => { const n = i + 1; return <li key={x.id}>{n}{i}</li>; })}</ul>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("const i = { value: __idx") && m.code.contains("const n = i.value + 1;"), "code:\n{}", m.code);
        assert!(m.code.contains("ssgText(i.value)"), "code:\n{}", m.code);
        let plain = emit("export default function P(){ return <ul>{xs.map((x, i) => <li>{i}</li>)}</ul>; }", true);
        assert!(plain.code.contains("const i = __idx") && plain.code.contains("ssgText(i)"), "code:\n{}", plain.code);
    }

    #[test]
    fn list_and_dynamic_attr() {
        let m = emit(
            "export default function P(){ return <ul>{[1,2,3].map(x => <li id={x}>item {x}</li>)}</ul>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("ssgList([1,2,3]"), "code:\n{}", m.code);
        assert!(m.code.contains("const x = { value:"), "item reified:\n{}", m.code);
        assert!(m.code.contains("attr(\"id\", x.value)"), "dyn attr:\n{}", m.code);
    }

    #[test]
    fn component_registers_and_wraps_props() {
        let m = emit(
            "export default function Counter(props){ let n=$state(0); return <button class={[\"btn\", n>0 && \"on\"]}>{props.label}</button>; }",
            false,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("function Counter_ssg(__props, __children)"), "fn:\n{}", m.code);
        // The render fn carries a module-namespaced tag and registers under it.
        assert!(m.code.contains("Counter_ssg.tag = \"afw-counter-"), "tag:\n{}", m.code);
        assert!(m.code.contains("defineSSG(Counter_ssg.tag, Counter_ssg)"), "register:\n{}", m.code);
        assert!(m.code.contains("__props?.[\"label\"]"), "prop wrap:\n{}", m.code);
        assert!(m.code.contains("attr(\"class\", [\"btn\", n.value>0"), "class array:\n{}", m.code);
        // Fail-soft like CSR's connectedCallback try/catch.
        assert!(m.code.contains("catch (e) { return ssgRenderFailed("), "fail soft, reported:\n{}", m.code);
    }

    #[test]
    fn child_component_composes_via_registry() {
        let m = emit(
            "import Counter from \"../components/Counter\"; export default function P(){ return <div><Counter label=\"hi\"/></div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(
            m.code.contains("ssgComponent(Counter.tag, { label: \"hi\" }"),
            "compose:\n{}",
            m.code
        );
    }

    #[test]
    fn valueless_component_prop_serializes_boolean_true() {
        let m = emit(
            "import Toggle from \"../components/Toggle\"; export default function P(){ return <div><Toggle disabled/></div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        // A valueless boolean prop crosses to the component as `true`, not `""`.
        assert!(
            m.code.contains("ssgComponent(Toggle.tag, { disabled: true }"),
            "compose:\n{}",
            m.code
        );
    }

    #[test]
    fn page_destructures_children_and_props() {
        // `function L({ children, params })` → synthesized __props param, children as
        // the slot, other keys aliased.
        let m = emit(
            "export default function L({ children, params }) { return <main>{children}{params.id}</main>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("export default function (__props)"), "param:\n{}", m.code);
        assert!(m.code.contains("const params = __props.params;"), "alias:\n{}", m.code);
        assert!(m.code.contains("(__props?.children ?? \"\")"), "children slot:\n{}", m.code);
        assert!(m.code.contains("ssgText(params.id)"), "alias used:\n{}", m.code);
    }

    #[test]
    fn member_expression_component_is_rejected() {
        let m = emit("export default function P(){ return <Foo.Bar/>; }", true);
        assert!(!m.is_complete());
        assert!(m.errors.iter().any(|e| e.contains("Foo.Bar")), "errors: {:?}", m.errors);
    }

    #[test]
    fn void_element_has_no_closing_tag() {
        let m = emit("export default function P(){ return <img src=\"/a.png\"/>; }", true);
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(m.code.contains("\"<img src=\\\"/a.png\\\">\""), "code:\n{}", m.code);
        assert!(!m.code.contains("</img>"), "no closing tag:\n{}", m.code);
    }

    #[test]
    fn static_subtree_folds_to_one_literal() {
        // A fully static tree carries no `+` at all: every fragment merges into a single
        // literal. This is what keeps the bundler's parse tree shallow on large pages.
        let m = emit(
            "export default function P(){ return <div class=\"a\"><h1>Hi</h1><p>Body <b>bold</b></p></div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(
            m.code.contains("return \"<div class=\\\"a\\\"><h1>Hi</h1><p>Body <b>bold</b></p></div>\";"),
            "single literal:\n{}",
            m.code
        );
    }

    #[test]
    fn folding_stops_at_dynamic_pieces() {
        // Static runs on either side of a hole collapse, but the hole still separates
        // them — folding must never merge across a non-literal piece.
        let m = emit(
            "export default function P(){ let n=$state(0); return <div><b>a</b>{n}<i>b</i></div>; }",
            true,
        );
        assert!(m.is_complete(), "errors: {:?}", m.errors);
        assert!(
            m.code.contains("\"<div><b>a</b><!--$-->\" + ssgText(n.value) + \"<!--/--><i>b</i></div>\""),
            "folds up to the hole only:\n{}",
            m.code
        );
    }

    #[test]
    fn folding_preserves_escapes_across_the_merge() {
        // Merging is textual, so a literal ending in an escape must not be mistaken for
        // an unterminated one, and quotes/backslashes must survive intact.
        assert!(is_string_literal("\"a\\\\\""), "trailing backslash escape is a literal");
        assert!(!is_string_literal("\"a\\\""), "unterminated literal");
        assert!(!is_string_literal("\"a\" + x + \"b\""), "compound expression");
        assert!(!is_string_literal("attr(\"id\", x)"), "call expression");
        assert_eq!(
            join_plus(&["\"a\\\\\"".to_string(), "\"\\\"b\"".to_string()]),
            "\"a\\\\\\\"b\"",
            "escapes survive the merge"
        );
    }

    #[test]
    fn props_children_value_is_trusted_slot_html() {
        let m = emit("export function Wrap(props) { return <Inner list={[props.children]} />; }\nfunction Inner(props) { return <p>{props.list}</p>; }", false);
        assert!(m.code.contains("const props = { children: ssgChildren(__children) };"), "code:\n{}", m.code);
    }

    #[test]
    fn props_children_value_joins_the_keyed_props() {
        let m = emit("export function Wrap(props) { return <p title={props.title}>{[props.children].length}</p>; }", false);
        assert!(
            m.code.contains("const props = { title: { value: __props?.[\"title\"]  }, children: ssgChildren(__children) };"),
            "code:\n{}",
            m.code
        );
    }

    #[test]
    fn destructured_children_value_is_trusted_slot_html() {
        let m = emit("export function Wrap({ children }) { return <Inner list={[children]} />; }\nfunction Inner(props) { return <p>{props.list}</p>; }", false);
        assert!(m.code.contains("const children = ssgChildren(__children);"), "code:\n{}", m.code);
    }

    #[test]
    fn a_children_slot_still_renders_the_raw_slot_html() {
        let m = emit("export function Wrap({ children }) { return <div>{children}</div>; }", false);
        assert!(m.code.contains("ssgSlot(__children)"), "code:\n{}", m.code);
        assert!(m.code.contains("Wrap_ssg.lazyChildren = true;"), "code:\n{}", m.code);
        assert!(m.code.contains("Wrap_ssg.placesChildren = true;"), "code:\n{}", m.code);
        let m = emit("export function Plain({ a }) { return <div>{a}</div>; }", false);
        assert!(!m.code.contains("placesChildren"), "code:\n{}", m.code);
    }

    #[test]
    fn rest_props_forward_every_unnamed_prop() {
        let m = emit("export function B({ variant, children, ...rest }) { return <button data-v={variant} {...rest}>{children}</button>; }", false);
        assert!(m.errors.is_empty(), "no unsupported-rest error: {:?}", m.errors);
        assert!(
            m.code.contains("const rest = Object.fromEntries(Object.entries(__props ?? {}).filter(([__k]) => ![\"variant\", \"children\", \"data-h\", \"data-hp\", \"data-afw-uid\"].includes(__k)));"),
            "code:\n{}",
            m.code
        );
        assert!(m.code.contains("(rest)]"), "spread onto the element:\n{}", m.code);
    }

    #[test]
    fn nested_destructures_snapshot_the_prop_value() {
        let m = emit("export function C({ user: { name, age = 1 } }) { return <p>{name}{age}</p>; }", false);
        assert!(m.errors.is_empty(), "{:?}", m.errors);
        assert!(m.code.contains("const { name, age = 1 } = (user.value ?? {});"), "code:\n{}", m.code);
    }

    #[test]
    fn call_site_children_are_a_thunk_rendered_at_the_slot() {
        // `<Wrap><b/></Wrap>`: the children render when Wrap places them, inside any
        // provider Wrap wraps them in, not before Wrap runs.
        let m = emit(
            "function Wrap({ children }) { return <div>{children}</div>; }\n\
             export default function P() { return <Wrap><b>x</b></Wrap>; }",
            true,
        );
        assert!(m.code.contains("() => (\"<b>x</b>\")"), "code:\n{}", m.code);
        // No children: no thunk to call.
        let m = emit(
            "function Wrap() { return <div/>; }\nexport default function P() { return <Wrap/>; }",
            true,
        );
        assert!(m.code.contains("ssgComponent(Wrap_ssg.tag, {  }, \"\")"), "code:\n{}", m.code);
    }
}
