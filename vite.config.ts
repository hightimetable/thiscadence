// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Cloudflare Pages build only (Cloudflare sets CF_PAGES there). The build writes its own Wrangler
// file, which switches off the dashboard's plain variables, so the public sign-in settings for
// https://thiscadence.pages.dev go into that file here. Neither value is a secret; never add
// SBHS_APP_SECRET here.
const onCloudflarePages = process.env["CF_PAGES"] === "1" || process.env["NITRO_PRESET"] === "cloudflare-pages";
const pagesVars = {
  SBHS_CLIENT_ID: "01m8x8f1vxf0n9eyxs8ejf24xd",
  SBHS_REDIRECT_URI: "https://thiscadence.pages.dev/auth/callback",
};
// Kept in a variable: the config's own types don't list `wrangler`, though the build passes it on.
const pagesNitro = { cloudflare: { nodeCompat: true, wrangler: { vars: pagesVars } } };

export default defineConfig({
  ...(onCloudflarePages ? { nitro: pagesNitro } : {}),
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
