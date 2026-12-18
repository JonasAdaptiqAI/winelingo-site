#!/usr/bin/env node
// stamp-snapshot.mjs — write today's visitor-globe numbers into the homepage HTML.
//
//   node scripts/visitor-globe/stamp-snapshot.mjs
//
// The "Around the world" numbers (#around-the-world on / and /da/) are filled in by
// assets/visitor-globe.js from egeskovengineering.com/api/visitors. Without this stamp the
// served HTML holds empty spans, so crawlers, link previews and visitors without JavaScript
// see no numbers at all (HeyCatch flagged it, 2026-12-11). This fetches the same endpoint,
// counts the same way the script does (only countries the globe can place), and writes the
// numbers in. The live script still replaces them on load, so a stale stamp only ever shows
// a lower, older count, never an invented one. Re-run it now and then; build-home-da.mjs
// carries the English numbers over to /da/ on its own.
//
// If the endpoint is down nothing is changed, and the block stays hidden until the script
// fills it (data-vg-ready="false"), as before.
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ENDPOINT = "https://egeskovengineering.com/api/visitors?site=winelingo";
const CENTROIDS = JSON.parse(readFileSync(join(ROOT, "scripts/visitor-globe/src/centroids.json"), "utf8"));
const placed = (list, key) => (list || []).filter((c) => CENTROIDS[String(c.code || "").toUpperCase()] && Number(c[key]) > 0);

export function stamp(html, n, locale) {
  const a = html.indexOf('id="around-the-world"');
  if (a < 0) return html;
  const b = html.indexOf("</section>", a);
  const fmt = (v) => Number(v).toLocaleString(locale);
  let sec = html.slice(a, b);
  sec = sec.replace(/(<span data-vg="(visitors|countries|downloads|download-countries)">)[^<]*(<\/span>)/g, (_, open, k, close) => open + fmt(n[k]) + close);
  sec = sec.replace(/(<span data-vg-unit="([\w-]+)" data-one="([^"]*)" data-many="([^"]*)">)[^<]*(<\/span>)/g,
    (_, open, k, one, many, close) => open + (n[k] === 1 ? one : many) + close);
  if (n.visitors > 0) sec = sec.replace('data-vg-ready="false"', 'data-vg-ready="true"');
  // Show the downloads line (not the legend buttons, which need the script) when there are downloads.
  if (n.downloads > 0) sec = sec.replace('<p class="globe-dl" data-vg-when-downloads hidden>', '<p class="globe-dl" data-vg-when-downloads>');
  return html.slice(0, a) + sec + html.slice(b);
}

// Read the numbers already stamped into a page (build-home-da.mjs uses this for /da/).
export function stamped(html) {
  const n = {};
  for (const m of html.matchAll(/<span data-vg="(visitors|countries|downloads|download-countries)">([\d.,\s ]+)<\/span>/g)) n[m[1]] = Number(m[2].replace(/\D/g, ""));
  return n.visitors > 0 ? n : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let data;
  try {
    const r = await fetch(ENDPOINT);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    data = await r.json();
  } catch (e) {
    console.error(`Visitor data unavailable (${e.message}); pages left as they are.`);
    process.exit(0);
  }
  const n = {
    visitors: Number(data.visitors) || 0,
    countries: placed(data.countries, "visitors").length,
    downloads: Number(data.downloads && data.downloads.total) || 0,
    "download-countries": placed(data.downloads && data.downloads.countries, "downloads").length,
  };
  if (!(n.visitors > 0)) { console.error("No visits in the data; pages left as they are."); process.exit(0); }
  for (const [file, locale] of [["index.html", "en"], ["da/index.html", "da"]]) {
    const p = join(ROOT, file);
    const before = readFileSync(p, "utf8");
    const after = stamp(before, n, locale);
    if (after !== before) writeFileSync(p, after);
  }
  console.log(`Stamped: ${n.visitors} visits from ${n.countries} countries, ${n.downloads} downloads from ${n["download-countries"]} countries`);
}
