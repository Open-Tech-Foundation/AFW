//! Stage 3: Lower — Semantic Model → domain-specific IRs.
//!
//! Produces the **View IR** (ARCHITECTURE.md §4.2) and the reactivity facts the
//! CSR backend needs: the component's signal declarations (from `$state` /
//! `$derived` / `$ref` macros) and, for every dynamic expression, the source
//! with `.value` injected on signal references plus its dependency set.
//!
//! Reactivity is derived from **resolved bindings**, not identifier names
//! (ARCHITECTURE.md principle 2): a macro declares a signal *symbol*, and a
//! reference is reactive only when it resolves to that symbol — so shadowed
//! names are handled correctly.
//!
//! Scope of this pass (extended later):
//! - Components are **function declarations** (named or `export default`) whose
//!   body is top-level macro declarations / `$effect` calls + a `return <jsx>`.
//! - `$signal` external bridge and spreads are follow-ups. Member-expression
//!   component names (`<Foo.Bar/>`) are unsupported by design (SPEC §4.0.1).

use std::collections::HashMap;

use oxc::ast::ast::{
    Argument, ArrowFunctionExpression, AssignmentExpression, AssignmentTarget, BindingPattern,
    CallExpression, Declaration, Expression, ExportDefaultDeclarationKind, FormalParameters,
    ForOfStatement, ForStatementLeft, Function, FunctionBody, IdentifierReference,
    ImportDeclarationSpecifier, JSXAttribute,
    JSXAttributeItem, JSXAttributeName, JSXAttributeValue, JSXChild, JSXElement, JSXElementName,
    JSXExpression, JSXFragment, JSXOpeningElement, ObjectProperty, Program, SimpleAssignmentTarget, VariableDeclarationKind,
    StaticMemberExpression, Statement, TSType, TSTypeName, UnaryExpression, UpdateExpression,
    VariableDeclaration, VariableDeclarator,
};
use oxc::syntax::operator::{LogicalOperator, UnaryOperator};
use oxc::ast_visit::{walk, Visit};
use oxc::semantic::{Scoping, SymbolId};
use oxc::span::{GetSpan, Span};

use afw_ir::reactivity::{SignalInfo, SignalKind};
use afw_ir::view::{Prop, PropValue, ViewNode};
use afw_ir::{ComponentId, ComponentIR, ExpressionId, SignalId};

/// What an interned dynamic expression compiles to: source with `.value`
/// injected on signal references, plus the signals it reads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExprInfo {
    /// JS expression source, ready to embed in generated code.
    pub code: String,
    /// Signals this expression depends on (deduplicated, in first-seen order).
    pub deps: Vec<SignalId>,
}

/// Per-component table mapping an interned `ExpressionId` to its `ExprInfo`.
///
/// Scratch only: shares the component's arena index space and is never
/// serialized as a durable contract (ARCHITECTURE.md §4.8).
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct ExprTable {
    /// Delimiter used by the optional provenance annotations in this table.
    pub(crate) source_map: Option<String>,
    entries: Vec<ExprInfo>,
    /// Condition-split forms of dynamic-node templates, by the template's id.
    memos: Vec<(ExpressionId, CondTemplate)>,
    /// Event handlers that return nothing, so they need no wrapper (see [`returns_nothing`]).
    quiet: Vec<ExpressionId>,
    /// The imports of a module without a component; otherwise its components carry them.
    pub(crate) imports: Option<ModuleImports>,
}

/// A module's import statements, for the client and for the server, and the names it takes
/// from the runtime.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ModuleImports {
    pub(crate) imports: Vec<String>,
    pub(crate) server_imports: Vec<String>,
    pub(crate) runtime_imports: Vec<String>,
}

/// A dynamic-node template with the tests of its outermost `? :` / `&&` chain lifted
/// out, so the region rebuilds only when a test's result changes. `code` reads the
/// results as `__m[i]` (the closure's parameter) where the template evaluated the
/// tests; `conds` are the tests as thunks, in the same order, each given the results
/// before it. A test nested in a branch is guarded by the tests that lead to it, so
/// `!rows ? a : rows.length ? b : c` never reads `rows.length` while `rows` is null
/// (an unreached test yields `undefined`). A ternary test yields
/// a boolean; an `&&` left side yields `true` when truthy and its own (falsy) value
/// otherwise, so `{count && <b/>}` still renders `0`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CondTemplate {
    pub code: String,
    pub conds: Vec<String>,
}

impl ExprTable {
    fn intern(&mut self, info: ExprInfo) -> ExpressionId {
        let id = ExpressionId(self.entries.len() as u32);
        self.entries.push(info);
        id
    }

    /// The emit-ready JS source behind an interned expression.
    pub fn code(&self, id: ExpressionId) -> Option<&str> {
        self.entries.get(id.0 as usize).map(|e| e.code.as_str())
    }

    /// Whether an interned event handler returns nothing.
    pub(crate) fn is_quiet(&self, id: ExpressionId) -> bool {
        self.quiet.contains(&id)
    }

    /// The condition-split form of a dynamic-node template, when it has conditions.
    pub fn conds(&self, id: ExpressionId) -> Option<&CondTemplate> {
        self.memos.iter().find(|(e, _)| *e == id).map(|(_, m)| m)
    }

    /// The dependency set behind an interned expression.
    pub fn deps(&self, id: ExpressionId) -> Option<&[SignalId]> {
        self.entries.get(id.0 as usize).map(|e| e.deps.as_slice())
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
}

/// One item of a component/page body, in source order.
#[derive(Debug, Clone, PartialEq)]
pub enum BodyItem {
    /// A reactive signal declaration (`$state`/`$derived`/`$ref`).
    Signal(SignalDecl),
    /// A preserved statement, verbatim with `.value` injected (local consts,
    /// helper functions, event handlers, etc.).
    Raw(String),
    /// A preserved statement that embeds JSX as a value (`const icon = <Icon/>`,
    /// `const map = { a: <A/> }`): the statement source with `.value` injected and
    /// each embedded JSX replaced by a NUL placeholder, plus a node-builder view per
    /// placeholder (codegen emits the builders and substitutes the calls).
    Jsx { template: String, nodes: Vec<ViewNode> },
}

/// A signal declaration to emit at the top of the generated factory.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SignalDecl {
    pub name: String,
    pub kind: SignalKind,
    /// The initializer source (`.value`-injected), e.g. `0` or `a.value * 2`.
    /// Empty for `$ref()`.
    pub init: String,
    /// Whether the `$derived` initializer is already a function literal (used
    /// directly) vs. a bare expression (the backend wraps it in an arrow).
    pub init_is_fn: bool,
}

/// A component prop, from either destructuring (`function C({ name: local =
/// default })`) or props-object discovery (`function C(props)` + `props.name`).
///
/// `attr` is the public attribute/property name (observed + synced); `local` is
/// the in-body binding the view references (equal to `attr` for the props-object
/// form, which references `props.attr` instead). Both are reactive signal-backed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PropDecl {
    pub local: String,
    pub attr: String,
    /// Default initializer source, applied when the attribute is absent.
    pub default: Option<String>,
}

/// Attributes the framework puts on a component host (the server's island-props id and
/// inline props, and the `$id()` base). A `...rest` snapshot never forwards them: they
/// describe the host, and copied onto an inner element they would be read as its own.
pub const HOST_MARKER_ATTRS: &[&str] = &["data-h", "data-hp", "data-afw-uid"];

/// A `...rest` prop (`{ a, ...others }`): the element's attributes minus the explicitly
/// named props (SPEC §2.7), in an object that follows the caller.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RestProp {
    pub name: String,
    /// Named prop attributes it does not hold.
    pub exclude: Vec<String>,
}

/// A nested destructuring pattern on a prop (`{ user: { name } }`). Destructuring
/// evaluates eagerly, so the inner bindings are captured as a one-time snapshot
/// of the prop's value at connect — non-reactive, matching JS / Solid / Svelte.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PropSnapshot {
    /// The inner pattern source verbatim, e.g. `{ name, age: a = 1 }` or `[first]`.
    pub pattern: String,
    /// The outer prop's local binding (its signal alias) the snapshot reads from.
    pub source: String,
    /// Null-safe fallback for the destructure: `{}` (object) or `[]` (array).
    pub empty: &'static str,
}

/// The output of Stage 3 for one component.
#[derive(Debug, Clone, PartialEq)]
pub struct Lowered {
    pub ir: ComponentIR,
    /// Whether to emit this as a page/layout factory (vs. a Custom Element). Set
    /// for the default export of a page module; co-located components are `false`.
    pub is_page: bool,
    /// Whether this component was the module's `export default`. In a component
    /// module its Custom Element class becomes the module's default export, so a
    /// page's `import Counter from "../components/Counter"` resolves.
    pub is_default_export: bool,
    /// Whether this component was a **named** export (`export function Icon`,
    /// `export const Icon = …`). The module re-exports the generated Custom Element
    /// class under this name (`export { IconElement as Icon }`) so a consumer's
    /// `import { Icon }` — and its `<Icon/>` tag reference — resolves.
    pub is_named_export: bool,
    /// The component's function name (`function Counter` → `Counter`), used to
    /// derive the Custom Element tag/class even for `export default` — so a page's
    /// `<Counter/>` (tag from the JSX name) matches the registered `afw-counter`.
    /// Falls back to the export name for anonymous components.
    pub name: String,
    /// Verbatim top-level `import` declarations from the source module (excluding
    /// `@opentf/afw`), preserved so the bundler pulls in dependencies (e.g. composed
    /// components that self-register as Custom Elements) — re-emitted ahead of the
    /// runtime import.
    pub imports: Vec<String>,
    /// The same declarations with framework source literals remapped for SSR.
    pub server_imports: Vec<String>,
    /// Named specifiers the source imports from `@opentf/afw` (e.g. `signal`,
    /// `router`, `Link`), merged into the single generated runtime import.
    pub runtime_imports: Vec<String>,
    pub exprs: ExprTable,
    /// Signal declarations (`$state`/`$derived`/`$ref`) to emit before the view.
    pub decls: Vec<SignalDecl>,
    /// The component/page body in source order: signal declarations interleaved
    /// with preserved verbatim statements (local data, helper functions, event
    /// handlers — `.value`-injected). Drives in-order emission before the view.
    pub body: Vec<BodyItem>,
    /// Component props (the Custom Element's observed signals), from either
    /// destructuring or props-object discovery.
    pub props: Vec<PropDecl>,
    /// The local name of the props object when the component uses the
    /// props-object form (`function C(props)`); `None` for destructured props.
    /// Drives a single `const props = this._props;` alias instead of per-key.
    pub props_object: Option<String>,
    /// For a page/layout factory: the plain props parameter name (`function
    /// Page(props)`), so codegen emits `function (props) { … }`. `None` when the
    /// page declares no parameter.
    pub page_param: Option<String>,
    /// The `...rest` prop, if the destructuring uses one.
    pub rest: Option<RestProp>,
    /// One-time snapshots for nested destructuring patterns.
    pub prop_snapshots: Vec<PropSnapshot>,
    /// Top-level `$effect(cb)` callbacks, to run as effects with their disposers
    /// collected for cleanup (SPEC §3.2).
    pub effects: Vec<EffectCb>,
    /// Top-level `$expose(obj)` arguments (injected/templated like `$effect`); each
    /// is `Object.assign`ed onto the element so its props become public (SPEC §3.2).
    pub exposes: Vec<EffectCb>,
    /// Top-level `onMount(cb)` callbacks (injected/templated like `$effect`); run
    /// after the view is inserted, their returned disposer collected for cleanup.
    pub on_mounts: Vec<EffectCb>,
    /// Top-level `onCleanup(cb)` callbacks (injected/templated like `$effect`);
    /// registered as teardown to run when the component/page is removed.
    pub on_cleanups: Vec<EffectCb>,
    /// Top-level `onResize(cb)` callbacks (injected/templated like `$effect`);
    /// observed via a `ResizeObserver` on the host/root element.
    pub on_resizes: Vec<EffectCb>,
    /// Top-level `onVisibilityChange(cb)` callbacks (injected/templated like
    /// `$effect`); observed via an `IntersectionObserver` on the host/root element.
    pub on_visibility_changes: Vec<EffectCb>,
    /// Top-level `onMediaQuery(query, cb)` calls as `(query, callback)` pairs — the
    /// query is a `.value`-injected one-time read; the callback is injected/templated
    /// like `$effect`. Wired to `matchMedia(query)` with an initial call.
    pub on_media_queries: Vec<(String, EffectCb)>,
    /// The local binding name for the `children` slot, if the component
    /// destructures `children` (e.g. `"children"`). Drives child capture + the
    /// `Children` view node.
    pub children_local: Option<String>,
    /// True when the component body uses `$context`, so codegen brackets its
    /// connect with the host push/pop that lets the resolver find the DOM host.
    pub needs_host: bool,
    /// True when the body declares `$id()` ids, so codegen imports the
    /// `componentId` helper (client: `@opentf/afw`, server: `@opentf/afw/server`).
    pub uses_id: bool,
    /// Names of all components declared in the same module (including this one).
    /// Codegen uses this to tell a same-module `<Sibling/>` (address it via the
    /// sibling's in-scope class binding) from an imported `<Other/>` (address it
    /// via the imported binding), so component tags stay collision-free without
    /// cross-module resolution. See `codegen::tags`.
    pub module_components: Vec<String>,
    /// The module uses this component's name as a value (`export { Star }`,
    /// `const ICONS = { star: Star }`), so codegen binds the name to what it compiled to.
    pub used_as_value: bool,
    /// Non-fatal lowering diagnostics (unsupported constructs that were skipped).
    pub errors: Vec<String>,
}

/// A top-level `$effect(cb)` callback. `code` is the callback source with
/// `.value` injected. When the callback embeds JSX (`groups.push(<Child/>)`
/// inside its body), `code` is a template with a placeholder per branch in
/// `nodes` — lowered like a preserved JSX statement — which codegen substitutes
/// with inline node-builders so the JSX evaluates in the scope it was written
/// in (loop locals, callback params).
#[derive(Debug, Clone, PartialEq)]
pub struct EffectCb {
    pub code: String,
    pub nodes: Vec<ViewNode>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MacroKind {
    State,
    Derived,
    Ref,
    Context,
}

impl MacroKind {
    fn signal_kind(self) -> SignalKind {
        match self {
            MacroKind::State => SignalKind::State,
            MacroKind::Derived => SignalKind::Derived,
            MacroKind::Ref => SignalKind::Ref,
            MacroKind::Context => SignalKind::Context,
        }
    }
}

/// Lower the first component in `program` to its View IR + reactivity facts.
///
/// `module` is the canonical module path used to form the stable `ComponentId`
/// (ARCHITECTURE.md §4.8). Returns `None` only when no function component with a
/// returned JSX view is found.
pub fn lower_component<'a>(
    module: &str,
    program: &'a Program<'a>,
    source: &'a str,
    is_page: bool,
) -> Option<Lowered> {
    let resolved = crate::semantic::resolve(program);
    let scoping = resolved.semantic.scoping();
    let (imports, server_imports, runtime_imports) = collect_imports(program, source, None);
    let (export, func) = find_component(program)?;
    lower_one(
        module, &export, func, scoping, source, is_page, &imports, &server_imports, &runtime_imports, is_page, true,
        false, None,
    )
}

/// A whole `.jsx` module: every component it declares (the page factory plus any
/// co-located Custom Elements) and the preserved top-level statements between them.
pub struct LoweredModule {
    /// Each component, in source order. Exactly the default export is a page when
    /// `is_page_module`; the rest are Custom Elements.
    pub components: Vec<Lowered>,
    /// Preserved top-level statements (helper data, module-level stores, and
    /// JSX-as-value declarations templated with node-builders).
    pub module_stmts: Vec<BodyItem>,
    /// Expression table for any JSX-as-value node-builders in `module_stmts`.
    pub module_exprs: ExprTable,
}

/// Lower an entire module: all JSX-returning top-level functions become
/// components (the default export is the page when `is_page_module`), and other
/// top-level statements (non-import, non-component) are preserved verbatim so the
/// components' references resolve.
pub fn lower_module<'a>(
    module: &str,
    program: &'a Program<'a>,
    source: &'a str,
    is_page_module: bool,
) -> Option<LoweredModule> {
    lower_module_inner(module, program, source, is_page_module, None)
}

/// Lower with source provenance annotations for `sourcemap::finish`. The
/// annotations travel with copied expressions through all three emitters.
pub fn lower_module_with_source_map<'a>(
    module: &str,
    program: &'a Program<'a>,
    source: &'a str,
    is_page_module: bool,
    prefix: &'a str,
) -> Option<LoweredModule> {
    lower_module_inner(module, program, source, is_page_module, Some(prefix))
}

fn lower_module_inner<'a>(
    module: &str,
    program: &'a Program<'a>,
    source: &'a str,
    is_page_module: bool,
    source_map: Option<&'a str>,
) -> Option<LoweredModule> {
    let resolved = crate::semantic::resolve(program);
    let scoping = resolved.semantic.scoping();
    let (imports, server_imports, mut runtime_imports) = collect_imports(program, source, source_map);
    // Lazy components (`const Chart = () => import("./Chart.jsx")`) are rewritten to
    // `lazyComponent(...)`, so the module needs the runtime helper.
    let lazies: Vec<_> = program.body.iter().filter_map(|stmt| lazy_statement(stmt, source, module)).collect();
    if !lazies.is_empty() && !runtime_imports.iter().any(|n| n == "lazyComponent") {
        runtime_imports.push("lazyComponent".to_string());
    }

    // A module-scope lowerer (no component signals) templates JSX-as-value in
    // preserved top-level statements; its expr table travels with the module.
    let mut module_lowerer = Lowerer::new(source, scoping, HashMap::new(), None, None, None);
    module_lowerer.source_map = source_map;
    module_lowerer.exprs.source_map = source_map.map(str::to_string);
    let mut components = Vec::new();
    let mut module_stmts = Vec::new();
    let page_name = default_component_name(program);
    let mut page_errors = Vec::new();
    for stmt in &program.body {
        if is_page_module && page_name.is_some() && default_export_name(stmt) == page_name {
            continue; // `export default Page;` — the component itself is emitted as the default
        }
        if let Some((export, func, export_kind)) = component_of(program, stmt) {
            let (export, export_kind) = match page_name {
                Some(page) if is_page_module && page == export => {
                    if export_kind == ExportKind::Named {
                        page_errors.push(format!(
                            "`{page}` is this route's page and also a named export. A page has only \
                             its default export: write `export default function {page}` and move \
                             what others import into its own component file"
                        ));
                    }
                    ("default".to_string(), ExportKind::Default)
                }
                _ => (export, export_kind),
            };
            let is_default = export_kind == ExportKind::Default;
            let role = is_page_module && is_default;
            if let Some(lowered) = lower_one(
                module, &export, func, scoping, source, role, &imports, &server_imports, &runtime_imports, role,
                is_default, export_kind == ExportKind::Named, source_map,
            ) {
                components.push(lowered);
            }
        } else if let Some(lazy) = lazy_statement(stmt, source, module) {
            module_stmts.push(BodyItem::Raw(lazy));
        } else if !matches!(stmt, Statement::ImportDeclaration(_)) {
            // Preserve helper data / module-level stores (templating any JSX values).
            module_stmts.push(module_lowerer.lower_stmt(stmt));
        }
    }
    if components.is_empty() {
        // A module of helpers and values holding JSX (`export const row = (x) => <b>{x}</b>`).
        let helpers = !is_page_module
            && module_stmts.iter().any(|s| matches!(s, BodyItem::Jsx { .. }))
            && no_component_diagnostic(program).is_none();
        if !helpers {
            return None;
        }
        let mut module_exprs = module_lowerer.exprs;
        module_exprs.imports = Some(ModuleImports { imports, server_imports, runtime_imports });
        return Some(LoweredModule { components, module_stmts, module_exprs });
    }
    // Every component now knows all its siblings, so a same-module `<Sibling/>`
    // resolves to the sibling's in-scope class binding (collision-free tags).
    let names: Vec<String> = components.iter().map(|c| c.name.clone()).collect();
    let used = component_values(program, scoping, &names);
    for c in &mut components {
        c.module_components = names.clone();
        c.used_as_value = !c.is_page && used.contains(&c.name);
    }
    components[0].errors.append(&mut page_errors);
    Some(LoweredModule { components, module_stmts, module_exprs: module_lowerer.exprs })
}

/// A minimal `Lowered` carrying just an expr table and body: a codegen context for
/// emitting module-scope statements (and their JSX-as-value node-builders).
pub fn module_shell(module: &str, exprs: ExprTable, body: Vec<BodyItem>) -> Lowered {
    Lowered {
        ir: ComponentIR {
            id: ComponentId::new(module, "module".to_string()),
            view: ViewNode::Fragment(Vec::new()),
            signals: Vec::new(),
            imports: Vec::new(),
            exports: Vec::new(),
        },
        is_page: false,
        is_default_export: false,
        is_named_export: false,
        name: "module".to_string(),
        imports: Vec::new(),
        server_imports: Vec::new(),
        runtime_imports: Vec::new(),
        exprs,
        decls: Vec::new(),
        body,
        props: Vec::new(),
        props_object: None,
        page_param: None,
        rest: None,
        prop_snapshots: Vec::new(),
        effects: Vec::new(),
        exposes: Vec::new(),
        on_mounts: Vec::new(),
        on_cleanups: Vec::new(),
        on_resizes: Vec::new(),
        on_visibility_changes: Vec::new(),
        on_media_queries: Vec::new(),
        children_local: None,
        needs_host: false,
        uses_id: false,
        module_components: Vec::new(),
        used_as_value: false,
        errors: Vec::new(),
    }
}

/// Lower one component function to its `Lowered` facts.
#[allow(clippy::too_many_arguments)]
fn lower_one<'a>(
    module: &str,
    export: &str,
    callable: Callable<'a>,
    scoping: &Scoping,
    source: &'a str,
    is_page: bool,
    imports: &[String],
    server_imports: &[String],
    runtime_imports: &[String],
    is_page_role: bool,
    is_default_export: bool,
    is_named_export: bool,
    source_map: Option<&'a str>,
) -> Option<Lowered> {
    callable.body()?;
    let name = callable.id().unwrap_or_else(|| export.to_string());

    let classified = classify(callable, scoping, source, is_page, source_map);

    let children_symbol = classified.children.as_ref().and_then(|c| c.symbol);
    // Components capture their light-DOM children into an array (`children_local`);
    // pages/layouts receive a single `props.children` node, slotted via
    // `page_param.children` — so they don't use `children_local`.
    let children_local = if is_page { None } else { classified.children.map(|c| c.local) };

    let jsx = callable.jsx()?;
    let mut lowerer = Lowerer::new(
        source,
        scoping,
        classified.by_symbol,
        children_symbol,
        classified.props_symbol,
        classified.page_param.clone(),
    );
    lowerer.source_map = source_map;
    lowerer.exprs.source_map = source_map.map(str::to_string);
    let view = lowerer.lower_root(jsx)?;

    // Ordered body: interleave signal declarations with preserved statements (local
    // data, helper functions, event handlers, JSX-as-value) so the view's references
    // resolve. Signals are consumed in source order from `decls`. Built here (not in
    // `classify`) so JSX-bearing statements can be lowered through the `Lowerer`.
    let mut body = Vec::new();
    // Destructured page props become aliases off the synthesized `__props` param,
    // emitted before the rest of the body (`children` is the slot, handled via the
    // Children view node).
    for a in &classified.page_aliases {
        body.push(BodyItem::Raw(match &a.default {
            Some(d) => format!("const {} = __props.{} ?? ({d});", a.local, a.key),
            None => format!("const {} = __props.{};", a.local, a.key),
        }));
    }
    let mut decl_iter = classified.decls.iter();
    // `$id()` declarations, numbered in source order: the n-th becomes
    // `componentId(n)`, which suffixes the host's per-instance base id (SPEC §3.6).
    let mut id_count: u32 = 0;
    if let Some(fbody) = callable.body() {
        for stmt in &fbody.statements {
            match stmt {
                // The returned JSX (or an expression arrow's JSX) becomes the view.
                Statement::ReturnStatement(_) => {}
                Statement::ExpressionStatement(es)
                    if has_jsx_expr(unwrap_paren(&es.expression)) => {}
                // `const id = $id()` → a stable per-instance id string (not a signal).
                // Misplaced or page-level `$id()` is rejected by `id_macro_diagnostic`.
                Statement::VariableDeclaration(vd) if !is_page && id_decl_names(vd).is_some() => {
                    for name in id_decl_names(vd).unwrap_or_default() {
                        body.push(BodyItem::Raw(format!("const {name} = componentId({id_count});")));
                        id_count += 1;
                    }
                }
                // `$state`/`$derived`/`$ref` declarations → signal items (in order).
                Statement::VariableDeclaration(vd) if is_macro_decl(vd) => {
                    for d in &vd.declarations {
                        if matches!(&d.init, Some(Expression::CallExpression(c)) if macro_kind(c).is_some())
                            && let Some(decl) = decl_iter.next()
                        {
                            body.push(BodyItem::Signal(decl.clone()));
                        }
                    }
                }
                // `$effect`/`$expose`/`onMount`/`onCleanup` collected separately.
                Statement::ExpressionStatement(es) if is_lifecycle_stmt(es) => {}
                // Everything else is preserved (verbatim, or templated if it has JSX).
                other => body.push(lowerer.lower_stmt(other)),
            }
        }
    }

    // `onMediaQuery` query members: a one-time `.value` read at mount (the query
    // expression is not reactive, and holds no JSX).
    let media_queries: Vec<String> = classified
        .media_args
        .iter()
        .map(|(q, _)| inject_arg(source, scoping, &lowerer.signals, lowerer.props_symbol, q, source_map).code)
        .collect();

    // `$effect`/`$expose`/lifecycle callbacks: `.value`-injected; a callback
    // embedding JSX as a value (`groups.push(<Child/>)` in its body) is templated
    // like a preserved JSX statement, so codegen builds the nodes inline where the
    // JSX sits.
    let mut lower_cb = |arg: &'a Argument<'a>| match arg.as_expression() {
        Some(expr) if has_jsx_expr(expr) => {
            let (eid, nodes) = lowerer.lower_data_expr(expr, expr.span());
            EffectCb { code: lowerer.exprs.code(eid).unwrap_or_default().to_string(), nodes }
        }
        _ => EffectCb {
            code: inject_arg(source, scoping, &lowerer.signals, lowerer.props_symbol, arg, source_map).code,
            nodes: Vec::new(),
        },
    };
    let effects = classified.effect_args.iter().copied().map(&mut lower_cb).collect();
    let exposes = classified.expose_args.iter().copied().map(&mut lower_cb).collect();
    let on_mounts = classified.mount_args.iter().copied().map(&mut lower_cb).collect();
    let on_cleanups = classified.cleanup_args.iter().copied().map(&mut lower_cb).collect();
    let on_resizes = classified.resize_args.iter().copied().map(&mut lower_cb).collect();
    let on_visibility_changes =
        classified.visibility_args.iter().copied().map(&mut lower_cb).collect();
    let on_media_queries = media_queries
        .into_iter()
        .zip(classified.media_args.iter().map(|(_, cb)| lower_cb(cb)))
        .collect();
    drop(lower_cb);

    let mut errors = classified.errors;
    errors.extend(lowerer.errors);

    let ir = ComponentIR {
        id: ComponentId::new(module, export.to_string()),
        view,
        signals: classified.infos,
        imports: Vec::new(),
        exports: Vec::new(),
    };
    // Default to self only; `lower_module` fills in all sibling names.
    let module_components = vec![name.clone()];
    Some(Lowered {
        ir,
        is_page: is_page_role,
        is_default_export,
        is_named_export,
        name,
        imports: imports.to_vec(),
        server_imports: server_imports.to_vec(),
        runtime_imports: runtime_imports.to_vec(),
        exprs: lowerer.exprs,
        decls: classified.decls,
        body,
        props: classified.props,
        props_object: classified.props_object,
        page_param: classified.page_param,
        rest: classified.rest,
        prop_snapshots: classified.prop_snapshots,
        effects,
        exposes,
        on_mounts,
        on_cleanups,
        on_resizes,
        on_visibility_changes,
        on_media_queries,
        children_local,
        needs_host: classified.needs_host,
        uses_id: id_count > 0,
        module_components,
        used_as_value: false,
        errors,
    })
}

/// Collect the module's top-level imports. `@opentf/afw` named specifiers are
/// returned separately (merged into the single generated runtime import); compiler
/// macros are dropped; all other imports are preserved verbatim.
fn collect_imports(program: &Program, source: &str, source_map: Option<&str>) -> (Vec<String>, Vec<String>, Vec<String>) {
    let mut imports = Vec::new();
    let mut server_imports = Vec::new();
    let mut runtime_imports = Vec::new();
    for stmt in &program.body {
        let Statement::ImportDeclaration(decl) = stmt else { continue };
        let original = crate::sourcemap::copy(source_map, source, decl.span.start, decl.span.end);
        let server = if matches!(decl.source.value.as_str(), "@opentf/afw" | "@opentf/afw/runtime") {
            format!("{}\"@opentf/afw/server\"{}",
                crate::sourcemap::copy(source_map, source, decl.span.start, decl.source.span.start),
                crate::sourcemap::copy(source_map, source, decl.source.span.end, decl.span.end))
        } else { original.clone() };
        if decl.source.value != "@opentf/afw" {
            imports.push(original);
            server_imports.push(server);
            continue;
        }
        let mut verbatim = false;
        if let Some(specifiers) = &decl.specifiers {
            for spec in specifiers {
                match spec {
                    ImportDeclarationSpecifier::ImportSpecifier(s) => {
                        let imported = s.imported.name();
                        if is_macro_name(&imported) {
                            continue;
                        }
                        let local = s.local.name.as_str();
                        runtime_imports.push(if imported == local {
                            local.to_string()
                        } else {
                            format!("{imported} as {local}")
                        });
                    }
                    _ => verbatim = true,
                }
            }
        }
        if verbatim {
            imports.push(original);
            server_imports.push(server);
        }
    }
    (imports, server_imports, runtime_imports)
}

/// How a component appears in its module's export surface.
#[derive(Clone, Copy, PartialEq)]
enum ExportKind {
    /// Not exported — an internal component only referenced as a same-module `<Foo/>`.
    Internal,
    /// A named export (`export function Icon`, `export const Icon = …`) — the module
    /// must re-export the generated class under this name for cross-module imports.
    Named,
    /// The module's `export default` component.
    Default,
}

/// The name in `export default Name;`.
fn default_export_name<'a>(stmt: &'a Statement<'a>) -> Option<&'a str> {
    let Statement::ExportDefaultDeclaration(e) = stmt else { return None };
    match &e.declaration {
        ExportDefaultDeclarationKind::Identifier(id) => Some(id.name.as_str()),
        _ => None,
    }
}

/// The component a separate `export default Name;` statement exports, when `Name` is one
/// this module declares. In a route file it is the page, as if written
/// `export default function Name`.
fn default_component_name<'a>(program: &'a Program<'a>) -> Option<&'a str> {
    let name = program.body.iter().find_map(default_export_name)?;
    program.body.iter().filter_map(|s| component_of(program, s)).any(|(n, _, _)| n == name).then_some(name)
}

/// The module's components used as values rather than as `<Tag/>`s in a component's own
/// view: exported by a separate statement, stored in an object, passed along. A tag in a
/// module-level statement (`const TABS = [<Star/>]`) counts too, since that statement
/// addresses the component by its name.
fn component_values(program: &Program, scoping: &Scoping, names: &[String]) -> Vec<String> {
    struct Values<'s> {
        scoping: &'s Scoping,
        names: &'s [String],
        in_component: bool,
        found: Vec<String>,
    }
    impl<'a> Visit<'a> for Values<'_> {
        fn visit_jsx_element_name(&mut self, it: &JSXElementName<'a>) {
            if !self.in_component {
                walk::walk_jsx_element_name(self, it);
            }
        }
        fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
            let name = it.name.as_str();
            if !self.names.iter().any(|n| n == name) || self.found.iter().any(|n| n == name) {
                return;
            }
            // A local that shadows the component is not it.
            let symbol = it.reference_id.get().and_then(|r| self.scoping.get_reference(r).symbol_id());
            if symbol.is_some_and(|s| self.scoping.symbol_scope_id(s) == self.scoping.root_scope_id()) {
                self.found.push(name.to_string());
            }
        }
    }
    let mut v = Values { scoping, names, in_component: false, found: Vec::new() };
    for stmt in &program.body {
        v.in_component = component_of(program, stmt).is_some();
        v.visit_statement(stmt);
    }
    v.found
}

/// If `stmt` declares a JSX-returning function component, return its export name,
/// the function, and how it is exported.
///
/// A lowercase name is a helper to call (`row(item)`), as `<row/>` is an HTML tag, unless
/// [`lowercase_component`] says otherwise.
fn component_of<'a>(
    program: &Program,
    stmt: &'a Statement<'a>,
) -> Option<(String, Callable<'a>, ExportKind)> {
    let found = view_function_of(stmt)?;
    let (name, callable, kind) = &found;
    let helper = *kind != ExportKind::Default
        && name.starts_with(|c: char| c.is_lowercase())
        && !lowercase_component(program, name, callable);
    (!helper).then_some(found)
}

/// Whether a lowercase function that returns a view is a component all the same: it is the
/// module's default export, it is exported under a capitalized name, or it calls macros,
/// which only a component can.
fn lowercase_component(program: &Program, name: &str, callable: &Callable) -> bool {
    struct Macros(bool);
    impl<'a> Visit<'a> for Macros {
        fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
            self.0 |= matches!(&it.callee, Expression::Identifier(id) if is_macro_name(&id.name));
            walk::walk_call_expression(self, it);
        }
    }
    let exported = program.body.iter().any(|stmt| match stmt {
        Statement::ExportNamedDeclaration(e) if e.source.is_none() => e.specifiers.iter().any(|s| {
            let to = s.exported.name();
            s.local.name() == name && (to == "default" || to.starts_with(|c: char| c.is_uppercase()))
        }),
        _ => default_export_name(stmt) == Some(name),
    });
    exported || callable.body().is_some_and(|body| {
        let mut macros = Macros(false);
        macros.visit_function_body(body);
        macros.0
    })
}

/// A top-level function that returns a view: its export name, the function, and how it is
/// exported.
fn view_function_of<'a>(stmt: &'a Statement<'a>) -> Option<(String, Callable<'a>, ExportKind)> {
    match stmt {
        Statement::FunctionDeclaration(f) if has_jsx_return(f) => {
            let name = f.id.as_ref()?.name.as_str().to_string();
            Some((name, Callable::Function(f), ExportKind::Internal))
        }
        // `const Icon = () => <svg/>` (or a function expression).
        Statement::VariableDeclaration(vd) => {
            arrow_component_of(vd).map(|(n, c)| (n, c, ExportKind::Internal))
        }
        Statement::ExportNamedDeclaration(e) => match &e.declaration {
            Some(Declaration::FunctionDeclaration(f)) if has_jsx_return(f) => {
                let id = f.id.as_ref()?;
                Some((id.name.as_str().to_string(), Callable::Function(f), ExportKind::Named))
            }
            Some(Declaration::VariableDeclaration(vd)) => {
                arrow_component_of(vd).map(|(n, c)| (n, c, ExportKind::Named))
            }
            _ => None,
        },
        Statement::ExportDefaultDeclaration(e) => match &e.declaration {
            ExportDefaultDeclarationKind::FunctionDeclaration(f) if has_jsx_return(f) => {
                Some(("default".to_string(), Callable::Function(f), ExportKind::Default))
            }
            ExportDefaultDeclarationKind::ArrowFunctionExpression(a) if arrow_jsx(a).is_some() => {
                Some(("default".to_string(), Callable::Arrow(a), ExportKind::Default))
            }
            _ => None,
        },
        _ => None,
    }
}

/// The declared name of a top-level function-like declaration (`function Foo`,
/// `const Foo = () => …`, and their `export`/`export default` wrappers), or `None`
/// if `stmt` is not a function-like declaration. Used only for diagnostics.
fn fn_like_name(stmt: &Statement) -> Option<String> {
    fn arrow_or_fn_var(vd: &VariableDeclaration) -> Option<String> {
        let d = vd.declarations.first()?;
        if matches!(
            &d.init,
            Some(Expression::ArrowFunctionExpression(_)) | Some(Expression::FunctionExpression(_))
        )
            && let BindingPattern::BindingIdentifier(bi) = &d.id {
                return Some(bi.name.as_str().to_string());
            }
        None
    }
    match stmt {
        Statement::FunctionDeclaration(f) => f.id.as_ref().map(|i| i.name.as_str().to_string()),
        Statement::VariableDeclaration(vd) => arrow_or_fn_var(vd),
        Statement::ExportNamedDeclaration(e) => match &e.declaration {
            Some(Declaration::FunctionDeclaration(f)) => {
                f.id.as_ref().map(|i| i.name.as_str().to_string())
            }
            Some(Declaration::VariableDeclaration(vd)) => arrow_or_fn_var(vd),
            _ => None,
        },
        Statement::ExportDefaultDeclaration(e) => match &e.declaration {
            ExportDefaultDeclarationKind::FunctionDeclaration(f) => {
                Some(f.id.as_ref().map(|i| i.name.as_str().to_string()).unwrap_or_else(|| "default export".to_string()))
            }
            ExportDefaultDeclarationKind::ArrowFunctionExpression(_) => {
                Some("default export".to_string())
            }
            _ => None,
        },
        _ => None,
    }
}

/// When a module yields no component, explain the common near-miss: a function
/// that *contains* JSX but does not **return** it as its view — e.g. it builds an
/// array of elements imperatively (`parts.push(<li/>)`) and returns the array, a
/// pattern that has no place to reactively track the loop. Returns a targeted,
/// actionable message, or `None` if no such near-miss is present.
pub fn no_component_diagnostic(program: &Program) -> Option<(u32, String)> {
    for stmt in &program.body {
        // Recognized components are handled elsewhere; only near-misses matter here.
        if component_of(program, stmt).is_some() {
            continue;
        }
        let Some(name) = fn_like_name(stmt) else { continue };
        if name.starts_with(|c: char| c.is_lowercase()) {
            continue; // a helper, free to return anything
        }
        let mut probe = JsxProbe { found: false };
        probe.visit_statement(stmt);
        if !probe.found {
            continue;
        }
        return Some((
            stmt.span().start,
            format!(
            "`{name}` contains JSX but never returns it as its view. A component must \
             return its view as JSX directly. To render a list, map inside JSX \
             (`return <>{{items.map((item) => <li>{{item}}</li>)}}</>`) rather than \
             pushing elements into an array and returning the array (SPEC §2.1, §5.4.4)."
            ),
        ));
    }
    None
}

/// A **function-valued (callback) ref** — `ref={(el) => …}` or `ref={function …}`
/// — is not supported. The framework's ref model assigns the node to a `$ref`
/// signal (`ref.value = el`, SPEC §5.6); a function there has no meaning and would
/// miscompile. Returns an actionable diagnostic if any JSX `ref` in the module is a
/// function, steering to the `$ref` + `$effect`/`onMount`/`onCleanup` (or `$expose`)
/// patterns that express every callback-ref use case. `None` otherwise.
pub fn function_ref_diagnostic(program: &Program) -> Option<(u32, String)> {
    struct Finder {
        found: Option<u32>,
    }
    impl<'a> Visit<'a> for Finder {
        fn visit_jsx_attribute(&mut self, attr: &JSXAttribute<'a>) {
            if let JSXAttributeName::Identifier(id) = &attr.name
                && id.name == "ref"
                && let Some(JSXAttributeValue::ExpressionContainer(c)) = &attr.value
                && matches!(
                    c.expression,
                    JSXExpression::ArrowFunctionExpression(_)
                        | JSXExpression::FunctionExpression(_)
                )
            {
                self.found.get_or_insert(attr.span.start);
            }
            walk::walk_jsx_attribute(self, attr);
        }
    }
    let mut f = Finder { found: None };
    f.visit_program(program);
    f.found.map(|offset| {
        (offset,
        "a function-valued `ref` (callback ref) is not supported. Assign the node to a \
         `$ref` and drive behavior reactively instead: `let el = $ref(); <input ref={el} />`, \
         then read `el.value` from an `$effect` (re-runs when the node changes), `onMount`, or \
         `onCleanup` — or expose an imperative handle to the parent with `$expose`. \
         See https://afw.opentechf.org/docs/core-concepts/templating#refs."
            .to_string())
    })
}

/// A **`return` before the view** — `if (props.inline) return <p/>; return <nav/>;` — is
/// not supported. A component's body runs once, as setup; only its final top-level
/// `return` is the view, and the compiler makes that reactive. An earlier `return` would
/// be evaluated once and its result discarded, so the component silently rendered the
/// other branch. Points at the first such `return` in a component (helpers and nested
/// functions are left alone) with the conditional-view fix. `None` otherwise.
/// The bound names when every declarator of a `const` declaration is
/// `name = $id()` (no arguments), else `None`.
fn id_decl_names(vd: &VariableDeclaration) -> Option<Vec<String>> {
    if vd.kind != VariableDeclarationKind::Const || vd.declarations.is_empty() {
        return None;
    }
    vd.declarations
        .iter()
        .map(|d| match (&d.id, &d.init) {
            (BindingPattern::BindingIdentifier(bi), Some(Expression::CallExpression(call)))
                if is_callee(call, "$id") && call.arguments.is_empty() =>
            {
                Some(bi.name.as_str().to_string())
            }
            _ => None,
        })
        .collect()
}

/// `$id()` is only valid as `const name = $id()` at the top level of a component
/// (SPEC §3.6): the id must be created exactly once per instance, and only a component
/// has a host element to carry its server-rendered base id. Returns the offset and
/// guidance for the first misplaced call — inside a handler, effect, condition or
/// loop, with arguments, bound with `let`, or in a page/layout (`is_page_module`'s
/// default export), which has no host.
pub fn id_macro_diagnostic(program: &Program, is_page_module: bool) -> Option<(u32, String)> {
    struct Calls {
        spans: Vec<u32>,
    }
    impl<'a> Visit<'a> for Calls {
        fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
            if is_callee(it, "$id") {
                self.spans.push(it.span.start);
            }
            walk::walk_call_expression(self, it);
        }
    }
    let mut calls = Calls { spans: Vec::new() };
    calls.visit_program(program);
    if calls.spans.is_empty() {
        return None;
    }

    // The calls in a valid position, and the ones inside a page's body.
    let mut allowed = Vec::new();
    let mut in_page: Vec<(u32, u32)> = Vec::new();
    let page_name = default_component_name(program);
    for stmt in &program.body {
        let Some((name, callable, kind)) = component_of(program, stmt) else { continue };
        let Some(body) = callable.body() else { continue };
        if is_page_module && (matches!(kind, ExportKind::Default) || page_name == Some(name.as_str())) {
            in_page.push((body.span.start, body.span.end));
            continue;
        }
        for s in &body.statements {
            let Statement::VariableDeclaration(vd) = s else { continue };
            if id_decl_names(vd).is_none() {
                continue;
            }
            for d in &vd.declarations {
                if let Some(init) = &d.init {
                    allowed.push(init.span().start);
                }
            }
        }
    }

    let at = *calls.spans.iter().find(|at| !allowed.contains(at))?;
    if in_page.iter().any(|(start, end)| (*start..*end).contains(&at)) {
        return Some((
            at,
            "`$id()` is not available in a page or layout: it has no host element to carry \
             its server-rendered id. A page renders once per route, so a fixed `id=\"…\"` \
             string is already unique there; or move the markup into a component."
                .to_string(),
        ));
    }
    Some((
        at,
        "`$id()` must be a top-level `const name = $id();` in a component body, with no \
         arguments. Each call yields one stable, hydration-safe id per component instance, \
         so it cannot run inside a handler, effect, condition or loop. Declare the ids you \
         need up front and derive more with a suffix (`${id}-label`)."
            .to_string(),
    ))
}

/// The compiler collects macros and lifecycle hooks only where they belong: `$state` & co.
/// as the whole initializer of a top-level variable of a component, `$effect`/`$expose` and
/// the `on*` hooks as top-level statements of one. Anywhere else they used to compile
/// silently, then throw `$state is not defined` in the browser or, for a hook (a no-op
/// export), do nothing at all. Returns the first misplaced call's offset, name length and
/// where it belongs. `$id()` has its own rules ([`id_macro_diagnostic`]).
///
/// A hook name counts only when it is the framework's (imported from it, or bound to
/// nothing): a component may take an `onResize` prop and call it from a handler.
pub fn misplaced_macro_diagnostic(program: &Program) -> Option<(u32, usize, String)> {
    const VALUES: &[&str] = &["$state", "$derived", "$ref", "$context"];
    const HOOKS: &[&str] = &["onMount", "onCleanup", "onResize", "onMediaQuery", "onVisibilityChange"];

    /// The function a misplaced call sits in, for the advice.
    #[derive(Clone, Copy, PartialEq)]
    enum Within {
        Nothing,
        Effect,
        Mount,
    }
    struct Finder<'r> {
        scoping: &'r Scoping,
        /// Local names of the framework's own exports.
        own: Vec<SymbolId>,
        allowed: Vec<u32>,
        within: Within,
        found: Option<(u32, usize, String)>,
    }
    impl Finder<'_> {
        /// Bound to nothing (a macro needs no import) or imported from the framework.
        fn is_own(&self, id: &IdentifierReference) -> bool {
            match id.reference_id.get().and_then(|r| self.scoping.get_reference(r).symbol_id()) {
                Some(symbol) => self.own.contains(&symbol),
                None => true,
            }
        }
    }
    impl<'a> Visit<'a> for Finder<'_> {
        fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
            if self.found.is_some() {
                return;
            }
            let outer = self.within;
            if let Expression::Identifier(id) = &it.callee
                && self.is_own(id)
            {
                let name = id.name.as_str();
                let value = VALUES.contains(&name);
                let statement = matches!(name, "$effect" | "$expose") || HOOKS.contains(&name);
                if (value || statement) && !self.allowed.contains(&it.span.start) {
                    let msg = if value {
                        format!(
                            "`{name}()` must be the whole initial value of a variable at the top level of a \
                             component: `let name = {name}(…);`. It cannot run inside a helper, handler, \
                             condition or loop, or outside a component. For state that is shared or created \
                             by a helper, use `signal()` or `reactive()` from `@opentf/afw`."
                        )
                    } else if name == "onCleanup" && outer != Within::Nothing {
                        let hook = if outer == Within::Effect { "$effect" } else { "onMount" };
                        format!(
                            "`onCleanup()` does nothing inside `{hook}()`. Return the cleanup instead: \
                             `{hook}(() => {{ …; return () => cleanup(); }});`, or call `onCleanup()` at the \
                             top level of the component."
                        )
                    } else {
                        format!(
                            "`{name}()` must be a statement at the top level of a component. It is set up once \
                             per instance, so it cannot run inside a helper, handler, condition or loop, or \
                             outside a component. Call it at the top level and put the condition inside its \
                             callback."
                        )
                    };
                    self.found = Some((it.span.start, name.len(), msg));
                    return;
                }
                match name {
                    "$effect" => self.within = Within::Effect,
                    "onMount" => self.within = Within::Mount,
                    _ => {}
                }
            }
            walk::walk_call_expression(self, it);
            self.within = outer;
        }
    }

    let resolved = crate::semantic::resolve(program);
    let mut own = Vec::new();
    let mut allowed = Vec::new();
    for stmt in &program.body {
        if let Statement::ImportDeclaration(import) = stmt
            && import.source.value.as_str() == "@opentf/afw"
        {
            for spec in import.specifiers.iter().flatten() {
                own.extend(spec.local().symbol_id.get());
            }
        }
        let Some((_, callable, _)) = component_of(program, stmt) else { continue };
        let Some(body) = callable.body() else { continue };
        for s in &body.statements {
            match s {
                Statement::VariableDeclaration(vd) => {
                    for d in &vd.declarations {
                        if let (Some(Expression::CallExpression(call)), BindingPattern::BindingIdentifier(_)) = (&d.init, &d.id)
                            && macro_kind(call).is_some()
                        {
                            allowed.push(call.span.start);
                        }
                    }
                }
                Statement::ExpressionStatement(es) if is_lifecycle_stmt(es) => {
                    allowed.push(es.expression.span().start);
                }
                _ => {}
            }
        }
    }
    let mut finder =
        Finder { scoping: resolved.semantic.scoping(), own, allowed, within: Within::Nothing, found: None };
    finder.visit_program(program);
    finder.found
}

/// A component tag that names a binding with no tag to read: a reactive variable
/// (`const Tag = $derived(a ? A : B); <Tag/>`), a component's destructured prop
/// (`{ icon: Icon }`, a signal too), or a function declared inside the component. Each
/// compiled to `document.createElement(Tag.tag)` with `Tag.tag` undefined: an
/// `<undefined>` element and no error. A plain local that holds a component
/// (`const Icon = item.icon`) does carry its tag, and so do a page's props, which are
/// not signals.
pub fn local_component_diagnostic(program: &Program, is_page_module: bool) -> Option<(u32, String)> {
    #[derive(Default)]
    struct Tagless {
        names: Vec<String>,
    }
    impl<'a> Visit<'a> for Tagless {
        fn visit_variable_declarator(&mut self, it: &oxc::ast::ast::VariableDeclarator<'a>) {
            let tagless = match it.init.as_ref().map(unwrap_paren) {
                Some(Expression::CallExpression(call)) => {
                    matches!(&call.callee, Expression::Identifier(id)
                        if matches!(id.name.as_str(), "$state" | "$derived" | "$ref" | "$context"))
                }
                Some(Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)) => true,
                _ => false,
            };
            if tagless && let Some(id) = it.id.get_binding_identifier() {
                self.names.push(id.name.as_str().to_string());
            }
            walk::walk_variable_declarator(self, it);
        }
        fn visit_function(&mut self, it: &Function<'a>, flags: oxc::syntax::scope::ScopeFlags) {
            if it.is_declaration() && let Some(id) = &it.id {
                self.names.push(id.name.as_str().to_string());
            }
            walk::walk_function(self, it, flags);
        }
    }
    struct Uses<'n> {
        tagless: &'n [String],
        found: Option<(u32, String)>,
    }
    impl<'a> Visit<'a> for Uses<'_> {
        fn visit_jsx_opening_element(&mut self, el: &JSXOpeningElement<'a>) {
            let name = match &el.name {
                JSXElementName::IdentifierReference(r) => Some((r.span.start, r.name.as_str())),
                JSXElementName::Identifier(id) => Some((id.span.start, id.name.as_str())),
                _ => None,
            };
            if let Some((at, name)) = name
                && is_component_name(name)
                && self.tagless.iter().any(|l| l == name)
            {
                self.found.get_or_insert((at, name.to_string()));
            }
            walk::walk_jsx_opening_element(self, el);
        }
    }
    let page_name = default_component_name(program);
    for stmt in &program.body {
        let Some((name, callable, kind)) = component_of(program, stmt) else { continue };
        let Some(body) = callable.body() else { continue };
        let mut tagless = Tagless::default();
        for s in &body.statements {
            tagless.visit_statement(s);
        }
        let props_are_plain = is_page_module
            && (matches!(kind, ExportKind::Default) || page_name == Some(name.as_str()));
        if !props_are_plain
            && let Some(first) = callable.params().items.first()
        {
            tagless.names.extend(first.pattern.get_binding_identifiers().iter().map(|id| id.name.to_string()));
        }
        let mut uses = Uses { tagless: &tagless.names, found: None };
        uses.visit_statement(stmt);
        if let Some((at, name)) = uses.found {
            return Some((
                at,
                format!(
                    "`<{name}>` is not a component here: it names a reactive value, a prop or a \
                     function declared inside the component, and none of those has an element \
                     tag to create. Choose between components in the view: \
                     `{{fancy ? <Italic /> : <Bold />}}`; pass rendered content as a prop \
                     (`icon={{<Star />}}`, then `{{icon}}`); or declare the component at the \
                     top level of a module."
                ),
            ));
        }
    }
    None
}

pub fn early_return_diagnostic(program: &Program) -> Option<(u32, String)> {
    struct Finder {
        found: Option<u32>,
    }
    impl<'a> Visit<'a> for Finder {
        fn visit_return_statement(&mut self, it: &oxc::ast::ast::ReturnStatement<'a>) {
            self.found.get_or_insert(it.span.start);
        }
        // A nested function's `return` is its own.
        fn visit_function(&mut self, _: &Function<'a>, _: oxc::syntax::scope::ScopeFlags) {}
        fn visit_arrow_function_expression(&mut self, _: &ArrowFunctionExpression<'a>) {}
        fn visit_class(&mut self, _: &oxc::ast::ast::Class<'a>) {}
    }
    for stmt in &program.body {
        let Some((name, callable, _)) = component_of(program, stmt) else { continue };
        let Some(body) = callable.body() else { continue };
        let mut finder = Finder { found: None };
        for s in &body.statements {
            if !matches!(s, Statement::ReturnStatement(_)) {
                finder.visit_statement(s);
            }
        }
        if let Some(at) = finder.found {
            let name = if name == "default" { "this component".to_string() } else { format!("`{name}`") };
            return Some((
                at,
                format!(
                    "{name} returns before its view. A component's body runs once, so only its \
                     final `return` is rendered (and kept reactive); an earlier `return` is \
                     ignored. Make the choice part of the view instead: \
                     `return cond ? <A /> : <B />;` (or `{{cond ? … : null}}` inside it). \
                     See https://afw.opentechf.org/docs/core-concepts/templating#conditionals."
                ),
            ));
        }
    }
    None
}

/// In-place **array** mutators. These names are effectively array-specific, so they
/// are flagged whenever the `$state` root is an array *or* of unknown shape. Read
/// methods (`map`, `filter`, …) are intentionally absent: those are how JSX and
/// `_mapped()` read the list and must stay legal.
const ARRAY_MUTATORS: &[&str] = &[
    "push", "pop", "shift", "unshift", "splice", "reverse", "sort", "fill", "copyWithin",
];

/// In-place **`Map`/`Set`** mutators. Unlike the array names, `set`/`add`/`delete`/
/// `clear` are common method names on ordinary objects, so they are flagged *only*
/// when the `$state` initializer is a statically-recognizable `Map`/`Set` — never on
/// an object or unknown shape, which would risk a false positive on a user method.
const COLLECTION_MUTATORS: &[&str] = &["set", "add", "delete", "clear"];

/// The statically-inferred shape of a `$state` value, read from its initializer
/// literal/constructor. Used to gate ambiguous mutator names (§3.4). The compiler
/// runs no type checker, so anything not a literal/`new` form is `Unknown`.
#[derive(Clone, Copy, PartialEq)]
enum StateShape {
    Array,
    MapSet,
    Object,
    Unknown,
}

/// Classify a `$state(init)` argument by its literal/constructor form. A call,
/// identifier, `props` read, ternary, etc. carries no static type and is `Unknown`.
fn classify_state_init(arg: &Argument) -> StateShape {
    match arg {
        Argument::ArrayExpression(_) => StateShape::Array,
        Argument::ObjectExpression(_) => StateShape::Object,
        Argument::NewExpression(n) => match &n.callee {
            Expression::Identifier(id) => match id.name.as_str() {
                "Array" => StateShape::Array,
                "Map" | "Set" | "WeakMap" | "WeakSet" => StateShape::MapSet,
                _ => StateShape::Unknown,
            },
            _ => StateShape::Unknown,
        },
        _ => StateShape::Unknown,
    }
}

/// Classify a **written** TS type — `$state<Map<…>>(…)` or `const x: Map<…> =
/// $state(…)`. oxc parses TS syntax but runs no type checker, so this reads the
/// annotation *as written* (no inference through function returns or generics); an
/// unrecognized or custom type is `Unknown`.
fn classify_ts_type(ty: &TSType) -> StateShape {
    match ty {
        TSType::TSArrayType(_) | TSType::TSTupleType(_) => StateShape::Array,
        TSType::TSTypeLiteral(_) => StateShape::Object,
        TSType::TSTypeReference(r) => match &r.type_name {
            TSTypeName::IdentifierReference(id) => match id.name.as_str() {
                "Array" | "ReadonlyArray" => StateShape::Array,
                "Map" | "WeakMap" | "ReadonlyMap" | "Set" | "WeakSet" | "ReadonlySet" => {
                    StateShape::MapSet
                }
                "Record" => StateShape::Object,
                _ => StateShape::Unknown,
            },
            _ => StateShape::Unknown,
        },
        _ => StateShape::Unknown,
    }
}

/// The shape written explicitly for a `$state` binding — a `$state<T>(…)` type
/// argument (preferred) or a `const x: T = $state(…)` annotation — or `None` when
/// neither is present. `TSType` is read syntactically; no type inference.
fn written_shape(call: &CallExpression, decl: &VariableDeclarator) -> Option<StateShape> {
    let type_arg = call
        .type_arguments
        .as_ref()
        .and_then(|ta| ta.params.first())
        .map(classify_ts_type);
    let annotation = decl
        .type_annotation
        .as_ref()
        .map(|a| classify_ts_type(&a.type_annotation));
    type_arg.or(annotation)
}

/// The value inside a `$state` signal is replaced, never mutated: reactivity fires
/// on `signal.value = …`, not on mutating the object the value points at. Writing
/// `list.push(x)`, `list[0] = x`, `list.length = 0`, `obj.a.b = x`, or `obj.n++` on
/// a `$state` variable therefore updates the data but notifies no effect — the
/// change is silently lost (SPEC §3.4). Returns an actionable diagnostic anchored
/// at the first such mutation, steering to an immutable reassignment (`list =
/// [...list, x]`) or the `reactive()` store; `None` when the module is clean.
///
/// Detection is symbol-precise (via the semantic model), so a local that *shadows*
/// a `$state` name is not flagged. Locals that alias *into* the value are, though:
/// `const t = tabs[0]`, `tabs.map((t) => …)`, and `for (const t of tabs)` all hand
/// back the object the signal holds, so a write through them is lost exactly as a
/// write through the original chain is (see [`StateShapes`]). Aliases taken off a
/// *call* (`tabs.filter(…).map((t) => …)`, `structuredClone(tabs)`) are not
/// tracked: the receiver is a fresh value, so the analysis stays conservative and
/// only flags writes it can prove reach the signal's data.
///
/// Only bindings declared with `$state(...)` are considered; `$ref`/`$derived`/
/// `$context` are excluded so DOM writes like `el.scrollTop = 0` on a `$ref`
/// remain legal.
pub fn state_mutation_diagnostic(program: &Program, source: &str) -> Option<(u32, String)> {
    let resolved = crate::semantic::resolve(program);
    let scoping = resolved.semantic.scoping();

    // Pass 1: every `$state(...)` binding, keyed to its inferred shape — plus the
    // locals that alias into one (`const t = tabs[0]`, `tabs.map((t) => …)`), which
    // reach the same data and so lose the same writes.
    let mut collector = StateShapes { scoping, shapes: HashMap::new() };
    collector.visit_program(program);
    if collector.shapes.is_empty() {
        return None;
    }

    // Pass 2: the first in-place mutation rooted at one of those symbols.
    let mut finder = MutationFinder {
        scoping,
        state_shapes: &collector.shapes,
        source,
        found: None,
    };
    finder.visit_program(program);
    finder.found
}

/// Array methods that hand each element to a callback. The callback's first
/// parameter *is* the element — the same object the `$state` value holds, not a
/// copy — so writing through it is the same silent no-op as `list[0].x = …`.
/// `.map` is the one that bites in practice: it reads as a transform, so mutating
/// the parameter inside it looks harmless.
const ELEMENT_CALLBACKS: &[&str] =
    &["map", "forEach", "filter", "find", "findLast", "findIndex", "some", "every", "flatMap"];

/// Collects the binding symbol of each `$state(...)` declarator and its shape,
/// plus the locals that alias into a `$state` value: a member-chain copy
/// (`const t = tabs[0]`) and an element-callback parameter (`tabs.map((t) => …)`).
///
/// Both reach the very same object the signal holds, so a write through them is
/// lost exactly as a write through the original chain is — but the member root is
/// the local, not the `$state` symbol, so without this they read as ordinary
/// locals and slip past the finder silently. Declarations are visited in source
/// order, so an alias is recorded before the code that mutates it.
struct StateShapes<'r> {
    scoping: &'r Scoping,
    shapes: HashMap<SymbolId, StateShape>,
}

impl StateShapes<'_> {
    /// The recorded shape of the `$state` value a member chain is rooted at, if any.
    fn chain_shape(&self, expr: &Expression) -> Option<StateShape> {
        let id = member_root(expr)?;
        let sym = id.reference_id.get().and_then(|r| self.scoping.get_reference(r).symbol_id())?;
        self.shapes.get(&sym).copied()
    }

    /// Record `pattern`'s symbol as reaching a `$state` value with `shape`.
    fn track(&mut self, pattern: &BindingPattern, shape: StateShape) {
        if let BindingPattern::BindingIdentifier(bi) = pattern
            && let Some(sym) = bi.symbol_id.get()
        {
            self.shapes.entry(sym).or_insert(shape);
        }
    }
}

impl<'a> Visit<'a> for StateShapes<'_> {
    fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
        if let Expression::StaticMemberExpression(member) = &it.callee
            && ELEMENT_CALLBACKS.contains(&member.property.name.as_str())
            && self.chain_shape(&member.object).is_some()
            && let Some(arg) = it.arguments.first()
            && let Some(params) = callback_params(arg)
            && let Some(first) = params.items.first()
        {
            // The element's own shape is unknowable without a type checker, so it is
            // `Unknown` — which still catches every member write through it.
            self.track(&first.pattern, StateShape::Unknown);
        }
        walk::walk_call_expression(self, it);
    }

    fn visit_for_of_statement(&mut self, it: &ForOfStatement<'a>) {
        // `for (const t of tabs) { t.x = … }` — same element, same lost write.
        if self.chain_shape(&it.right).is_some()
            && let ForStatementLeft::VariableDeclaration(decl) = &it.left
            && let Some(d) = decl.declarations.first()
        {
            self.track(&d.id, StateShape::Unknown);
        }
        walk::walk_for_of_statement(self, it);
    }

    fn visit_variable_declarator(&mut self, it: &VariableDeclarator<'a>) {
        if let Some(Expression::CallExpression(call)) = &it.init
            && matches!(macro_kind(call), Some(MacroKind::State))
            && let BindingPattern::BindingIdentifier(bi) = &it.id
            && let Some(sym) = bi.symbol_id.get()
        {
            // A written TS type (`$state<Map<…>>()` or `const x: Map<…> = …`) is
            // authoritative when it resolves to a concrete shape; otherwise fall back
            // to the initializer literal heuristic.
            let init_shape =
                call.arguments.first().map_or(StateShape::Unknown, classify_state_init);
            let shape = match written_shape(call, it) {
                Some(s) if s != StateShape::Unknown => s,
                _ => init_shape,
            };
            self.shapes.insert(sym, shape);
            walk::walk_variable_declarator(self, it);
            return;
        }
        // An alias into a `$state` value: `const t = tabs[0]`, `const u = s.user`, or
        // a whole-value alias `const t = tabs`. Only member chains and bare
        // identifiers qualify — an initializer that *calls* something (`tabs.map(…)`,
        // `structuredClone(tabs)`) yields a fresh value whose mutation loses nothing.
        if let Some(init) = &it.init
            && let Some(shape) = self.chain_shape(init)
        {
            // `const t = tabs` still points at the whole value, so it keeps the
            // shape (and with it the Map/Set mutator gating); an element or field
            // pulled out of a chain has an unknown shape of its own.
            let aliased =
                if matches!(init, Expression::Identifier(_)) { shape } else { StateShape::Unknown };
            self.track(&it.id, aliased);
        }
        walk::walk_variable_declarator(self, it);
    }
}

/// The formal parameters of a callback argument (arrow or `function` expression),
/// whatever its body — [`map_callback`] only matches callbacks that *return JSX*.
fn callback_params<'a>(arg: &'a Argument<'a>) -> Option<&'a FormalParameters<'a>> {
    match arg {
        Argument::ArrowFunctionExpression(a) => Some(&a.params),
        Argument::FunctionExpression(f) => Some(&f.params),
        _ => None,
    }
}

/// The root identifier a member chain is anchored on (`a` in `a.b[c].d`), or
/// `None` if the chain does not bottom out in a plain identifier.
fn member_root<'a, 'b>(expr: &'b Expression<'a>) -> Option<&'b IdentifierReference<'a>> {
    match expr {
        Expression::Identifier(id) => Some(id),
        Expression::StaticMemberExpression(m) => member_root(&m.object),
        Expression::ComputedMemberExpression(m) => member_root(&m.object),
        _ => None,
    }
}

/// Finds the first in-place mutation whose member chain is rooted at a `$state`
/// symbol: a mutating array method call, an assignment to a member target, or an
/// increment/decrement of a member target.
struct MutationFinder<'r> {
    scoping: &'r Scoping,
    state_shapes: &'r HashMap<SymbolId, StateShape>,
    source: &'r str,
    found: Option<(u32, String)>,
}

impl<'r> MutationFinder<'r> {
    /// The shape of the `$state` symbol a member chain is rooted at, or `None` when
    /// the root is not a `$state` variable (a shadowing local, an alias, a prop, …).
    fn state_shape(&self, obj: &Expression) -> Option<StateShape> {
        let id = member_root(obj)?;
        let sym = id
            .reference_id
            .get()
            .and_then(|r| self.scoping.get_reference(r).symbol_id())?;
        self.state_shapes.get(&sym).copied()
    }

    /// Record the first offense, keyed to the offending span, and stop looking.
    fn flag(&mut self, span: Span) {
        if self.found.is_some() {
            return;
        }
        let snippet = slice_span(self.source, span);
        let snippet = snippet.split_whitespace().collect::<Vec<_>>().join(" ");
        let shown = if snippet.chars().count() > 60 {
            format!("{}…", snippet.chars().take(59).collect::<String>())
        } else {
            snippet
        };
        self.found = Some((
            span.start,
            format!(
            "`{shown}` mutates a `$state` value in place, which does not trigger \
             reactivity — the value inside a signal is replaced, never mutated, so \
             the update is silently lost. Reassign the signal with an immutable \
             update instead (e.g. `list = [...list, item]`, `list = list.filter(…)`, \
             `list = list.toSorted(…)`), or hold the data in a `reactive()` store for \
             direct mutation. See SPEC §3.4."
            ),
        ));
    }
}

impl<'a> Visit<'a> for MutationFinder<'_> {
    fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
        // A mutating method is a no-op only if the receiver's shape says so: array
        // mutators on an array/unknown root, collection mutators on a Map/Set root.
        // This keeps `set`/`add`/`delete`/`clear` from false-flagging a same-named
        // method on a plain object.
        if self.found.is_none()
            && let Expression::StaticMemberExpression(member) = &it.callee
            && let Some(shape) = self.state_shape(&member.object)
        {
            let method = member.property.name.as_str();
            let is_mutation = (ARRAY_MUTATORS.contains(&method)
                && matches!(shape, StateShape::Array | StateShape::Unknown))
                || (COLLECTION_MUTATORS.contains(&method) && shape == StateShape::MapSet);
            if is_mutation {
                self.flag(it.span);
            }
        }
        walk::walk_call_expression(self, it);
    }

    fn visit_assignment_expression(&mut self, it: &AssignmentExpression<'a>) {
        // Writing through a member target (`list[0] = …`, `user.name = …`) is a
        // no-op on any shape — no method-name ambiguity. A bare-identifier target
        // (`list = …`) is the correct immutable update and stays legal.
        let mutated = match &it.left {
            AssignmentTarget::StaticMemberExpression(m) => self.state_shape(&m.object).is_some(),
            AssignmentTarget::ComputedMemberExpression(m) => self.state_shape(&m.object).is_some(),
            _ => false,
        };
        if mutated {
            self.flag(it.span);
        }
        walk::walk_assignment_expression(self, it);
    }

    fn visit_update_expression(&mut self, it: &UpdateExpression<'a>) {
        let mutated = match &it.argument {
            SimpleAssignmentTarget::StaticMemberExpression(m) => self.state_shape(&m.object).is_some(),
            SimpleAssignmentTarget::ComputedMemberExpression(m) => {
                self.state_shape(&m.object).is_some()
            }
            _ => false,
        };
        if mutated {
            self.flag(it.span);
        }
        walk::walk_update_expression(self, it);
    }

    fn visit_unary_expression(&mut self, it: &UnaryExpression<'a>) {
        // `delete state.obj.key` mutates the object in place — same silent no-op,
        // and shape-independent (no method name involved).
        if it.operator == UnaryOperator::Delete {
            let target = match &it.argument {
                Expression::StaticMemberExpression(m) => Some(&m.object),
                Expression::ComputedMemberExpression(m) => Some(&m.object),
                _ => None,
            };
            if let Some(obj) = target
                && self.state_shape(obj).is_some()
            {
                self.flag(it.span);
            }
        }
        walk::walk_unary_expression(self, it);
    }
}

/// Find the first component (function declaration or arrow) and its export name.
/// `export default function` yields the export name `default`.
fn find_component<'a>(program: &'a Program<'a>) -> Option<(String, Callable<'a>)> {
    for stmt in &program.body {
        if let Some((name, callable, _)) = component_of(program, stmt) {
            return Some((name, callable));
        }
    }
    None
}

/// Whether an event handler plainly returns nothing: a body without `return value`, or a
/// lone `n++`. Any other may return `false`, which would cancel the browser's action.
fn returns_nothing(handler: &JSXExpression) -> bool {
    struct Returns(bool);
    impl<'a> Visit<'a> for Returns {
        fn visit_return_statement(&mut self, it: &oxc::ast::ast::ReturnStatement<'a>) {
            self.0 |= it.argument.is_some();
        }
        // A nested function's `return` is its own.
        fn visit_function(&mut self, _: &Function<'a>, _: oxc::syntax::scope::ScopeFlags) {}
        fn visit_arrow_function_expression(&mut self, _: &ArrowFunctionExpression<'a>) {}
        fn visit_class(&mut self, _: &oxc::ast::ast::Class<'a>) {}
    }
    let body = match handler {
        JSXExpression::ArrowFunctionExpression(a) if a.expression => {
            return matches!(a.body.statements.first(), Some(Statement::ExpressionStatement(es))
                if matches!(unwrap_paren(&es.expression), Expression::UpdateExpression(_)));
        }
        JSXExpression::ArrowFunctionExpression(a) => &a.body,
        JSXExpression::FunctionExpression(f) => match &f.body {
            Some(body) => body,
            None => return false,
        },
        _ => return false,
    };
    let mut returns = Returns(false);
    for stmt in &body.statements {
        returns.visit_statement(stmt);
    }
    !returns.0
}

fn has_jsx_return(func: &Function) -> bool {
    func.body.as_deref().and_then(returned_jsx).is_some()
}

/// The JSX expression of a top-level `return` in the function body, if any.
fn returned_jsx<'a>(body: &'a FunctionBody<'a>) -> Option<&'a Expression<'a>> {
    for stmt in &body.statements {
        if let Statement::ReturnStatement(ret) = stmt
            && let Some(arg) = &ret.argument
        {
            // A component returns JSX directly (`<div/>`) or embedded in an
            // expression (`cond ? <a/> : <b/>`) — SPEC §2.1.
            let unwrapped = unwrap_paren(arg);
            if is_view(unwrapped) {
                return Some(unwrapped);
            }
        }
    }
    None
}

/// Whether a returned expression holds JSX as the view itself. An object or a function
/// around it (`{ icon: <Star/> }`, `() => <Star/>`) is a value for the caller, so the
/// function returning it is a helper.
fn is_view(expr: &Expression) -> bool {
    match unwrap_paren(expr) {
        Expression::ObjectExpression(_)
        | Expression::ArrowFunctionExpression(_)
        | Expression::FunctionExpression(_)
        | Expression::ClassExpression(_) => false,
        Expression::ConditionalExpression(c) => is_view(&c.consequent) || is_view(&c.alternate),
        Expression::LogicalExpression(l) => is_view(&l.left) || is_view(&l.right),
        Expression::SequenceExpression(s) => s.expressions.last().is_some_and(is_view),
        Expression::ArrayExpression(a) => {
            a.elements.iter().any(|e| e.as_expression().map_or_else(|| matches!(e, oxc::ast::ast::ArrayExpressionElement::SpreadElement(s) if is_view(&s.argument)), is_view))
        }
        Expression::TSAsExpression(e) => is_view(&e.expression),
        Expression::TSSatisfiesExpression(e) => is_view(&e.expression),
        Expression::TSNonNullExpression(e) => is_view(&e.expression),
        other => has_jsx_expr(other),
    }
}

fn unwrap_paren<'a>(expr: &'a Expression<'a>) -> &'a Expression<'a> {
    match expr {
        Expression::ParenthesizedExpression(p) => unwrap_paren(&p.expression),
        other => other,
    }
}

/// The JSX expression an arrow returns, for either body form: `x => <jsx>` or
/// `x => { return <jsx>; }`.
fn arrow_jsx<'a>(arrow: &'a ArrowFunctionExpression<'a>) -> Option<&'a Expression<'a>> {
    if arrow.expression {
        if let Some(Statement::ExpressionStatement(es)) = arrow.body.statements.first() {
            let expr = unwrap_paren(&es.expression);
            if is_view(expr) {
                return Some(expr);
            }
        }
        None
    } else {
        returned_jsx(&arrow.body)
    }
}

/// The body expression of a zero-parameter arrow thunk (`{() => expr}` or
/// `{() => { return expr; }}`), or `None` if the hole is not such an arrow. Lets a
/// thunk hole be lowered identically to a bare one — the runtime already wraps
/// every hole in a reactive getter, so an explicit thunk would otherwise be
/// rendered as a function value.
fn thunk_body<'a>(expr: &'a JSXExpression<'a>) -> Option<&'a Expression<'a>> {
    let JSXExpression::ArrowFunctionExpression(arrow) = expr else { return None };
    if !arrow.params.items.is_empty() || arrow.params.rest.is_some() {
        return None;
    }
    arrow_body_expr(arrow)
}

/// The single body expression of an arrow (`() => EXPR` or `() => { return EXPR; }`).
fn arrow_body_expr<'a>(arrow: &'a ArrowFunctionExpression<'a>) -> Option<&'a Expression<'a>> {
    if arrow.expression {
        match arrow.body.statements.first() {
            Some(Statement::ExpressionStatement(es)) => Some(unwrap_paren(&es.expression)),
            _ => None,
        }
    } else if arrow.body.statements.len() == 1 {
        match &arrow.body.statements[0] {
            Statement::ReturnStatement(ret) => ret.argument.as_ref().map(|a| unwrap_paren(a)),
            _ => None,
        }
    } else {
        None
    }
}

/// A component definition's callable form: a `function` declaration/expression or
/// an arrow function. Both expose the same params/body/JSX the lowerer needs, so
/// `function C() {…}` and `const C = () => …` lower identically (SPEC §2.1).
#[derive(Clone, Copy)]
enum Callable<'a> {
    Function(&'a Function<'a>),
    Arrow(&'a ArrowFunctionExpression<'a>),
}

impl<'a> Callable<'a> {
    fn params(&self) -> &'a FormalParameters<'a> {
        match self {
            Callable::Function(f) => &f.params,
            Callable::Arrow(a) => &a.params,
        }
    }

    fn body(&self) -> Option<&'a FunctionBody<'a>> {
        match self {
            Callable::Function(f) => f.body.as_deref(),
            Callable::Arrow(a) => Some(&a.body),
        }
    }

    /// The view JSX this component returns, if any.
    fn jsx(&self) -> Option<&'a Expression<'a>> {
        match self {
            Callable::Function(f) => f.body.as_deref().and_then(returned_jsx),
            Callable::Arrow(a) => arrow_jsx(a),
        }
    }

    /// The function's own name (`function Counter`), if it has one.
    fn id(&self) -> Option<String> {
        match self {
            Callable::Function(f) => f.id.as_ref().map(|id| id.name.as_str().to_string()),
            Callable::Arrow(_) => None,
        }
    }

    fn has_jsx(&self) -> bool {
        self.jsx().is_some()
    }
}

/// If `decl` declares exactly one `const NAME = () => <jsx>` (or function
/// expression) arrow component, return its binding name and callable.
fn arrow_component_of<'a>(
    decl: &'a VariableDeclaration<'a>,
) -> Option<(String, Callable<'a>)> {
    if decl.declarations.len() != 1 {
        return None;
    }
    let d = &decl.declarations[0];
    let BindingPattern::BindingIdentifier(bi) = &d.id else {
        return None;
    };
    let callable = match &d.init {
        Some(Expression::ArrowFunctionExpression(a)) => Callable::Arrow(a),
        Some(Expression::FunctionExpression(f)) => Callable::Function(f),
        _ => return None,
    };
    if !callable.has_jsx() {
        return None;
    }
    Some((bi.name.as_str().to_string(), callable))
}

// ── Signal classification ───────────────────────────────────────────────────

struct ChildrenInfo {
    local: String,
    symbol: Option<SymbolId>,
}

/// A binding destructured from a page/layout's props object (`({ params, query })`)
/// other than `children` — emitted as `const <local> = __props.<key>` aliases.
struct PageAlias {
    local: String,
    key: String,
    default: Option<String>,
}

struct Classified<'a> {
    by_symbol: HashMap<SymbolId, SignalId>,
    infos: Vec<SignalInfo>,
    decls: Vec<SignalDecl>,
    props: Vec<PropDecl>,
    /// The props-object binding (`function C(props)`): its symbol drives
    /// First-Access `.value` injection; its name drives the codegen alias.
    props_symbol: Option<SymbolId>,
    props_object: Option<String>,
    /// The plain props parameter name for a page/layout factory, if declared
    /// (`__props` is synthesized when the param is destructured).
    page_param: Option<String>,
    /// Aliases for a page/layout's destructured props (excluding `children`).
    page_aliases: Vec<PageAlias>,
    rest: Option<RestProp>,
    prop_snapshots: Vec<PropSnapshot>,
    /// Raw `$effect`/`$expose`/lifecycle-hook arguments — injected/templated in
    /// `lower_one`, where the `Lowerer` exists (a callback embedding JSX lowers
    /// its branches to view nodes).
    effect_args: Vec<&'a Argument<'a>>,
    expose_args: Vec<&'a Argument<'a>>,
    mount_args: Vec<&'a Argument<'a>>,
    cleanup_args: Vec<&'a Argument<'a>>,
    resize_args: Vec<&'a Argument<'a>>,
    visibility_args: Vec<&'a Argument<'a>>,
    media_args: Vec<(&'a Argument<'a>, &'a Argument<'a>)>,
    children: Option<ChildrenInfo>,
    needs_host: bool,
    errors: Vec<String>,
}

/// Classify the component's reactive bindings into signals: destructured props
/// (first parameter) and top-level `$state`/`$derived`/`$ref` macros.
///
/// Two passes: first bind every signal's symbol → id (so a later initializer or
/// the view can reference any of them), then build the declarations with
/// `.value` injected into initializers/defaults.
fn classify<'a>(callable: Callable<'a>, scoping: &Scoping, source: &str, is_page: bool, source_map: Option<&str>) -> Classified<'a> {
    enum Detail<'a> {
        Prop { local: String, attr: String, default: Option<&'a Expression<'a>> },
        Macro { arg: Option<&'a Argument<'a>> },
    }
    struct Pending<'a> {
        id: SignalId,
        name: String,
        kind: SignalKind,
        detail: Detail<'a>,
    }

    let mut by_symbol = HashMap::new();
    let mut pendings: Vec<Pending> = Vec::new();
    let mut errors = Vec::new();
    let mut children = None;
    let mut props_symbol = None;
    let mut props_object = None;
    let mut rest_prop = None;
    let mut snapshots: Vec<PropSnapshot> = Vec::new();
    let mut named_keys: Vec<String> = Vec::new();
    let mut page_param = None;
    let mut page_aliases: Vec<PageAlias> = Vec::new();

    // Pages/layouts take a plain props object (`{ params, query, children }`)
    // supplied by the router — no observed signals and no `.value` injection. The
    // param may be a plain name (`function Page(props)` → `props.children`,
    // `props.params.*`) or destructured (`function Page({ children, params })`): for
    // the latter we synthesize `__props` and alias each key from it, treating
    // `children` as the light-DOM slot.
    if is_page {
        match callable.params().items.first().map(|p| &p.pattern) {
            Some(BindingPattern::BindingIdentifier(bi)) => {
                let param = bi.name.as_str().to_string();
                // `const { children } = props;` names the same slot.
                if let Some(symbol) = callable.body().and_then(|b| crate::slots::body_children(b, &param)) {
                    children = Some(ChildrenInfo { local: "children".into(), symbol: Some(symbol) });
                }
                page_param = Some(param);
            }
            Some(BindingPattern::ObjectPattern(obj)) => {
                page_param = Some("__props".to_string());
                for prop in &obj.properties {
                    let Some(key) = prop.key.static_name() else {
                        errors.push("computed prop key not supported".into());
                        continue;
                    };
                    let (pattern, default) = match &prop.value {
                        BindingPattern::AssignmentPattern(ap) => (&ap.left, Some(&ap.right)),
                        other => (other, None),
                    };
                    let BindingPattern::BindingIdentifier(bi) = pattern else {
                        errors.push(format!("unsupported page prop pattern: {key}"));
                        continue;
                    };
                    let local = bi.name.as_str().to_string();
                    if key == "children" {
                        // Rendered as the slot; a reference left over (`children ? a : b`)
                        // reads the prop itself.
                        if let (Some(symbol), Some(body)) = (bi.symbol_id.get(), callable.body())
                            && reads_outside_slot(body, scoping, symbol)
                        {
                            page_aliases.push(PageAlias { local: local.clone(), key: key.to_string(), default: None });
                        }
                        children = Some(ChildrenInfo { local, symbol: bi.symbol_id.get() });
                    } else {
                        page_aliases.push(PageAlias {
                            local,
                            key: key.to_string(),
                            default: default.map(|d| slice_span(source, d.span()).to_string()),
                        });
                    }
                }
                if obj.rest.is_some() {
                    errors.push("rest in page props is not supported".into());
                }
            }
            _ => {}
        }
    } else if let Some(param) = callable.params().items.first() {
        // Pass 1a: destructured props from the first parameter.
        match &param.pattern {
            BindingPattern::ObjectPattern(obj) => {
                for prop in &obj.properties {
                    let Some(attr) = prop.key.static_name() else {
                        errors.push("computed prop key not supported".into());
                        continue;
                    };
                    // Unwrap an optional default (`= …`) to reach the binding.
                    let (pattern, default) = match &prop.value {
                        BindingPattern::AssignmentPattern(ap) => (&ap.left, Some(&ap.right)),
                        other => (other, None),
                    };
                    match pattern {
                        BindingPattern::BindingIdentifier(bi) => {
                            let local = bi.name.as_str().to_string();
                            // `children` is the light-DOM slot (SPEC §4.5), not an
                            // observed attribute/signal.
                            if attr == "children" {
                                children = Some(ChildrenInfo { local, symbol: bi.symbol_id.get() });
                                continue;
                            }
                            let Some(symbol) = bi.symbol_id.get() else { continue };
                            named_keys.push(attr.to_string());
                            let id = SignalId(pendings.len() as u32);
                            by_symbol.insert(symbol, id);
                            pendings.push(Pending {
                                id,
                                name: local.clone(),
                                kind: SignalKind::Prop,
                                detail: Detail::Prop { local, attr: attr.to_string(), default },
                            });
                        }
                        // Nested pattern (`{ user: { name } }`): observe the outer
                        // key as a signal, snapshot the inner bindings once.
                        BindingPattern::ObjectPattern(_) | BindingPattern::ArrayPattern(_) => {
                            named_keys.push(attr.to_string());
                            let id = SignalId(pendings.len() as u32);
                            pendings.push(Pending {
                                id,
                                name: attr.to_string(),
                                kind: SignalKind::Prop,
                                detail: Detail::Prop {
                                    local: attr.to_string(),
                                    attr: attr.to_string(),
                                    default: None,
                                },
                            });
                            let (src, empty) = match pattern {
                                BindingPattern::ObjectPattern(o) => (slice_span(source, o.span), "{}"),
                                BindingPattern::ArrayPattern(a) => (slice_span(source, a.span), "[]"),
                                _ => unreachable!(),
                            };
                            snapshots.push(PropSnapshot {
                                pattern: src,
                                source: attr.to_string(),
                                empty,
                            });
                        }
                        _ => errors.push(format!("unsupported prop pattern: {attr}")),
                    }
                }
                if let Some(rest) = &obj.rest {
                    match &rest.argument {
                        BindingPattern::BindingIdentifier(bi) => {
                            rest_prop = Some(RestProp {
                                name: bi.name.as_str().to_string(),
                                exclude: named_keys.clone(),
                            });
                        }
                        _ => errors.push("rest prop must be a simple identifier".into()),
                    }
                }
            }
            BindingPattern::BindingIdentifier(bi) => {
                // Props-object form (`function C(props)`): discover the keys used
                // as `props.key` across the component (SPEC §2.8) — each becomes
                // an observed signal; `props.children` is the light-DOM slot.
                if let Some(symbol) = bi.symbol_id.get()
                    && let Some(body) = callable.body()
                {
                    props_symbol = Some(symbol);
                    props_object = Some(bi.name.as_str().to_string());
                    let mut keys = PropsKeyCollector { scoping, props_symbol: symbol, keys: Vec::new(), has_children: false };
                    keys.visit_function_body(body);
                    if keys.has_children {
                        children = Some(ChildrenInfo { local: "__children".into(), symbol: None });
                    }
                    for key in keys.keys {
                        let id = SignalId(pendings.len() as u32);
                        pendings.push(Pending {
                            id,
                            name: key.clone(),
                            kind: SignalKind::Prop,
                            detail: Detail::Prop { local: key.clone(), attr: key, default: None },
                        });
                    }
                }
            }
            _ => {}
        }
    }

    // Pass 1b: top-level macro declarations and `$effect`/`$expose` statements.
    let mut effect_args: Vec<&Argument> = Vec::new();
    let mut expose_args: Vec<&Argument> = Vec::new();
    let mut mount_args: Vec<&Argument> = Vec::new();
    let mut cleanup_args: Vec<&Argument> = Vec::new();
    let mut resize_args: Vec<&Argument> = Vec::new();
    let mut visibility_args: Vec<&Argument> = Vec::new();
    let mut media_args: Vec<(&Argument, &Argument)> = Vec::new();
    if let Some(body) = callable.body() {
        for stmt in &body.statements {
            match stmt {
                Statement::VariableDeclaration(vd) => {
                    for d in &vd.declarations {
                        let Some(Expression::CallExpression(call)) = &d.init else { continue };
                        let Some(kind) = macro_kind(call) else { continue };
                        let BindingPattern::BindingIdentifier(bi) = &d.id else { continue };
                        let Some(symbol) = bi.symbol_id.get() else { continue };

                        let id = SignalId(pendings.len() as u32);
                        by_symbol.insert(symbol, id);
                        pendings.push(Pending {
                            id,
                            name: bi.name.as_str().to_string(),
                            kind: kind.signal_kind(),
                            detail: Detail::Macro { arg: call.arguments.first() },
                        });
                    }
                }
                Statement::ExpressionStatement(es) => {
                    if let Expression::CallExpression(call) = &es.expression {
                        // `onMediaQuery` is the only two-argument hook (query, callback).
                        if is_callee(call, "onMediaQuery") {
                            match (call.arguments.first(), call.arguments.get(1)) {
                                (Some(q), Some(cb)) if !q.is_spread() && !cb.is_spread() => {
                                    media_args.push((q, cb));
                                }
                                _ => errors.push(
                                    "onMediaQuery(query, callback) requires a query expression and a callback".into(),
                                ),
                            }
                        } else if let Some(arg) = call.arguments.first()
                            && !arg.is_spread()
                        {
                            if is_effect_call(call) {
                                effect_args.push(arg);
                            } else if is_expose_call(call) {
                                expose_args.push(arg);
                            } else if is_callee(call, "onMount") {
                                mount_args.push(arg);
                            } else if is_callee(call, "onCleanup") {
                                cleanup_args.push(arg);
                            } else if is_callee(call, "onResize") {
                                resize_args.push(arg);
                            } else if is_callee(call, "onVisibilityChange") {
                                visibility_args.push(arg);
                            }
                        }
                    }
                }
                _ => {}
            }
        }
    }

    // Pass 2: build declarations with `.value` injected (symbol set now complete).
    let mut infos = Vec::with_capacity(pendings.len());
    let mut decls = Vec::new();
    let mut props = Vec::new();
    for p in pendings {
        infos.push(SignalInfo { id: p.id, kind: p.kind.clone(), name: p.name.clone() });
        match p.detail {
            Detail::Prop { local, attr, default } => {
                let default = default.map(|e| inject_expr(source, scoping, &by_symbol, props_symbol, e, source_map).code);
                props.push(PropDecl { local, attr, default });
            }
            Detail::Macro { arg } => {
                let (init, init_is_fn) = match arg {
                    Some(arg) if !arg.is_spread() => {
                        (inject_arg(source, scoping, &by_symbol, props_symbol, arg, source_map).code, is_fn_argument(arg))
                    }
                    _ => (String::new(), false),
                };
                decls.push(SignalDecl { name: p.name, kind: p.kind, init, init_is_fn });
            }
        }
    }

    // `$effect`/`$expose`/lifecycle arguments stay raw — `lower_one` injects/
    // templates them through the `Lowerer` so an embedded JSX value gets
    // node-builder branches.

    // Every component (not a page — pages have no element) brackets its connect with
    // the host stack: `$context` resolves its provider from it, and libraries scope
    // per-instance state with `getCurrentInstance()` (e.g. `createForm`). Bracketing
    // only `$context` consumers left other components with no instance — or, when
    // nested inside a consumer's connect, with the consumer's.
    let needs_host = !is_page;

    Classified {
        by_symbol,
        infos,
        decls,
        props,
        props_symbol,
        props_object,
        page_param,
        page_aliases,
        rest: rest_prop,
        prop_snapshots: snapshots,
        effect_args,
        expose_args,
        mount_args,
        cleanup_args,
        resize_args,
        visibility_args,
        media_args,
        children,
        needs_host,
        errors,
    }
}

fn is_effect_call(call: &CallExpression) -> bool {
    matches!(&call.callee, Expression::Identifier(id) if id.name == "$effect")
}

/// Whether a variable declaration introduces a reactive signal (`$state`/
/// `$derived`/`$ref` initializer) — those become signal items, not raw statements.
fn is_macro_decl(vd: &oxc::ast::ast::VariableDeclaration) -> bool {
    vd.declarations.iter().any(|d| {
        matches!(&d.init, Some(Expression::CallExpression(c)) if macro_kind(c).is_some())
    })
}

/// Whether an expression statement is a lifecycle/reactive macro call
/// (`$effect`/`$expose`/`onMount`/`onCleanup`/`onResize`/`onMediaQuery`/
/// `onVisibilityChange`) — collected, not preserved raw.
fn is_lifecycle_stmt(es: &oxc::ast::ast::ExpressionStatement) -> bool {
    matches!(&es.expression, Expression::CallExpression(call)
        if is_effect_call(call)
            || is_expose_call(call)
            || is_callee(call, "onMount")
            || is_callee(call, "onCleanup")
            || is_callee(call, "onResize")
            || is_callee(call, "onMediaQuery")
            || is_callee(call, "onVisibilityChange"))
}

fn is_expose_call(call: &CallExpression) -> bool {
    matches!(&call.callee, Expression::Identifier(id) if id.name == "$expose")
}

/// Whether `call`'s callee is a bare identifier with the given name (lifecycle
/// hooks `onMount`/`onCleanup` are recognized by name, like `$effect`).
fn is_callee(call: &CallExpression, name: &str) -> bool {
    matches!(&call.callee, Expression::Identifier(id) if id.name == name)
}

/// Compiler macros (handled by lowering, not real `@opentf/afw` exports) — so a
/// legacy `import { $state } from "@opentf/afw"` is dropped rather than re-emitted.
fn is_macro_name(name: &str) -> bool {
    matches!(name, "$state" | "$derived" | "$ref" | "$context" | "$effect" | "$expose" | "$signal" | "$id")
}

/// Map JSX attribute names to their DOM equivalents (`className` → `class`,
/// `htmlFor` → `for`). Everything else passes through unchanged.
fn dom_attr_name(name: &str) -> String {
    match name {
        "className" => "class".to_string(),
        "htmlFor" => "for".to_string(),
        other => other.to_string(),
    }
}

/// Slice `source[span]` as an owned string (for verbatim pattern capture).
fn slice_span(source: &str, span: Span) -> String {
    source[span.start as usize..span.end as usize].to_string()
}

fn macro_kind(call: &CallExpression) -> Option<MacroKind> {
    let Expression::Identifier(id) = &call.callee else { return None };
    match id.name.as_str() {
        "$state" => Some(MacroKind::State),
        "$derived" => Some(MacroKind::Derived),
        "$ref" => Some(MacroKind::Ref),
        "$context" => Some(MacroKind::Context),
        _ => None,
    }
}

fn is_fn_argument(arg: &Argument) -> bool {
    matches!(arg, Argument::ArrowFunctionExpression(_) | Argument::FunctionExpression(_))
}

// ── `.value` injection ──────────────────────────────────────────────────────

/// True when `id` resolves to `symbol` through the semantic model.
fn resolves_to(scoping: &Scoping, id: &IdentifierReference, symbol: SymbolId) -> bool {
    id.reference_id
        .get()
        .and_then(|r| scoping.get_reference(r).symbol_id())
        == Some(symbol)
}

/// Collects, over the whole component, the keys accessed as `props.key` for the
/// props-object form (SPEC §2.8). Each becomes an observed signal; `children` is
/// the slot, tracked separately and excluded from the observed set.
struct PropsKeyCollector<'r> {
    scoping: &'r Scoping,
    props_symbol: SymbolId,
    keys: Vec<String>,
    has_children: bool,
}

impl<'a> Visit<'a> for PropsKeyCollector<'_> {
    fn visit_static_member_expression(&mut self, it: &StaticMemberExpression<'a>) {
        if let Expression::Identifier(obj) = &it.object
            && resolves_to(self.scoping, obj, self.props_symbol)
        {
            let key = it.property.name.as_str();
            if key == "children" {
                self.has_children = true;
            } else if !self.keys.iter().any(|k| k == key) {
                self.keys.push(key.to_string());
            }
            return; // `props` itself is not a signal; nothing deeper to collect.
        }
        walk::walk_static_member_expression(self, it);
    }
}

/// Whether `body` reads `symbol`, a page's `children`, other than as the `{children}` slot.
fn reads_outside_slot(body: &FunctionBody, scoping: &Scoping, symbol: SymbolId) -> bool {
    struct Reads<'s> {
        scoping: &'s Scoping,
        symbol: SymbolId,
        found: bool,
    }
    impl<'a> Visit<'a> for Reads<'_> {
        fn visit_jsx_child(&mut self, it: &JSXChild<'a>) {
            if let JSXChild::ExpressionContainer(c) = it
                && matches!(c.expression, JSXExpression::Identifier(_))
            {
                return;
            }
            walk::walk_jsx_child(self, it);
        }
        fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
            self.found |= resolves_to(self.scoping, it, self.symbol);
        }
    }
    let mut reads = Reads { scoping, symbol, found: false };
    reads.visit_function_body(body);
    reads.found
}

/// Collects the end offsets of identifier references that resolve to signals,
/// so `.value` can be spliced in after each. For the props-object form it also
/// applies the **First-Access Rule** (SPEC §2.9): `.value` is spliced after the
/// property immediately following `props` (`props.user.name` → `props.user.value.name`).
struct RefCollector<'r> {
    scoping: &'r Scoping,
    signals: &'r HashMap<SymbolId, SignalId>,
    props_symbol: Option<SymbolId>,
    inserts: Vec<Insert>,
    deps: Vec<SignalId>,
}

impl<'a> Visit<'a> for RefCollector<'_> {
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        if let Some(ref_id) = it.reference_id.get()
            && let Some(symbol) = self.scoping.get_reference(ref_id).symbol_id()
            && let Some(&sig) = self.signals.get(&symbol)
        {
            self.inserts.push(value_at(it.span.end));
            if !self.deps.contains(&sig) {
                self.deps.push(sig);
            }
        }
    }

    fn visit_static_member_expression(&mut self, it: &StaticMemberExpression<'a>) {
        if let Some(ps) = self.props_symbol
            && let Expression::Identifier(obj) = &it.object
            && resolves_to(self.scoping, obj, ps)
        {
            // First-Access Rule: unwrap the first property after `props`, except
            // `props.children` (the slot), which stays as-is (SPEC §3.3).
            if it.property.name != "children" {
                self.inserts.push(value_at(it.property.span.end));
            }
            return;
        }
        walk::walk_static_member_expression(self, it);
    }

    fn visit_object_property(&mut self, it: &ObjectProperty<'a>) {
        if let Some(prefix) = shorthand_prefix(self.scoping, self.signals, it) {
            self.inserts.push(prefix);
        }
        walk::walk_object_property(self, it);
    }
}

fn new_collector<'r>(
    scoping: &'r Scoping,
    signals: &'r HashMap<SymbolId, SignalId>,
    props_symbol: Option<SymbolId>,
) -> RefCollector<'r> {
    RefCollector { scoping, signals, props_symbol, inserts: Vec::new(), deps: Vec::new() }
}

/// A text insertion into the source slice: `(byte_offset, text)`. Used to weave
/// `.value` (and shorthand-property expansions) into preserved expression source.
type Insert = (u32, String);

/// A zero-width `.value` insertion at `pos`.
fn value_at(pos: u32) -> Insert {
    (pos, ".value".to_string())
}

/// If `prop` is object-literal shorthand whose value is a signal (`{ count }`),
/// return the prefix insertion that expands it to `{ count: count.value }` — the
/// `.value` on the value identifier is added by the ordinary reference walk, but
/// a bare `{ count.value }` is not valid object syntax, so the key must be
/// written out explicitly. Returns `None` for non-shorthand or non-signal props.
fn shorthand_prefix(
    scoping: &Scoping,
    signals: &HashMap<SymbolId, SignalId>,
    prop: &ObjectProperty,
) -> Option<Insert> {
    if !prop.shorthand {
        return None;
    }
    let Expression::Identifier(id) = &prop.value else { return None };
    let ref_id = id.reference_id.get()?;
    let symbol = scoping.get_reference(ref_id).symbol_id()?;
    if !signals.contains_key(&symbol) {
        return None;
    }
    // Shorthand key name equals the value identifier name; write it explicitly.
    Some((id.span.start, format!("{}: ", id.name)))
}

/// Apply `inserts` (text weaved into `source[span]`) and return the rewritten
/// slice. Insertions at the same offset keep their collection order (prefixes are
/// collected before the `.value` at a reference's end, so both land correctly).
fn splice(source: &str, span: Span, mut inserts: Vec<Insert>, source_map: Option<&str>) -> String {
    let base = span.start as usize;
    let slice = &source[base..span.end as usize];
    inserts.sort_by_key(|(pos, _)| *pos);
    let mut out = String::with_capacity(slice.len() + inserts.len() * 6);
    let mut last = 0usize;
    for (pos, text) in inserts {
        let rel = pos as usize - base;
        out.push_str(&crate::sourcemap::copy(source_map, source, (base + last) as u32, (base + rel) as u32));
        out.push_str(&text);
        last = rel;
    }
    out.push_str(&crate::sourcemap::copy(source_map, source, (base + last) as u32, span.end));
    out
}

fn inject_jsx(
    source: &str,
    scoping: &Scoping,
    signals: &HashMap<SymbolId, SignalId>,
    props_symbol: Option<SymbolId>,
    expr: &JSXExpression,
    source_map: Option<&str>,
) -> ExprInfo {
    let mut rc = new_collector(scoping, signals, props_symbol);
    rc.visit_jsx_expression(expr);
    ExprInfo { code: splice(source, expr.span(), rc.inserts, source_map), deps: rc.deps }
}

fn inject_arg(
    source: &str,
    scoping: &Scoping,
    signals: &HashMap<SymbolId, SignalId>,
    props_symbol: Option<SymbolId>,
    arg: &Argument,
    source_map: Option<&str>,
) -> ExprInfo {
    let mut rc = new_collector(scoping, signals, props_symbol);
    rc.visit_argument(arg);
    ExprInfo { code: splice(source, arg.span(), rc.inserts, source_map), deps: rc.deps }
}

fn inject_expr(
    source: &str,
    scoping: &Scoping,
    signals: &HashMap<SymbolId, SignalId>,
    props_symbol: Option<SymbolId>,
    expr: &Expression,
    source_map: Option<&str>,
) -> ExprInfo {
    let mut rc = new_collector(scoping, signals, props_symbol);
    rc.visit_expression(expr);
    ExprInfo { code: splice(source, expr.span(), rc.inserts, source_map), deps: rc.deps }
}

/// Preserve a whole body statement verbatim with `.value` injected on signal
/// references (e.g. local handlers `const f = () => count++` or helper data).
fn inject_stmt(
    source: &str,
    scoping: &Scoping,
    signals: &HashMap<SymbolId, SignalId>,
    props_symbol: Option<SymbolId>,
    stmt: &Statement,
    source_map: Option<&str>,
) -> String {
    let mut rc = new_collector(scoping, signals, props_symbol);
    rc.visit_statement(stmt);
    splice(source, stmt.span(), rc.inserts, source_map)
}

// ── Dynamic node regions (conditional / element-valued holes) ────────────────

/// Probes whether an expression embeds any JSX → it's a dynamic *node* region
/// (`{cond && <p/>}`) rather than a plain text hole.
struct JsxProbe {
    found: bool,
}

impl<'a> Visit<'a> for JsxProbe {
    fn visit_jsx_element(&mut self, _: &JSXElement<'a>) {
        self.found = true;
    }
    fn visit_jsx_fragment(&mut self, _: &JSXFragment<'a>) {
        self.found = true;
    }
}

fn has_jsx_jsx(expr: &JSXExpression) -> bool {
    let mut p = JsxProbe { found: false };
    p.visit_jsx_expression(expr);
    p.found
}

fn has_jsx_expr(expr: &Expression) -> bool {
    let mut p = JsxProbe { found: false };
    p.visit_expression(expr);
    p.found
}

/// One embedded JSX branch of a dynamic node region. A `List` branch is a whole
/// `arr.map((item) => <JSX/>)` call captured intact (not descended into), so it
/// lowers to a keyed `bindList` whose item builder keeps the map parameter in scope —
/// rather than the inner JSX being hoisted into a builder that can't see `item`.
enum JsxBranch<'a> {
    Element(&'a JSXElement<'a>),
    Fragment(&'a JSXFragment<'a>),
    List(&'a CallExpression<'a>),
}

impl JsxBranch<'_> {
    fn span(&self) -> Span {
        match self {
            JsxBranch::Element(e) => e.span,
            JsxBranch::Fragment(f) => f.span,
            JsxBranch::List(c) => c.span,
        }
    }
}

/// A destructured `array.map(callback)` list callback, for both callback forms:
/// arrow (`(item, i) => …`) and function expression (`function (item, i) {…}`).
/// `preamble` holds the statements declared before the returned JSX (locals like
/// `const h = item.x`), which the item builder must re-emit so the item view sees
/// them; `jsx` is the returned JSX expression.
struct MapCallback<'a> {
    params: &'a FormalParameters<'a>,
    preamble: Vec<&'a Statement<'a>>,
    jsx: &'a Expression<'a>,
}

/// Destructure a `.map(cb)` callback argument (arrow or function expression) into
/// its params, preamble locals, and returned JSX. Returns `None` when the argument
/// is not a function or does not return JSX.
fn map_callback<'a>(arg: &'a Argument<'a>) -> Option<MapCallback<'a>> {
    let (params, body, expr_body) = match arg {
        Argument::ArrowFunctionExpression(a) => (&a.params, &*a.body, a.expression),
        Argument::FunctionExpression(f) => (&f.params, f.body.as_deref()?, false),
        _ => return None,
    };
    // Expression-bodied arrow (`item => <jsx>`): the sole statement is the JSX.
    if expr_body {
        let Some(Statement::ExpressionStatement(es)) = body.statements.first() else {
            return None;
        };
        let jsx = unwrap_paren(&es.expression);
        return has_jsx_expr(jsx).then_some(MapCallback { params, preamble: Vec::new(), jsx });
    }
    // Block body: everything before the `return <jsx>` is preamble.
    let mut preamble = Vec::new();
    for stmt in &body.statements {
        if let Statement::ReturnStatement(ret) = stmt {
            let jsx = unwrap_paren(ret.argument.as_ref()?);
            return has_jsx_expr(jsx).then_some(MapCallback { params, preamble, jsx });
        }
        preamble.push(stmt);
    }
    None
}

/// `arr.map((item[, i]) => <JSX/>)` — a list region that must lower to `bindList`
/// rather than have its item JSX hoisted out of the callback (which drops `item`).
fn is_jsx_map_call(call: &CallExpression) -> bool {
    let Expression::StaticMemberExpression(member) = &call.callee else { return false };
    if member.property.name != "map" {
        return false;
    }
    call.arguments.first().and_then(map_callback).is_some()
}

/// Collects, for a dynamic node region, the signal-reference ends for `.value`
/// injection (First-Access on `props`) and the *outermost* embedded JSX nodes —
/// it does not recurse into them, so each becomes its own node-builder and inner
/// references are injected when that branch is lowered as an ordinary view.
struct NodeTemplater<'a, 'r> {
    scoping: &'r Scoping,
    signals: &'r HashMap<SymbolId, SignalId>,
    props_symbol: Option<SymbolId>,
    inserts: Vec<Insert>,
    branches: Vec<JsxBranch<'a>>,
}

impl<'a> Visit<'a> for NodeTemplater<'a, '_> {
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        if let Some(ref_id) = it.reference_id.get()
            && let Some(symbol) = self.scoping.get_reference(ref_id).symbol_id()
            && self.signals.contains_key(&symbol)
        {
            self.inserts.push(value_at(it.span.end));
        }
    }
    fn visit_static_member_expression(&mut self, it: &StaticMemberExpression<'a>) {
        if let Some(ps) = self.props_symbol
            && let Expression::Identifier(obj) = &it.object
            && resolves_to(self.scoping, obj, ps)
        {
            if it.property.name != "children" {
                self.inserts.push(value_at(it.property.span.end));
            }
            return;
        }
        // `xs.map((x) => <b/>).filter(Boolean)`: the map's result is an array the
        // expression keeps working with, not the region's nodes. Descend into it so each
        // JSX becomes an inline builder inside the callback, instead of a list region.
        if let Expression::CallExpression(call) = &it.object
            && is_jsx_map_call(call)
        {
            walk::walk_call_expression(self, call);
            return;
        }
        walk::walk_static_member_expression(self, it);
    }
    fn visit_object_property(&mut self, it: &ObjectProperty<'a>) {
        if let Some(prefix) = shorthand_prefix(self.scoping, self.signals, it) {
            self.inserts.push(prefix);
        }
        walk::walk_object_property(self, it);
    }
    fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
        // A `.map((item) => <JSX/>)` is a single list region, not independent JSX
        // branches: capture the whole call so it lowers to `bindList`. Descending
        // would extract the inner JSX as a branch hoisted out of the callback, where
        // the map parameter is no longer in scope.
        if is_jsx_map_call(it) {
            self.branches.push(JsxBranch::List(self.alloc(it)));
            return;
        }
        walk::walk_call_expression(self, it);
    }
    fn visit_jsx_element(&mut self, it: &JSXElement<'a>) {
        self.branches.push(JsxBranch::Element(self.alloc(it)));
    }
    fn visit_jsx_fragment(&mut self, it: &JSXFragment<'a>) {
        self.branches.push(JsxBranch::Fragment(self.alloc(it)));
    }
}

/// How a lifted condition reads: a ternary test as a boolean, an `&&` left side as
/// `true` or its own falsy value.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum CondKind {
    Ternary,
    And,
}

/// One lifted test: where it is, how it reads, and the JS guard under which the
/// expression would have evaluated it (empty for the outermost).
struct Cond {
    span: Span,
    kind: CondKind,
    guard: String,
}

/// The tests of a dynamic node's outermost `? :` / `&&` chain, outermost first. Only
/// the chain itself: a test inside a callback or a branch belongs to another scope.
/// A test that embeds JSX stays in the template, and so does everything under it:
/// its result is not available to guard them.
fn collect_conds(expr: &Expression, guard: &str, out: &mut Vec<Cond>) {
    let under = |test: String| if guard.is_empty() { test } else { format!("{guard} && {test}") };
    match expr {
        Expression::ParenthesizedExpression(p) => collect_conds(&p.expression, guard, out),
        Expression::ConditionalExpression(c) if !has_jsx_expr(&c.test) => {
            let i = out.len();
            out.push(Cond { span: c.test.span(), kind: CondKind::Ternary, guard: guard.to_string() });
            collect_conds(&c.consequent, &under(format!("__m[{i}]")), out);
            collect_conds(&c.alternate, &under(format!("!__m[{i}]")), out);
        }
        Expression::LogicalExpression(l) if l.operator == LogicalOperator::And && !has_jsx_expr(&l.left) => {
            let i = out.len();
            out.push(Cond { span: l.left.span(), kind: CondKind::And, guard: guard.to_string() });
            collect_conds(&l.right, &under(format!("__m[{i}]")), out);
        }
        _ => {}
    }
}

/// The placeholder a branch's node-builder call replaces in the template
/// (NUL-delimited so it can never collide with real source).
fn branch_placeholder(i: usize) -> String {
    format!("\u{0}{i}\u{0}")
}

/// Build the dynamic-node template: the expression source with `.value` spliced
/// at `ends` and each embedded JSX span replaced by its slot placeholder.
fn build_template(source: &str, span: Span, inserts: Vec<Insert>, branches: &[JsxBranch], source_map: Option<&str>) -> String {
    build_template_with(source, span, inserts, branches, &[], source_map)
}

/// [`build_template`] that also replaces each `replaced` span with its text; inserts
/// inside a replaced span are dropped with it.
fn build_template_with(
    source: &str,
    span: Span,
    inserts: Vec<Insert>,
    branches: &[JsxBranch],
    replaced: &[(Span, String)],
    source_map: Option<&str>,
) -> String {
    let base = span.start as usize;
    let slice = &source[base..span.end as usize];
    // Edits as (start, end, replacement); text insertions are zero-width.
    let mut edits: Vec<(usize, usize, String)> = Vec::new();
    for (pos, text) in inserts {
        if replaced.iter().any(|(r, _)| r.start <= pos && pos <= r.end) {
            continue;
        }
        let r = pos as usize - base;
        edits.push((r, r, text));
    }
    for (i, b) in branches.iter().enumerate() {
        let s = b.span();
        edits.push((s.start as usize - base, s.end as usize - base, branch_placeholder(i)));
    }
    for (r, text) in replaced {
        edits.push((r.start as usize - base, r.end as usize - base, text.clone()));
    }
    edits.sort_by_key(|e| e.0);

    let mut out = String::with_capacity(slice.len());
    let mut last = 0usize;
    for (s, e, text) in edits {
        out.push_str(&crate::sourcemap::copy(source_map, source, (base + last) as u32, (base + s) as u32));
        out.push_str(&text);
        last = e;
    }
    out.push_str(&crate::sourcemap::copy(source_map, source, (base + last) as u32, span.end));
    out
}

// ── View lowering ───────────────────────────────────────────────────────────

struct Lowerer<'a, 'r> {
    source_map: Option<&'a str>,
    source: &'a str,
    scoping: &'r Scoping,
    /// Owned so list-item parameters can be scoped in/out during lowering.
    signals: HashMap<SymbolId, SignalId>,
    /// The `children` slot binding's symbol, if the component destructures it.
    children_symbol: Option<SymbolId>,
    /// The props-object binding's symbol (props-object form), driving First-Access
    /// injection and `{props.children}` slot detection.
    props_symbol: Option<SymbolId>,
    /// The page/layout plain props parameter name, so `{props.children}` lowers to
    /// the children slot in page mode (where there is no `props_symbol`).
    page_param: Option<String>,
    exprs: ExprTable,
    errors: Vec<String>,
}

/// Sentinel id for a list-item parameter signal: it participates in `.value`
/// injection but is not a component-level signal (deps are codegen-irrelevant).
const ITEM_PARAM_SIGNAL: SignalId = SignalId(u32::MAX);

/// The item parameter of a list whose callback destructures its item.
const DESTRUCTURED_ITEM: &str = "__afw_item";

/// Whether a list callback reads its index anywhere but in the item's `key`.
struct IndexProbe<'r> {
    scoping: &'r Scoping,
    index: SymbolId,
    key: Option<Span>,
    found: bool,
}

impl<'a> Visit<'a> for IndexProbe<'_> {
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        let in_key = self.key.is_some_and(|k| k.start <= it.span.start && it.span.end <= k.end);
        self.found |= !in_key && resolves_to(self.scoping, it, self.index);
    }
}

/// The `key={…}` attribute of a list item's root element, if any.
fn key_attribute<'a>(body_jsx: &'a Expression<'a>) -> Option<&'a JSXAttribute<'a>> {
    let Expression::JSXElement(el) = unwrap_paren(body_jsx) else { return None };
    el.opening_element.attributes.iter().find_map(|item| match item {
        JSXAttributeItem::Attribute(attr) => match &attr.name {
            JSXAttributeName::Identifier(id) if id.name == "key" => Some(&**attr),
            _ => None,
        },
        _ => None,
    })
}

impl<'a, 'r> Lowerer<'a, 'r> {
    fn new(
        source: &'a str,
        scoping: &'r Scoping,
        signals: HashMap<SymbolId, SignalId>,
        children_symbol: Option<SymbolId>,
        props_symbol: Option<SymbolId>,
        page_param: Option<String>,
    ) -> Self {
        Self {
            source_map: None,
            source,
            scoping,
            signals,
            children_symbol,
            props_symbol,
            page_param,
            exprs: ExprTable::default(),
            errors: Vec::new(),
        }
    }

    /// True when `expr` is the `children` slot: a bare reference to the
    /// destructured `children` binding, or `props.children` (SPEC §4.5/§3.3).
    fn is_children_ref(&self, expr: &JSXExpression) -> bool {
        if let Some(target) = self.children_symbol
            && let JSXExpression::Identifier(id) = expr
            && resolves_to(self.scoping, id, target)
        {
            return true;
        }
        if let Some(ps) = self.props_symbol
            && let JSXExpression::StaticMemberExpression(m) = expr
            && m.property.name == "children"
            && let Expression::Identifier(obj) = &m.object
            && resolves_to(self.scoping, obj, ps)
        {
            return true;
        }
        // Page/layout mode: `<param>.children` (no signal symbol) is the slot.
        if let Some(param) = &self.page_param
            && let JSXExpression::StaticMemberExpression(m) = expr
            && m.property.name == "children"
            && let Expression::Identifier(obj) = &m.object
            && obj.name == param.as_str()
        {
            return true;
        }
        false
    }

    fn slice(&self, span: Span) -> &'a str {
        &self.source[span.start as usize..span.end as usize]
    }

    fn intern_jsx(&mut self, expr: &JSXExpression) -> ExpressionId {
        let info = inject_jsx(self.source, self.scoping, &self.signals, self.props_symbol, expr, self.source_map);
        self.exprs.intern(info)
    }

    /// Intern a plain expression as a reactive dynamic hole (`.value`-injected) —
    /// used for a thunk body (`{() => expr}`).
    fn intern_expr(&mut self, expr: &Expression) -> ExpressionId {
        let info = inject_expr(self.source, self.scoping, &self.signals, self.props_symbol, expr, self.source_map);
        self.exprs.intern(info)
    }

    /// Lower a hole given as a plain expression (the body of a `{() => …}` thunk):
    /// a list, a JSX-bearing dynamic node, or a plain dynamic text hole — mirroring
    /// the JSX-expression hole arms in `lower_child`.
    fn lower_hole_expr(&mut self, expr: &'a Expression<'a>) -> Option<ViewNode> {
        if let Some(list) = self.try_lower_list_expr(expr) {
            Some(list)
        } else if has_jsx_expr(expr) {
            Some(self.lower_dynamic_node_expr(expr, expr.span()))
        } else {
            Some(ViewNode::Dynamic { expr: self.intern_expr(expr) })
        }
    }

    /// Lower a JSX-bearing hole (`{cond && <p/>}`) into a `DynamicNode`: a
    /// templated expression plus a node-builder branch per embedded JSX.
    fn lower_dynamic_node(&mut self, expr: &JSXExpression<'a>, span: Span) -> ViewNode {
        let (inserts, branches) = {
            let mut t = NodeTemplater {
                scoping: self.scoping,
                signals: &self.signals,
                props_symbol: self.props_symbol,
                inserts: Vec::new(),
                branches: Vec::new(),
            };
            t.visit_jsx_expression(expr);
            (t.inserts, t.branches)
        };
        self.finish_dynamic_node(span, inserts, branches, expr.as_expression())
    }

    /// As [`lower_dynamic_node`] but for a bare expression (a conditional root
    /// return, `return cond ? <a/> : <b/>`).
    fn lower_dynamic_node_expr(&mut self, expr: &Expression<'a>, span: Span) -> ViewNode {
        let (inserts, branches) = {
            let mut t = NodeTemplater {
                scoping: self.scoping,
                signals: &self.signals,
                props_symbol: self.props_symbol,
                inserts: Vec::new(),
                branches: Vec::new(),
            };
            t.visit_expression(expr);
            (t.inserts, t.branches)
        };
        self.finish_dynamic_node(span, inserts, branches, Some(expr))
    }

    fn finish_dynamic_node(
        &mut self,
        span: Span,
        inserts: Vec<Insert>,
        branches: Vec<JsxBranch<'a>>,
        root: Option<&Expression<'_>>,
    ) -> ViewNode {
        let mut found = Vec::new();
        if let Some(root) = root {
            collect_conds(root, "", &mut found);
        }
        let memo = (!found.is_empty()).then(|| {
            let conds = found
                .iter()
                .map(|Cond { span: cs, kind, guard }| {
                    let own: Vec<Insert> =
                        inserts.iter().filter(|(p, _)| cs.start <= *p && *p <= cs.end).cloned().collect();
                    let code = build_template(self.source, *cs, own, &[], self.source_map);
                    match (kind, guard.is_empty()) {
                        (CondKind::Ternary, true) => format!("() => !!({code})"),
                        (CondKind::Ternary, false) => {
                            format!("(__m) => {guard} ? !!({code}) : undefined")
                        }
                        (CondKind::And, true) => {
                            format!("() => {{ const v = ({code}); return v ? true : v; }}")
                        }
                        (CondKind::And, false) => format!(
                            "(__m) => {{ if (!({guard})) return undefined; const v = ({code}); return v ? true : v; }}"
                        ),
                    }
                })
                .collect();
            let replaced: Vec<(Span, String)> =
                found.iter().enumerate().map(|(i, c)| (c.span, format!("__m[{i}]"))).collect();
            let code =
                build_template_with(self.source, span, inserts.clone(), &branches, &replaced, self.source_map);
            CondTemplate { code, conds }
        });
        let (expr, branches) = self.finish_template(span, inserts, branches);
        if let Some(memo) = memo {
            self.exprs.memos.push((expr, memo));
        }
        ViewNode::DynamicNode { expr, branches }
    }

    /// Build a templated expression + its lowered JSX branches: splice the inserts
    /// and replace each embedded JSX span with an indexed placeholder, then lower
    /// every branch to a node-builder view. Shared by dynamic-node holes and
    /// data-position JSX (a list source, `[{ icon: <b/> }].map(…)`).
    fn finish_template(
        &mut self,
        span: Span,
        inserts: Vec<Insert>,
        branches: Vec<JsxBranch<'a>>,
    ) -> (ExpressionId, Vec<ViewNode>) {
        let template = build_template(self.source, span, inserts, &branches, self.source_map);
        let branch_nodes = branches.into_iter().map(|b| self.lower_branch(b)).collect();
        let expr = self.exprs.intern(ExprInfo { code: template, deps: Vec::new() });
        (expr, branch_nodes)
    }

    /// Template a data-position expression that embeds JSX (a list source): each
    /// outermost JSX becomes an indexed placeholder + a node-builder branch, with
    /// outer signals `.value`-injected — mirroring how a JSX-valued prop is lowered.
    fn lower_data_expr(&mut self, expr: &'a Expression<'a>, span: Span) -> (ExpressionId, Vec<ViewNode>) {
        let (inserts, branches) = {
            let mut t = NodeTemplater {
                scoping: self.scoping,
                signals: &self.signals,
                props_symbol: self.props_symbol,
                inserts: Vec::new(),
                branches: Vec::new(),
            };
            t.visit_expression(expr);
            (t.inserts, t.branches)
        };
        self.finish_template(span, inserts, branches)
    }

    /// Lower one embedded branch of a dynamic region. A `List` branch (`arr.map(…)`)
    /// becomes a keyed list (so codegen builds it with `bindList` into its own
    /// fragment); an element/fragment lowers as an ordinary view.
    fn lower_branch(&mut self, branch: JsxBranch<'a>) -> ViewNode {
        match branch {
            JsxBranch::Element(e) => self.lower_element(e),
            JsxBranch::Fragment(f) => ViewNode::Fragment(self.lower_children(&f.children)),
            JsxBranch::List(c) => {
                self.try_lower_list_call(c).unwrap_or_else(|| ViewNode::Fragment(Vec::new()))
            }
        }
    }

    /// Lower a preserved body statement. Statements without JSX are kept verbatim
    /// with `.value` injected. A statement embedding JSX as a value
    /// (`const icon = <Icon/>`) is templated like a dynamic node: each outermost
    /// JSX becomes a node-builder branch and is replaced by a placeholder.
    fn lower_stmt(&mut self, stmt: &'a Statement<'a>) -> BodyItem {
        let mut probe = JsxProbe { found: false };
        probe.visit_statement(stmt);
        if !probe.found {
            return BodyItem::Raw(inject_stmt(
                self.source,
                self.scoping,
                &self.signals,
                self.props_symbol,
                stmt,
                self.source_map,
            ));
        }
        let (inserts, branches) = {
            let mut t = NodeTemplater {
                scoping: self.scoping,
                signals: &self.signals,
                props_symbol: self.props_symbol,
                inserts: Vec::new(),
                branches: Vec::new(),
            };
            t.visit_statement(stmt);
            (t.inserts, t.branches)
        };
        let template = build_template(self.source, stmt.span(), inserts, &branches, self.source_map);
        let nodes = branches.into_iter().map(|b| self.lower_branch(b)).collect();
        BodyItem::Jsx { template, nodes }
    }

    fn lower_root(&mut self, expr: &'a Expression<'a>) -> Option<ViewNode> {
        match unwrap_paren(expr) {
            Expression::JSXElement(el) => Some(self.lower_element(el)),
            Expression::JSXFragment(fr) => {
                Some(ViewNode::Fragment(self.lower_children(&fr.children)))
            }
            // A conditional/element-valued root (`return cond ? <a/> : <b/>`):
            // wrap the dynamic region in a fragment so it has a container.
            other if has_jsx_expr(other) => {
                let node = self.lower_dynamic_node_expr(other, other.span());
                Some(ViewNode::Fragment(vec![node]))
            }
            _ => {
                self.errors.push("component root is not a JSX element or fragment".into());
                None
            }
        }
    }

    fn lower_element(&mut self, el: &'a JSXElement<'a>) -> ViewNode {
        let name = self.element_name(&el.opening_element.name);
        let is_component = is_component_name(&name);
        let mut props = self.lower_attrs(el, is_component);
        if !is_component {
            mark_transition_props(&name, &mut props);
        }
        let children = self.lower_children(&el.children);
        if is_component {
            ViewNode::Component { name, props, children }
        } else {
            let children = if name == "table" { imply_tbody(children) } else { children };
            ViewNode::Element { tag: name, props, children }
        }
    }

    fn lower_children(&mut self, children: &'a [JSXChild<'a>]) -> Vec<ViewNode> {
        children.iter().filter_map(|child| self.lower_child(child)).collect()
    }

    fn lower_child(&mut self, child: &'a JSXChild<'a>) -> Option<ViewNode> {
        match child {
            JSXChild::Text(t) => {
                let text = normalize_jsx_text(t.value.as_str());
                if text.is_empty() { None } else { Some(ViewNode::Text(text)) }
            }
            JSXChild::Element(el) => Some(self.lower_element(el)),
            JSXChild::Fragment(fr) => Some(ViewNode::Fragment(self.lower_children(&fr.children))),
            JSXChild::ExpressionContainer(c) => match &c.expression {
                JSXExpression::EmptyExpression(_) => None,
                _ if self.is_children_ref(&c.expression) => Some(ViewNode::Children),
                _ => {
                    // `{() => …}` thunk: lower its body as if written `{…}`. Holes
                    // are already wrapped in a reactive getter, so an explicit thunk
                    // would otherwise be rendered as a function value (SPEC §5.2).
                    if let Some(body) = thunk_body(&c.expression) {
                        self.lower_hole_expr(body)
                    } else if let Some(list) = self.try_lower_list(&c.expression) {
                        Some(list)
                    } else if has_jsx_jsx(&c.expression) {
                        // A hole that can yield DOM nodes (`{cond && <p/>}`).
                        Some(self.lower_dynamic_node(&c.expression, c.expression.span()))
                    } else {
                        Some(ViewNode::Dynamic { expr: self.intern_jsx(&c.expression) })
                    }
                }
            },
            JSXChild::Spread(s) => {
                // `{...items}`: render each item of the (array) expression as a
                // child; `bindChild` flattens arrays, so reuse the dynamic region.
                Some(self.lower_dynamic_node_expr(&s.expression, s.expression.span()))
            }
        }
    }

    fn lower_attrs(&mut self, el: &'a JSXElement<'a>, is_component: bool) -> Vec<Prop> {
        let mut props = Vec::new();
        for item in &el.opening_element.attributes {
            match item {
                JSXAttributeItem::Attribute(attr) => {
                    let name = match &attr.name {
                        JSXAttributeName::Identifier(id) => dom_attr_name(id.name.as_str()),
                        JSXAttributeName::NamespacedName(n) => {
                            format!("{}:{}", n.namespace.name, n.name.name)
                        }
                    };
                    // `ref={expr}`: keep the expression raw (no `.value` injection,
                    // SPEC §3.3) — codegen assigns the node to the ref signal
                    // (`expr.value = el`, SPEC §5.6). A function-valued (callback) ref
                    // is not supported and is rejected up front with an actionable
                    // diagnostic — see `function_ref_diagnostic`.
                    if name == "ref" {
                        if let Some(JSXAttributeValue::ExpressionContainer(c)) = &attr.value
                            && !matches!(c.expression, JSXExpression::EmptyExpression(_))
                        {
                            let id = self.intern_static(c.expression.span());
                            props.push(Prop { name, value: PropValue::Dynamic(id) });
                        }
                        continue;
                    }
                    // `key` is list-reconciliation metadata, not a DOM attribute
                    // (SPEC §5.4.4); handled by list lowering, ignored elsewhere.
                    if name == "key" {
                        continue;
                    }
                    let value = match &attr.value {
                        // Valueless attribute (`<input disabled />`): present, no value.
                        // On a component it crosses as the boolean `true`; on a DOM
                        // element it stays the empty-string presence attribute.
                        None if is_component => PropValue::Boolean,
                        None => PropValue::Static(String::new()),
                        Some(JSXAttributeValue::StringLiteral(s)) => {
                            // Attribute values decode character references too
                            // (`title="a &amp; b"`), like JSX text.
                            PropValue::Static(decode_entities(s.value.as_str()))
                        }
                        Some(JSXAttributeValue::ExpressionContainer(c)) => match &c.expression {
                            JSXExpression::EmptyExpression(_) => PropValue::Static(String::new()),
                            // An attribute expression that embeds JSX (`tabs={[{
                            // content: <X/> }]}`): template it like a dynamic-node
                            // hole so each JSX becomes a node-builder, rather than
                            // emitting raw JSX into the output.
                            _ if has_jsx_jsx(&c.expression) => {
                                self.jsx_value_prop(&c.expression, c.expression.span())
                            }
                            _ => {
                                let id = self.intern_jsx(&c.expression);
                                if name.starts_with("on") && returns_nothing(&c.expression) {
                                    self.exprs.quiet.push(id);
                                }
                                PropValue::Dynamic(id)
                            }
                        },
                        // Bare JSX-valued props (`foo=<El/>`): a single-branch node.
                        Some(JSXAttributeValue::Element(e)) => {
                            let node = self.lower_element(e);
                            self.single_jsx_value_prop(node)
                        }
                        Some(JSXAttributeValue::Fragment(f)) => {
                            let node = ViewNode::Fragment(self.lower_children(&f.children));
                            self.single_jsx_value_prop(node)
                        }
                    };
                    props.push(Prop { name, value });
                }
                JSXAttributeItem::SpreadAttribute(s) => {
                    // `{...obj}`: an empty prop name marks a spread; it is applied
                    // in source order so later props can override (SPEC §5.5).
                    let info = inject_expr(
                        self.source,
                        self.scoping,
                        &self.signals,
                        self.props_symbol,
                        &s.argument,
                        self.source_map,
                    );
                    let id = self.exprs.intern(info);
                    props.push(Prop { name: String::new(), value: PropValue::Dynamic(id) });
                }
            }
        }
        props
    }

    /// Lower an attribute expression that embeds JSX into a [`PropValue::DynamicNode`]:
    /// reuse the dynamic-node templater (each outermost JSX → a node-builder branch).
    fn jsx_value_prop(&mut self, expr: &'a JSXExpression<'a>, span: Span) -> PropValue {
        match self.lower_dynamic_node(expr, span) {
            ViewNode::DynamicNode { expr, branches } => PropValue::DynamicNode { expr, branches },
            _ => unreachable!("lower_dynamic_node always yields a DynamicNode"),
        }
    }

    /// A bare JSX-valued prop (`foo=<El/>`): one branch, template is just its slot.
    fn single_jsx_value_prop(&mut self, node: ViewNode) -> PropValue {
        let expr = self.exprs.intern(ExprInfo { code: branch_placeholder(0), deps: Vec::new() });
        PropValue::DynamicNode { expr, branches: vec![node] }
    }

    /// Intern a span verbatim (no reactivity), for JSX-valued props.
    fn intern_static(&mut self, span: Span) -> ExpressionId {
        let code = self.slice(span).to_string();
        self.exprs.intern(ExprInfo { code, deps: Vec::new() })
    }

    /// Lower `{ array.map(cb) }` into a `List` node (SPEC §5.4.4). Returns `None`
    /// for anything that isn't a recognized map-call so the caller falls back to
    /// a plain dynamic hole.
    fn try_lower_list(&mut self, expr: &'a JSXExpression<'a>) -> Option<ViewNode> {
        let JSXExpression::CallExpression(call) = expr else { return None };
        self.try_lower_list_call(call)
    }

    /// As [`try_lower_list`] but for a plain expression — a thunk body
    /// (`{() => arr.map(…)}`).
    fn try_lower_list_expr(&mut self, expr: &'a Expression<'a>) -> Option<ViewNode> {
        let Expression::CallExpression(call) = expr else { return None };
        self.try_lower_list_call(call)
    }

    fn try_lower_list_call(&mut self, call: &'a CallExpression<'a>) -> Option<ViewNode> {
        let Expression::StaticMemberExpression(member) = &call.callee else { return None };
        if member.property.name != "map" {
            return None;
        }
        let cb = map_callback(call.arguments.first()?)?;
        // Item parameter (required) + optional index parameter. A destructured item
        // (`({ id, done }) =>`, `([key, value]) =>`) binds a synthetic item parameter; each
        // name it destructures reads that item afresh (see `destructured` below).
        let item_pattern = &cb.params.items.first()?.pattern;
        let (item_param, item_symbol, destructured) = match item_pattern {
            BindingPattern::BindingIdentifier(bi) => (bi.name.as_str().to_string(), bi.symbol_id.get(), None),
            pattern => (DESTRUCTURED_ITEM.to_string(), None, Some(pattern)),
        };
        let (index_param, index_symbol) = match cb.params.items.get(1).map(|p| &p.pattern) {
            Some(BindingPattern::BindingIdentifier(bi)) => (Some(bi.name.as_str().to_string()), bi.symbol_id.get()),
            _ => (None, None),
        };

        let body_jsx = cb.jsx;

        // Source = the chain before `.map`, with outer signals `.value`-injected.
        // A source that embeds JSX in data position (`[{ icon: <b/> }].map(…)`) is
        // templated so each JSX becomes a node-builder — evaluated here, in the outer
        // scope, before the item parameter is reified as a per-item signal.
        let (source, source_branches) = if has_jsx_expr(&member.object) {
            self.lower_data_expr(&member.object, member.object.span())
        } else {
            let info = inject_expr(
                self.source,
                self.scoping,
                &self.signals,
                self.props_symbol,
                &member.object,
                self.source_map,
            );
            (self.exprs.intern(info), Vec::new())
        };

        // Key is evaluated against the *plain* item, so intern it before the item
        // parameter becomes a signal.
        let mut key = self.extract_key(body_jsx);
        let pattern_src = destructured.map(|pattern| self.slice(pattern.span()).to_string());
        if let (Some(pattern), Some(id)) = (&pattern_src, key) {
            // The key function receives the plain item under the synthetic name: apply
            // the callback's own pattern to it.
            let code = format!("(({pattern}) => ({}))({DESTRUCTURED_ITEM})", self.exprs.code(id).unwrap_or("undefined"));
            key = Some(self.exprs.intern(ExprInfo { code, deps: Vec::new() }));
        }

        // Scope the item parameter in as a signal while lowering the item view *and*
        // the callback's preamble locals — both run inside the item builder where the
        // item is a per-item signal (so references to it get `.value`).
        let restore = item_symbol.map(|s| (s, self.signals.insert(s, ITEM_PARAM_SIGNAL)));
        // A keyed item keeps its nodes when it moves, so its index is a signal as well.
        let live_index = index_symbol.filter(|&index| key.is_some() && self.index_can_change(&cb, index));
        let restore_index = live_index.map(|s| (s, self.signals.insert(s, ITEM_PARAM_SIGNAL)));
        // Each destructured name is a getter over the current item, registered like the
        // item parameter so its reads become `.value`: a keyed item whose object changes
        // under the same key (`done` toggled) updates them, as `item.done` would.
        let mut preamble: Vec<String> = Vec::new();
        let mut restore_destructured = Vec::new();
        if let (Some(pattern), Some(src)) = (destructured, &pattern_src) {
            for bi in pattern.get_binding_identifiers() {
                let name = bi.name.as_str();
                preamble.push(format!(
                    "const {name} = {{ get value() {{ const {src} = {DESTRUCTURED_ITEM}.value; return {name}; }} }};"
                ));
                if let Some(sym) = bi.symbol_id.get() {
                    restore_destructured.push((sym, self.signals.insert(sym, ITEM_PARAM_SIGNAL)));
                }
            }
        }
        preamble.extend(cb.preamble.iter().map(|stmt| {
            inject_stmt(self.source, self.scoping, &self.signals, self.props_symbol, stmt, self.source_map)
        }));
        let item = self.lower_root(body_jsx);
        for (s, prev) in restore.into_iter().chain(restore_index).chain(restore_destructured.into_iter().rev()) {
            match prev {
                Some(v) => self.signals.insert(s, v),
                None => self.signals.remove(&s),
            };
        }

        Some(ViewNode::List {
            source,
            source_branches,
            item_param,
            index_param,
            live_index: live_index.is_some(),
            item: Box::new(item?),
            key,
            preamble,
        })
    }

    /// Intern the `key={…}` expression from a list item's root element, if any.
    fn extract_key(&mut self, body_jsx: &Expression) -> Option<ExpressionId> {
        match &key_attribute(body_jsx)?.value {
            Some(JSXAttributeValue::ExpressionContainer(c)) => Some(self.intern_jsx(&c.expression)),
            Some(JSXAttributeValue::StringLiteral(s)) => Some(self.intern_static(s.span)),
            _ => None,
        }
    }

    /// Whether the item view of a keyed list can see its index change: it reads the index,
    /// and the key is not the index itself (`key={i}`), which ties an item to its place.
    fn index_can_change(&self, cb: &MapCallback<'a>, index: SymbolId) -> bool {
        let key = key_attribute(cb.jsx);
        if let Some(JSXAttributeValue::ExpressionContainer(c)) = key.and_then(|k| k.value.as_ref())
            && let JSXExpression::Identifier(id) = &c.expression
            && resolves_to(self.scoping, id, index)
        {
            return false;
        }
        let mut probe = IndexProbe { scoping: self.scoping, index, key: key.map(|k| k.span), found: false };
        for stmt in &cb.preamble {
            probe.visit_statement(stmt);
        }
        probe.visit_expression(cb.jsx);
        probe.found
    }

    fn element_name(&self, name: &JSXElementName) -> String {
        match name {
            JSXElementName::Identifier(id) => id.name.as_str().to_string(),
            JSXElementName::IdentifierReference(r) => r.name.as_str().to_string(),
            JSXElementName::NamespacedName(n) => {
                format!("{}:{}", n.namespace.name, n.name.name)
            }
            JSXElementName::MemberExpression(m) => self.slice(m.span).to_string(),
            JSXElementName::ThisExpression(_) => "this".to_string(),
        }
    }
}

/// A name is a component (vs a host element) when it is capitalized or a member
/// expression (`Foo`, `Foo.Bar`); host elements are lowercase (`div`).
/// Rename an HTML element's `transition` / `in` / `out` expression props to the
/// reserved names [`afw_ir::view::transition_kind`] recognizes. SVG filter
/// primitives (`<feBlend in="…">`) keep `in` as the attribute it is there; static
/// values are rejected up front by [`transition_prop_diagnostic`].
fn mark_transition_props(tag: &str, props: &mut [Prop]) {
    if is_svg_filter_primitive(tag) {
        return;
    }
    for prop in props.iter_mut() {
        if matches!(prop.name.as_str(), "transition" | "in" | "out")
            && matches!(prop.value, PropValue::Dynamic(_))
        {
            prop.name = format!("#{}", prop.name);
        }
    }
}

/// `feBlend`, `feComposite`, …: the SVG elements whose `in` / `in2` attributes name
/// filter inputs.
fn is_svg_filter_primitive(tag: &str) -> bool {
    tag.strip_prefix("fe").is_some_and(|rest| rest.starts_with(|c: char| c.is_ascii_uppercase()))
}

/// A **string-valued transition prop** on an HTML element (`transition="fade"`,
/// `<div in>`) has no meaning: a transition is a function such as `fade()`. Points
/// at the first one with the expression form. Components are left alone — a
/// component's `transition` / `in` / `out` are ordinary props it may define.
pub fn transition_prop_diagnostic(program: &Program) -> Option<(u32, String)> {
    struct Finder {
        found: Option<(u32, String)>,
    }
    impl<'a> Visit<'a> for Finder {
        fn visit_jsx_opening_element(&mut self, el: &JSXOpeningElement<'a>) {
            let tag = match &el.name {
                JSXElementName::Identifier(id) => Some(id.name.as_str()),
                _ => None,
            };
            if let Some(tag) = tag
                && !is_svg_filter_primitive(tag)
            {
                for item in &el.attributes {
                    if let JSXAttributeItem::Attribute(attr) = item
                        && let JSXAttributeName::Identifier(id) = &attr.name
                        && matches!(id.name.as_str(), "transition" | "in" | "out")
                        && !matches!(attr.value, Some(JSXAttributeValue::ExpressionContainer(_)))
                    {
                        self.found.get_or_insert((attr.span.start, id.name.to_string()));
                    }
                }
            }
            walk::walk_jsx_opening_element(self, el);
        }
    }
    let mut f = Finder { found: None };
    f.visit_program(program);
    f.found.map(|(offset, name)| {
        (offset, format!(
            "`{name}` on an HTML element expects a transition expression, not a string: \
             `import {{ fade }} from \"@opentf/afw/transition\"`, then `{name}={{fade()}}`. \
             See https://afw.opentechf.org/docs/core-concepts/transitions."
        ))
    })
}

/**
 * A lazy component declaration, rewritten: `const Chart = () => import("./Chart.jsx")`
 * (optionally `.then((m) => m.Name)`, optionally `export`ed) becomes
 * `const Chart = lazyComponent(() => import("./Chart.jsx"), "<tag>")`. The `import()`
 * stays as written, so the bundler still splits the chunk; the tag is derived from this
 * module and the binding, so the client and server builds agree on it. Only that exact
 * shape, with a capitalized name, is a lazy component; anything else is left alone.
 */
fn lazy_statement(stmt: &Statement, source: &str, module: &str) -> Option<String> {
    let (decl, exported) = match stmt {
        Statement::VariableDeclaration(vd) => (vd.as_ref(), false),
        Statement::ExportNamedDeclaration(e) => match &e.declaration {
            Some(Declaration::VariableDeclaration(vd)) => (vd.as_ref(), true),
            _ => return None,
        },
        _ => return None,
    };
    if decl.kind != VariableDeclarationKind::Const || decl.declarations.len() != 1 {
        return None;
    }
    let d = &decl.declarations[0];
    let BindingPattern::BindingIdentifier(bi) = &d.id else { return None };
    let name = bi.name.as_str();
    if !name.starts_with(|c: char| c.is_ascii_uppercase()) {
        return None;
    }
    let Some(Expression::ArrowFunctionExpression(arrow)) = &d.init else { return None };
    if !arrow.params.items.is_empty() || arrow.params.rest.is_some() || !arrow.expression || arrow.r#async {
        return None;
    }
    let Some(Statement::ExpressionStatement(body)) = arrow.body.statements.first() else { return None };
    if !is_literal_import(&body.expression) && !is_import_then(&body.expression) {
        return None;
    }
    let loader = &source[arrow.span.start as usize..arrow.span.end as usize];
    let tag = crate::codegen::tags::lazy_tag(name, module);
    Some(format!("{}const {name} = lazyComponent({loader}, \"{tag}\");", if exported { "export " } else { "" }))
}

/// `import("./literal")`, with no options argument.
fn is_literal_import(expr: &Expression) -> bool {
    matches!(expr, Expression::ImportExpression(ie)
        if matches!(ie.source, Expression::StringLiteral(_)) && ie.options.is_none())
}

/// `import("./literal").then(<one callback>)`, picking a named export.
fn is_import_then(expr: &Expression) -> bool {
    let Expression::CallExpression(call) = expr else { return false };
    let Expression::StaticMemberExpression(member) = &call.callee else { return false };
    member.property.name == "then" && call.arguments.len() == 1 && is_literal_import(&member.object)
}

fn is_component_name(name: &str) -> bool {
    name.contains('.') || name.chars().next().is_some_and(|c| c.is_uppercase())
}

/// Wrap runs of bare `<tr>` children of a `<table>` in the `<tbody>` the HTML parser
/// would insert (HTML §13.2.6.4.9, "in table": a `tr` start tag inserts an implied
/// `tbody` first).
///
/// This is a *shared lowering* normalization rather than a per-backend one because the
/// backends otherwise disagree about a table nobody wrote a section for. SSG serializes
/// `<table><tr>`, the browser parses it back as `<table><tbody><tr>` — one extra element
/// the positional claim walk was not generated against, so hydration threw a mismatch and
/// rebuilt the route — while a pure CSR build (`createElement` + `appendChild`) produces
/// no `tbody` at all, leaving `table > tr` selectors matching on one path and not the
/// other. Inserting the section here makes all three the same tree.
///
/// Only the shape the parser is unambiguous about is normalized: a *static* `<tr>`
/// element directly under the table. A dynamic region there (a `{rows.map(…)}` whose
/// items are rows) is left alone and refused by `static_tree::reparse_hazard`, which
/// tells the author to write the `<tbody>` — wrapping it here would be a guess about
/// what the region renders.
fn imply_tbody(children: Vec<ViewNode>) -> Vec<ViewNode> {
    if !children.iter().any(|c| matches!(c, ViewNode::Element { tag, .. } if tag == "tr")) {
        return children;
    }
    let mut out: Vec<ViewNode> = Vec::with_capacity(children.len());
    // Whether the last node pushed is a section *this* function opened. Consecutive rows
    // share it, the way the parser groups them; anything else closes it — including an
    // authored `<tbody>`, which a following bare row does not join (the parser implies a
    // fresh section for it).
    let mut implied_open = false;
    for child in children {
        if !matches!(&child, ViewNode::Element { tag, .. } if tag == "tr") {
            implied_open = false;
            out.push(child);
            continue;
        }
        match out.last_mut() {
            Some(ViewNode::Element { children: rows, .. }) if implied_open => rows.push(child),
            _ => {
                out.push(ViewNode::Element {
                    tag: "tbody".into(),
                    props: Vec::new(),
                    children: vec![child],
                });
                implied_open = true;
            }
        }
    }
    out
}

/// Normalize JSX text per the JSX whitespace rules (matching Babel's
/// `cleanJSXElementLiteralChild`): whitespace touching a newline is trimmed,
/// newlines collapse to a single space, blank lines are dropped, and tabs
/// become spaces — but significant whitespace on a single line (e.g. the space
/// in `Hello {name}`) is preserved. Whitespace-only text between tags yields "".
fn normalize_jsx_text(raw: &str) -> String {
    let normalized = raw.replace("\r\n", "\n").replace('\r', "\n");
    let lines: Vec<&str> = normalized.split('\n').collect();

    let last_non_empty = lines
        .iter()
        .rposition(|line| line.bytes().any(|b| b != b' ' && b != b'\t'))
        .unwrap_or(0);

    let mut out = String::new();
    let count = lines.len();
    for (i, line) in lines.iter().enumerate() {
        let mut piece = line.replace('\t', " ");
        if i != 0 {
            piece = piece.trim_start_matches(' ').to_string();
        }
        if i != count - 1 {
            piece = piece.trim_end_matches(' ').to_string();
        }
        if piece.is_empty() {
            continue;
        }
        out.push_str(&piece);
        if i != last_non_empty {
            out.push(' ');
        }
    }
    decode_entities(&out)
}

/// Decode HTML character references in JSX text (`&amp;` → `&`, `&#38;`,
/// `&#x26;`). Covers the common named entities plus numeric (decimal/hex)
/// references, which between them handle any character; unknown names are left
/// verbatim.
fn decode_entities(input: &str) -> String {
    if !input.contains('&') {
        return input.to_string();
    }
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] != b'&' {
            // Push the whole UTF-8 char starting at i.
            let ch = input[i..].chars().next().unwrap();
            out.push(ch);
            i += ch.len_utf8();
            continue;
        }
        // Find the terminating ';' within a small window.
        match input[i + 1..].find(';').filter(|&end| end > 0 && end <= 32) {
            Some(end) => {
                let entity = &input[i + 1..i + 1 + end];
                if let Some(ch) = resolve_entity(entity) {
                    out.push(ch);
                    i += end + 2; // '&' + entity + ';'
                    continue;
                }
                out.push('&');
                i += 1;
            }
            None => {
                out.push('&');
                i += 1;
            }
        }
    }
    out
}

/// Resolve a single entity body (the text between `&` and `;`) to its character.
fn resolve_entity(entity: &str) -> Option<char> {
    if let Some(num) = entity.strip_prefix('#') {
        let code = if let Some(hex) = num.strip_prefix(['x', 'X']) {
            u32::from_str_radix(hex, 16).ok()?
        } else {
            num.parse::<u32>().ok()?
        };
        return char::from_u32(code);
    }
    Some(match entity {
        "amp" => '&',
        "lt" => '<',
        "gt" => '>',
        "quot" => '"',
        "apos" => '\'',
        "nbsp" => '\u{00A0}',
        "copy" => '©',
        "reg" => '®',
        "trade" => '™',
        "hellip" => '…',
        "mdash" => '—',
        "ndash" => '–',
        "lsquo" => '\u{2018}',
        "rsquo" => '\u{2019}',
        "ldquo" => '\u{201C}',
        "rdquo" => '\u{201D}',
        "deg" => '°',
        "times" => '×',
        "divide" => '÷',
        "middot" => '·',
        "bull" => '•',
        "dagger" => '†',
        "euro" => '€',
        "pound" => '£',
        "cent" => '¢',
        "sect" => '§',
        "para" => '¶',
        "laquo" => '«',
        "raquo" => '»',
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::parse::ParseSession;

    fn lower(source: &str) -> Lowered {
        let session = ParseSession::new();
        let parsed = session.parse(Path::new("App.tsx"), source);
        assert!(parsed.is_clean(), "parse errors: {:?}", parsed.errors);
        lower_component("/app/App.tsx", &parsed.program, source, false).expect("a component")
    }

    #[test]
    fn lowers_static_nested_elements() {
        let lowered = lower("export function App() { return <div class=\"x\"><span>hi</span></div>; }");
        assert_eq!(lowered.ir.id.export, "App");
        let ViewNode::Element { tag, props, children } = &lowered.ir.view else {
            panic!("expected element, got {:?}", lowered.ir.view);
        };
        assert_eq!(tag, "div");
        assert_eq!(props, &[Prop { name: "class".into(), value: PropValue::Static("x".into()) }]);
        assert_eq!(children.len(), 1);
        let ViewNode::Element { tag, children, .. } = &children[0] else {
            panic!("expected span element");
        };
        assert_eq!(tag, "span");
        assert_eq!(children, &[ViewNode::Text("hi".into())]);
        assert!(lowered.errors.is_empty());
    }

    #[test]
    fn interns_dynamic_text_hole() {
        let lowered = lower("export function App() { return <p>{name}</p>; }");
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::Dynamic { expr } = &children[0] else {
            panic!("expected dynamic hole, got {:?}", children[0]);
        };
        // `name` is not a signal here, so no `.value` is injected.
        assert_eq!(lowered.exprs.code(*expr), Some("name"));
        assert_eq!(lowered.exprs.deps(*expr), Some(&[][..]));
    }

    #[test]
    fn classifies_state_and_injects_value() {
        let lowered = lower(
            "export function Counter() { let count = $state(0); return <p>{count}</p>; }",
        );
        // Signal classified.
        assert_eq!(lowered.signals_len(), 1);
        assert_eq!(lowered.decls[0].name, "count");
        assert_eq!(lowered.decls[0].kind, SignalKind::State);
        assert_eq!(lowered.decls[0].init, "0");
        // The hole references the signal, so `.value` is injected and a dep recorded.
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::Dynamic { expr } = &children[0] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("count.value"));
        assert_eq!(lowered.exprs.deps(*expr), Some(&[SignalId(0)][..]));
    }

    #[test]
    fn injects_value_in_event_handler() {
        let lowered = lower(
            "export function Counter() { let count = $state(0); return <button onclick={() => count++}>{count}</button>; }",
        );
        let ViewNode::Element { props, .. } = &lowered.ir.view else { panic!() };
        let PropValue::Dynamic(expr) = props[0].value else { panic!("expected dynamic onclick") };
        assert_eq!(lowered.exprs.code(expr), Some("() => count.value++"));
    }

    #[test]
    fn derived_wraps_and_injects() {
        let lowered = lower(
            "export function C() { let n = $state(2); let d = $derived(n * 2); return <p>{d}</p>; }",
        );
        let derived = lowered.decls.iter().find(|d| d.name == "d").unwrap();
        assert_eq!(derived.kind, SignalKind::Derived);
        assert_eq!(derived.init, "n.value * 2");
        assert!(!derived.init_is_fn);
    }

    #[test]
    fn classifies_destructured_props() {
        let lowered = lower(
            "export function Greet({ name, title: t = \"Mr\" }) { return <div>{name}{t}</div>; }",
        );
        assert_eq!(lowered.props.len(), 2);
        assert_eq!(lowered.props[0], PropDecl { local: "name".into(), attr: "name".into(), default: None });
        assert_eq!(
            lowered.props[1],
            PropDecl { local: "t".into(), attr: "title".into(), default: Some("\"Mr\"".into()) }
        );
        // Both prop refs are reactive (signals), so `.value` is injected.
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::Dynamic { expr } = &children[0] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("name.value"));
        let ViewNode::Dynamic { expr } = &children[1] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("t.value"));
    }

    #[test]
    fn lowers_children_slot() {
        let lowered =
            lower("export function Wrap({ children }) { return <div>{children}</div>; }");
        // `children` is the slot, not a normal prop/observed attribute.
        assert!(lowered.props.is_empty());
        assert_eq!(lowered.children_local.as_deref(), Some("children"));
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        assert_eq!(children[0], ViewNode::Children);
    }

    #[test]
    fn discovers_props_object_keys_and_injects_first_access() {
        let lowered = lower(
            "export function Card(props) { return <div>{props.title}{props.user.name}</div>; }",
        );
        // Keys discovered from `props.key` access become observed props (in
        // first-seen order); deep access reports only the first-level key.
        assert_eq!(lowered.props_object.as_deref(), Some("props"));
        assert_eq!(
            lowered.props.iter().map(|p| p.attr.as_str()).collect::<Vec<_>>(),
            ["title", "user"]
        );
        // First-Access Rule: `.value` after the first property only.
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::Dynamic { expr } = &children[0] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("props.title.value"));
        let ViewNode::Dynamic { expr } = &children[1] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("props.user.value.name"));
    }

    #[test]
    fn props_object_children_is_the_slot() {
        let lowered =
            lower("export function Wrap(props) { return <div>{props.children}</div>; }");
        // `props.children` is the slot, not an observed key.
        assert!(lowered.props.is_empty());
        assert_eq!(lowered.children_local.as_deref(), Some("__children"));
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        assert_eq!(children[0], ViewNode::Children);
    }

    #[test]
    fn lowers_rest_prop() {
        let lowered = lower("export function C({ a, ...rest }) { return <p>{a}</p>; }");
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        // `a` stays a reactive named prop; `rest` holds the other attributes.
        assert_eq!(lowered.props.iter().map(|p| p.attr.as_str()).collect::<Vec<_>>(), ["a"]);
        let rest = lowered.rest.expect("rest prop");
        assert_eq!(rest.name, "rest");
        assert_eq!(rest.exclude, ["a"]);
    }

    #[test]
    fn lowers_nested_prop_as_snapshot() {
        let lowered = lower(
            "export function C({ user: { name } }) { return <p>{name}</p>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        // The outer key is observed; the inner binding is a one-time snapshot
        // (non-reactive, so no `.value` injection on `name`).
        assert_eq!(lowered.props.iter().map(|p| p.attr.as_str()).collect::<Vec<_>>(), ["user"]);
        let snap = &lowered.prop_snapshots[0];
        assert_eq!(snap.pattern, "{ name }");
        assert_eq!(snap.source, "user");
        assert_eq!(snap.empty, "{}");
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::Dynamic { expr } = &children[0] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("name"));
    }

    #[test]
    fn lowers_keyed_list() {
        let lowered = lower(
            "export function L() { let items = $state([]); return <ul>{items.map(i => <li key={i.id}>{i.name}</li>)}</ul>; }",
        );
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::List { source, item_param, index_param, item, key, .. } = &children[0] else {
            panic!("expected list, got {:?}", children[0]);
        };
        assert_eq!(item_param, "i");
        assert_eq!(index_param, &None);
        // Source: outer signal `.value`-injected.
        assert_eq!(lowered.exprs.code(*source), Some("items.value"));
        // Key: evaluated against the plain item — no `.value`.
        assert_eq!(lowered.exprs.code(key.expect("key present")), Some("i.id"));
        // Item view: the callback param is a signal, so `.value` is injected.
        let ViewNode::Element { tag, children: li, .. } = &**item else { panic!() };
        assert_eq!(tag, "li");
        let ViewNode::Dynamic { expr } = &li[0] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("i.value.name"));
    }

    #[test]
    fn lowers_data_position_jsx_in_list_source() {
        // JSX embedded in the list's data expression (`[{ icon: <b/> }].map(…)`) is
        // templated: the source carries an indexed placeholder and the JSX becomes a
        // `source_branches` node — so it lowers to a real node, not raw JSX.
        let lowered = lower(
            "export function L() { return <ul>{[{icon: <b>ICON</b>}].map(t => <li>{t.icon}</li>)}</ul>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::List { source, source_branches, .. } = &children[0] else {
            panic!("expected list, got {:?}", children[0]);
        };
        assert_eq!(lowered.exprs.code(*source), Some("[{icon: \u{0}0\u{0}}]"));
        assert_eq!(source_branches.len(), 1);
        assert!(matches!(&source_branches[0], ViewNode::Element { tag, .. } if tag == "b"));
    }

    #[test]
    fn lowers_map_inside_conditional_as_a_list_branch() {
        // `cond ? arr.map(...) : <empty/>` — the map must lower to a List branch so
        // the item builder keeps its parameter in scope (regression: it used to hoist
        // the inner JSX out of the callback, dropping `i` → "i is not defined").
        let lowered = lower(
            "export function L() { let items = $state([]); return <ul>{items.length ? items.map(i => <li>{i.name}</li>) : <p>empty</p>}</ul>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::DynamicNode { branches, .. } = &children[0] else {
            panic!("expected dynamic node, got {:?}", children[0]);
        };
        // First branch is the `.map`, lowered as a keyed list (not a hoisted element).
        let ViewNode::List { item_param, item, .. } = &branches[0] else {
            panic!("expected list branch, got {:?}", branches[0]);
        };
        assert_eq!(item_param, "i");
        let ViewNode::Element { tag, children: li, .. } = &**item else { panic!() };
        assert_eq!(tag, "li");
        let ViewNode::Dynamic { expr } = &li[0] else { panic!() };
        assert_eq!(lowered.exprs.code(*expr), Some("i.value.name"));
        // Second branch is the plain `<p>` fallback.
        assert!(matches!(&branches[1], ViewNode::Element { .. }));
    }

    #[test]
    fn lowers_conditional_element_hole_as_dynamic_node() {
        let lowered = lower(
            "export function C() { let on = $state(true); return <div>{on ? <a/> : <b/>}</div>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let ViewNode::DynamicNode { expr, branches } = &children[0] else {
            panic!("expected dynamic node, got {:?}", children[0]);
        };
        // Template: `.value` injected on the signal, JSX replaced by slot markers.
        assert_eq!(lowered.exprs.code(*expr), Some("on.value ? \u{0}0\u{0} : \u{0}1\u{0}"));
        // Two branches lowered as ordinary elements.
        assert_eq!(branches.len(), 2);
        assert!(matches!(&branches[0], ViewNode::Element { tag, .. } if tag == "a"));
        assert!(matches!(&branches[1], ViewNode::Element { tag, .. } if tag == "b"));
    }

    #[test]
    fn lowers_logical_hole_and_root_conditional() {
        // `&&` hole keeps text-valued holes as plain Dynamic but element ones as nodes.
        let l1 = lower("export function C() { let on = $state(true); return <div>{on && <p>x</p>}</div>; }");
        let ViewNode::Element { children, .. } = &l1.ir.view else { panic!() };
        assert!(matches!(&children[0], ViewNode::DynamicNode { .. }));

        // A conditional *root* return is detected as a component and wrapped.
        let l2 = lower("export function C() { let ok = $state(true); return ok ? <a/> : <b/>; }");
        assert!(l2.errors.is_empty(), "errors: {:?}", l2.errors);
        let ViewNode::Fragment(children) = &l2.ir.view else {
            panic!("expected fragment root, got {:?}", l2.ir.view);
        };
        assert!(matches!(&children[0], ViewNode::DynamicNode { .. }));
    }

    #[test]
    fn plain_expression_hole_stays_text() {
        // No embedded JSX → still a text hole, not a dynamic node.
        let lowered = lower("export function C() { let n = $state(0); return <p>{n ? 1 : 2}</p>; }");
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        assert!(matches!(&children[0], ViewNode::Dynamic { .. }));
    }

    #[test]
    fn thunk_hole_lowers_like_a_bare_hole() {
        // `{() => …}` is a thunk: holes are already wrapped in a reactive getter, so
        // it must lower identically to `{…}` (not render the function value). The
        // arrow is stripped and its body drives the hole.

        // JSX-bearing thunk → DynamicNode, arrow stripped from the template.
        let l1 = lower(
            "export function C() { let on = $state(true); return <div>{() => on ? <a/> : <b/>}</div>; }",
        );
        assert!(l1.errors.is_empty(), "errors: {:?}", l1.errors);
        let ViewNode::Element { children, .. } = &l1.ir.view else { panic!() };
        let ViewNode::DynamicNode { expr, branches } = &children[0] else {
            panic!("expected DynamicNode, got {:?}", children[0]);
        };
        let code = l1.exprs.code(*expr).unwrap();
        assert!(!code.contains("=>"), "thunk arrow must be stripped: {code}");
        assert!(code.contains("on.value ?"), "body must drive the hole: {code}");
        assert_eq!(branches.len(), 2);

        // Plain-valued thunk → a text Dynamic hole (no function value).
        let l2 = lower("export function C() { let n = $state(0); return <p>{() => n + 1}</p>; }");
        let ViewNode::Element { children, .. } = &l2.ir.view else { panic!() };
        let ViewNode::Dynamic { expr } = &children[0] else { panic!("expected Dynamic") };
        assert_eq!(l2.exprs.code(*expr), Some("n.value + 1"));

        // List thunk → a List node.
        let l3 = lower(
            "export function C() { let xs = $state([]); return <ul>{() => xs.map(x => <li>{x}</li>)}</ul>; }",
        );
        let ViewNode::Element { children, .. } = &l3.ir.view else { panic!() };
        assert!(matches!(&children[0], ViewNode::List { .. }), "got {:?}", children[0]);
    }

    #[test]
    fn lowers_spread_prop_and_child() {
        let lowered = lower(
            "export function C() { let o = $state({}); let xs = $state([]); return <div {...o} id=\"k\">{...xs}</div>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        let ViewNode::Element { props, children, .. } = &lowered.ir.view else { panic!() };
        // Spread prop: empty-name sentinel, injected expr, before the static `id`.
        assert_eq!(props[0].name, "");
        let PropValue::Dynamic(expr) = props[0].value else { panic!() };
        assert_eq!(lowered.exprs.code(expr), Some("o.value"));
        assert_eq!(props[1], Prop { name: "id".into(), value: PropValue::Static("k".into()) });
        // Spread child: a dynamic node region over the (array) expression.
        assert!(matches!(&children[0], ViewNode::DynamicNode { .. }));
    }

    #[test]
    fn lowers_expose() {
        let lowered = lower(
            "export function C() { let n = $state(0); $expose({ inc: () => n++ }); return <p>{n}</p>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        assert_eq!(lowered.exposes[0].code, "{ inc: () => n.value++ }");
        assert!(lowered.exposes[0].nodes.is_empty());
    }

    #[test]
    fn lowers_ref_attribute_raw() {
        let lowered = lower(
            "export function C() { let box = $ref(); return <div ref={box}>hi</div>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        let ViewNode::Element { props, .. } = &lowered.ir.view else { panic!() };
        let ref_prop = props.iter().find(|p| p.name == "ref").expect("ref prop");
        let PropValue::Dynamic(expr) = ref_prop.value else { panic!() };
        // Ref keeps the expression raw — no `.value` injection (SPEC §3.3).
        assert_eq!(lowered.exprs.code(expr), Some("box"));
    }

    #[test]
    fn lowers_effect_with_injection() {
        let lowered = lower(
            "export function C() { let n = $state(0); $effect(() => console.log(n)); return <p>{n}</p>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        // The effect callback gets `.value` injected on signal references.
        assert_eq!(lowered.effects.len(), 1);
        assert_eq!(lowered.effects[0].code, "() => console.log(n.value)");
        assert!(lowered.effects[0].nodes.is_empty());
    }

    #[test]
    fn lowers_lifecycle_hooks_with_injection() {
        let lowered = lower(
            "export function C() { let n = $state(0); onMount(() => console.log(n)); onCleanup(() => n++); return <p>{n}</p>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        assert_eq!(lowered.on_mounts[0].code, "() => console.log(n.value)");
        assert_eq!(lowered.on_cleanups[0].code, "() => n.value++");
    }

    #[test]
    fn lowers_dom_hooks_with_injection() {
        let lowered = lower(
            "export function C() { let n = $state(0); let q = $state(\"(min-width: 768px)\"); onResize((entry) => console.log(n, entry)); onVisibilityChange((visible) => n = visible ? 1 : 0); onMediaQuery(q, (matches) => console.log(n, matches)); return <p>{n}</p>; }",
        );
        assert!(lowered.errors.is_empty(), "errors: {:?}", lowered.errors);
        assert_eq!(lowered.on_resizes[0].code, "(entry) => console.log(n.value, entry)");
        assert_eq!(lowered.on_visibility_changes[0].code, "(visible) => n.value = visible ? 1 : 0");
        // Both members of the pair are injected: the query may read signals too.
        assert_eq!(lowered.on_media_queries[0].0, "q.value");
        assert_eq!(lowered.on_media_queries[0].1.code, "(matches) => console.log(n.value, matches)");
        // The hook statements are collected, not preserved in the raw body.
        for item in &lowered.body {
            if let BodyItem::Raw(stmt) = item {
                assert!(
                    !stmt.contains("onResize")
                        && !stmt.contains("onVisibilityChange")
                        && !stmt.contains("onMediaQuery"),
                    "hook statement leaked into body: {stmt}"
                );
            }
        }
    }

    #[test]
    fn on_media_query_requires_two_arguments() {
        let lowered =
            lower("export function C() { onMediaQuery(() => {}); return <p>hi</p>; }");
        assert!(lowered.on_media_queries.is_empty());
        assert!(
            lowered.errors.iter().any(|e| e.contains("onMediaQuery(query, callback)")),
            "expected arity error, got: {:?}",
            lowered.errors
        );
    }

    #[test]
    fn distinguishes_component_and_dynamic_prop() {
        let lowered = lower("export function App() { return <Foo bar={1 + 2} />; }");
        let ViewNode::Component { name, props, .. } = &lowered.ir.view else {
            panic!("expected component, got {:?}", lowered.ir.view);
        };
        assert_eq!(name, "Foo");
        let PropValue::Dynamic(expr) = props[0].value else { panic!("expected dynamic prop") };
        assert_eq!(lowered.exprs.code(expr), Some("1 + 2"));
    }

    #[test]
    fn lowers_default_export_and_fragment() {
        let lowered = lower("export default function() { return <><a/>{x}</>; }");
        assert_eq!(lowered.ir.id.export, "default");
        let ViewNode::Fragment(children) = &lowered.ir.view else {
            panic!("expected fragment, got {:?}", lowered.ir.view);
        };
        assert_eq!(children.len(), 2);
        assert!(matches!(children[0], ViewNode::Element { .. }));
        assert!(matches!(children[1], ViewNode::Dynamic { .. }));
    }

    #[test]
    fn skips_whitespace_only_text() {
        let lowered = lower("export function App() { return <ul>\n  <li>a</li>\n</ul>; }");
        let ViewNode::Element { tag, children, .. } = &lowered.ir.view else { panic!() };
        assert_eq!(tag, "ul");
        assert_eq!(children.len(), 1, "whitespace between tags should be dropped");
    }

    #[test]
    fn bare_table_rows_get_the_implied_tbody() {
        let lowered = lower("export function App() { return <table><tr><td>a</td></tr><tr><td>b</td></tr></table>; }");
        let ViewNode::Element { tag, children, .. } = &lowered.ir.view else { panic!() };
        assert_eq!(tag, "table");
        // Both rows land in *one* implied section, the way the parser groups them.
        assert_eq!(children.len(), 1);
        let ViewNode::Element { tag, children: rows, .. } = &children[0] else { panic!() };
        assert_eq!(tag, "tbody");
        assert_eq!(rows.len(), 2);
    }

    #[test]
    fn authored_table_sections_are_left_alone() {
        let lowered = lower(
            "export function App() { return <table><thead><tr><th>h</th></tr></thead>\
             <tbody><tr><td>a</td></tr></tbody></table>; }",
        );
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        let tags: Vec<&str> = children
            .iter()
            .map(|c| match c {
                ViewNode::Element { tag, .. } => tag.as_str(),
                _ => "?",
            })
            .collect();
        assert_eq!(tags, ["thead", "tbody"]);
    }

    #[test]
    fn a_row_after_an_authored_section_opens_its_own() {
        // The parser closes the `<tbody>` and implies a fresh one for the stray row.
        let lowered =
            lower("export function App() { return <table><tbody><tr><td>a</td></tr></tbody><tr><td>b</td></tr></table>; }");
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        assert_eq!(children.len(), 2, "the stray row must not join the authored section");
    }

    #[test]
    fn preserves_significant_space_before_hole() {
        let lowered = lower("export function App() { return <div>Hello {name}</div>; }");
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        assert_eq!(children.len(), 2);
        assert_eq!(children[0], ViewNode::Text("Hello ".into()), "trailing space must survive");
        assert!(matches!(children[1], ViewNode::Dynamic { .. }));
    }

    #[test]
    fn preserves_text_between_holes() {
        let lowered = lower("export function App() { return <p>{a} and {b}</p>; }");
        let ViewNode::Element { children, .. } = &lowered.ir.view else { panic!() };
        assert_eq!(children.len(), 3);
        assert_eq!(children[1], ViewNode::Text(" and ".into()));
    }

    #[test]
    fn jsx_whitespace_rules() {
        // Single line: internal whitespace preserved, edges untouched.
        assert_eq!(normalize_jsx_text("Hello "), "Hello ");
        assert_eq!(normalize_jsx_text("a  b"), "a  b");
        // Newline-adjacent whitespace trimmed; newline → single space.
        assert_eq!(normalize_jsx_text("line one\nline two"), "line one line two");
        assert_eq!(normalize_jsx_text("\n  hello\n  world\n"), "hello world");
        // Whitespace-only between tags → empty.
        assert_eq!(normalize_jsx_text("\n  "), "");
        // Tabs become spaces.
        assert_eq!(normalize_jsx_text("a\tb"), "a b");
    }

    #[test]
    fn decodes_html_entities_in_jsx_text() {
        assert_eq!(normalize_jsx_text("Drag &amp; Drop"), "Drag & Drop");
        assert_eq!(normalize_jsx_text("a &lt; b &gt; c"), "a < b > c");
        // Numeric references, decimal and hex.
        assert_eq!(normalize_jsx_text("&#38; &#x26;"), "& &");
        // Named non-ASCII.
        assert_eq!(normalize_jsx_text("\u{00A9} 2026"), normalize_jsx_text("&copy; 2026"));
        // Unknown / malformed references are left verbatim.
        assert_eq!(normalize_jsx_text("AT&T"), "AT&T");
        assert_eq!(normalize_jsx_text("&bogus;"), "&bogus;");
    }

    #[test]
    fn decodes_entities_in_attribute_strings() {
        let lowered = lower("export function App() { return <a title=\"a &amp; b\">x</a>; }");
        let ViewNode::Element { props, .. } = &lowered.ir.view else {
            panic!("expected element, got {:?}", lowered.ir.view);
        };
        assert_eq!(
            props,
            &[Prop { name: "title".into(), value: PropValue::Static("a & b".into()) }]
        );
    }

    impl Lowered {
        fn signals_len(&self) -> usize {
            self.ir.signals.len()
        }
    }
}
