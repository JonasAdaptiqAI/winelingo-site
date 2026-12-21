// Exam practice pages: a "Studying for WSET Level 2?" band between the quiz and the answer list.
// Run: node scripts/build-exam-band.mjs   (idempotent: an existing band is replaced)
//
// Why (2026-12-21): the WSET and sommelier practice pages are the site's second-biggest way in from
// Google (Search Console, 28 days: WSET L2 mock 27 clicks, L3 9, L1 7), and the visitors are people
// studying for an exam, the readers most likely to want a course. Yet the page body had no way to
// the app or the course: only the header badge and a card after the last question. Most visitors
// came for "questions with answers" and read the list under the quiz, so the band sits right above it.
//
// It is an ordinary .appband, so assets/get-app.js already does the right thing per device: the
// App Store button on an iPhone; on a computer the course in the browser plus a QR code; on Android
// the course in the browser. data-cta="exam-band" tells its App Store clicks apart in Umami (on
// computers and Android get-app.js counts it as course-click with cta "appband" and the page path).
//
// build-tests.mjs does not know about this band; if the test pages are ever rebuilt, run this again.
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const START = "<!-- exam-band (scripts/build-exam-band.mjs) -->";
const END = "<!-- /exam-band -->";
const ANCHOR = /<div class="qz-wrap" id="quiz"[^>]*>[\s\S]*?<\/div>/;
const APP = "https://apps.apple.com/app/id6785896824";

const EXAMS = {
  "wset-level-1-practice": "Studying for WSET Level 1?",
  "wset-level-2-mock-exam": "Studying for WSET Level 2?",
  "wset-level-3-practice": "Studying for WSET Level 3?",
  "introductory-sommelier-practice": "Studying for the Introductory Sommelier exam?",
};

const band = (h) => `${START}<section class="wrap"><div class="appband exam-band" data-pagefind-ignore="all"><div class="in">
    <div class="ic"><img src="/assets/logo.png" alt="Winelingo app icon" width="128" height="128" loading="lazy">
      <div><h3>${h}</h3><p>Winelingo's wine course teaches the grapes, regions, winemaking and service these questions test, in short interactive lessons. Free to download on the App Store.</p></div></div>
    <a class="btn btn-primary btn-lg" href="${APP}" data-cta="exam-band">Download on the App&nbsp;Store</a>
  </div></div></section>${END}`;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let placed = 0;
for (const [slug, h] of Object.entries(EXAMS)) {
  const file = join(ROOT, "tests", slug, "index.html");
  let html = readFileSync(file, "utf8");
  html = html.replace(new RegExp(`${esc(START)}[\\s\\S]*?${esc(END)}`), "");
  const m = html.match(ANCHOR);
  if (!m) throw new Error(`${slug}: no quiz box found`);
  const cut = m.index + m[0].length;
  html = html.slice(0, cut) + band(h) + html.slice(cut);
  writeFileSync(file, html);
  placed++;
}
console.log(`Exam bands on ${placed} practice pages`);
