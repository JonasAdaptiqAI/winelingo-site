# Adds a "see all the types of red/white wine" link under "If you like X, try these" on every
# grape page. Idempotent (markers <!-- type-link --> ... <!-- /type-link -->). Run from repo root.
import re, pathlib
M0, M1 = '<!-- type-link -->', '<!-- /type-link -->'
stats = {"white":0,"red":0,"skip":[]}
for f in sorted(pathlib.Path("grape-varieties").glob("*/index.html")):
    t = f.read_text()
    w = len(re.findall(r'\bWhite (?:wine )?grape\b', t, re.I)); r = len(re.findall(r'\bRed (?:wine )?grape\b', t, re.I))
    OV={"cabernet-franc":"red","malbec":"red","syrah-shiraz":"red","viognier":"white"}
    if f.parent.name in OV: col = OV[f.parent.name]
    elif w and not r: col = "white"
    elif r and not w: col = "red"
    else: stats["skip"].append((f.parent.name, w, r)); continue
    url = f"/learn/types-of-{col}-wine/"
    if M0 in t: t = re.sub(re.escape(M0)+r'.*?'+re.escape(M1), '', t, flags=re.S)
    if f'href="{url}"' in t: stats["skip"].append((f.parent.name, "has-link")); continue
    anchor = re.search(r'(<div class="pairs related-grapes">.*?<div class="pairwrap">.*?</div>)', t, re.S)
    if not anchor: stats["skip"].append((f.parent.name, "no-related")); continue
    name = "white" if col=="white" else "red"
    link = (f'{M0}<p class="pairs-more" style="margin-top:14px">Or see all the <a href="{url}">types of {name} wine</a> '
            f'side by side, from {"crisp and light to rich and sweet" if col=="white" else "light to full-bodied"}.</p>{M1}')
    t = t[:anchor.end()] + link + t[anchor.end():]
    f.write_text(t); stats[col]+=1
print(stats)
