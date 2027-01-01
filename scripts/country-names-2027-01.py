# One-off, 1 January 2027: country pages say "Italian Wine" (what people search for) instead of
# "Wine of Italy", in the H1, the CollectionPage name and every link to them. Also makes Eiswein
# the lead name on the ice wine page and settles its two dates for the first vintage.
# Safe to run again: it only replaces the old wording. Run from the repo root.
import glob, html, json, re
ADJ = {"Italy":"Italian","France":"French","Spain":"Spanish","Australia":"Australian","United States":"American",
 "Germany":"German","Portugal":"Portuguese","Chile":"Chilean","South Africa":"South African","New Zealand":"New Zealand",
 "Argentina":"Argentine","Austria":"Austrian","Greece":"Greek","Hungary":"Hungarian","Georgia":"Georgian"}
n = 0
for p in glob.glob("**/index.html", recursive=True):
    if p.startswith("food-and-wine-pairing/"): continue          # title test running there until 19 Jan
    s0 = s = open(p).read()
    for c, a in ADJ.items():
        s = s.replace(f'">Wine of {c}</a>', f'">{a} wine</a>')
        s = s.replace(f'">Wine of {c}: regions', f'">{a} wine: regions')
        if p.startswith("countries/"):
            s = re.sub(rf'(<h1[^>]*>)Wine of {c}</h1>', rf'\g<1>{a} Wine</h1>', s)
            s = s.replace(f'"name":"Wine of {c}"', f'"name":"{a} Wine"')
    if s != s0: open(p, "w").write(s); n += 1
print("country wording:", n, "pages")

P = "wine-styles/ice-wine-eiswein/index.html"; s = s0 = open(P).read()
def sub(a, b, every=False):
    global s
    if b in s and a not in s: return
    assert a in s, a[:70]
    s = s.replace(a, b) if every else s.replace(a, b, 1)
sub("What Is Ice Wine (Eiswein)? Taste &amp; How to Serve | Winelingo", "Eiswein (Ice Wine): Meaning, Taste &amp; How to Serve It", True)
D = "Eiswein is German for ice wine: a very sweet, high-acid wine pressed from grapes frozen on the vine. How it is made, what it tastes like and how to serve it."
sub("Ice Wine (Eiswein) is pressed from grapes frozen solid on the vine — intensely sweet yet electric with acidity, vivid lime and apricot.", D, True)
sub("The style was discovered here in the late 1700s, and the classic homes", "The first recorded Eiswein was pressed here in February 1830, and the classic homes")
s = s.replace("Ice Wine (Eiswein)", "Eiswein (Ice Wine)")
sub('"dateModified":"2026-08-21"', '"dateModified":"2027-01-01"')
sub('<time datetime="2026-08-21">21 August 2026</time>', '<time datetime="2027-01-01">1 January 2027</time>')
# the facts grid named two grapes but only one of the two countries they come from
sub("<dt>Region</dt><dd>Mosel &amp; Rheingau</dd>", "<dt>Region</dt><dd>Mosel, Rheingau and Niagara</dd>")
sub("<dt>Country</dt><dd>Germany</dd>", "<dt>Country</dt><dd>Germany and Canada</dd>")
FAQ = [
 ("What is Eiswein?", "Eiswein is the German word for ice wine. It is a very sweet dessert wine pressed from grapes that froze solid on the vine. The water stays behind as ice, so the juice that runs out is concentrated in both sugar and acidity."),
 ("Is Eiswein the same as ice wine?", "Yes, it is the same style. Eiswein is the name on German and Austrian labels and Icewine, in one word, is the protected Canadian name. The rules differ a little: German grapes must be frozen at −7°C or colder, Canadian grapes at −8°C or colder."),
 ("What grapes are used in Eiswein?", "In Germany it is almost always Riesling, which keeps its acidity late into the season. In Canada it is often Vidal, a thick-skinned grape that survives months on the vine, and Riesling is used too."),
 ("Why is Eiswein so expensive?", "Very little juice comes out of a frozen grape, and the frost does not come every year. In 2019 no German region got cold enough, so no Eiswein was made in Germany at all."),
 ("How do you serve Eiswein?", "Serve it well chilled, at 6 to 8°C, in a small glass. It goes well with fruit tart, panna cotta or a sharp blue cheese, or on its own instead of dessert. An open bottle keeps for a week or more in the fridge."),
]
svg = re.search(r'<span class="pm" aria-hidden="true"><svg.*?</svg></span>', s, re.S).group(0)
blocks = "\n".join(f'<details{" open" if i == 0 else ""}><summary>{html.escape(q)}{svg}</summary><div class="a"><p>{html.escape(a)}</p></div></details>' for i, (q, a) in enumerate(FAQ))
s = re.sub(r'<details open>.*</details>', lambda m: blocks, s, flags=re.S)
ld = json.dumps({"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q, a in FAQ]}, ensure_ascii=False, separators=(",", ":"))
s = re.sub(r'\{"@context":"https://schema.org","@type":"FAQPage".*', lambda m: ld, s)
open(P, "w").write(s)
M = "sitemap.xml"; x = open(M).read()
x = re.sub(r'(wine-styles/ice-wine-eiswein/</loc><lastmod>)[^<]+', r'\g<1>2027-01-01', x); open(M, "w").write(x)
