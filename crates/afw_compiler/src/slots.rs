//! `children` as a value in a page or layout — `{show && children}`, `const body = children`.
//!
//! A route view's `children` is a DOM node in a browser build, a claim function while
//! hydrating and an HTML string on the server, so a bare reference cannot be emitted as
//! written. `<>{children}</>` can: it lowers to the slot, which each backend knows how to
//! render. This pass rewrites the one into the other, in the AST and with the original
//! spans, before lowering. A reference that is only tested (`children ? a : b`) stays.
//!
//! A component's `children` is an array of nodes it may work with (`children.length`), so
//! only what it renders is rewritten. Left bare there, the server would write no slot
//! marker, and the caller's bindings inside the content would never be adopted.

use std::collections::HashSet;

use oxc::allocator::TakeIn;
use oxc::ast::AstBuilder;
use oxc::ast::ast::*;
use oxc::ast_visit::{Visit, VisitMut, walk, walk_mut};
use oxc::semantic::{ScopeFlags, Scoping, SymbolId};
use oxc::span::{GetSpan, Span};
use oxc::syntax::operator::LogicalOperator;

use crate::parse::ParseSession;

/// Rewrite the `children` references that a module's components render, and those the page
/// (the default export, when `is_page`) passes on.
pub fn wrap_children<'a>(session: &'a ParseSession, program: &mut Program<'a>, is_page: bool) {
    let (page, rendered) = {
        let resolved = crate::semantic::resolve(program);
        children_refs(program, resolved.semantic.scoping(), is_page)
    };
    if !page.is_empty() || !rendered.is_empty() {
        let ast = AstBuilder::new(session.allocator());
        Wrapper { ast, refs: page, rendered, in_view: false, depth: 0 }.visit_program(program);
    }
}

/// The spans of every reference to the page's `children`, and to a component's.
fn children_refs(program: &Program, scoping: &Scoping, is_page: bool) -> (HashSet<Span>, HashSet<Span>) {
    let (mut page, mut rendered) = (HashSet::new(), HashSet::new());
    let (functions, default) = functions(program);
    for (name, is_default, (params, body)) in functions {
        let is_default = is_default || (name.is_some() && name == default);
        if !is_default && !name.is_some_and(|n| n.starts_with(|c: char| c.is_uppercase())) {
            continue;
        }
        let is_page = is_page && is_default;
        let mut refs = Refs { scoping, symbols: Vec::new(), param: None, found: HashSet::new() };
        match params.items.first().map(|p| &p.pattern) {
            Some(BindingPattern::ObjectPattern(obj)) => refs.symbols.extend(children_binding(obj)),
            Some(BindingPattern::BindingIdentifier(id)) => {
                refs.param = id.symbol_id.get();
                if is_page {
                    refs.symbols.extend(body_children(body, id.name.as_str()));
                }
            }
            _ => {}
        }
        refs.visit_function_body(body);
        if is_page { &mut page } else { &mut rendered }.extend(refs.found);
    }
    (page, rendered)
}

/// The binding `{ children }` or `{ children: x }` declares.
pub(crate) fn children_binding(obj: &ObjectPattern) -> Option<SymbolId> {
    obj.properties.iter().find(|p| p.key.static_name().is_some_and(|k| k == "children")).and_then(|p| {
        match &p.value {
            BindingPattern::BindingIdentifier(id) => id.symbol_id.get(),
            _ => None,
        }
    })
}

/// The binding of a `const { children } = props;` in the page's body.
pub(crate) fn body_children(body: &FunctionBody, param: &str) -> Option<SymbolId> {
    body.statements.iter().find_map(|stmt| {
        let Statement::VariableDeclaration(vd) = stmt else { return None };
        vd.declarations.iter().find_map(|d| match (&d.id, &d.init) {
            (BindingPattern::ObjectPattern(obj), Some(Expression::Identifier(id))) if id.name == param => {
                children_binding(obj)
            }
            _ => None,
        })
    })
}

type Parts<'b, 'a> = (&'b FormalParameters<'a>, &'b FunctionBody<'a>);

/// Every top-level function, by the name it is declared with (`None` for an anonymous
/// default export), and the name of the default export.
fn functions<'b, 'a>(program: &'b Program<'a>) -> (Vec<(Option<&'b str>, bool, Parts<'b, 'a>)>, Option<&'b str>) {
    let mut out = Vec::new();
    let mut default = None;
    let mut func = |f: &'b Function<'a>, is_default: bool| {
        if let Some(body) = f.body.as_deref() {
            out.push((f.id.as_ref().map(|id| id.name.as_str()), is_default, (&*f.params, body)));
        }
    };
    let mut vars = Vec::new();
    for stmt in &program.body {
        match stmt {
            Statement::FunctionDeclaration(f) => func(f, false),
            Statement::VariableDeclaration(vd) => vars.push(&**vd),
            Statement::ExportNamedDeclaration(e) => match &e.declaration {
                Some(Declaration::FunctionDeclaration(f)) => func(f, false),
                Some(Declaration::VariableDeclaration(vd)) => vars.push(&**vd),
                _ => {}
            },
            Statement::ExportDefaultDeclaration(e) => match &e.declaration {
                ExportDefaultDeclarationKind::FunctionDeclaration(f) => func(f, true),
                ExportDefaultDeclarationKind::Identifier(id) => default = Some(id.name.as_str()),
                _ => {}
            },
            _ => {}
        }
    }
    for stmt in &program.body {
        if let Statement::ExportDefaultDeclaration(e) = stmt
            && let ExportDefaultDeclarationKind::ArrowFunctionExpression(a) = &e.declaration
        {
            out.push((None, true, (&a.params, &a.body)));
        }
    }
    for d in vars.iter().flat_map(|vd| &vd.declarations) {
        let BindingPattern::BindingIdentifier(id) = &d.id else { continue };
        let parts: Parts = match &d.init {
            Some(Expression::ArrowFunctionExpression(a)) => (&a.params, &a.body),
            Some(Expression::FunctionExpression(f)) => match f.body.as_deref() {
                Some(body) => (&f.params, body),
                None => continue,
            },
            _ => continue,
        };
        out.push((Some(id.name.as_str()), false, parts));
    }
    (out, default)
}

struct Refs<'s> {
    scoping: &'s Scoping,
    symbols: Vec<SymbolId>,
    /// The props parameter (`function Layout(props)`), for `props.children`.
    param: Option<SymbolId>,
    found: HashSet<Span>,
}

impl Refs<'_> {
    fn symbol(&self, id: &IdentifierReference) -> Option<SymbolId> {
        id.reference_id.get().and_then(|r| self.scoping.get_reference(r).symbol_id())
    }
}

impl<'a> Visit<'a> for Refs<'_> {
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        if self.symbol(it).is_some_and(|s| self.symbols.contains(&s)) {
            self.found.insert(it.span);
        }
    }
    fn visit_static_member_expression(&mut self, it: &StaticMemberExpression<'a>) {
        if self.param.is_some()
            && it.property.name == "children"
            && let Expression::Identifier(obj) = &it.object
            && self.symbol(obj) == self.param
        {
            self.found.insert(it.span);
        }
        walk::walk_static_member_expression(self, it);
    }
}

struct Wrapper<'a> {
    ast: AstBuilder<'a>,
    refs: HashSet<Span>,
    /// A component's references, wrapped only where `in_view`.
    rendered: HashSet<Span>,
    in_view: bool,
    /// How many functions deep the walk is: 1 in a component's own body.
    depth: u32,
}

impl<'a> Wrapper<'a> {
    fn is_ref(&self, expr: &Expression<'a>) -> bool {
        matches!(expr, Expression::Identifier(_) | Expression::StaticMemberExpression(_))
            && (self.refs.contains(&expr.span()) || (self.in_view && self.rendered.contains(&expr.span())))
    }

    /// [`Self::wrap`] an expression whose value is rendered.
    fn wrap_view(&mut self, expr: &mut Expression<'a>) {
        let outer = std::mem::replace(&mut self.in_view, true);
        // `{children}` is the slot already.
        if !self.is_ref(expr) {
            self.wrap(expr);
        }
        self.in_view = outer;
    }

    /// Wrap the references that `expr` can evaluate to.
    fn wrap(&self, expr: &mut Expression<'a>) {
        if self.is_ref(expr) {
            let span = expr.span();
            let inner = expr.take_in(self.ast.allocator);
            let slot = self.ast.jsx_child_expression_container(span, JSXExpression::from(inner));
            *expr = self.ast.expression_jsx_fragment(
                span,
                self.ast.jsx_opening_fragment(span),
                self.ast.vec1(slot),
                self.ast.jsx_closing_fragment(span),
            );
            return;
        }
        match expr {
            Expression::ParenthesizedExpression(p) => self.wrap(&mut p.expression),
            Expression::TSAsExpression(t) => self.wrap(&mut t.expression),
            Expression::TSSatisfiesExpression(t) => self.wrap(&mut t.expression),
            Expression::TSNonNullExpression(t) => self.wrap(&mut t.expression),
            Expression::ConditionalExpression(c) => {
                self.wrap(&mut c.consequent);
                self.wrap(&mut c.alternate);
            }
            Expression::LogicalExpression(l) => {
                if l.operator != LogicalOperator::And {
                    self.wrap(&mut l.left);
                }
                self.wrap(&mut l.right);
            }
            Expression::ArrayExpression(a) => {
                for el in &mut a.elements {
                    if let Some(e) = el.as_expression_mut() {
                        self.wrap(e);
                    }
                }
            }
            Expression::ObjectExpression(o) => {
                for prop in &mut o.properties {
                    if let ObjectPropertyKind::ObjectProperty(p) = prop
                        && !p.shorthand
                    {
                        self.wrap(&mut p.value);
                    }
                }
            }
            // `{() => children}`, `render={() => children}`; a block body's `return`s are
            // wrapped where they are visited.
            Expression::ArrowFunctionExpression(a) if a.expression => {
                if let Some(Statement::ExpressionStatement(es)) = a.body.statements.first_mut() {
                    self.wrap(&mut es.expression);
                }
            }
            _ => {}
        }
    }
}

/// `<Card/>`, `<Menu.Item/>`: a prop there takes nodes; an HTML attribute does not.
fn is_component(name: &JSXElementName) -> bool {
    match name {
        JSXElementName::Identifier(id) => id.name.starts_with(|c: char| c.is_uppercase()),
        JSXElementName::NamespacedName(_) => false,
        _ => true,
    }
}

impl<'a> VisitMut<'a> for Wrapper<'a> {
    fn visit_jsx_child(&mut self, it: &mut JSXChild<'a>) {
        match it {
            JSXChild::ExpressionContainer(c) => {
                if let Some(e) = c.expression.as_expression_mut() {
                    self.wrap_view(e);
                }
            }
            JSXChild::Spread(s) => self.wrap_view(&mut s.expression),
            _ => {}
        }
        walk_mut::walk_jsx_child(self, it);
    }
    fn visit_jsx_opening_element(&mut self, it: &mut JSXOpeningElement<'a>) {
        if is_component(&it.name) {
            for attr in &mut it.attributes {
                if let JSXAttributeItem::Attribute(a) = attr
                    && let Some(JSXAttributeValue::ExpressionContainer(c)) = &mut a.value
                    && let Some(e) = c.expression.as_expression_mut()
                {
                    self.wrap(e);
                }
            }
        }
        walk_mut::walk_jsx_opening_element(self, it);
    }
    fn visit_variable_declarator(&mut self, it: &mut VariableDeclarator<'a>) {
        if let Some(init) = &mut it.init {
            self.wrap(init);
        }
        walk_mut::walk_variable_declarator(self, it);
    }
    fn visit_assignment_expression(&mut self, it: &mut AssignmentExpression<'a>) {
        self.wrap(&mut it.right);
        walk_mut::walk_assignment_expression(self, it);
    }
    fn visit_return_statement(&mut self, it: &mut ReturnStatement<'a>) {
        if let Some(arg) = &mut it.argument {
            let outer = std::mem::replace(&mut self.in_view, self.depth == 1);
            self.wrap(arg);
            self.in_view = outer;
        }
        walk_mut::walk_return_statement(self, it);
    }
    fn visit_function(&mut self, it: &mut Function<'a>, flags: ScopeFlags) {
        self.depth += 1;
        walk_mut::walk_function(self, it, flags);
        self.depth -= 1;
    }
    fn visit_arrow_function_expression(&mut self, it: &mut ArrowFunctionExpression<'a>) {
        self.depth += 1;
        // `const Pass = ({ children }) => children`
        if self.depth == 1
            && it.expression
            && let Some(Statement::ExpressionStatement(es)) = it.body.statements.first_mut()
        {
            self.in_view = true;
            self.wrap(&mut es.expression);
            self.in_view = false;
        }
        walk_mut::walk_arrow_function_expression(self, it);
        self.depth -= 1;
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::codegen::{csr, hydrate, ssg};
    use crate::lower::lower_module;

    /// The page's browser, hydrating and server code.
    fn compile(source: &str) -> [String; 3] {
        let session = ParseSession::new();
        let mut parsed = session.parse(Path::new("/app/layout.tsx"), source);
        assert!(parsed.is_clean(), "{:?}", parsed.errors);
        wrap_children(&session, &mut parsed.program, true);
        let m = lower_module("/app/layout.tsx", &parsed.program, source, true).expect("a layout");
        let c = csr::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
        let h = hydrate::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
        let s = ssg::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
        for e in [&c.errors, &h.errors, &s.errors] {
            assert!(e.is_empty(), "{e:?}");
        }
        [c.code, h.code, s.code]
    }

    /// How many references the pass wraps (the sources write no fragment themselves).
    fn wrapped(source: &str, is_page: bool) -> usize {
        struct Count(usize);
        impl<'a> Visit<'a> for Count {
            fn visit_jsx_fragment(&mut self, it: &JSXFragment<'a>) {
                self.0 += 1;
                walk::walk_jsx_fragment(self, it);
            }
        }
        let session = ParseSession::new();
        let mut parsed = session.parse(Path::new("/app/Box.tsx"), source);
        assert!(parsed.is_clean(), "{:?}", parsed.errors);
        wrap_children(&session, &mut parsed.program, is_page);
        let mut count = Count(0);
        count.visit_program(&parsed.program);
        count.0
    }

    #[test]
    fn a_rendered_reference_is_the_slot_on_every_target() {
        for view in [
            "<div>{show && children}</div>",
            "<div>{show ? children : <i/>}</div>",
            "<div>{show ? (children as any) : null}</div>",
            "<div>{() => children}</div>",
            "<div>{() => { return show && children; }}</div>",
            "<div>{[children, <i/>]}</div>",
            "<div>{children || 'none'}</div>",
            "<Box main={children}/>",
            "<Box parts={[{ main: children }]}/>",
            "show ? children : <i/>",
            "children",
        ] {
            let [c, h, s] = compile(&format!(
                "export default function L({{ children }}) {{ let show = $state(true); return {view}; }}"
            ));
            assert!(c.contains("appendChild(slotView(__props.children))"), "{view}\n{c}");
            assert!(h.contains("__props.children(__"), "{view}\n{h}");
            assert!(s.contains("(__props?.children ?? \"\")"), "{view}\n{s}");
            assert!(!c.contains("const children"), "{view}\n{c}");
        }
    }

    #[test]
    fn a_tested_reference_reads_the_prop() {
        let [c, _, s] = compile(
            "export default function L({ children: kids }) { return <p title={kids ? 'a' : 'b'}>{kids ? <i/> : null}</p>; }",
        );
        for code in [&c, &s] {
            assert!(code.contains("const kids = __props.children;"), "{code}");
        }
        assert!(!c.contains("slotView"), "{c}");
    }

    #[test]
    fn a_page_exported_by_name_and_body_destructuring() {
        for source in [
            "function L(props) { const { children } = props; return <div>{children}{1 && children}</div>; }\nexport default L;",
            "const L = (props) => <div>{1 && props.children}</div>;\nexport default L;",
        ] {
            let [c, ..] = compile(source);
            assert!(c.contains("slotView(props.children)"), "{c}");
        }
    }

    #[test]
    fn other_bindings_are_left_alone() {
        let source = "export default function L({ items }) { const f = (children) => <i>{1 && children}</i>; \
             return <p>{items.map((children) => 1 && children)}{f(items)}</p>; }";
        assert_eq!(wrapped(source, true), 0);
    }

    #[test]
    fn a_component_wraps_only_what_it_renders() {
        for source in [
            "export function Box({ children }) { return <b>{1 && children}</b>; }",
            "export const Pass = ({ children }) => children;",
            "export function Box(props) { return 1 ? props.children : <i/>; }",
        ] {
            assert_eq!(wrapped(source, false), 1, "{source}");
        }
        for source in [
            "export function Box({ children }) { return <b>{children}</b>; }",
            "export function Box({ children }) { const kids = children; return <b>{kids.length}</b>; }",
            "export function Box({ children }) { const f = () => { return children; }; return <b>{f().length}</b>; }",
            "export function pick({ children }) { return children; }",
            "export function Box({ items }) { return <p>{items.map((children) => 1 && children)}</p>; }",
        ] {
            assert_eq!(wrapped(source, false), 0, "{source}");
        }
    }
}
