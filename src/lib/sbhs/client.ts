// SBHS Student Portal API service: read-only GET requests, straight from the browser.
import { endSession, getAccessToken } from "./auth";
import { SBHS } from "./config";
import { isDemo } from "../store";

export class SbhsError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function sbhsGet(path: string, params: Record<string, string> = {}, auth = false): Promise<unknown> {
  // The demo preview shows made-up data only and never asks SBHS for anything.
  if (isDemo()) throw new SbhsError("The demo preview doesn't load data from SBHS.", 0);
  const url = new URL(path, SBHS.api);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  let refreshed = false;
  for (let attempt = 0; ; attempt++) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (auth) headers["Authorization"] = `Bearer ${await getAccessToken(refreshed)}`;

    let res: Response;
    try {
      res = await fetch(url, { headers });
    } catch {
      if (attempt < 2) {
        await wait(500 * 2 ** attempt);
        continue;
      }
      throw new SbhsError("Couldn't reach the SBHS Student Portal. Check your connection and try again.", 0);
    }
    if (res.status === 401 && auth && !refreshed) {
      refreshed = true; // the token may have expired early: refresh once and retry
      continue;
    }
    if (res.status === 401 && auth) {
      // Still refused with a fresh token: access was revoked on the SBHS side.
      endSession();
      throw new SbhsError("SBHS no longer lets This Cadence read your data. Reconnect SBHS to continue.", 401);
    }
    if (res.status === 401 || res.status === 403) {
      throw new SbhsError("SBHS didn't allow access to this. Try disconnecting in Settings and logging in again.", res.status);
    }
    if ((res.status >= 500 || res.status === 429) && attempt < 2) {
      await wait(500 * 2 ** attempt);
      continue;
    }
    if (!res.ok) throw new SbhsError(`The SBHS Student Portal returned an error (${res.status}).`, res.status);
    try {
      return (await res.json()) as unknown;
    } catch {
      throw new SbhsError("The SBHS Student Portal sent a reply This Cadence couldn't read.", res.status);
    }
  }
}
