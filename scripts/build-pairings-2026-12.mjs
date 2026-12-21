// One-off builder for the twelve pairing pages in data/pairings-2026-12.mjs (2026-12-21).
// Clones the page chrome from food-and-wine-pairing/chicken-marsala/, swaps the content, and
// wires each page into the hub, the sitemap, two related pages and the photo credits.
// Run from the repo root: node scripts/build-pairings-2026-12.mjs [--photos]
// Afterwards: build-shelf-cta, build-lesson-cta, build-chrome, build-search.
import fs from "node:fs";
import path from "node:path";
import { PAGES } from "../data/pairings-2026-12.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DONOR = "chicken-marsala";
const ISO = "2026-12-21";
const NICE = "21 December 2026";
const PHOTOS = {
  "smoked-salmon": ["1747633083434-9ad50963593c", "Smoked salmon with dill on a serving plate"],
  "chili": ["1658308766948-01c85ade2737", "A bowl of bean chili topped with sour cream and avocado"],
  "caprese-salad": ["1781567502827-3c671d8cae63", "Caprese salad with sliced tomato, mozzarella and basil"],
  "steak-tartare": ["1571513062809-2ac71eab2656", "Steak tartare topped with a raw egg yolk"],
  "cod": ["1689199407130-4694f3f5344e", "A white fish fillet in a butter sauce"],
  "duck-confit": ["1675718343369-b2e46a5ceeca", "A crisp duck leg on a dark plate"],
  "cheesecake": ["1524351199678-941a58a3df50", "A slice of plain cheesecake on a dark plate"],
  "calamari": ["1682264895449-f75b342cbab6", "Fried calamari with a garlic dip and lemon"],
  "beef-stew": ["1664741662725-bd131742b7b7", "A bowl of beef stew with potatoes and carrots, with bread"],
  "creme-brulee": ["1676300184943-09b2a08319a3", "Crème brûlée in a white ramekin with a caramelised top"],
  "poke-bowl": ["1768326119231-bf064c1b8fdf", "A poke bowl with tuna, avocado, mango and edamame"],
  "asparagus": ["1629875235136-737fef945cfd", "A bundle of green asparagus on a dark surface"],
};

const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const write = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s) => esc(s).replace(/"/g, "&quot;");
const exists = (href) => fs.existsSync(path.join(ROOT, href, "index.html"));
const newSlugs = new Set(PAGES.map((p) => p.slug));
function md(s) {
  let t = esc(s);
  t = t.replace(/\[([^\]]+)\]\((\/[^)]+)\)/g, (m, label, href) => {
    const slug = href.split("/").filter(Boolean).pop();
    if (!exists(href) && !(href.startsWith("/food-and-wine-pairing/") && newSlugs.has(slug))) throw new Error("dead link " + href);
    return '<a href="' + href + '">' + label + "</a>";
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>");
  if (/[\[\]]|\*\*/.test(t)) throw new Error("leftover markup: " + t.slice(0, 80));
  return t;
}
const paras = (s) => s.split("||").map((x) => "<p>" + md(x) + "</p>").join("");
const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*+/g, "");
function sub(html, re, to, what) {
  const n = (html.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")) || []).length;
  if (n < 1) throw new Error("no match: " + what);
  return html.replace(re, () => to);
}
const PM = '<span class="pm" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span>';
const DIVIDER = '<div class="prose-divider" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="m12 2 2.4 6.3L21 9l-5 4.2L17.6 20 12 16.4 6.4 20 8 13.2 3 9l6.6-.7L12 2Z"/></svg></div>';

const donor = read("food-and-wine-pairing/" + DONOR + "/index.html");
const titleOf = (slug) => {
  const h = read("food-and-wine-pairing/" + slug + "/index.html");
  const m = h.match(/<span aria-current="page">([^<]+)<\/span>/);
  if (!m) throw new Error("no crumb in " + slug);
  return m[1];
};

for (const p of PAGES) {
  if (p.title.length > 60) throw new Error("title too long (" + p.title.length + "): " + p.title);
  if (p.desc.length > 160) throw new Error("desc too long (" + p.desc.length + "): " + p.slug);
  if (p.faq.length !== 4 || p.sections.length < 3) throw new Error("shape " + p.slug);
  const url = "https://winelingo.app/food-and-wine-pairing/" + p.slug + "/";
  let h = donor;
  h = h.split("https://winelingo.app/food-and-wine-pairing/" + DONOR + "/").join(url);
  h = h.split("pairing-" + DONOR).join("pairing-" + p.slug);
  h = h.split("food-and-wine-pairing-" + DONOR).join("food-and-wine-pairing-" + p.slug);
  h = sub(h, /<title>[^<]*<\/title>/, "<title>" + esc(p.title) + "</title>", "title");
  for (const k of ['name="description"', 'property="og:description"', 'name="twitter:description"'])
    h = sub(h, new RegExp("<meta " + k + ' content="[^"]*">'), "<meta " + k + ' content="' + attr(p.desc) + '">', k);
  for (const k of ['property="og:title"', 'name="twitter:title"'])
    h = sub(h, new RegExp("<meta " + k + ' content="[^"]*">'), "<meta " + k + ' content="' + attr(p.title) + '">', k);
  const ld = (o) => "<script type=\"application/ld+json\">\n" + JSON.stringify(o) + "\n</script>";
  const blocks = [
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://winelingo.app/" },
      { "@type": "ListItem", position: 2, name: "Food & wine pairing", item: "https://winelingo.app/food-and-wine-pairing/" },
      { "@type": "ListItem", position: 3, name: p.crumb }] },
    { "@context": "https://schema.org", "@type": "Article", headline: p.h1, description: p.desc, inLanguage: "en", about: { "@type": "Thing", name: "Wine" }, datePublished: ISO, dateModified: ISO,
      author: { "@type": "Person", "@id": "https://winelingo.app/#jonas-egeskov", name: "Jonas Egeskov", url: "https://winelingo.app/about/" },
      publisher: { "@type": "Organization", name: "Winelingo", logo: { "@type": "ImageObject", url: "https://winelingo.app/assets/icon-512.png" } },
      mainEntityOfPage: url, image: "https://winelingo.app/assets/photos/pairing-" + p.slug + "-og.jpg" },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ];
  h = sub(h, /<script type="application\/ld\+json">[\s\S]*?<\/script>\n<script type="application\/ld\+json">[\s\S]*?<\/script>\n<script type="application\/ld\+json">[\s\S]*?<\/script>/, blocks.map(ld).join("\n"), "json-ld");
  h = sub(h, /<span aria-current="page">[^<]*<\/span>/, '<span aria-current="page">' + esc(p.crumb) + "</span>", "crumb");
  h = sub(h, /(<h1[^>]*>)[^<]*<\/h1>/, h.match(/<h1[^>]*>/)[0] + esc(p.h1) + "</h1>", "h1");
  h = sub(h, /<p class="deck reveal d2">[^<]*<\/p>/, '<p class="deck reveal d2">' + esc(p.deck) + "</p>", "deck");
  h = sub(h, /<time datetime="[^"]*">[^<]*<\/time>/, '<time datetime="' + ISO + '">' + NICE + "</time>", "time");
  h = sub(h, /(<img src="\/assets\/photos\/pairing-[^"]+\.jpg" alt=")[^"]*"/, '<img src="/assets/photos/pairing-' + p.slug + '.jpg" alt="' + attr(PHOTOS[p.slug][1]) + '"', "hero alt");
  // opening answer
  h = sub(h, /<article class="prose"><p class="lead">[\s\S]*?<\/article><!-- shelf-cta/, '<article class="prose"><p class="lead">' + md(p.lead) + "</p><p>" + md(p.intro) + "</p></article><!-- shelf-cta", "lead");
  // body
  const body = p.sections.map(([t, s], i) => (i === 2 ? DIVIDER + "\n" : "") + "<h2>" + esc(t) + "</h2>\n" + paras(s)).join("\n");
  h = sub(h, /<!-- \/shelf-cta --><article class="prose">[\s\S]*?<\/article><section class="wrap" style="max-width:var\(--maxw-prose\);padding-bottom:10px">[\s\S]*?<\/section>/,
    '<!-- /shelf-cta --><article class="prose">' + body + '\n</article><section class="wrap" style="max-width:var(--maxw-prose);padding-bottom:10px"><div class="callout"><strong>Keep learning</strong><div style="margin-top:10px;display:grid;gap:8px">' +
    p.keep.map(([href, t]) => { if (!exists(href)) throw new Error("dead keep " + href); return '<a href="' + href + '">' + esc(t) + "</a>"; }).join("") +
    '<a href="/food-and-wine-pairing/">All food and wine pairings</a></div></div><div class="callout" style="margin-top:14px"><strong>More food and wine pairings</strong><div style="margin-top:10px;display:grid;gap:8px">' +
    p.more.map((s) => '<a href="/food-and-wine-pairing/' + s + '/">' + esc(titleOf(s)) + "</a>").join("") + "</div></div></section>", "body");
  // faq
  const faq = p.faq.map(([q, a], i) => "<details" + (i === 0 ? " open" : "") + "><summary>" + esc(q) + PM + '</summary><div class="a"><p>' + esc(a) + "</p></div></details>").join("\n");
  h = sub(h, /(<div class="faq reveal d1">\n)[\s\S]*?(\n<\/div><\/div><\/section>)/, '<div class="faq reveal d1">\n' + faq + "\n</div></div></section>", "faq");
  if (h.toLowerCase().includes("marsala")) throw new Error("donor text left in " + p.slug);
  write("food-and-wine-pairing/" + p.slug + "/index.html", h);
}

// hub rows
let hub = read("food-and-wine-pairing/index.html");
const rowsBefore = (hub.match(/<div class="pairrow">/g) || []).length;
for (const p of PAGES) {
  if (hub.includes('href="/food-and-wine-pairing/' + p.slug + '/"')) continue;
  const start = hub.indexOf('<div class="pairrow"><h3><a href="/food-and-wine-pairing/' + p.hub.after + '/">');
  if (start < 0) throw new Error("hub anchor missing: " + p.hub.after);
  const endMark = "</p></div>";
  const pr = hub.indexOf('<p class="principle">', start);
  const end = hub.indexOf(endMark, pr) + endMark.length;
  if (pr < 0 || end < endMark.length) throw new Error("hub row end: " + p.hub.after);
  const pills = p.hub.pills.map(([href, t]) => { if (href && !exists(href)) throw new Error("dead pill " + href); return href ? '<a class="pairpill" href="' + href + '">' + esc(t) + "</a>" : '<span class="pairpill">' + esc(t) + "</span>"; }).join("");
  const row = '<div class="pairrow"><h3><a href="/food-and-wine-pairing/' + p.slug + '/">' + esc(p.hub.name) + '</a></h3><div class="pairwrap">' + pills + '</div><p class="why">' + esc(p.hub.why) + '</p><p class="principle"><strong>Why it works:</strong> ' + esc(p.hub.principle) + "</p></div>";
  hub = hub.slice(0, end) + row + hub.slice(end);
}
const rowsAfter = (hub.match(/<div class="pairrow">/g) || []).length;
write("food-and-wine-pairing/index.html", hub);

// sitemap
let sm = read("sitemap.xml");
const smAnchor = "  <url><loc>https://winelingo.app/food-and-wine-pairing/" + DONOR + "/</loc>";
if (!sm.includes(smAnchor)) throw new Error("sitemap anchor");
for (const p of PAGES) {
  const loc = "https://winelingo.app/food-and-wine-pairing/" + p.slug + "/";
  if (sm.includes("<loc>" + loc + "</loc>")) continue;
  sm = sm.replace(smAnchor, "  <url><loc>" + loc + "</loc><lastmod>" + ISO + "</lastmod></url>\n" + smAnchor);
}
write("sitemap.xml", sm);

// a link from two related pages each
const linked = [];
for (const p of PAGES) for (const from of p.linkFrom) {
  const f = "food-and-wine-pairing/" + from + "/index.html";
  let h = read(f);
  if (h.includes('href="/food-and-wine-pairing/' + p.slug + '/"')) continue;
  const link = '<a href="/food-and-wine-pairing/' + p.slug + '/">Wine with ' + esc(p.crumb.toLowerCase() === "poke bowl" ? "a poke bowl" : p.crumb.toLowerCase()) + "</a>";
  const mark = '<a href="/food-and-wine-pairing/">All food and wine pairings</a>';
  const heads = ['<strong>Keep learning</strong><div style="margin-top:10px;display:grid;gap:8px">', '<strong>More food and wine pairings</strong><div style="margin-top:10px;display:grid;gap:8px">'];
  if (h.split(mark).length === 2) h = h.replace(mark, link + mark);
  else {
    const hd = heads.find((x) => h.split(x).length === 2);
    if (!hd) { linked.push("SKIPPED " + from + " -> " + p.slug); continue; }
    h = h.replace(hd, hd + link);
  }
  write(f, h); linked.push(from + " -> " + p.slug);
}

// photo credits
let cr = read("assets/photos/CREDITS.md");
for (const p of PAGES) {
  const [id, alt] = PHOTOS[p.slug];
  if (cr.includes("photo-" + id)) { if (!cr.includes("pairing-" + p.slug + ".jpg")) throw new Error("photo already used elsewhere: " + id); continue; }
  cr = cr.replace(/\n*$/, "\n") + "| pairing-" + p.slug + ".jpg | " + alt + " | images.unsplash.com/photo-" + id + " |\n";
}
write("assets/photos/CREDITS.md", cr);

if (process.argv.includes("--photos")) {
  for (const p of PAGES) {
    const [id] = PHOTOS[p.slug];
    const base = "https://images.unsplash.com/photo-" + id + "?fit=crop&crop=entropy";
    const want = [["pairing-" + p.slug + ".jpg", "&w=1500&h=560&q=76&fm=jpg"], ["pairing-" + p.slug + ".webp", "&w=1500&h=560&q=78&fm=webp"], ["pairing-" + p.slug + "-1200.webp", "&w=1200&h=448&q=78&fm=webp"], ["pairing-" + p.slug + "-800.webp", "&w=800&h=299&q=78&fm=webp"], ["pairing-" + p.slug + "-og.jpg", "&w=1200&h=630&q=78&fm=jpg"]];
    for (const [name, q] of want) {
      const r = await fetch(base + q, { headers: { "user-agent": "Mozilla/5.0" } });
      if (!r.ok) throw new Error("photo " + name + " " + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length < 8000) throw new Error("photo too small " + name);
      fs.writeFileSync(path.join(ROOT, "assets/photos", name), b);
    }
  }
}
console.log({ pages: PAGES.length, hubRows: rowsBefore + " -> " + rowsAfter, linked });
