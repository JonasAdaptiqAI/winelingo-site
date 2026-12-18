#!/usr/bin/env node
// Answer first: one plain sentence or two at the top of every grape, style and region page.
//
//   node scripts/build-answer-first.mjs          (idempotent: an existing block is replaced)
//
// Why (2026-12-18): HeyCatch's SEO/GEO audit (11 Dec) found that only 5 of 149 pages answer the
// page's question in its first 40–60 words, which is what search snippets and AI assistants quote.
// Grape, style and region pages open with a one-line deck and then a grid of facts (colour, body,
// origin, climate…), so the answer is on the page but never as a sentence. This writes those same
// facts out as a sentence, above the grid: "Merlot is a red wine grape from Bordeaux, France. Its
// wines are typically dry, with medium–full body, medium tannin and medium acidity."
//
// Nothing new is claimed: every word comes from the page's own fact grid (<dl class="facts">), so
// the sentence can only be as right as the grid under it. Fix a fact in the grid, re-run this.
// Pages without a grid (redirect stubs, hubs) are skipped. Run it after anything that regenerates
// these pages, before build-chrome.mjs.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const START = "<!-- answer-first (scripts/build-answer-first.mjs) -->";
const END = "<!-- /answer-first -->";
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const BLOCK = new RegExp(`${reEsc(START)}[\\s\\S]*?${reEsc(END)}`, "g");
const GRID = '<section class="wrap" style="max-width:var(--maxw-prose);padding-top:6px"><dl class="facts">';

const unesc = (s) => s.replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "’").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const strip = (s) => unesc(s.replace(/<[^>]+>/g, "")).trim();
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (s) => { const a = s.split(/\s*,\s*/).filter(Boolean); return a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`; };
const country = (c) => (/^(United States|USA|United Kingdom|Netherlands)$/.test(c) ? `the ${c}` : c);

function facts(html) {
  const dl = html.match(/<dl class="facts">([\s\S]*?)<\/dl>/);
  if (!dl) return null;
  const f = {};
  for (const m of dl[1].matchAll(/<dt>([\s\S]*?)<\/dt><dd>([\s\S]*?)<\/dd>/g)) f[strip(m[1])] = strip(m[2]);
  return f;
}
const nameOf = (html) => strip((html.match(/<span aria-current="page">([^<]*)<\/span>/) || [])[1] || "");

const TYPE = { White: "a white wine", Red: "a red wine", Sparkling: "a sparkling wine", "Rosé": "a rosé wine",
  "Orange / skin-contact": "an orange (skin-contact) wine", "Dessert / sweet": "a sweet dessert wine", Fortified: "a fortified wine" };

const SECTIONS = {
  "grape-varieties": (n, f) => {
    if (!f.Colour || !f.Origin || !f.Body || !f.Sweetness || !f.Acidity) return null;
    const colour = /^red/i.test(f.Colour) ? "red" : /^white/i.test(f.Colour) ? "white" : null;
    if (!colour) return null;
    const aka = f["Also known as"] ? `, also known as ${list(f["Also known as"])},` : "";
    const parts = [`${lower(f.Body)} body`];
    if (f.Tannin && f.Tannin !== "—") parts.push(`${lower(f.Tannin)} tannin`);
    parts.push(`${lower(f.Acidity)} acidity`);
    return `${n}${aka} is a ${colour} wine grape from ${f.Origin}. Its wines are typically ${lower(f.Sweetness)}, with ${list(parts.join(","))}.`;
  },
  "wine-styles": (n, f) => {
    const type = TYPE[f.Type];
    if (/ & | and /.test(n)) return null; // two wines in one name ("Asti & Moscato d’Asti") would need a plural sentence
    if (!type || !f.Region || !f.Country || !f.Grapes || !f.Sweetness || !f.Body || !f.Acidity) return null;
    const where = /[,&]| and |beyond/.test(f.Region) ? `${country(f.Country)} (${f.Region})` : f.Region === f.Country ? country(f.Country) : `${f.Region}, ${f.Country}`;
    return `${n} is ${type} from ${where}, made mainly from ${list(f.Grapes)}. It is typically ${lower(f.Sweetness)}, with ${lower(f.Body)} body and ${lower(f.Acidity)} acidity.`;
  },
  "wine-regions": (n, f) => {
    if (!f.Country || !f.World || !f.Climate || !f["Key grapes"]) return null;
    const world = /^old/i.test(f.World) ? "an Old World" : /^new/i.test(f.World) ? "a New World" : null;
    if (!world) return null;
    const grapes = f["Key grapes"].split(/\s*,\s*/).length > 1 ? `the key grapes are ${list(f["Key grapes"])}` : `the key grape is ${f["Key grapes"]}`;
    return `${n} is ${world} wine region in ${country(f.Country)}. The climate is ${lower(f.Climate)}, and ${grapes}.`;
  },
};

let n = 0, skipped = [];
for (const [dir, sentence] of Object.entries(SECTIONS)) {
  for (const slug of readdirSync(join(ROOT, dir), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    const file = join(ROOT, dir, slug, "index.html");
    if (!existsSync(file)) continue;
    let html = readFileSync(file, "utf8");
    const before = html;
    html = html.replace(BLOCK, "");
    const f = facts(html), name = nameOf(html);
    const text = f && name && html.includes(GRID) ? sentence(name, f) : null;
    if (!text) { if (f) skipped.push(`${dir}/${slug}`); if (html !== before) writeFileSync(file, html); continue; }
    const block = `${START}<section class="wrap answer-first" style="max-width:var(--maxw-prose)"><p>${esc(text)}</p></section>${END}`;
    html = html.replace(GRID, block + GRID);
    if (html !== before) writeFileSync(file, html);
    n++;
  }
}
console.log(`Answer-first sentence on ${n} pages`);
if (skipped.length) console.log(`Skipped: ${skipped.join(", ")}`);
