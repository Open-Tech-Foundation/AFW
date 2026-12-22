// Unit tests for the SSG shell-injection + server-entry helpers used by
// `runPrerender`. These are pure string functions — the glue that turns a render
// result into a full HTML document.

import { describe, expect, test } from "./harness.js";

import {
  afwAliases,
  injectHead,
  injectMarkup,
  searchProviderWarning,
  modulepreloadTags,
  serverEntrySource,
  stampHydrateSentinel,
  stampRenderedPath,
  withHtmlLang,
} from "../../site/shared.js";

const SHELL =
  `<!doctype html><html><head>\n<title>Default</title>\n</head>` +
  `<body><div id="app"></div></body></html>`;

describe("injectMarkup", () => {
  test("fills the empty #app container with rendered markup", () => {
    const out = injectMarkup(SHELL, "<h1>Hi</h1>");
    expect(out).toContain(`<div id="app"><h1>Hi</h1></div>`);
  });

  test("matches an #app with extra attributes and inner whitespace", () => {
    const shell = `<body><div id="app" class="root">\n  </div></body>`;
    expect(injectMarkup(shell, "<p>x</p>")).toContain(`<div id="app" class="root"><p>x</p></div>`);
  });

  test("leaves the shell untouched when there is no #app", () => {
    const shell = `<body><main></main></body>`;
    expect(injectMarkup(shell, "<p>x</p>")).toBe(shell);
  });

  test("keeps `$` sequences literal (e.g. a formatted price, not a back-reference)", () => {
    // "$189.00" contains "$1" — a string replacement would expand it to capture group 1.
    const out = injectMarkup(SHELL, `<p class="price">$189.00</p>`);
    expect(out).toContain(`<div id="app"><p class="price">$189.00</p></div>`);
    // And the i18n French form with a trailing "$US".
    expect(injectMarkup(SHELL, `<p>189,00 $US</p>`)).toContain(`<p>189,00 $US</p>`);
  });
});

describe("injectHead", () => {
  test("inserts head tags before </head>", () => {
    const out = injectHead(SHELL, `<meta name="description" content="d">`);
    expect(out).toContain(`<meta name="description" content="d">\n</head>`);
  });

  test("drops the shell's default <title> when the route supplies its own", () => {
    const out = injectHead(SHELL, "<title>Route</title>");
    expect(out).toContain("<title>Route</title>");
    expect(out).not.toContain("<title>Default</title>");
  });

  test("keeps the shell's <title> when the route head has none", () => {
    const out = injectHead(SHELL, `<link rel="canonical" href="/x">`);
    expect(out).toContain("<title>Default</title>");
    expect(out).toContain(`<link rel="canonical" href="/x">`);
  });

  test("returns the shell unchanged for empty head", () => {
    expect(injectHead(SHELL, "")).toBe(SHELL);
  });

  test("keeps `$` literal in head content (e.g. a price in a meta description)", () => {
    const out = injectHead(SHELL, `<meta name="description" content="from $189.00">`);
    expect(out).toContain(`content="from $189.00">`);
  });

  test("drops the shell's static SEO tags so the page's own replace them", () => {
    const shell = `<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="description" content="shell">
<meta property="og:title" content="shell"><meta name='twitter:card' content="summary">
<link rel="canonical" href="/"><link rel="stylesheet" href="/a.css">
<script type="application/ld+json">{"@type":"WebSite"}</script>
<script type="module" src="/entry.js"></script>
</head><body></body></html>`;
    const out = injectHead(shell, `<meta name="description" content="page">`);
    expect(out).not.toContain("shell");
    expect(out).not.toContain("twitter:card");
    expect(out).not.toContain(`rel="canonical"`);
    expect(out).not.toContain("WebSite");
    expect(out).toContain(`content="page"`);
    // Charset, viewport, stylesheets and executable scripts stay, as on the client.
    expect(out).toContain(`<meta charset="utf-8">`);
    expect(out).toContain(`name="viewport"`);
    expect(out).toContain(`href="/a.css"`);
    expect(out).toContain(`src="/entry.js"`);
    expect(out).toContain("<body></body>");
  });
});

describe("withHtmlLang (i18n)", () => {
  test("replaces an existing <html lang>", () => {
    expect(withHtmlLang(`<html lang="en"><body></body></html>`, "fr")).toContain(`<html lang="fr">`);
  });

  test("adds lang when the shell has none", () => {
    expect(withHtmlLang(`<html><body></body></html>`, "ja")).toContain(`<html lang="ja">`);
  });

  test("is a no-op without a locale", () => {
    const shell = `<html lang="en"></html>`;
    expect(withHtmlLang(shell, null)).toBe(shell);
  });
});

describe("stampRenderedPath", () => {
  test("records the rendered route on a bare sentinel", () => {
    const shell = `<body><div id="app" data-afw-hydrate></div></body>`;
    expect(stampRenderedPath(shell, "/docs/x")).toContain(`<div id="app" data-afw-hydrate="/docs/x">`);
  });

  test("replaces a previously stamped route and escapes attribute characters", () => {
    const shell = `<div id="app" class="root" data-afw-hydrate="/old"></div>`;
    expect(stampRenderedPath(shell, '/a"b&c')).toBe(`<div id="app" class="root" data-afw-hydrate="/a&quot;b&amp;c"></div>`);
  });

  test("leaves a CSR shell without a sentinel untouched", () => {
    const shell = `<div id="app"></div>`;
    expect(stampRenderedPath(shell, "/docs/x")).toBe(shell);
  });
});

describe("stampHydrateSentinel", () => {
  test("adds the data-afw-hydrate sentinel to #app", () => {
    expect(stampHydrateSentinel(SHELL)).toContain(`<div id="app" data-afw-hydrate>`);
  });

  test("preserves existing #app attributes", () => {
    const shell = `<body><div id="app" class="root"></div></body>`;
    expect(stampHydrateSentinel(shell)).toContain(`<div id="app" class="root" data-afw-hydrate>`);
  });

  test("is idempotent — never double-stamps", () => {
    const once = stampHydrateSentinel(SHELL);
    expect(stampHydrateSentinel(once)).toBe(once);
  });

  test("leaves a shell without #app untouched", () => {
    const shell = `<body><main></main></body>`;
    expect(stampHydrateSentinel(shell)).toBe(shell);
  });

  test("the stamped #app still accepts injected markup", () => {
    const stamped = stampHydrateSentinel(SHELL);
    expect(injectMarkup(stamped, "<h1>Hi</h1>")).toContain(
      `<div id="app" data-afw-hydrate><h1>Hi</h1></div>`,
    );
  });
});

describe("serverEntrySource", () => {
  test("eager-imports every page, registers the route map, and re-exports the render API", () => {
    const src = serverEntrySource(["/app/page.jsx", "/app/about/page.jsx"]);
    expect(src).toContain(`import * as p0 from "/app/page.jsx";`);
    expect(src).toContain(`import * as p1 from "/app/about/page.jsx";`);
    expect(src).toContain(`["/app/page.jsx"]: p0,`);
    expect(src).toContain(`["/app/about/page.jsx"]: p1,`);
    expect(src).toContain(`import { clientRoute, registerRoutes, registerStaticPaths } from "@opentf/afw/server";`);
    expect(src).toContain(`renderRoute, renderHead, collectRoutePaths`);
    // resolveMetadata is re-exported so the CSR build can resolve the root layout's
    // route-independent head via resolveLayoutShellHead.
    expect(src).toContain(`resolveMetadata`);
  });

  test("configures the server-side router with i18n so prefixes match", () => {
    const src = serverEntrySource(["/app/page.jsx"], { locales: ["en", "fr"], defaultLocale: "en" });
    expect(src).toContain(`import { clientRoute, registerRoutes, registerStaticPaths, configureI18n } from "@opentf/afw/server";`);
    expect(src).toContain(`configureI18n({"locales":["en","fr"],"defaultLocale":"en"});`);
  });

  test("client route files are registered, never imported, and config paths are registered", () => {
    const src = serverEntrySource(["/app/page.jsx", "/app/admin/page.jsx", "/app/posts/[slug]/page.jsx"], null, {
      clientFiles: new Set(["/app/admin/page.jsx"]),
      staticPaths: [["/posts/[slug]", "/app/posts/[slug]/_config.js"]],
    });
    expect(src).not.toContain(`from "/app/admin/page.jsx"`);
    expect(src).toContain(`["/app/admin/page.jsx"]: clientRoute(),`);
    expect(src).toContain(`["/app/page.jsx"]: p0,`);
    expect(src).toContain(`import sp0 from "/app/posts/[slug]/_config.js";`);
    expect(src).toContain(`registerStaticPaths({\n  ["/posts/[slug]"]: sp0.paths,\n});`);
  });

  test("omits configureI18n when i18n is absent", () => {
    const src = serverEntrySource(["/app/page.jsx"]);
    expect(src).not.toContain("configureI18n");
  });
});

describe("modulepreloadTags", () => {
  test("renders one link per chunk", () => {
    expect(modulepreloadTags(["/assets/a.js", "/assets/b.js"])).toBe(
      `<link rel="modulepreload" href="/assets/a.js">\n<link rel="modulepreload" href="/assets/b.js">`,
    );
  });

  test("empty/missing input renders nothing (so callers can append unconditionally)", () => {
    expect(modulepreloadTags([])).toBe("");
    expect(modulepreloadTags(undefined)).toBe("");
  });
});

describe("searchProviderWarning", () => {
  test("warns for a provider other than afw", () => {
    expect(searchProviderWarning({ docs: { search: { provider: "pagefind" } } })).toContain('"pagefind" is not supported');
  });

  test("stays quiet for afw or no provider", () => {
    expect(searchProviderWarning({ docs: { search: { provider: "afw" } } })).toBe(null);
    expect(searchProviderWarning({ docs: {} })).toBe(null);
    expect(searchProviderWarning(undefined)).toBe(null);
  });
});

describe("afwAliases", () => {
  test("pins every runtime export of the package, longer subpaths first", async () => {
    const root = new URL("../../../afw/index.js", import.meta.url).pathname;
    const aliases = await afwAliases(root);
    const keys = Object.keys(aliases);
    expect(aliases["@opentf/afw"]).toBe(root);
    expect(aliases["@opentf/afw/signals"].endsWith("/afw/core/signals.js")).toBe(true);
    expect(aliases["@opentf/afw/server"].endsWith("/afw/server/index.js")).toBe(true);
    expect(keys.indexOf("@opentf/afw/server/adapters/node") < keys.indexOf("@opentf/afw/server")).toBe(true);
    expect(keys.at(-1)).toBe("@opentf/afw");
    // Types-only exports have no runtime file.
    expect("@opentf/afw/jsx-runtime" in aliases).toBe(false);
  });
});
