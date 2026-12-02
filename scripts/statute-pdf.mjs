// Statute PDF for the website: reads the owner's .docx, removes the founder's personal data
// (parents' names, PESEL, home address) and prints public/dokumenty/statut.pdf with Chrome (Playwright).
// Run: npm run statute -- "/path/to/statut.docx"
// The .docx itself never goes into the repo - it contains the personal data this script strips.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const source = process.argv[2];
if (!source || !fs.existsSync(source)) {
  console.error('Usage: npm run statute -- "/path/to/statut.docx"');
  process.exit(1);
}
const out = "public/dokumenty/statut.pdf";

const readPart = (name) => execFileSync("unzip", ["-p", source, `word/${name}`], { encoding: "utf8", maxBuffer: 1 << 26 });
const unescapeXml = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// --- list formats (numbering.xml): which (numId, level) is "1." and which is "a)" ---
const numbering = readPart("numbering.xml");
const abstracts = new Map();
for (const [, id, body] of numbering.matchAll(/<w:abstractNum [^>]*w:abstractNumId="(\d+)"[^>]*>(.*?)<\/w:abstractNum>/gs)) {
  const levels = new Map([...body.matchAll(/<w:lvl w:ilvl="(\d)"[^>]*>(.*?)<\/w:lvl>/gs)].map(([, l, b]) => [l, b.match(/<w:numFmt w:val="(\w+)"/)?.[1]]));
  abstracts.set(id, {
    levels,
    styleLink: body.match(/<w:styleLink w:val="([^"]+)"/)?.[1],
    numStyleLink: body.match(/<w:numStyleLink w:val="([^"]+)"/)?.[1],
  });
}
const nums = new Map();
for (const [, id, abs, body] of numbering.matchAll(/<w:num w:numId="(\d+)"[^>]*>\s*<w:abstractNumId w:val="(\d+)"\/>(.*?)<\/w:num>/gs)) {
  const overrides = new Map([...body.matchAll(/<w:lvlOverride w:ilvl="(\d)">(.*?)<\/w:lvlOverride>/gs)].map(([, l, b]) => [l, b.match(/<w:numFmt w:val="(\w+)"/)?.[1]]));
  nums.set(id, { abs, overrides });
}
function listFormat(numId, level) {
  const num = nums.get(numId);
  if (!num) return "decimal";
  if (num.overrides.get(level)) return num.overrides.get(level);
  let abs = abstracts.get(num.abs);
  if (abs?.numStyleLink) abs = [...abstracts.values()].find((a) => a.styleLink === abs.numStyleLink) ?? abs;
  return abs?.levels.get(level) ?? "decimal";
}

// --- paragraphs ---
const documentXml = readPart("document.xml");
const paragraphs = [...documentXml.split("<w:body>")[1].matchAll(/<w:p[ >].*?<\/w:p>/gs)].map(([p]) => {
  const props = p.match(/<w:pPr>(.*?)<\/w:pPr>/s)?.[1] ?? "";
  const text = [...p.matchAll(/<w:r[ >].*?<\/w:r>/gs)]
    .map(([r]) => (r.includes("<w:tab/>") ? " " : "") + [...r.matchAll(/<w:t[^>]*>(.*?)<\/w:t>/gs)].map((m) => m[1]).join(""))
    .join("");
  return {
    text: unescapeXml(text).replace(/[‎‏]/g, "").replace(/\s+/g, " ").trim(),
    numId: props.match(/<w:numId w:val="(\d+)"/)?.[1],
    level: props.match(/<w:ilvl w:val="(\d+)"/)?.[1] ?? "0",
    center: /<w:jc w:val="center"/.test(props),
  };
});

// --- personal data of the founder: "…, córka X i Y, PESEL: 00000000000, zamieszkała w … 00-000 Miasto," ---
const redact = (t) =>
  t.replace(/,\s*córk[aęi]\s+\S+\s+i\s+\S+,\s*PESEL:?\s*\d{11},\s*zamieszkał[aąey]\s+.+?\d{2}\s*-\s*\d{3}\s+[^,]+,/g, " (…),");
const forbidden = [/\d{11}/, /PESEL/i, /zamieszkał/i, /córk[aęi]\s/i, /\d{2}\s*-\s*\d{3}/];
for (const p of paragraphs) {
  p.text = redact(p.text);
  const hit = forbidden.find((re) => re.test(p.text));
  if (hit) throw new Error(`Personal data left after redaction (${hit}): "${p.text.slice(0, 120)}…" - extend redact() before publishing.`);
}

// --- structure: title, preamble, § sections with numbered paragraphs (ust.) and points (a, b, c) ---
const letters = "abcdefghijklmnopqrstuvwxyz";
let html = "";
let inSection = false;
let expectHeading = false;
let ust = 0;
let point = 0;
let openList = "";
const closeList = () => {
  if (openList === "points") html += "</ol></li>";
  if (openList) html += "</ol>";
  openList = "";
};
let titleDone = false;
let inSignature = false;

for (const p of paragraphs) {
  if (!p.text) continue;
  if (/^§\s*\d+/.test(p.text)) {
    closeList();
    if (inSection) html += "</section>";
    html += `<section><h2>${escapeHtml(p.text)}`;
    inSection = true;
    expectHeading = true;
    ust = 0;
    continue;
  }
  if (expectHeading && p.center) {
    html += `<span>${escapeHtml(p.text)}</span></h2>`;
    expectHeading = false;
    continue;
  }
  if (expectHeading) {
    html += "</h2>";
    expectHeading = false;
  }
  if (inSignature) {
    html += `<p>${escapeHtml(p.text)}</p>`;
    continue;
  }
  if (!inSection) {
    if (p.center && !titleDone) html += `<p class="title">${escapeHtml(p.text)}</p>`;
    else {
      titleDone = true;
      html += `<p class="preamble">${escapeHtml(p.text)}</p>`;
    }
    continue;
  }
  if (/^[—–-]{5,}$/.test(p.text)) {
    closeList();
    html += `</section><div class="signature"><span class="line"></span>`;
    inSection = false;
    inSignature = true;
    continue;
  }
  if (p.numId) {
    const asPoint = p.level !== "0" && listFormat(p.numId, p.level) !== "decimal";
    if (asPoint) {
      if (openList !== "points") {
        if (html.endsWith("</li>")) html = html.slice(0, -"</li>".length);
        html += `<ol class="points">`;
        openList = "points";
      }
      html += `<li><span class="n">${letters[point++]})</span><span>${escapeHtml(p.text)}</span></li>`;
    } else {
      if (openList === "points") {
        html += "</ol></li>";
        openList = "ust";
      }
      if (openList !== "ust") {
        html += `<ol class="ust">`;
        openList = "ust";
      }
      point = 0;
      html += `<li><span class="n">${++ust}.</span><span>${escapeHtml(p.text)}</span></li>`;
    }
    continue;
  }
  closeList();
  html += `<p>${escapeHtml(p.text)}</p>`;
}
closeList();
if (inSection) html += "</section>";
if (inSignature) html += "</div>";

// "Z DNIA 9 SIERPNIA 2026 ROKU" in the title → "9 sierpnia 2026 r." for the note under the text
const adopted = paragraphs.map((p) => p.text.match(/z dnia (\d{1,2} \S+ \d{4})/i)?.[1]).find(Boolean);

const page = `<!doctype html><html lang="pl"><head><meta charset="utf-8">
<title>Statut Fundacji Empatia na rzecz Zwierząt</title>
<style>
  @page { size: A4; margin: 20mm 20mm 22mm; }
  body { margin: 0; font-family: Arial, "Helvetica Neue", sans-serif; font-size: 10.5pt; line-height: 1.5; color: #1f0f27; }
  .title { margin: 0; text-align: center; font-weight: 700; font-size: 12pt; line-height: 1.4; color: #462451; }
  .title + .preamble { margin-top: 8mm; }
  p { margin: 0 0 2.5mm; text-align: justify; }
  h2 { margin: 7mm 0 3mm; text-align: center; font-size: 11pt; color: #462451; break-after: avoid; }
  h2 span { display: block; font-size: 10.5pt; font-weight: 700; }
  ol { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: 7mm 1fr; margin: 0 0 2mm; text-align: justify; orphans: 3; widows: 3; }
  li > ol { grid-column: 2; margin-top: 1.5mm; }
  .n { font-variant-numeric: tabular-nums; }
  .signature { margin-top: 16mm; width: 70mm; margin-left: auto; text-align: center; break-inside: avoid; }
  .signature .line { display: block; border-top: 0.3mm solid #1f0f27; margin-bottom: 2mm; }
  .signature p { text-align: center; }
  .note { margin-top: 12mm; padding-top: 3mm; border-top: 0.2mm solid #c480d6; font-size: 8.5pt; color: #5e3375; text-align: left; }
</style></head><body>
${html}
<p class="note">Wersja statutu do publikacji na stronie internetowej Fundacji. W miejscach oznaczonych „(…)” pominięto dane osobowe Fundatorki (imiona rodziców, numer PESEL, adres zamieszkania). Pozostała treść jest zgodna z dokumentem${adopted ? ` z dnia ${adopted.toLowerCase()} r.` : "."}</p>
</body></html>`;

const browser = await chromium.launch({ channel: "chrome" });
const tab = await browser.newPage();
await tab.setContent(page, { waitUntil: "load" });
fs.mkdirSync("public/dokumenty", { recursive: true });
await tab.pdf({
  path: out,
  format: "A4",
  printBackground: true,
  preferCSSPageSize: true,
  tagged: true,
  outline: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate: `<div style="width:100%;margin:0 20mm;display:flex;justify-content:space-between;font:8pt Arial,sans-serif;color:#5e3375"><span>Statut Fundacji Empatia na rzecz Zwierząt</span><span>Strona <span class="pageNumber"></span> z <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(out, Math.round(fs.statSync(out).size / 1024), "KB");
