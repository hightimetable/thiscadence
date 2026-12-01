// SBHS Student Portal connection settings. The App ID is a public identifier.
// The App Secret never goes here or anywhere in browser code.
export const SBHS_APP_ID: string = "";

export const SBHS = {
  authorize: "https://auth.sbhs.net.au/authorize",
  token: "https://auth.sbhs.net.au/token",
  api: "https://student.sbhs.net.au/api/",
  scope: "all-ro",
} as const;

export const isSbhsConfigured = () => SBHS_APP_ID.trim() !== "";
