// Deployment settings for server code. Cloudflare hands variables and secrets to the worker as
// request bindings; `process.env` only mirrors them on newer compatibility dates, so read both.
import { getRequest } from "@tanstack/react-start/server";

export function deploymentEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  try {
    const request = getRequest() as { runtime?: { cloudflare?: { env?: unknown } } };
    const bindings = request.runtime?.cloudflare?.env;
    if (typeof bindings === "object" && bindings !== null) {
      for (const [key, value] of Object.entries(bindings)) {
        if (typeof value === "string") env[key] = value;
      }
    }
  } catch {
    // Outside a request there are no bindings; process.env is all there is.
  }
  return env;
}
