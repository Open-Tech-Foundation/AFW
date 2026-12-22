// A signal, a prop or a nested function used as a component tag used to compile to
// `document.createElement(Tag.tag)` with no tag: an `<undefined>` element, and no error.
// It is rejected now, at the tag, with the fixes.

use std::path::Path;

use afw_compiler::lower::local_component_diagnostic;
use afw_compiler::parse::ParseSession;

fn diagnose(src: &str) -> Option<(String, String)> {
    diagnose_in(src, false)
}

fn diagnose_in(src: &str, is_page: bool) -> Option<(String, String)> {
    let session = ParseSession::new();
    let parsed = session.parse(Path::new("C.jsx"), src);
    assert!(parsed.is_clean(), "parse errors: {:?}", parsed.errors);
    local_component_diagnostic(&parsed.program, is_page)
        .map(|(at, msg)| (src[at as usize..].chars().take(3).collect(), msg))
}

#[test]
fn a_derived_component_variable_is_rejected_at_its_tag() {
    let (at, msg) = diagnose(
        "import A from './A.jsx'; import B from './B.jsx';\n\
         export default function C() { let f = $state(false); const Tag = $derived(f ? A : B); return <div><Tag /></div>; }",
    )
    .expect("rejected");
    assert_eq!(at, "Tag");
    assert!(msg.contains("`<Tag>` is not a component here"), "{msg}");
    assert!(msg.contains("{fancy ? <Italic /> : <Bold />}"), "{msg}");
}

#[test]
fn reactive_props_and_nested_functions_count_too() {
    assert!(diagnose("export default function C({ icon: Icon }) { return <Icon />; }").is_some());
    assert!(diagnose("export const Row = () => { function Cell() { return <td/>; } return <tr><Cell /></tr>; };").is_some());
    assert!(diagnose("export const Row = () => { const Cell = () => <td/>; return <tr><Cell /></tr>; };").is_some());
}

#[test]
fn a_plain_local_and_a_page_prop_carry_their_tag() {
    assert_eq!(diagnose(
        "export default function C(props) { return <ul>{props.items.map((item) => { const Icon = item.icon; return <li><Icon /></li>; })}</ul>; }"
    ), None);
    assert_eq!(diagnose("import A from './A.jsx'; export default function C() { const Tag = A; return <p><Tag /></p>; }"), None);
    assert_eq!(diagnose_in("export default function Page({ icon: Icon }) { return <p><Icon /></p>; }", true), None);
}

#[test]
fn imported_and_module_level_components_are_fine() {
    for ok in [
        "import A from './A.jsx'; export default function C() { return <A />; }",
        "function Bold(p) { return <b>{p.text}</b>; } export default function C() { return <Bold text='x' />; }",
        "export function Self() { return <div />; } export default function C() { const tag = 'x'; return <Self />; }",
        "export default function C() { const items = []; return <ul>{items.map((item) => <li>{item}</li>)}</ul>; }",
        "export default function Node(props) { return <ul>{props.items.map((c) => <Node item={c} />)}</ul>; }",
        "const Chart = () => import('./Chart.jsx'); export default function C() { return <Chart />; }",
    ] {
        assert_eq!(diagnose(ok), None, "{ok}");
    }
}
