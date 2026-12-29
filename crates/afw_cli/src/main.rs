//! AFW toolchain CLI (`afwc`).
//!
//! Status: foundation. A minimal driver that runs the compiler pipeline
//! (parse → lower → CSR codegen). `build` compiles a single file (one process per
//! file); `serve` keeps the process alive and compiles many files over a framed
//! stdin/stdout protocol, so the toolchain pays the process-startup cost once
//! instead of per module. The full orchestrator (dev server, HMR, incremental
//! cache) described in `ARCHITECTURE.md` §8 is implemented here over time.

use std::io::{self, BufRead, Read, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use base64::Engine;

use afw_compiler::codegen::{csr, hydrate, ssg};
use afw_compiler::graph::{DiskVfs, ModuleGraph, Resolver};
use afw_compiler::lower::{lower_module, lower_module_with_source_map};
use afw_compiler::sourcemap;
use afw_compiler::mdx::mdx_to_jsx;
use afw_compiler::parse::ParseSession;

mod diagnostic;
mod docs_indexing;
use diagnostic::Diag;

/// Which codegen backend to run (ARCHITECTURE.md §6). CSR builds the live DOM; SSG
/// emits HTML strings at build/request time; Hydrate adopts the server DOM.
#[derive(Clone, Copy)]
enum Target {
    Csr,
    CsrHot,
    Ssg,
    Hydrate,
    HydrateHot,
    /// Hydrate plus the server renderers, in one module (`@opentf/afw-test/hydrate`).
    Test,
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().collect();
    match args.get(1).map(String::as_str) {
        Some("build") => {
            let rest = &args[2..];
            let as_component = rest.iter().any(|a| a == "--component");
            let from_stdin = rest.iter().any(|a| a == "--stdin");
            let hot = rest.iter().any(|a| a == "--hot");
            let target = if hot && rest.iter().any(|a| a == "--target=hydrate") {
                Target::HydrateHot
            } else if hot {
                Target::CsrHot
            } else if rest.iter().any(|a| a == "--target=hydrate") {
                Target::Hydrate
            } else if rest.iter().any(|a| a == "--target=test") {
                Target::Test
            } else if rest.iter().any(|a| a == "--target=ssg" || a == "--ssg") {
                Target::Ssg
            } else {
                Target::Csr
            };
            match rest.iter().find(|a| !a.starts_with("--")) {
                Some(file) => build(
                    file, as_component, from_stdin, target,
                    rest.iter().any(|a| a == "--sourcemap"),
                ),
                None => {
                    eprintln!("usage: afwc build [--component] [--stdin] [--sourcemap] [--hot] [--target=ssg|hydrate|test] <file.tsx>");
                    ExitCode::FAILURE
                }
            }
        }
        Some("serve") => serve(args.iter().any(|a| a == "--sourcemap")),
        Some("graph") => graph_cmd(&args[2..]),
        Some("docs") => docs_indexing::run(&args[2..]),
        _ => {
            println!("afwc: AFW native toolchain — component compilation and docs indexing.");
            println!("usage: afwc build [--component] [--stdin] <file.tsx>   # parse → lower → CSR codegen");
            println!("  default emits a page factory; --component emits a Custom Element class");
            println!("  --stdin reads source from stdin; <file> is used only for the module id");
            println!("  --hot emits development CSR refresh metadata for esdev");
            println!("  --hot --target=hydrate emits the hydrate target with development refresh");
            println!("  --sourcemap emits an inline map for JSX/TSX; Markdown maps to generated JSX");
            println!("       afwc serve [--sourcemap]   # long-lived compiler: framed requests on stdin, results on stdout");
            println!("       afwc docs <index|inspect|query> …   # static HTML search indexes");
            println!("       afwc graph [--afw=<path>] <entry...>   # crawl the module graph as JSON");
            ExitCode::SUCCESS
        }
    }
}

/// Crawl the module graph from one or more entry files and print it as JSON
/// (`{ "modules": [ { id, fingerprint, env, external, deps: [...] } ] }`). `--afw`
/// points the `@opentf/afw` alias at the runtime entry; without it the framework
/// import resolves as an external leaf. The orchestrator consumes this to compile a
/// route's subgraph on demand and to invalidate precisely on a change (§5.2).
fn graph_cmd(args: &[String]) -> ExitCode {
    let mut afw_entry: Option<PathBuf> = None;
    let mut entries: Vec<PathBuf> = Vec::new();
    for a in args {
        if let Some(p) = a.strip_prefix("--afw=") {
            afw_entry = Some(PathBuf::from(p));
        } else if a.starts_with("--") {
            eprintln!("afwc graph: unknown flag {a}");
            return ExitCode::FAILURE;
        } else {
            entries.push(PathBuf::from(a));
        }
    }
    if entries.is_empty() {
        eprintln!("usage: afwc graph [--afw=<path>] <entry...>");
        return ExitCode::FAILURE;
    }

    // Default the `@opentf/afw` alias to a non-existent path when unspecified, so the
    // framework import falls through to an external leaf rather than erroring.
    let resolver = Resolver::new(afw_entry.unwrap_or_else(|| PathBuf::from("@opentf/afw")));
    let graph = ModuleGraph::build(&entries, &resolver, &DiskVfs);

    let mut out = String::from("{\"modules\":[");
    for (i, node) in graph.nodes.values().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let env = match node.environment {
            afw_compiler::graph::Environment::Client => "client",
            afw_compiler::graph::Environment::Server => "server",
            afw_compiler::graph::Environment::Shared => "shared",
        };
        out.push_str(&format!(
            "{{\"id\":{},\"fingerprint\":{},\"env\":\"{env}\",\"external\":{},\"deps\":[",
            json_str(&node.id),
            json_str(&node.fingerprint),
            node.external,
        ));
        for (j, edge) in node.deps.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            out.push_str(&format!(
                "{{\"specifier\":{},\"target\":{},\"dynamic\":{},\"external\":{}}}",
                json_str(&edge.specifier),
                json_str(&edge.target),
                edge.dynamic,
                edge.external,
            ));
        }
        out.push_str("]}");
    }
    out.push_str("]}");
    println!("{out}");
    eprintln!("afwc graph: {} module(s)", graph.nodes.len());
    ExitCode::SUCCESS
}

/// Minimal JSON string encoder (escapes the characters JSON requires); enough for
/// file paths, diagnostics and hex fingerprints without pulling in a serialization
/// dependency.
pub(crate) fn json_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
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

struct CompiledModule {
    code: String,
    map: Option<serde_json::Value>,
    warnings: Vec<String>,
}

/// Compile one module to its emitted JS. `as_component` selects the Custom Element
/// backend (page/layout factories pass `false`); `ssg` selects the HTML-string
/// backend over CSR. `.mdx`/`.md` ids run the MDX front-end first. Returns the code
/// plus any non-fatal codegen warnings, or a formatted diagnostic on failure.
// A diagnostic is large (its code frame and note), but it is built once, on the failure
// of a whole-file compile: boxing it would only add an allocation to every caller.
#[allow(clippy::result_large_err)]
fn compile_module(
    file: &str,
    source: String,
    as_component: bool,
    target: Target,
    source_map: bool,
) -> Result<CompiledModule, Diag> {
    // MDX front-end: `.mdx`/`.md` lower to JSX source first, then run the normal
    // parse → lower → codegen pipeline (the module id keeps the original extension).
    // Positions below are then offsets into that generated JSX; `generated` records
    // it so a diagnostic can say so rather than point at a line of Markdown that
    // isn't where the problem is.
    let generated = file.ends_with(".mdx") || file.ends_with(".md");
    let source = if generated {
        mdx_to_jsx(&source, file).map_err(|e| Diag::new(file, format!("MDX error: {e}")))?
    } else {
        source
    };
    // Attach a byte offset (and the code frame it implies) to a diagnostic.
    let located = |offset: usize, len: usize, msg: String| {
        let d = Diag::at(file, msg, &source, offset, len);
        if generated { d.in_generated_source(file) } else { d }
    };

    let session = ParseSession::new();
    let mut parsed = session.parse(Path::new(file), &source);
    if !parsed.is_clean() {
        // Report the first error: later ones are usually the parser's confusion
        // cascading from it, and the developer fixes them top-down anyway.
        let first = parsed.errors.first();
        let msg = first.map_or_else(
            || "parse error".to_string(),
            |e| format!("parse error: {}", e.message),
        );
        let span = first.and_then(|e| e.labels.as_slice().first().cloned());
        return Err(match span {
            Some(l) => located(l.offset() as usize, l.len() as usize, msg),
            None => Diag::new(file, msg),
        });
    }

    afw_compiler::slots::wrap_children(&session, &mut parsed.program, !as_component);

    // A function-valued `ref` is unsupported — fail with actionable guidance rather
    // than miscompiling it into `(fn).value = el`.
    if let Some((at, msg)) = afw_compiler::lower::function_ref_diagnostic(&parsed.program) {
        return Err(located(at as usize, 3, msg));
    }

    // `transition="fade"` on an HTML element: a transition is a function, not a string.
    if let Some((at, msg)) = afw_compiler::lower::transition_prop_diagnostic(&parsed.program) {
        return Err(located(at as usize, 1, msg));
    }

    // A signal, prop or nested function used as a component tag has no tag to create — fail
    // rather than emit `document.createElement(undefined)`.
    if let Some((at, msg)) = afw_compiler::lower::local_component_diagnostic(&parsed.program, !as_component) {
        let len = msg.split('`').nth(1).map_or(1, |tag| tag.len().saturating_sub(2));
        return Err(located(at as usize, len, msg));
    }

    // A `return` ahead of the view is evaluated once and discarded — fail rather than
    // silently render the other branch.
    if let Some((at, msg)) = afw_compiler::lower::early_return_diagnostic(&parsed.program) {
        return Err(located(at as usize, 6, msg));
    }

    // Mutating a `$state` value in place (`list.push(x)`, `list[0] = x`, …) never
    // notifies its signal — fail with the immutable-update fix rather than silently
    // dropping the update.
    if let Some((at, msg)) = afw_compiler::lower::state_mutation_diagnostic(&parsed.program, &source) {
        return Err(located(at as usize, 1, msg));
    }

    // `$id()` outside a top-level `const x = $id()` of a component (or in a page) has
    // no stable per-instance id to give — fail with where it belongs.
    if let Some((at, msg)) = afw_compiler::lower::id_macro_diagnostic(&parsed.program, !as_component) {
        return Err(located(at as usize, 3, msg));
    }

    // `$state` in a helper, `$effect` in an `if`, `onCleanup` in an effect: the compiler
    // never collects them there, so they would fail (or do nothing) in the browser.
    if let Some((at, len, msg)) = afw_compiler::lower::misplaced_macro_diagnostic(&parsed.program) {
        return Err(located(at as usize, len, msg));
    }

    let prefix = source_map.then(|| sourcemap::prefix(&source));
    let lowered = match prefix.as_deref() {
        Some(prefix) => lower_module_with_source_map(file, &parsed.program, &source, !as_component, prefix),
        None => lower_module(file, &parsed.program, &source, !as_component),
    };
    let Some(lowered) = lowered else {
        // Prefer a targeted diagnostic for the common near-miss (JSX built but not
        // returned as the view) over the generic "no component" message.
        if let Some((at, hint)) = afw_compiler::lower::no_component_diagnostic(&parsed.program) {
            return Err(located(at as usize, 1, hint));
        }
        return Err(Diag::new(file, "no component (function returning JSX) found"));
    };

    let (code, warnings) = match target {
        Target::Ssg => {
            let m = ssg::emit_module(&lowered.components, &lowered.module_stmts, &lowered.module_exprs);
            (m.code, m.errors)
        }
        Target::Hydrate => {
            let m =
                hydrate::emit_module(&lowered.components, &lowered.module_stmts, &lowered.module_exprs);
            (m.code, m.errors)
        }
        Target::HydrateHot => {
            let m =
                hydrate::emit_hot_module(&lowered.components, &lowered.module_stmts, &lowered.module_exprs);
            (m.code, m.errors)
        }
        Target::Test => {
            let m =
                hydrate::emit_module(&lowered.components, &lowered.module_stmts, &lowered.module_exprs);
            let server =
                ssg::emit_embedded(&lowered.components, &lowered.module_stmts, &lowered.module_exprs);
            (m.code + &server.code, m.errors.into_iter().chain(server.errors).collect())
        }
        Target::CsrHot => {
            let m = csr::emit_hot_module(&lowered.components, &lowered.module_stmts, &lowered.module_exprs);
            (m.code, m.errors)
        }
        Target::Csr => {
            let m = csr::emit_module(&lowered.components, &lowered.module_stmts, &lowered.module_exprs);
            (m.code, m.errors)
        }
    };
    let (code, map) = if let Some(prefix) = prefix {
        let mapped = sourcemap::finish(&code, &prefix, &source);
        // The Markdown front-end currently has no original-source mapping.
        // Expose its generated JSX honestly, rather than assigning JSX offsets
        // to unrelated positions in the original Markdown file.
        let source_name = if generated { format!("{file}?afw-jsx") } else { file.to_string() };
        let map = serde_json::json!({
            "version": 3, "sources": [source_name], "sourcesContent": [source],
            "names": [], "mappings": mapped.mappings,
        });
        (mapped.code, Some(map))
    } else {
        (code, None)
    };
    Ok(CompiledModule { code, map, warnings })
}

/// Compile one module and print it. Source comes from `file` or, with `from_stdin`,
/// from stdin (then `file` is only the module id). Diagnostics go to stderr.
fn build(
    file: &str,
    as_component: bool,
    from_stdin: bool,
    target: Target,
    source_map: bool,
) -> ExitCode {
    let source = if from_stdin {
        let mut buf = String::new();
        if let Err(e) = io::stdin().read_to_string(&mut buf) {
            eprintln!("afw: cannot read stdin: {e}");
            return ExitCode::FAILURE;
        }
        buf
    } else {
        match std::fs::read_to_string(file) {
            Ok(s) => s,
            Err(e) => {
                eprintln!("afw: cannot read {file}: {e}");
                return ExitCode::FAILURE;
            }
        }
    };

    match compile_module(file, source, as_component, target, source_map) {
        Ok(CompiledModule { code, map, warnings }) => {
            print!("{code}");
            if let Some(map) = map {
                let encoded = base64::engine::general_purpose::STANDARD.encode(map.to_string());
                println!("\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,{encoded}");
            }
            for w in &warnings {
                eprintln!("warning: {w}");
            }
            ExitCode::SUCCESS
        }
        Err(diag) => {
            eprint!("{}", diag.text());
            ExitCode::FAILURE
        }
    }
}

/// Long-lived compiler loop. Each request is a header line
/// `<id_len> <source_len> <component> <target>\n` (byte counts; `component` is the
/// flag `0`/`1`; `target` is the token `csr`/`ssg`/`hydrate`), immediately followed
/// by `id_len` bytes of module id and `source_len` bytes of source. Each reply is
/// `OK <len>\n<code>` on success or `ERR <len>\n<message>` on a compile error.
/// `serve --sourcemap` uses `MAP <len>\n{code,map}` success frames instead. The
/// server stays up either way. Lengths are byte counts so the payloads may contain
/// newlines (source, multi-line diagnostics). EOF ends the loop.
fn serve(source_map: bool) -> ExitCode {
    let stdin = io::stdin();
    let mut reader = stdin.lock();
    let stdout = io::stdout();
    let mut writer = stdout.lock();
    let mut header = String::new();

    loop {
        header.clear();
        match reader.read_line(&mut header) {
            Ok(0) => break, // EOF — toolchain closed the pipe.
            Ok(_) => {}
            Err(e) => {
                eprintln!("afwc serve: read error: {e}");
                return ExitCode::FAILURE;
            }
        }
        let line = header.trim_end_matches(['\r', '\n']);
        if line.is_empty() {
            continue;
        }

        let parts: Vec<&str> = line.split(' ').collect();
        let parsed = (parts.len() == 4)
            .then(|| {
                Some((
                    parts[0].parse::<usize>().ok()?,
                    parts[1].parse::<usize>().ok()?,
                    parts[2] == "1",
                    parts[3].to_string(),
                ))
            })
            .flatten();
        let Some((id_len, src_len, as_component, target_tok)) = parsed else {
            write_frame(&mut writer, false, format!("protocol error: bad header {line:?}").as_bytes());
            continue;
        };

        let mut id_buf = vec![0u8; id_len];
        let mut src_buf = vec![0u8; src_len];
        if reader.read_exact(&mut id_buf).is_err() || reader.read_exact(&mut src_buf).is_err() {
            break; // truncated request — pipe closed.
        }
        let id = String::from_utf8_lossy(&id_buf).into_owned();
        let source = String::from_utf8_lossy(&src_buf).into_owned();

        // `route-config` reads a folder's `_config.{js,ts}` render policy without running it:
        // `OK` with `{"render","data","paths","revalidate"}` (`null` = inherited).
        if target_tok == "route-config" {
            match afw_compiler::route_config::route_config(std::path::Path::new(&id), &source) {
                Ok(c) => write_frame(
                    &mut writer,
                    true,
                    serde_json::json!({ "render": c.render, "data": c.data, "paths": c.paths, "revalidate": c.revalidate }).to_string().as_bytes(),
                ),
                Err(e) => write_frame(&mut writer, false, Diag::at(&id, e.message, &source, e.offset, e.len).json().as_bytes()),
            }
            continue;
        }
        // `links` lists a module's internal links instead of compiling it, for the build's
        // broken-link check: `OK` with `{"links":[{"url","line","column"}]}`.
        if target_tok == "links" {
            let items: Vec<serde_json::Value> = afw_compiler::links::links(std::path::Path::new(&id), &source)
                .iter()
                .map(|l| serde_json::json!({ "url": l.url, "line": l.line, "column": l.column }))
                .collect();
            write_frame(&mut writer, true, serde_json::json!({ "links": items }).to_string().as_bytes());
            continue;
        }
        // `server-exports` lists a `.server` module's exports instead of compiling it
        // (docs/SERVER_FUNCTIONS.md): `OK` with `{"exports":[{"name","kind"}]}`.
        if target_tok == "server-exports" {
            match afw_compiler::server_exports::server_exports(std::path::Path::new(&id), &source) {
                Ok(exports) => {
                    let items: Vec<serde_json::Value> = exports
                        .iter()
                        .map(|e| serde_json::json!({ "name": e.name, "kind": e.kind.map(|k| k.as_str()) }))
                        .collect();
                    write_frame(&mut writer, true, serde_json::json!({ "exports": items }).to_string().as_bytes());
                }
                Err(e) => write_frame(&mut writer, false, Diag::at(&id, e.message, &source, e.offset, e.len).json().as_bytes()),
            }
            continue;
        }
        // The serve protocol's 4th field selects the codegen backend by token; an
        // unknown token falls back to CSR (the safe default).
        let target = match target_tok.as_str() {
            "csr-hot" => Target::CsrHot,
            "ssg" => Target::Ssg,
            "hydrate" => Target::Hydrate,
            "hydrate-hot" => Target::HydrateHot,
            "test" => Target::Test,
            _ => Target::Csr,
        };
        match compile_module(&id, source, as_component, target, source_map) {
            // Warnings are non-fatal, so the success frame omits them — but they
            // still have to reach the developer. The toolchain inherits this process's
            // stderr, so printing them here is what surfaces a diagnostic (a view that
            // can't be adopted, say) in `afw build` / `afw dev` output; dropping them
            // made every such fallback silent, since the CLI only ever runs `afwc serve`.
            Ok(CompiledModule { code, map, warnings }) => {
                // One line per distinct diagnostic: a module with eight spread props
                // reports the same unsupported shape eight times, which is noise.
                let mut seen = std::collections::BTreeSet::new();
                for w in &warnings {
                    if seen.insert(w.as_str()) {
                        eprintln!("warning: {id}: {w}");
                    }
                }
                if let Some(map) = map {
                    let payload = serde_json::json!({ "code": code, "map": map }).to_string();
                    write_status_frame(&mut writer, "MAP", payload.as_bytes());
                } else {
                    write_frame(&mut writer, true, code.as_bytes());
                }
            }
            // An error frame carries the diagnostic as JSON — file, message, line,
            // column, code frame — so the dev server can show the position instead of
            // re-parsing a prose string (the reply protocol is machine-to-machine; the
            // terminal rendering is `Diag::text`, used by `afwc build`).
            Err(diag) => write_frame(&mut writer, false, diag.json().as_bytes()),
        }
    }
    ExitCode::SUCCESS
}

/// Write one length-prefixed reply frame and flush so the toolchain can read it.
fn write_frame<W: Write>(w: &mut W, ok: bool, payload: &[u8]) {
    write_status_frame(w, if ok { "OK" } else { "ERR" }, payload);
}

fn write_status_frame<W: Write>(w: &mut W, status: &str, payload: &[u8]) {
    let _ = writeln!(w, "{status} {}", payload.len());
    let _ = w.write_all(payload);
    let _ = w.flush();
}
