// Runs after `next build` (npm run build). A page switched off in content/settings.json still gets a
// "not found" HTML file from the static export, which Cloudflare Pages would serve with status 200.
// Deleting its folder from out/ makes the address a real 404 (Cloudflare serves out/404.html).
// The fixture build (CONTENT_FIXTURES=1) keeps every page, like lib/content.ts.
import fs from "node:fs";

const settings = JSON.parse(fs.readFileSync("content/settings.json", "utf8"));
const fixtures = process.env.CONTENT_FIXTURES === "1";

const hidden = [{ dir: "out/polityka-prywatnosci", on: settings.showPrivacyPolicy === true }];

for (const page of hidden) {
  if (fixtures || page.on || !fs.existsSync(page.dir)) continue;
  fs.rmSync(page.dir, { recursive: true });
  console.log(`Removed ${page.dir} (switched off in content/settings.json)`);
}
