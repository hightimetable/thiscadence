// Pass-through for the SBHS token exchange. Nothing is stored or logged here:
// tokens go straight back to the student's browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { resolveSbhsConfig, SBHS, type SbhsConfig } from "./config";
import { deploymentEnv } from "./env.server";

const input = z.union([
  z.object({
    grant: z.literal("code"),
    code: z.string().min(1).max(4000),
    verifier: z.string().min(43).max(128),
    redirectUri: z.string().url().max(500),
  }),
  z.object({ grant: z.literal("refresh"), refreshToken: z.string().min(1).max(4000) }),
]);

export type TokenResult =
  | { ok: true; accessToken: string; refreshToken: string | null; expiresIn: number }
  | { ok: false; status: number; error: string };

/** The app's public sign-in settings, read from the deployment environment at request time. */
export const getSbhsConfig = createServerFn({ method: "GET" }).handler(
  async (): Promise<SbhsConfig> => resolveSbhsConfig(deploymentEnv()),
);

export const sbhsToken = createServerFn({ method: "POST" })
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data }): Promise<TokenResult> => {
    // The Client ID always comes from the deployment, never from the caller.
    const env = deploymentEnv();
    const { clientId } = resolveSbhsConfig(env);
    if (!clientId) return { ok: false, status: 503, error: "not_configured" };
    const body = new URLSearchParams({ client_id: clientId });
    // Only set when the SBHS app is registered as confidential; it stays on the server.
    // A public browser app uses PKCE alone and needs no secret.
    const secret = env["SBHS_APP_SECRET"];
    if (secret) body.set("client_secret", secret);
    if (data.grant === "code") {
      body.set("grant_type", "authorization_code");
      body.set("code", data.code);
      body.set("code_verifier", data.verifier);
      body.set("redirect_uri", data.redirectUri);
    } else {
      body.set("grant_type", "refresh_token");
      body.set("refresh_token", data.refreshToken);
    }
    let res: Response;
    try {
      res = await fetch(SBHS.token, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body,
      });
    } catch {
      return { ok: false, status: 502, error: "unreachable" };
    }
    const json: unknown = await res.json().catch(() => null);
    const o = typeof json === "object" && json !== null ? (json as Record<string, unknown>) : {};
    const accessToken = o["access_token"];
    if (!res.ok || typeof accessToken !== "string") {
      const error = o["error"];
      return { ok: false, status: res.ok ? 502 : res.status, error: typeof error === "string" ? error : "token_error" };
    }
    const refreshToken = o["refresh_token"];
    const expiresIn = Number(o["expires_in"]);
    return {
      ok: true,
      accessToken,
      refreshToken: typeof refreshToken === "string" ? refreshToken : null,
      expiresIn: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600,
    };
  });
