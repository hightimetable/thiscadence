// SBHS Student Portal connection settings for This Cadence's own registration in My SBHS Apps.
// The developer sets them once as deployment environment variables; students never supply them:
//   SBHS_CLIENT_ID     the app's Client ID (a public identifier)
//   SBHS_REDIRECT_URI  the exact return address registered with SBHS (optional)
//   SBHS_APP_SECRET    only when SBHS requires one; read on the server alone, never sent to a browser
export interface SbhsConfig {
  /** Empty when the developer has not configured the app yet. */
  clientId: string;
  /** Empty: this site's own /auth/callback. */
  redirectUri: string;
}

/** Reads the public sign-in settings from the deployment environment. The secret is never part of it. */
export function resolveSbhsConfig(env: Record<string, string | undefined>): SbhsConfig {
  const clientId = (env["SBHS_CLIENT_ID"] ?? env["VITE_SBHS_CLIENT_ID"] ?? "").trim();
  const redirect = (env["SBHS_REDIRECT_URI"] ?? env["VITE_SBHS_REDIRECT_URI"] ?? "").trim();
  let redirectUri = "";
  try {
    if (redirect && new URL(redirect).protocol === "https:") redirectUri = redirect;
  } catch {
    // An unusable address is ignored; the site's own /auth/callback is used instead.
  }
  return { clientId, redirectUri };
}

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
