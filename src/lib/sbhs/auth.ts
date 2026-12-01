// Authentication service: OAuth 2.0 Authorization Code flow with PKCE.
// The student signs in on the official SBHS page; Synchron never sees their password.
import { createStore } from "../store";
import { SBHS, SBHS_APP_ID } from "./config";
import { sbhsToken } from "./token.functions";

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
}

function cleanTokens(raw: unknown): Tokens | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const accessToken = o["accessToken"];
  const refreshToken = o["refreshToken"];
  const expiresAt = o["expiresAt"];
  if (typeof accessToken !== "string" || typeof expiresAt !== "number") return null;
  return { accessToken, refreshToken: typeof refreshToken === "string" ? refreshToken : null, expiresAt };
}

/** Kept only in this browser, and never included in exports. */
export const tokensStore = createStore<Tokens | null>("sbhs.tokens", null, cleanTokens, false);

export interface SbhsSettings {
  clientId: string;
  redirectUri: string;
}

function cleanSettings(raw: unknown): SbhsSettings {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const text = (x: unknown) => (typeof x === "string" ? x.trim().slice(0, 500) : "");
  return { clientId: text(o["clientId"]), redirectUri: text(o["redirectUri"]) };
}

/** Connection settings typed into Settings. Empty values fall back to the built-in ones. */
export const sbhsSettingsStore = createStore<SbhsSettings>("sbhs.settings", { clientId: "", redirectUri: "" }, cleanSettings, false);

/** True after SBHS ended the session itself (expired or revoked), until the student reconnects or disconnects. */
export const sessionEndedStore = createStore<boolean>("sbhs.ended", false, (raw) => raw === true, false);

export class AuthError extends Error {}

export const effectiveClientId = (settings: SbhsSettings) => settings.clientId.trim() || SBHS_APP_ID.trim();
export const defaultRedirectUri = () => `${window.location.origin}/auth/callback`;

const VERIFIER_KEY = "synchron.sbhs.verifier";
const STATE_KEY = "synchron.sbhs.state";

function base64Url(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const randomString = (bytes: number) => base64Url(crypto.getRandomValues(new Uint8Array(bytes)));

const clientId = () => effectiveClientId(sbhsSettingsStore.get());

/** Must match the address registered with SBHS exactly. */
export const redirectUri = () => sbhsSettingsStore.get().redirectUri.trim() || defaultRedirectUri();

/** Sends the student to the official SBHS sign-in and consent page. */
export async function startLogin(): Promise<void> {
  if (!clientId()) throw new AuthError("Add your SBHS Client ID in Settings first.");
  const verifier = randomString(48);
  const state = randomString(16);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);
  const url = new URL(SBHS.authorize);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId(),
    redirect_uri: redirectUri(),
    scope: SBHS.scope,
    state,
    code_challenge: base64Url(new Uint8Array(digest)),
    code_challenge_method: "S256",
  }).toString();
  window.location.assign(url.toString());
}

/** Finishes sign-in after SBHS sends the student back. */
export async function completeLogin(code: string, state: string): Promise<void> {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  if (!verifier || !expected || expected !== state) {
    throw new AuthError("This sign-in link is no longer valid. Please connect again from Settings.");
  }
  const res = await sbhsToken({ data: { grant: "code", clientId: clientId(), code, verifier, redirectUri: redirectUri() } });
  if (!res.ok) {
    throw new AuthError(
      res.error === "invalid_client" || res.error === "unauthorized_client"
        ? "SBHS didn't recognise this app. Check the Client ID and return address in Settings against your SBHS app registration."
        : res.error === "unreachable"
          ? "Couldn't reach SBHS sign-in. Try again in a moment."
          : `SBHS didn't complete the sign-in (${res.error}).`,
    );
  }
  sessionEndedStore.set(false);
  tokensStore.set({
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
    expiresAt: Date.now() + res.expiresIn * 1000,
  });
}

export function disconnect() {
  tokensStore.set(null);
  sessionEndedStore.set(false);
}

/** SBHS no longer accepts the saved sign-in (expired or revoked): forget it and say so. */
export function endSession() {
  tokensStore.set(null);
  sessionEndedStore.set(true);
}

let refreshing: Promise<Tokens> | null = null;

async function refresh(): Promise<Tokens> {
  const current = tokensStore.get();
  if (!current?.refreshToken) {
    endSession();
    throw new AuthError("Your SBHS session has ended. Reconnect your account in Settings.");
  }
  const res = await sbhsToken({ data: { grant: "refresh", clientId: clientId(), refreshToken: current.refreshToken } });
  if (!res.ok) {
    if (res.status >= 400 && res.status < 500) {
      endSession();
      throw new AuthError("Your SBHS session has ended. Reconnect your account in Settings.");
    }
    throw new Error("Couldn't reach SBHS sign-in. Try again in a moment.");
  }
  // Refresh tokens rotate: keep the new one whenever SBHS issues it.
  const next: Tokens = {
    accessToken: res.accessToken,
    refreshToken: res.refreshToken ?? current.refreshToken,
    expiresAt: Date.now() + res.expiresIn * 1000,
  };
  tokensStore.set(next);
  return next;
}

/** A valid access token, refreshed first when it is about to expire. */
export async function getAccessToken(force = false): Promise<string> {
  const tokens = tokensStore.get();
  if (!tokens) throw new AuthError("Connect your SBHS account in Settings.");
  if (!force && tokens.expiresAt - Date.now() > 60_000) return tokens.accessToken;
  refreshing ??= refresh().finally(() => {
    refreshing = null;
  });
  return (await refreshing).accessToken;
}
