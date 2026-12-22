//! AFW compiler — Stages 1–4 (see `ARCHITECTURE.md` §3).
//!
//!   source -> (1) parse -> AST
//!          -> (2) bind/resolve -> Semantic Model
//!          -> (3) lower -> domain-specific IRs (afw_ir)
//!          -> (4) codegen -> backend modules
//!
//! Status: foundation. Stages 1–3 (parse, bind/resolve, lower to View IR) are
//! implemented; Stage 4 (codegen) is a stub. The IR types they target already
//! exist in `afw_ir`.

pub use afw_ir;

/// Stage 0 (front-end): lower `.mdx`/`.md` to JSX source for the pipeline below.
pub mod mdx;

/// Stage 1: Parse — source text → AST. Backed by oxc.
pub mod parse;

/// Stage 2: Bind / Resolve into the Semantic Model.
pub mod semantic;

/// Stage 3: Lower the Semantic Model into the domain-specific IRs.
pub mod lower;

/// `children` as a value in a page or layout, rewritten to the slot before lowering.
pub mod slots;

/// Stage 4: Codegen — IR consumers per target (CSR / Hydrate / SSG / SSR / API).
pub mod codegen;

/// Module graph (§5.2): module → dependency edges + fingerprints, for on-demand
/// compilation and precise incremental rebuilds.
pub mod graph;

/// Source provenance and version-3 source-map emission.
pub mod sourcemap;

/// The internal links a module writes out, for the build's broken-link check.
pub mod links;

/// The exports of a `*.server` module and which are server functions.
pub mod route_config;
pub mod server_exports;
