// SBHS Student Portal connection settings. The App ID (Client ID) is a public identifier.
// The App Secret never goes here or anywhere in browser code.
// Both values below are this app's own registration in My SBHS Apps, the same for every student.
// Set them once here, or as VITE_SBHS_CLIENT_ID / VITE_SBHS_REDIRECT_URI in the deployment's environment.
const env = import.meta.env as Record<string, string | undefined>;
export const SBHS_APP_ID: string = (env["VITE_SBHS_CLIENT_ID"] ?? "").trim() || "";

/** The exact return address registered with SBHS. Empty: this site's own /auth/callback. */
export const SBHS_REDIRECT_URI: string = (env["VITE_SBHS_REDIRECT_URI"] ?? "").trim() || "";

/** False until the developer has added the Client ID; students can never supply it. */
export const SBHS_CONFIGURED = SBHS_APP_ID.trim() !== "";

export const SBHS = {
  authorize: "https://auth.sbhs.net.au/authorize",
  token: "https://auth.sbhs.net.au/token",
  api: "https://student.sbhs.net.au/api/",
  scope: "all-ro",
} as const;

/** The official SBHS sign-in address for an Authorization Code + PKCE request. */
export function buildAuthorizeUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string }): string {
  const url = new URL(SBHS.authorize);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    scope: SBHS.scope,
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}
