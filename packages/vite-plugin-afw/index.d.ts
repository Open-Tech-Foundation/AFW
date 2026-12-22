import type { Plugin } from "vite";

export interface AfwPluginOptions {
  /** Removed: set how pages render in `app/_config.js` (`defineRoute({ render })`). */
  mode?: never;
  /** The routes folder. A bare name is found beside the importing entry. Default `"app"`. */
  appDir?: string;
  /** Folders under `appDir` that hold no routes. */
  exclude?: string[];
  /** `false` drops the `@afw/routes` module. Default `true`. */
  routes?: boolean;
  /** Build `dist/server`: `"auto"` (default) when the app has API routes, middleware, loaders or server functions. */
  server?: boolean | "auto";
  /** Force one compiler backend (tests, custom builds). */
  target?: "csr" | "ssg" | "hydrate" | "test";
  /** Locale prefixes for server routes and rendered pages. */
  i18n?: { locales: string[]; defaultLocale?: string } | null;
  /**
   * Write `afw-routes.d.ts` beside `appDir`, so `Link`, `navigate()` and `href()` accept only
   * the app's pages. Updated as pages come and go. Default `false`.
   */
  typedRoutes?: boolean;
  /**
   * What a build does with internal links that no page or API route answers. Default `"warn"`;
   * `"error"` fails the build.
   */
  brokenLinks?: "warn" | "error" | "off";
  /** Paths the check accepts because something else answers them: `"/shop"`, `"/legacy/*"`. */
  ignoreLinks?: string[];
  /** The site's absolute URL, for canonical links and `sitemap.xml`. */
  baseUrl?: string;
}

/** AFW for Vite: compiles components, serves `@afw/routes`, runs server routes on Node. */
export default function afw(options?: AfwPluginOptions): Plugin;

/**
 * The project's AFW source packages: dependencies in `<root>/package.json` that declare
 * `@opentf/afw` as a peer or dependency (component libraries publishing JSX). The
 * plugin compiles them instead of pre-bundling them or loading them as they are.
 */
export function afwSourcePackages(root: string): Promise<string[]>;
