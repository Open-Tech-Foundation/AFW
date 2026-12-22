// Macros and lifecycle hooks outside the places the compiler collects them compiled
// silently and then failed, or did nothing, in the browser. Each is an error now, at the
// call, saying where it belongs.

use std::path::Path;

use afw_compiler::lower::misplaced_macro_diagnostic;
use afw_compiler::parse::ParseSession;

/// The diagnostic for `source`, as (the text it points at, the message).
fn diagnose(source: &str) -> Option<(String, String)> {
    let session = ParseSession::new();
    let parsed = session.parse(Path::new("C.tsx"), source);
    assert!(parsed.is_clean(), "parse errors: {:?}", parsed.errors);
    misplaced_macro_diagnostic(&parsed.program)
        .map(|(at, len, msg)| (source[at as usize..at as usize + len].to_string(), msg))
}

/// A component with `body` ahead of its view.
fn component(body: &str) -> String {
    format!("export default function C(props) {{ {body} return <p>hi</p>; }}")
}

#[test]
fn a_misplaced_value_macro_is_an_error() {
    for (name, source) in [
        ("$state", "function useCount() { let n = $state(0); return n; }\nexport default function C() { return <p/>; }".to_string()),
        ("$state", "let n = $state(0);\nexport default function C() { return <p>{n}</p>; }".to_string()),
        ("$state", "export const n = $state(0);\nexport default function C() { return <p>{n}</p>; }".to_string()),
        ("$state", component("if (props.a) { let n = $state(0); }")),
        ("$derived", component("const f = () => { const d = $derived(1); return d; };")),
        ("$ref", component("const refs = [$ref()];")),
        ("$context", component("const { theme } = $context(Theme);")),
        ("$state", component("let n = $state(0) + 1;")),
        ("$state", "export default function C() { return <p>{$state(0)}</p>; }".to_string()),
        ("$state", component("let a = $state($state(0));")),
    ] {
        let (at, msg) = diagnose(&source).unwrap_or_else(|| panic!("expected an error: {source}"));
        assert_eq!(at, name, "{source}");
        assert!(msg.starts_with(&format!("`{name}()` must be the whole initial value")), "{msg}");
    }
}

#[test]
fn a_misplaced_effect_or_hook_is_an_error() {
    for (name, source) in [
        ("$effect", component("if (props.a) { $effect(() => {}); }")),
        ("$effect", component("const stop = $effect(() => {});")),
        ("$effect", component("$effect(() => { $effect(() => {}); });")),
        ("$expose", component("const f = () => $expose({});")),
        ("onMount", "import { onMount } from \"@opentf/afw\";\nfunction useX() { onMount(() => {}); }\nexport default function C() { return <p/>; }".to_string()),
        ("onMount", component("for (const x of [1]) onMount(() => {});")),
        ("onResize", component("const f = () => onResize(() => {});")),
        ("$effect", "$effect(() => {});\nexport default function C() { return <p/>; }".to_string()),
    ] {
        let (at, msg) = diagnose(&source).unwrap_or_else(|| panic!("expected an error: {source}"));
        assert_eq!(at, name, "{source}");
        assert!(msg.starts_with(&format!("`{name}()` must be a statement at the top level")), "{msg}");
    }
}

#[test]
fn a_cleanup_inside_an_effect_or_mount_says_to_return_it() {
    for hook in ["$effect", "onMount"] {
        let (at, msg) = diagnose(&component(&format!("{hook}(() => {{ onCleanup(() => {{}}); }});"))).expect(hook);
        assert_eq!(at, "onCleanup");
        assert!(msg.contains(&format!("does nothing inside `{hook}()`. Return the cleanup")), "{msg}");
    }
}

#[test]
fn every_valid_place_passes() {
    for source in [
        component(
            "let n = $state<number>(0), el = $ref(); const d = $derived(n + 1); const t = $context(Theme); \
             $effect(() => { n; return () => {}; }); $expose({}); onMount(() => {}); onCleanup(() => {}); \
             onResize(() => {}); onMediaQuery(\"print\", () => {}); onVisibilityChange(() => {});",
        ),
        "export const A = () => { let n = $state(0); return <p>{n}</p>; };\n\
         function B() { $effect(() => {}); return <p/>; }\nexport default A;"
            .to_string(),
    ] {
        assert_eq!(diagnose(&source), None, "{source}");
    }
}

#[test]
fn a_users_own_function_with_a_hooks_name_is_left_alone() {
    for source in [
        "export default function C({ onResize }) { const f = () => onResize(1); return <p onclick={f}/>; }",
        "import { onMount } from \"./mine\";\nfunction go() { onMount(1); }\nexport default function C() { return <p onclick={go}/>; }",
        "function onCleanup() {}\nfunction go() { onCleanup(); }\nexport default function C() { return <p onclick={go}/>; }",
        "export default function C(props) { return <p onclick={() => props.onMount()}/>; }",
    ] {
        assert_eq!(diagnose(source), None, "{source}");
    }
}
