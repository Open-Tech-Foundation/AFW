//! A top-level function whose JSX is not its view is a helper to call, not a component; and
//! an event handler's result never reaches the browser, where `false` cancels the event.

use std::path::Path;

use afw_compiler::codegen::{csr, hydrate, ssg};
use afw_compiler::lower::{lower_module, no_component_diagnostic};
use afw_compiler::parse::ParseSession;

/// The module compiled for each target: client, hydrate, server.
fn compile(src: &str) -> [String; 3] {
    let session = ParseSession::new();
    let parsed = session.parse(Path::new("C.tsx"), src);
    assert!(parsed.is_clean(), "parse errors: {:?}", parsed.errors);
    let m = lower_module("C.tsx", &parsed.program, src, false).expect("a module");
    let c = csr::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
    let h = hydrate::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
    let s = ssg::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
    for errors in [&c.errors, &h.errors, &s.errors] {
        assert!(errors.is_empty(), "codegen errors: {errors:?}");
    }
    [c.code, h.code, s.code]
}

const APP: &str = "export default function App() { return <p>x</p>; }\n";

#[test]
fn jsx_inside_an_object_or_a_function_makes_a_helper() {
    for (name, helper) in [
        ("person", "const person = (name) => ({ name, icon: () => <b>{name}</b> });"),
        ("dot", "const dot = (color) => () => <svg fill={color} />;"),
        ("option", "function option(name) { return { icon: <b>{name}</b> }; }"),
        ("Option", "function Option(name) { return { icon: <b>{name}</b> }; }"),
        ("Typed", "const Typed = (n: string) => ({ icon: <b>{n}</b> } as const);"),
        ("Rows", "const Rows = (on) => on ? [{ icon: <b/> }] : (() => <i/>);"),
    ] {
        for code in compile(&format!("{helper}\n{APP}")) {
            assert!(!code.contains(&format!("{name}Element")) && !code.contains(&format!("{name}_ssg")), "{code}");
            assert!(!code.contains("<b>{") && !code.contains("<svg fill={"), "raw JSX left:\n{code}");
        }
    }
}

#[test]
fn a_lowercase_function_returning_a_view_is_a_helper() {
    for helper in [
        "const row = (item) => <b>{item.name}</b>;",
        "export const row = (item) => <b>{item.name}</b>;",
        "function row(item) { if (!item) return <i/>; return <b>{item.name}</b>; }",
        "const row = (item) => <b>{item.name}</b>; export { row };",
    ] {
        for code in compile(&format!("{helper}\n{APP}")) {
            assert!(!code.contains("rowElement") && !code.contains("row_ssg"), "{code}");
        }
    }
}

#[test]
fn a_lowercase_component_stays_one_where_it_can_only_be_that() {
    for src in [
        "const card = () => <b/>; export default card;",
        "function card() { return <b/>; } export { card as Card };",
        "export function card() { let n = $state(0); return <b>{n}</b>; }",
        "export default function card() { return <b/>; }",
    ] {
        let [client, _, server] = compile(src);
        assert!(client.contains("extends HTMLElement"), "{client}");
        assert!(server.contains("_ssg"), "{server}");
    }
}

#[test]
fn a_view_is_still_found_in_any_expression() {
    for body in [
        "on ? <b/> : null", "on && <b/>", "items.map((i) => <b>{i}</b>)", "[<b/>, <i/>]", "(<b/>)",
        "(0, <b/>)", "<b/> as unknown", "wrap({ icon: <b/> })",
    ] {
        let [client, _, _] = compile(&format!("export const View = ({{ on, items }}) => ({body});"));
        assert!(client.contains("class ViewElement extends HTMLElement"), "{body}:\n{client}");
    }
}

#[test]
fn a_module_of_helpers_needs_no_component() {
    let [client, hydrate, server] = compile(
        "import { Star } from \"./Star.jsx\";\nimport { formatDate as f } from \"@opentf/afw\";\n\
         export const dot = (color) => () => <Star fill={f(color)} />;\nexport const ICONS = { star: <Star /> };",
    );
    for code in [&client, &hydrate] {
        assert!(code.contains("import { Star } from \"./Star.jsx\";"), "{code}");
        assert!(code.contains("formatDate as f } from \"@opentf/afw\";"), "{code}");
        assert!(code.contains("setProp"), "{code}");
    }
    assert!(server.contains("import { formatDate as f } from \"@opentf/afw/server\";") || server.contains("formatDate as f"), "{server}");
    assert!(!server.contains("from \"@opentf/afw\";") || !server.contains("setProp"), "{server}");
}

#[test]
fn a_module_without_jsx_or_a_page_without_a_view_is_still_refused() {
    let session = ParseSession::new();
    for (src, page) in [("export const a = 1;", false), ("export const dot = () => () => <b/>;", true)] {
        let parsed = session.parse(Path::new("C.jsx"), src);
        assert!(lower_module("C.jsx", &parsed.program, src, page).is_none(), "{src}");
    }
    // A capitalized one that builds a list by hand still gets its advice.
    let src = "export function List() { const out = []; out.push(<li/>); return out; }";
    let parsed = session.parse(Path::new("C.jsx"), src);
    assert!(no_component_diagnostic(&parsed.program).is_some());
}

#[test]
fn a_handler_that_may_return_false_is_wrapped() {
    for handler in ["() => (open = false)", "() => a && b()", "save", "(e) => { return false; }", "function () { return ok; }", "on ? a : b"] {
        let [client, hydrate, server] = compile(&format!(
            "export function C({{ save, on, a, b, ok }}) {{ let open = $state(true); return <p onclick={{{handler}}}>{{open}}</p>; }}"
        ));
        for code in [&client, &hydrate] {
            assert!(code.contains(".onclick = eventHandler("), "{handler}:\n{code}");
            assert!(code.contains("eventHandler") && code.contains("} from \"@opentf/afw\";"), "{code}");
        }
        assert_eq!(hydrate.matches(".onclick = ").count(), hydrate.matches(".onclick = eventHandler(").count(), "{hydrate}");
        assert!(!server.contains("eventHandler"), "{server}");
    }
}

#[test]
fn a_handler_that_returns_nothing_is_assigned_as_it_is() {
    for handler in [
        "() => n++", "() => { n = 1; }", "(e) => { if (e) return; n = 1; }",
        "function () { n = 1; }", "() => { list.find((x) => { return x; }); }",
    ] {
        let [client, _, _] = compile(&format!(
            "export function C({{ list }}) {{ let n = $state(0); return <p onclick={{{handler}}}>{{n}}</p>; }}"
        ));
        assert!(!client.contains("eventHandler"), "{handler}:\n{client}");
    }
}
