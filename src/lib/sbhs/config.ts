// SBHS Student Portal connection settings. The App ID (Client ID) is a public identifier.
// The App Secret never goes here or anywhere in browser code.
// This is the ID built in for everyone; Settings can override it in one browser.
export const SBHS_APP_ID: string = "";

export const SBHS = {
  authorize: "https://auth.sbhs.net.au/authorize",
  token: "https://auth.sbhs.net.au/token",
  api: "https://student.sbhs.net.au/api/",
  scope: "all-ro",
} as const;
