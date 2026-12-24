# {{name}}

An [AFW](https://afw.opentechf.org) app on esdev and ES-Runtime: pages prerendered to static HTML.

| Command | What it does |
| --- | --- |
| `{{pm}} run dev` | Start the dev server |
| `{{pm}} run build` | Build for production |
| `{{pm}} run preview` | Preview the production build |
| `{{pm}} run test` | Run the tests with esdev |

- Pages live in `app/`: `app/about/page.md` is served at `/about`.
- `app/_config.js` sets how pages render (`server`, `static` or `client`); a folder's own `_config.js` changes it for that folder.
- Component tests live in `tests/ui/`.
- Built with the [UI kit](https://afw.opentechf.org/ui): `app/layout.jsx` holds the app's frame and navigation, and `app/global.css` its theme.
