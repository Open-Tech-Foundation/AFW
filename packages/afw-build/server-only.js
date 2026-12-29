// Server-only modules in browser code: `node:*`, `runtime:*` (ES-Runtime) and Node's bare
// names. No browser has them. esdev leaves such an import in the bundle, so the page never
// loads; Vite puts an empty stub in its place, so it fails when it is used. Either way the
// file, with whatever secrets it holds, is in the public bundle. Both plugins fail the build
// instead, with one message. A dynamic import behind a check is fine.

const NODE_NAMES = [
  "async_hooks", "child_process", "cluster", "crypto", "dgram", "dns", "dns/promises", "fs", "fs/promises", "http", "http2",
  "https", "inspector", "module", "net", "os", "path", "perf_hooks", "readline", "stream", "tls", "util", "v8", "vm",
  "worker_threads", "zlib",
];

/** A specifier only a server has. A bare name may also be an npm package: ask the resolver. */
export const SERVER_ONLY_IMPORT = new RegExp(`^(?:(?:node|runtime):.+|${NODE_NAMES.join("|")})$`);

/**
 * The build error for `found`: `[{ source, importers }]`, a server-only specifier and the
 * files that import it. Files under `root` are shown relative to it.
 */
export function serverOnlyImportError(found, root = "") {
  const show = (file) => (root && file.startsWith(`${root}/`) ? file.slice(root.length + 1) : file);
  const lines = found.map(({ source, importers }) => `  "${source}"${importers.length ? `, imported by ${importers.map(show).sort().join(", ")}` : ""}`);
  return `Browser code imports modules that only a server has:\n${lines.join("\n")}\n` +
    "Move the code that needs them to a *.server.js file, a loader or an API route, so it stays out of the browser.";
}
