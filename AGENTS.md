<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Synchron architecture rules

- SBHS API responses are fetched in the browser and never stored, logged or cached on a server. Why: SBHS API terms forbid central storage of student data.
- `src/lib/sbhs/token.functions.ts` is the only server code touching SBHS; it is a stateless pass-through for the token exchange and reads the optional `SBHS_APP_SECRET` from `process.env`. Why: the secret must never reach browser code.
- The SBHS Client ID and redirect URI come from `sbhsSettingsStore` in `src/lib/sbhs/auth.ts` (set in Settings), falling back to `SBHS_APP_ID` in `config.ts` and `<origin>/auth/callback`; the browser passes the Client ID to the token function. Tokens are never typed in or exported. Why: the app owner configures the registration without code changes, and only public identifiers are user-editable.
- When SBHS rejects a refreshed token or the refresh itself, call `endSession()` (not `disconnect()`), and read connection state through `useConnection()`. Why: the UI must tell an ended or revoked session apart from never having connected.
- Screens read school data only through hooks in `src/lib/school-data.ts`, which call `src/lib/sbhs/adapters.ts`; components never see raw SBHS responses. Why: keeps undocumented fields out of the UI.
- Adapters read only fields SBHS returns and throw on unrecognised shapes; demo content lives in `src/lib/sbhs/demo.ts` and is shown only when not connected, always with a `SourceBadge`. Why: sample data must never pass as school data.
- User-created data lives in localStorage stores in `src/lib/store.ts` (with zod cleaning on read and import); no database. Why: the product keeps student data on the device.
- Time-of-day logic uses Australia/Sydney via `src/lib/time.ts`, and time-dependent UI renders only after mount (`useNow`/`useToday`). Why: avoids SSR hydration mismatches and wrong-timezone lessons.
