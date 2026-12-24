// The `value` of a `<select>`/`<textarea>`. HTML has no such attribute for either, so the
// client sets the property (a select's after its options exist) and the server renders the
// element through `ssgControl`.

use std::path::Path;

use afw_compiler::codegen::{csr, hydrate, ssg};
use afw_compiler::lower::lower_module;
use afw_compiler::parse::ParseSession;

fn compile(view: &str, target: &str) -> String {
    let source = format!("export default function C({{ v, items, rest }}) {{ return {view}; }}");
    let session = ParseSession::new();
    let parsed = session.parse(Path::new("C.jsx"), &source);
    assert!(parsed.is_clean(), "parse errors: {:?}", parsed.errors);
    let m = lower_module("/app/components/C.jsx", &parsed.program, &source, false).expect("a module");
    let (code, errors) = match target {
        "csr" => {
            let out = csr::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
            (out.code, out.errors)
        }
        "hydrate" => {
            let out = hydrate::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
            (out.code, out.errors)
        }
        _ => {
            let out = ssg::emit_module(&m.components, &m.module_stmts, &m.module_exprs);
            (out.code, out.errors)
        }
    };
    assert!(errors.is_empty(), "codegen errors: {errors:?}\n{code}");
    code
}

const OPTIONS: &str = "<option value=\"a\">A</option><option value=\"b\">B</option>";

#[test]
fn a_select_value_is_set_after_its_options() {
    for (value, code_value) in [("\"b\"", "\"b\""), ("{v}", "v.value")] {
        let code = compile(&format!("<select value={value} name=\"n\">{OPTIONS}</select>"), "csr");
        let bind = code.find(&format!("\"value\", () => ({code_value})")).unwrap_or_else(|| panic!("{code}"));
        let last_option = code.rfind("appendChild(document.createTextNode(\"B\"))").unwrap_or_else(|| panic!("{code}"));
        assert!(last_option < bind, "options first:\n{code}");
    }
}

#[test]
fn a_spread_after_the_value_keeps_the_source_order() {
    let code = compile("<select value={v} {...rest}><option>a</option></select>", "csr");
    assert!(code.find("\"value\", () =>").unwrap() < code.find("bindSpread(el").unwrap(), "{code}");
}

#[test]
fn a_static_textarea_value_is_a_property_not_an_attribute() {
    let code = compile("<div><p>a</p><p>b</p><textarea value=\"hi\"></textarea></div>", "csr");
    assert!(code.contains("\"value\", () => (\"hi\")"), "{code}");
    assert!(!code.contains("setAttribute(\"value\""), "{code}");
    assert!(!code.contains("value=\\\"hi\\\""), "not stamped from a template:\n{code}");
}

#[test]
fn the_server_renders_the_value_into_the_content() {
    let code = compile(&format!("<select name=\"n\" value={{v}}>{OPTIONS}</select>"), "ssg");
    assert!(code.contains("ssgControl(\"select\", [[\"name\", \"n\"], [\"value\", (v.value)]], () => ("), "{code}");
    let code = compile("<textarea value=\"hi\"></textarea>", "ssg");
    assert!(code.contains("ssgControl(\"textarea\", [[\"value\", \"hi\"]], () => (\"\"))"), "{code}");
    // A spread may carry one.
    let code = compile("<select {...rest}><option>a</option></select>", "ssg");
    assert!(code.contains("ssgControl(\"select\", [(rest.value)], "), "{code}");
}

#[test]
fn a_control_without_a_value_keeps_its_plain_markup() {
    let code = compile(&format!("<select name=\"n\">{OPTIONS}</select>"), "ssg");
    assert!(!code.contains("ssgControl"), "{code}");
    assert!(code.contains("<select name=\\\"n\\\">"), "{code}");
}

#[test]
fn hydration_registers_a_constant_select_value_but_leaves_a_textareas() {
    let code = compile(&format!("<select value=\"b\">{OPTIONS}</select>"), "hydrate");
    let walk = &code[code.find("claimElement(").unwrap_or_else(|| panic!("{code}"))..];
    assert!(walk.contains("\"value\", () => (\"b\")"), "{code}");

    let code = compile("<div><textarea value=\"hi\"></textarea><b>{v}</b></div>", "hydrate");
    assert_eq!(code.matches("\"value\", () => (\"hi\")").count(), 1, "the build arm only:\n{code}");
}
