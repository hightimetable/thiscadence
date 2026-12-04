// Authentication service: OAuth 2.0 Authorization Code flow with PKCE.
// The student signs in on the official SBHS page; This Cadence never sees their password.
import { createStore, setDemo } from "../store";
import { useEffect, useState } from "react";

import { buildAuthorizeUrl, type SbhsConfig } from "./config";
import { getSbhsConfig, sbhsToken } from "./token.functions";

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

/** When school data last loaded successfully in this browser (a time, not school data). */
export const lastSyncStore = createStore<number | null>("sbhs.lastSync", null, (raw) => (typeof raw === "number" ? raw : null), false);

/** True after SBHS ended the session itself (expired or revoked), until the student reconnects or disconnects. */
export const sessionEndedStore = createStore<boolean>("sbhs.ended", false, (raw) => raw === true, false);

export class AuthError extends Error {}


const VERIFIER_KEY = "cadence.sbhs.verifier";
const STATE_KEY = "cadence.sbhs.state";

function base64Url(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const randomString = (bytes: number) => base64Url(crypto.getRandomValues(new Uint8Array(bytes)));

export const NOT_CONFIGURED = "SBHS login is not configured yet. Please contact the app developer.";

let configRequest: Promise<SbhsConfig> | null = null;

/** The app's sign-in settings from the deployment, asked for once per page load. */
export function loadSbhsConfig(): Promise<SbhsConfig> {
  configRequest ??= getSbhsConfig().catch((e: unknown) => {
    configRequest = null;
    throw e;
  });
  return configRequest;
}

/** "loading" until the settings arrive; "unknown" when they couldn't be fetched. */
export function useSbhsConfigured(): "loading" | "configured" | "missing" | "unknown" {
  const [state, setState] = useState<"loading" | "configured" | "missing" | "unknown">("loading");
  useEffect(() => {
    let live = true;
    loadSbhsConfig().then(
      (c) => live && setState(c.clientId ? "configured" : "missing"),
      () => live && setState("unknown"),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** Must match the address registered with SBHS exactly. */
const redirectUriFor = (c: SbhsConfig) => c.redirectUri || `${window.location.origin}/auth/callback`;

/** Sends the student to the official SBHS sign-in and consent page. */
export async function startLogin(): Promise<void> {
  const config = await loadSbhsConfig().catch(() => {
    throw new AuthError("Couldn't start the SBHS sign-in. Please try again.");
  });
  if (!config.clientId) throw new AuthError(NOT_CONFIGURED);
  const verifier = randomString(48);
  const state = randomString(16);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);
  window.location.assign(
    buildAuthorizeUrl({ clientId: config.clientId, redirectUri: redirectUriFor(config), state, challenge: base64Url(new Uint8Array(digest)) }),
  );
}

/** Finishes sign-in after SBHS sends the student back. */
export async function completeLogin(code: string, state: string): Promise<void> {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  if (!verifier || !expected || expected !== state) {
    throw new AuthError("This sign-in link is no longer valid. Please log in again.");
  }
  const config = await loadSbhsConfig();
  const res = await sbhsToken({ data: { grant: "code", code, verifier, redirectUri: redirectUriFor(config) } });
  if (!res.ok) {
    throw new AuthError(
      res.error === "not_configured"
        ? NOT_CONFIGURED
        : res.error === "invalid_client" || res.error === "unauthorized_client"
        ? "SBHS didn't recognise This Cadence. Its Client ID or return address doesn't match the SBHS app registration."
        : res.error === "unreachable"
          ? "Couldn't reach SBHS sign-in. Try again in a moment."
          : `SBHS didn't complete the sign-in (${res.error}).`,
    );
  }
  setDemo(false); // a real sign-in always replaces the demo preview
  sessionEndedStore.set(false);
  tokensStore.set({
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
    expiresAt: Date.now() + res.expiresIn * 1000,
  });
}

/** Opens the demo preview: made-up data only, no sign-in, and nothing asked of SBHS. */
export function enterDemo() {
  if (tokensStore.get() !== null) return; // a signed-in student sees their own data, never the demo
  setDemo(true);
}

/** Leaves the demo preview and throws its data away. */
export function exitDemo() {
  setDemo(false);
  lastSyncStore.set(null);
}

export function disconnect() {
  tokensStore.set(null);
  sessionEndedStore.set(false);
  lastSyncStore.set(null);
}

/** SBHS no longer accepts the saved sign-in (expired or revoked): forget it and say so. */
export function endSession() {
  tokensStore.set(null);
  sessionEndedStore.set(true);
}

let refreshing: Promise<Tokens> | null = null;

/** The sign-in saved in this browser right now, including what another tab saved a moment ago. */
function latestTokens(): Tokens | null {
  try {
    const raw = window.localStorage.getItem("cadence.sbhs.tokens");
    if (raw !== null) return cleanTokens(JSON.parse(raw));
  } catch {
    // Storage unavailable: fall back to what this tab remembers.
  }
  return tokensStore.get();
}

/** One refresh at a time across every open tab: SBHS refresh tokens rotate, so a used one is dead. */
function withRefreshLock<T>(run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? (locks.request("cadence.sbhs.refresh", run) as Promise<T>) : run();
}

function refresh(): Promise<Tokens> {
  const seen = tokensStore.get();
  return withRefreshLock(async () => {
    const current = latestTokens();
    if (!current?.refreshToken) {
      endSession();
      throw new AuthError("Your SBHS session has ended. Reconnect SBHS to continue.");
    }
    // Another tab refreshed while this one waited: its tokens are the valid ones now.
    if (current.accessToken !== seen?.accessToken && current.expiresAt - Date.now() > 60_000) {
      tokensStore.set(current);
      return current;
    }
    const res = await sbhsToken({ data: { grant: "refresh", refreshToken: current.refreshToken } });
    if (!res.ok) {
      if (res.error !== "not_configured" && res.status >= 400 && res.status < 500) {
        endSession();
        throw new AuthError("Your SBHS session has ended. Reconnect SBHS to continue.");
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
  });
}

/** A valid access token, refreshed first when it is about to expire. */
export async function getAccessToken(force = false): Promise<string> {
  const tokens = tokensStore.get();
  if (!tokens) throw new AuthError("Log in with SBHS to continue.");
  if (!force && tokens.expiresAt - Date.now() > 60_000) return tokens.accessToken;
  refreshing ??= refresh().finally(() => {
    refreshing = null;
  });
  return (await refreshing).accessToken;
}
