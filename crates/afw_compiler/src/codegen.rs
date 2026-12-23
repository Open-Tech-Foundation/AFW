//! Stage 4: Codegen — IR consumers per target (ARCHITECTURE.md §6).
//!
//! Each backend is a pure function of the IRs / Project Graph; adding a target
//! is adding a consumer, never changing Stages 1–3. CSR builds the live DOM +
//! reactivity; SSG emits HTML strings at build time (no DOM, no effects).

pub mod csr;
pub mod hydrate;
pub mod ssg;
pub mod static_tree;
pub mod tags;

/// The function a `$derived` passes to `computed`. An initializer that opens with a brace is
/// parenthesized: `() => { a: 1 }` is a block with a label, and derives `undefined`.
fn derived_fn(decl: &crate::lower::SignalDecl) -> String {
    if decl.init_is_fn {
        decl.init.clone()
    } else if after_comments(&decl.init).starts_with('{') {
        format!("() => ({})", decl.init)
    } else {
        format!("() => {}", decl.init)
    }
}

/// `code` from its first token on.
fn after_comments(code: &str) -> &str {
    let mut rest = code.trim_start();
    loop {
        let end = if rest.starts_with("/*") {
            rest.find("*/").map(|i| i + 2)
        } else if rest.starts_with("//") {
            rest.find('\n')
        } else {
            None
        };
        match end {
            Some(end) => rest = rest[end..].trim_start(),
            None => return rest,
        }
    }
}
