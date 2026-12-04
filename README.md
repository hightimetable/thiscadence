# This Cadence

This Cadence is an independent, open-source student dashboard for Sydney Boys High School (SBHS). Students sign in with their existing SBHS Student Portal account and see their day at a glance: timetable, bells, calendar, notices, awards and their own homework.

This Cadence is not an official SBHS product and is not affiliated with, or endorsed by, the school.

## Features

- **My day** – today's timetable with room changes and substitutes, the current lesson and a live countdown to the next bell
- **Calendar** – school diary events, term dates and personal events in month, week and agenda views
- **Homework** – a personal task list with due dates and subjects
- **Notices** – searchable daily notices with read tracking and year filtering
- **Awards** – participation points from SBHS alongside manually recorded entries
- **Clipboard** and **School links** – manually maintained trackers and shortcuts
- **Settings** – theme, account status, refresh, and backup, import and export of personal data
- **Demo preview** – every page can be explored with clearly labelled fictional data, without signing in

## Privacy

- School data is requested by the student's own browser, directly from the SBHS API. It is never stored, logged or cached on a server.
- The only server code that contacts SBHS is a stateless pass-through for the OAuth token exchange (`src/lib/sbhs/token.functions.ts`).
- Data a student creates (homework, personal events, links, settings) stays in that browser's local storage. There is no database.
- This Cadence never asks for an SBHS password; sign-in happens on the SBHS authentication page.
- The demo preview uses fictional data only, kept apart from real data, and makes no SBHS requests.

## Tech stack

- [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router, TanStack Query) with server-side rendering
- TypeScript (strict), Vite, Tailwind CSS v4, Radix UI primitives
- Zod for validating stored and imported data
- Vitest and Testing Library for tests
- Production build targeting the Cloudflare runtime

## Getting started

Requires [Bun](https://bun.sh) (Node.js with npm also works).

```sh
git clone <repository-url>
cd <repository-name>
bun install
bun run dev
```

Without SBHS configuration the app shows "SBHS login is not configured yet" and the demo preview remains available.

### Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the development server |
| `bun run build` | Create a production build |
| `bun run preview` | Serve the production build locally |
| `bun run test` | Run the test suite |
| `bun run lint` | Lint the code |
| `bun run format` | Format the code with Prettier |

## Configuration

This Cadence uses its own app registration with the SBHS Student Portal OAuth system. Configure it once in the deployment environment; students never enter these values.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SBHS_CLIENT_ID` | Yes | Client ID of the app registered with SBHS |
| `SBHS_REDIRECT_URI` | No | Registered return address. Defaults to `<origin>/auth/callback` |
| `SBHS_APP_SECRET` | No | App secret, if the registration has one. Read on the server only |

Keep these values out of the repository. For local development with Wrangler, put them in `.dev.vars`, which is ignored by Git.

## Deployment

This Cadence deploys to [Cloudflare Pages](https://pages.cloudflare.com) with Pages Functions; a static-only deployment cannot sign students in. On Cloudflare's build system the build detects Pages and writes `dist/` with a `_worker.js` server bundle.

| Pages setting | Value |
| --- | --- |
| Build command | `bun run build` (or `npm run build`) |
| Build output directory | `dist` |
| Compatibility flag (Production and Preview) | `nodejs_compat` — required, the server bundle does not start without it |
| Environment variable (optional) | `NITRO_PRESET` = `cloudflare-pages`, to force the Pages target |

The Pages build generates its own Wrangler configuration, so Cloudflare ignores plain-text variables entered in the dashboard. Set `SBHS_CLIENT_ID` and `SBHS_REDIRECT_URI` in `pagesVars` in `vite.config.ts` instead; they are public values and are applied only to Pages builds. Only encrypted secrets can be added under **Settings → Variables and Secrets**. The return address must match the SBHS registration exactly, for example `https://<project>.pages.dev/auth/callback`.

To try the Pages build locally:

```sh
NITRO_PRESET=cloudflare-pages bun run build
npx wrangler pages dev dist --compatibility-flags=nodejs_compat
```

## Project structure

```text
src/
  routes/        Pages (file-based routing) and the OAuth callback
  components/    App shell, session gate, timetable and shared UI
  lib/sbhs/      SBHS OAuth, API client, response adapters and demo data
  lib/           School-data queries, local stores, time and calendar logic
  test/          Unit and routing tests
```

Architecture rules for contributors are recorded in [`AGENTS.md`](AGENTS.md). The `.lovable/` folder and the marked block in `AGENTS.md` hold tooling configuration used to keep this repository in sync with its editor; leave them in place.

## Contributing

Issues and pull requests are welcome. Please run `bun run test` and `bun run lint` before opening a pull request, and never include real student data in code, tests, screenshots or issues.

## Licence

This Cadence is released under the [MIT License](LICENSE).
