import { describe, expect, it } from "vitest";

import { buildAuthorizeUrl, resolveSbhsConfig } from "@/lib/sbhs/config";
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

describe("SBHS sign-in settings", () => {
  it("is not configured until the deployment has a Client ID", () => {
    expect(resolveSbhsConfig({}).clientId).toBe("");
    expect(resolveSbhsConfig({ SBHS_CLIENT_ID: "   " }).clientId).toBe("");
  });

  it("takes the Client ID and return address from the deployment, and never the secret", () => {
    expect(
      resolveSbhsConfig({
        SBHS_CLIENT_ID: " bellwise_app ",
        SBHS_REDIRECT_URI: "https://bellwise.example/auth/callback",
        SBHS_APP_SECRET: "keep-me-on-the-server",
      }),
    ).toEqual({ clientId: "bellwise_app", redirectUri: "https://bellwise.example/auth/callback" });
  });

  it("falls back to the site's own callback when the return address is unusable", () => {
    expect(resolveSbhsConfig({ SBHS_CLIENT_ID: "bellwise_app", SBHS_REDIRECT_URI: "not a url" }).redirectUri).toBe("");
  });
});

describe("school calendar range", () => {
  it("loads each month a range touches once, across a year end", () => {
    expect(monthsBetween("2026-12-01", "2026-12-15")).toEqual(["2026-12"]);
    expect(monthsBetween("2026-11-30", "2027-01-10")).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});
