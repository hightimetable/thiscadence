import { describe, expect, it } from "vitest";

import { buildAuthorizeUrl } from "@/lib/sbhs/config";
import { monthsBetween } from "@/lib/time";

describe("SBHS sign-in request", () => {
  it("asks the official SBHS page for a read-only authorization code with PKCE", () => {
    const url = new URL(
      buildAuthorizeUrl({ clientId: "bellwise_app", redirectUri: "https://bellwise.example/auth/callback", state: "st4te", challenge: "ch4llenge" }),
    );

    expect(url.origin + url.pathname).toBe("https://auth.sbhs.net.au/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: "bellwise_app",
      redirect_uri: "https://bellwise.example/auth/callback",
      scope: "all-ro",
      state: "st4te",
      code_challenge: "ch4llenge",
      code_challenge_method: "S256",
    });
  });
});

describe("school calendar range", () => {
  it("loads each month a range touches once, across a year end", () => {
    expect(monthsBetween("2026-12-01", "2026-12-15")).toEqual(["2026-12"]);
    expect(monthsBetween("2026-11-30", "2027-01-10")).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});
