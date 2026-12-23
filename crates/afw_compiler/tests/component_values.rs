// A component compiles to `StarElement` (client) or `Star_ssg` (server). Using its own name
// as a value in the same module (`export default Star`, `export { Star }`, a lookup table)
// used to throw a ReferenceError: nothing bound the name.

use std::path::Path;

use afw_compiler::codegen::{csr, hydrate, ssg};
use afw_compiler::lower::lower_module;
use afw_compiler::parse::ParseSession;

/// The module compiled for each target: client, hydrate, server.
fn compile(src: &str, page: bool) -> [(String, Vec<String>); 3] {
    let session = ParseSession::new();
    let parsed = session.parse(Path::new("C.jsx"), src);
    assert!(parsed.is_clean(), "parse errors: {:?}", parsed.errors);
    let m = lower_module("C.jsx", &parsed.program, src, page).expect("components");
    let c = csr::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
    let h = hydrate::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
    let s = ssg::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
    [(c.code, c.errors), (h.code, h.errors), (s.code, s.errors)]
}

fn assert_order(code: &str, first: &str, second: &str) {
    let a = code.find(first).unwrap_or_else(|| panic!("missing {first}:\n{code}"));
    let b = code.find(second).unwrap_or_else(|| panic!("missing {second}:\n{code}"));
    assert!(a < b, "{first} must precede {second}:\n{code}");
}

#[test]
fn a_component_is_bound_before_the_statement_that_uses_it() {
    for (src, statement) in [
        ("function Star() { return <s/>; } export default Star;", "export default Star;"),
        ("export { Star as Icon }; const Star = () => <s/>;", "export { Star as Icon };"),
        ("const ICONS = { star: Star }; function Star() { return <s/>; }", "const ICONS ="),
        ("const TABS = [<Star/>]; function Star() { return <s/>; }", "const TABS ="),
    ] {
        let [csr, hyd, ssg] = compile(src, false);
        for (code, _) in [csr, hyd] {
            assert_order(&code, "class StarElement", "const Star = StarElement;");
            assert_order(&code, "const Star = StarElement;", statement);
        }
        assert_order(&ssg.0, "Star_ssg.tag =", "const Star = Star_ssg;");
        assert_order(&ssg.0, "const Star = Star_ssg;", statement);
    }
}

#[test]
fn a_component_used_only_as_a_tag_gets_no_binding() {
    for src in [
        "function Star() { return <s/>; } export default function C() { return <p><Star/></p>; }",
        // A parameter that shadows the component is not it.
        "function Star() { return <s/>; } export const f = (Star) => Star;",
    ] {
        for (code, _) in compile(src, false) {
            assert!(!code.contains("const Star ="), "{code}");
        }
    }
}

#[test]
fn a_separately_exported_page_is_the_page() {
    for src in [
        "function Page(props) { return <main>{props.id}</main>; } export default Page;",
        "const Page = (props) => <main>{props.id}</main>; export default Page;",
    ] {
        let [csr, hyd, ssg] = compile(src, true);
        for (code, errors) in [&csr, &hyd, &ssg] {
            assert!(!code.contains("PageElement") && !code.contains("export default Page"), "{code}");
            assert!(errors.is_empty(), "{errors:?}");
        }
        assert!(csr.0.contains("export default function (props)"), "{}", csr.0);
    }
}

#[test]
fn a_page_that_is_also_a_named_export_is_reported() {
    for (_, errors) in compile("export function Page() { return <main/>; } export default Page;", true) {
        assert!(errors.iter().any(|e| e.contains("`Page` is this route's page and also a named export")), "{errors:?}");
    }
}

// `$derived({ a: n })` compiled to `() => { a: n }`, a block: it derived `undefined`, and a
// spread or a second key was a syntax error.
#[test]
fn a_derived_object_is_an_object() {
    let src = "export function C({ a, b }) { const o = $derived({ ...a, b }); const k = $derived(/* one */ { b }.b); const f = $derived(() => a); return <p title={o.b}>{k}{f}</p>; }";
    for (code, errors) in compile(src, false) {
        assert!(errors.is_empty(), "{errors:?}");
        assert!(code.contains("const o = computed(() => ({ ...a.value, b: b.value }));"), "{code}");
        assert!(code.contains("const k = computed(() => ({ b: b.value }.b));"), "{code}");
        assert!(!code.contains("(() => (() =>"), "a function is used as it is:\n{code}");
    }
}

// Columns of a table: `cell` returns JSX that reads the function's parameter. The hydrate
// build moved that JSX above the statement, where `row` does not exist.
#[test]
fn module_jsx_inside_a_function_stays_in_it() {
    let src = "const COLS = [{ cell: (row) => <b title={row.x}>{row.status}</b> }]; export function C() { return <p>{COLS[0].cell({ x: 1 })}</p>; }";
    for (code, errors) in compile(src, false) {
        assert!(errors.is_empty(), "{errors:?}");
        let start = code.find("const COLS = [{ cell: (row) =>").unwrap_or_else(|| panic!("{code}"));
        assert!(!code[..start].contains("row.status"), "the JSX left its function:\n{code}");
        let end = start + code[start..].find("}];").expect("end of COLS");
        assert!(code[start..end].contains("row.status"), "{code}");
    }
}
