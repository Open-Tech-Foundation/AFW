<div align="center">

# @opentf/afw-cli

***Static-generation helpers for custom AFW prerender scripts***

[Static generation guide](https://afw.opentechf.org/docs/deployment/static-generation) | [Changelog](https://github.com/Open-Tech-Foundation/afw/blob/main/packages/afw-cli/CHANGELOG.md) | [GitHub](https://github.com/Open-Tech-Foundation/afw)

</div>

<div align="right">

*An [Open Tech Foundation](https://opentechf.org/) project*

</div>

> [!IMPORTANT]
> **A new site does not need this package.** `@opentf/esdev-plugin-afw` prerenders static sites
> itself. Use this one for a prerender script of your own, or to keep an existing `ssg.js`
> working. To move off it, see
> [Upgrade from an `ssg.js` step](https://afw.opentechf.org/docs/deployment/static-generation).

An existing setup looks like this:

```json
{
  "plugins": [
    { "module": "@opentf/esdev-plugin-afw" },
    { "module": "@opentf/afw-cli/ssg", "export": "siteOutputPlugin",
      "options": { "target": "web", "prerenderTarget": "site-ssg", "root": "." } }
  ],
  "build": {
    "targets": {
      "web": { "entry": "index.html", "outDir": "dist" },
      "site-ssg": { "entry": "ssg.js", "out": "dist/ssg.js", "then": "run" }
    }
  }
}
```

`esdev build` bundles the site, then runs `ssg.js`, which prerenders every route
into the staged output. Only when every step succeeds does the new site replace the
old one. esdev 0.29 and later remove the step's own bundle (`dist/ssg.js`) once it
has run, so it is never deployed.

> [!NOTE]
> **Alpha.** The package keeps its historical name; the old `afw` executable and
> its `dev` / `build` / `serve` commands are retired in favour of `esdev`.

## Install

```sh
pnpm add -D @opentf/afw-cli @opentf/esdev-plugin-afw
pnpm add @opentf/afw
```

Requires esdev 0.34 or newer.

## The prerender step

`ssg.js` is a short script you own. It uses this package to:

| Step | Helpers |
| --- | --- |
| Find pages and loaders under `app/` | `discoverPages`, `discoverLoaders`, `assertNoRouteConflicts` |
| Read `afw.config.js` | `loadConfig` |
| Render each route into the shell `index.html` | `runPrerender`, `stampHydrateSentinel` |
| Bundle the loaders for the prerender | `emitLoaderBundle` |
| Bundle the server for a deploy adapter (`createHandler` in `dist/server/api.js`) | `emitApiBundle` |
| Hand results to the release hook | `writePrerenderReport` |

Pages with dynamic segments are skipped unless they export `getStaticPaths()`.

## The release hook

`siteOutputPlugin` runs in the staging area after prerendering and before the
site is published:

| Output | Source |
| --- | --- |
| Search index | `afwc docs index` over the prerendered HTML |
| RSS / Atom feeds | The blog section, when `afw.config.js` has one |
| `llms.txt`, `llms-full.txt` | Page titles and descriptions, for LLM context |

| Option | Purpose |
| --- | --- |
| `target` | The browser build target to post-process (e.g. `"web"`) |
| `prerenderTarget` | The prerender target that must run first |
| `root` | The site's source folder, relative to the working directory |

The hook never runs under `esdev start`. If indexing fails, the build fails and the
previous deployment stays live.

## Environment

| Variable | Effect |
| --- | --- |
| `AFWC_BIN` | Use this `afwc` executable for compilation and indexing |
| `EXCLUDE_ROUTES` | Comma-separated route folders the release hook skips (the starter `ssg.js` honours it too) |

## License

MIT — see [LICENSE](https://github.com/Open-Tech-Foundation/afw/blob/main/LICENSE).
