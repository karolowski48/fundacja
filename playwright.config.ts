import { defineConfig, devices } from "@playwright/test";

// Tests run against the static export (out/), exactly what Cloudflare Pages will serve.
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    // use the locally installed Chrome instead of downloading a bundled browser
    channel: "chrome",
    // the cookie notice is already closed, so it never covers what a test clicks;
    // tests of the notice itself start with empty storage (a11y.spec.ts → "cookie notice")
    storageState: {
      cookies: [],
      origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "cookie-notice", value: "1" }] }],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: {
    command: "npx serve out -l 4173",
    url: "http://localhost:4173",
    reuseExistingServer: true,
  },
});
