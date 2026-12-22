//! The test build (`--target=test`): a hydrate module followed by its server half
//! (`ssg::emit_embedded`), for `@opentf/afw-test/hydrate`.

use std::path::Path;

use afw_compiler::codegen::ssg;
use afw_compiler::lower::lower_module;
use afw_compiler::parse::ParseSession;

fn embedded(source: &str, is_page: bool) -> String {
    let session = ParseSession::new();
    let parsed = session.parse(Path::new("/app/x.jsx"), source);
    let m = lower_module("/app/x.jsx", &parsed.program, source, is_page).expect("lowers");
    let out = ssg::emit_embedded(&m.components, &m.module_stmts, &m.module_exprs);
    assert!(out.errors.is_empty(), "{:?}", out.errors);
    out.code
}

#[test]
fn component_renderers_register_and_export_nothing() {
    let code = embedded(
        "export function A() { return <b>a</b>; }\nexport default function B() { return <A/>; }",
        false,
    );
    assert!(code.contains("defineSSG(A_ssg.tag, A_ssg);"), "{code}");
    assert!(code.contains("defineSSG(B_ssg.tag, B_ssg);"), "{code}");
    assert!(!code.contains("export "), "{code}");
    // A throw is reported to the test, not dropped as in production.
    assert!(code.contains("return ssgRenderFailed(\"B\", e);"), "{code}");
}

#[test]
fn page_renderer_is_exported_beside_the_client_factory() {
    let code = embedded("export default function Page({ params }) { return <h1>{params.id}</h1>; }", true);
    assert!(code.contains("export let __afwServerRender;\n{"), "{code}");
    assert!(code.contains("__afwServerRender = function (__props) {"), "{code}");
    assert!(!code.contains("export default"), "{code}");
}

#[test]
fn only_statements_the_server_renders_differently_are_repeated() {
    let code = embedded(
        "import { signal as s } from \"@opentf/afw\";\n\
         export const store = s(0);\n\
         export const badge = <b>hi</b>;\n\
         const Lazy = () => import(\"./L.jsx\");\n\
         export default function A() { return <p>{badge}{store.value}<Lazy/></p>; }",
        false,
    );
    assert!(!code.contains("store = "), "shared state must not be duplicated: {code}");
    assert!(code.contains("\nconst badge = ({ __html: \"<b>hi</b>\" });"), "{code}");
    assert!(code.contains("const Lazy = lazyComponent("), "{code}");
    assert!(code.contains("signal: s"), "{code}");
    // Renderers come first: a JSX value may render one as soon as it is evaluated.
    assert!(code.find("defineSSG(A_ssg").unwrap() < code.find("const badge").unwrap(), "{code}");
}
