# {{name}}

An [AFW](https://afw.opentechf.org) app on esdev and ES-Runtime: pages rendered on the server by default, with a prebuilt page (`/about`) and a section rendered in the browser (`/dashboard`), with a server on ES-Runtime.

| Command | What it does |
| --- | --- |
| `{{pm}} run dev` | Start the dev server |
| `{{pm}} run build` | Build for production |
| `{{pm}} run start` | Run the built server on ES-Runtime, on port 3000 (another `PORT` needs the same port in `--allow-listen`). Behind an HTTPS proxy, set `ORIGIN` to the public origin |
| `{{pm}} run test` | Run the tests with esdev |
| `{{pm}} run typecheck` | Check types |

- Pages live in `app/`: `app/about/page.md` is served at `/about`.
- `app/_config.ts` sets how pages render (`server`, `static` or `client`); a folder's own `_config.ts` changes it for that folder.
- Component tests live in `tests/ui/`, server tests (API routes, loaders) in `tests/server/`.
- On the server: API routes (`app/api/hello/route.ts`), middleware (`app/_middleware.ts`), a loader (`app/todos/loader.ts`) and server functions (`app/todos/todos.server.ts`), which components call like async functions.
- In production the server gets only the access the `start` script in `package.json` names. For a database or another API, add its address and your variables there: `--allow-net=db.example.com:5432` and `DATABASE_URL` in `--allow-env`. A variable that is not listed reads as `undefined`.
- Built with the [UI kit](https://afw.opentechf.org/ui): `app/layout.tsx` holds the app's frame and navigation, and `app/global.css` its theme.
