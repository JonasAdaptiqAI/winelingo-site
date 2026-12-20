/* Winelingo admin (winelingo.app/admin/). Plain JS, no build step, the same vendored supabase-js as
   the web course. Reads ONLY through admin_whoami / admin_dashboard / admin_partner_report
   (migration 0189), which check admin_owners on the server; this page holds no secret and no
   data of its own. ?demo=1 renders /admin/demo.json instead: EXAMPLE data, clearly marked. */
(function () {
  "use strict";

  var SB_URL = "https://pzrqsjcpflvbgptppcep.supabase.co";
  var SB_KEY = "sb_publishable_r3cWiruTBNV8YUuAv5sj3Q_bseo7A8B";   // public by design
  var HERE = location.origin + "/admin/";
  var DEMO = /[?&]demo=1\b/.test(location.search);
  var LAUNCH = "2026-08-17";                                          // the app's first day in the App Store

  var app = document.getElementById("app");
  var sb = null;
  var S = { session: null, filter: { preset: "12w", from: null, to: null, country: "" }, data: null, demo: null,
            demoReports: null, busy: false, reports: {} };

  // ---------------------------------------------------------------- small helpers
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style") el.setAttribute("style", v);
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(typeof c === "object" ? c : document.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function num(n) { return n == null ? "–" : Number(n).toLocaleString("da-DK"); }
  function dec(n) { return n == null ? "–" : Number(n).toLocaleString("da-DK", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function pct(a, b) { return b ? Math.round(100 * a / b) + " %" : "–"; }
  var MONTHS = ["jan.", "feb.", "mar.", "apr.", "maj", "jun.", "jul.", "aug.", "sep.", "okt.", "nov.", "dec."];
  var MONTHS_LONG = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
  function day(s, withYear) {
    if (!s) return "–";
    var p = String(s).slice(0, 10).split("-");
    return Number(p[2]) + ". " + MONTHS[Number(p[1]) - 1] + (withYear ? " " + p[0] : "");
  }
  function todayCph() { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" }).format(new Date()); }
  function addDays(iso, n) {
    var d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
  }
  function weekNo(iso) {                                              // ISO week number of a Monday
    var d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 3);
    var y = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((d - y) / 864e5 - 3 + ((y.getUTCDay() + 6) % 7)) / 7);
  }
  var COUNTRY = { DK: "Danmark", SE: "Sverige", NO: "Norge", DE: "Tyskland", GB: "Storbritannien", US: "USA", IT: "Italien",
    FR: "Frankrig", ES: "Spanien", NL: "Holland", FI: "Finland", IS: "Island", PT: "Portugal", AT: "Østrig", CH: "Schweiz" };
  function countryName(c) { return c == null || c === "none" ? "Ikke angivet" : (COUNTRY[c] || c); }
  var LIKED = { fruit: "Frugt", acidity: "Syre", body: "Fylde", oak: "Eg", tannin: "Tannin", sweetness: "Sødme" };
  var WHERE = { supermarket: "Supermarked", shop: "Vinbutik", restaurant: "Restaurant/bar", online: "Online", gift: "Gave" };
  // buy_clicks.source values (0187)
  var SCREEN = { wine_page: "Vinens side", after_rating: "Efter bedømmelse", producer: "Producentens side",
    lesson: "Lektion", club: "Partnerklub", web: "winelingo.app", card: "Kort", other: "Andet" };
  var TYPE = { producer: "Producent", shop: "Butik", venue: "Bar/restaurant", brand: "Brand" };
  var STATUS = { lead: "Lead", talking: "I dialog", pilot: "Pilot", active: "Aktiv", paused: "På pause", ended: "Stoppet" };
  var COLOR = { red: "rød", white: "hvid", rose: "rosé", sparkling: "mousserende", orange: "orange", dessert: "dessert", fortified: "hedvin" };

  function wineCell(w) {
    if (!w || !w.name) return h("td", null, h("span", { class: "muted" }, w && w.id === null ? "Ikke en vin (fx glas)" : "Ingen vin"));
    var sub = [w.producer, w.vintage, COLOR[w.color]].filter(Boolean).join(" · ");
    return h("td", null, h("div", { class: "wine-name" }, w.name), sub ? h("div", { class: "wine-sub" }, sub) : null);
  }

  // ---------------------------------------------------------------- charts (plain HTML, no library)
  // Columns: one series, value on the cap of the tallest and the latest, the rest on hover/focus.
  function columns(rows, valueKey, labelFn, tipFn, opts) {
    opts = opts || {};
    var max = Math.max.apply(null, rows.map(function (r) { return r[valueKey]; }).concat([1]));
    var nice = niceMax(max);
    var cols = h("div", { class: "cols", role: "img", "aria-label": opts.aria || "" });
    [0.5, 1].forEach(function (f) {
      cols.appendChild(h("div", { class: "gridline", style: "bottom:" + (f * 100 * (170 - 18) / 170) + "%", "aria-hidden": "true" },
        h("span", null, num(Math.round(nice * f)))));
    });
    var lastIdx = rows.length - 1, maxIdx = rows.reduce(function (b, r, i) { return r[valueKey] > rows[b][valueKey] ? i : b; }, 0);
    rows.forEach(function (r, i) {
      var v = r[valueKey];
      var showVal = opts.allValues || i === lastIdx || i === maxIdx;
      var c = h("div", { class: "c", tabindex: "0", title: tipFn(r) },
        showVal && v > 0 ? h("div", { class: "val" }, num(v)) : null,
        h("div", { class: "b" + (v ? "" : " zero"), style: "height:" + (v / nice * 100) + "%" }));
      cols.appendChild(c);
    });
    var axis = h("div", { class: "axis", "aria-hidden": "true" });
    var every = Math.max(1, Math.ceil(rows.length / (opts.maxLabels || 8)));
    rows.forEach(function (r, i) { axis.appendChild(h("span", null, (i % every === 0 || opts.allLabels) ? labelFn(r, i) : "")); });
    return h("div", null, cols, axis);
  }
  function niceMax(m) {
    if (m <= 5) return Math.max(2, Math.ceil(m));
    var p = Math.pow(10, Math.floor(Math.log10(m))), n = m / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function tableOf(headers, rows) {
    return h("div", { class: "tbl-wrap" }, h("table", null,
      h("thead", null, h("tr", null, headers.map(function (x) { return h("th", { class: x.num ? "num" : null }, x.t); }))),
      h("tbody", null, rows)));
  }
  function asTable(headers, rows) {
    return h("details", { class: "as-table" }, h("summary", null, "Vis som tabel"),
      tableOf(headers, rows.map(function (r) { return h("tr", null, r.map(function (c, i) { return h("td", { class: headers[i].num ? "num" : null }, c); })); })));
  }
  function barList(items, opts) {
    opts = opts || {};
    if (!items.length) return h("p", { class: "muted small" }, opts.empty || "Intet i perioden.");
    var max = Math.max.apply(null, items.map(function (x) { return x.n; }).concat([1]));
    return h("div", { class: "bars" }, items.map(function (x) {
      return h("div", { class: "row", title: x.tip || (x.label + ": " + num(x.n)) },
        h("span", { class: "name" }, x.label),
        h("span", { class: "track" }, h("span", { class: "b", style: "width:" + Math.max(2, x.n / max * 78) + "%" }), h("span", { class: "n" }, num(x.n))));
    }));
  }
  function shares(items, total) {
    return h("div", { class: "shares" }, items.map(function (x) {
      var p = total ? x.n / total : 0;
      return h("div", { class: "row", title: x.label + ": " + num(x.n) + " af " + num(total) },
        h("span", null, x.label),
        h("span", { class: "track" }, h("span", { class: "b", style: "width:" + (p * 100) + "%" })),
        h("span", { class: "n" }, pct(x.n, total)));
    }));
  }

  // ---------------------------------------------------------------- views
  function viewLogin(note) {
    clear(app);
    var email = h("input", { type: "email", autocomplete: "email", placeholder: "Din mail", required: true, "aria-label": "Mail" });
    var pw = h("input", { type: "password", autocomplete: "current-password", placeholder: "Adgangskode", "aria-label": "Adgangskode" });
    var msg = h("p", { class: "msg", role: "status" });
    var send = h("button", { class: "btn", type: "submit" }, "Send login-link");
    function say(t, ok) { msg.textContent = t; msg.className = "msg " + (ok ? "ok" : "err"); }
    var form = h("form", { onsubmit: function (e) {
      e.preventDefault();
      var e1 = email.value.trim();
      if (!e1) { say("Skriv din mail."); return; }
      send.disabled = true; say("Sender …", true);
      sb.auth.signInWithOtp({ email: e1, options: { shouldCreateUser: false, emailRedirectTo: HERE } }).then(function (res) {
        send.disabled = false;
        if (res.error) say("Det gik ikke: " + res.error.message);
        else say("Tjek din mail, og åbn linket på denne enhed.", true);
      });
    } }, email, send, msg);
    var pwBtn = h("button", { class: "btn ghost", type: "button", onclick: function () {
      if (!email.value.trim() || !pw.value) { say("Skriv både mail og adgangskode."); return; }
      pwBtn.disabled = true; say("Logger ind …", true);
      sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value }).then(function (res) {
        pwBtn.disabled = false;
        if (res.error) say("Forkert mail eller adgangskode.");
      });
    } }, "Log ind");
    add(app, h("div", { class: "card login" },
      h("h1", null, "Admin"),
      h("p", { class: "muted" }, "Kun for ejer-kontoen. Log ind med den mail, du bruger i appen."),
      note ? h("p", { class: "msg err" }, note) : null,
      form,
      h("details", null, h("summary", null, "Log ind med adgangskode i stedet"),
        h("div", { style: "display:grid;gap:10px;margin-top:10px" }, pw, pwBtn)),
      h("p", { class: "muted small", style: "margin-top:16px" }, "Vil du bare se, hvordan siden ser ud? ",
        h("a", { href: "/admin/?demo=1" }, "Se eksempeldata"), ".")));
  }

  function viewNoAccess() {
    clear(app);
    add(app, h("div", { class: "card login" },
      h("h1", null, "Ingen adgang"),
      h("p", null, "Kontoen ", h("strong", null, (S.session && S.session.user.email) || ""), " har ikke adgang til admin-siden."),
      h("p", { class: "muted small" }, "Adgang styres af tabellen admin_owners i databasen."),
      h("button", { class: "btn ghost", type: "button", onclick: logout }, "Log ud")));
  }

  function viewError(e) {
    add(app, h("div", { class: "err-box" }, h("strong", null, "Kunne ikke hente tallene. "),
      String((e && (e.message || e.details)) || e),
      e && /admin_dashboard|function .* does not exist|schema cache/i.test(e.message || "") ?
        h("p", { class: "small" }, "Er migration 0189 (admin-funktionerne) anvendt i databasen?") : null));
  }

  function periodFor(preset) {
    var to = todayCph();
    var days = { "4w": 28, "12w": 84, "26w": 182, "52w": 364 }[preset];
    if (days) return { from: addDays(to, 1 - days), to: to };
    if (preset === "all") return { from: LAUNCH, to: to };
    return { from: S.filter.from, to: S.filter.to };
  }

  function filters(d) {
    var f = S.filter;
    var bar = h("div", { class: "filters" });
    var presets = [["4w", "4 uger"], ["12w", "12 uger"], ["26w", "6 mdr."], ["52w", "12 mdr."], ["all", "Alt"], ["custom", "Vælg …"]];
    var chips = h("div", { class: "chips", role: "group", "aria-label": "Periode" }, presets.map(function (p) {
      return h("button", { type: "button", class: "chip", "aria-pressed": String(f.preset === p[0]), disabled: S.demo ? true : null,
        onclick: function () {
          f.preset = p[0];
          if (p[0] !== "custom") { var per = periodFor(p[0]); f.from = per.from; f.to = per.to; load(); } else render();
        } }, p[1]);
    }));
    add(bar, h("label", null, "Periode", chips));
    if (f.preset === "custom" && !S.demo) {
      var from = h("input", { type: "date", value: f.from || "", min: "2025-01-01", max: todayCph(), "aria-label": "Fra" });
      var to = h("input", { type: "date", value: f.to || "", min: "2025-01-01", max: todayCph(), "aria-label": "Til" });
      add(bar, h("div", { class: "custom" }, h("label", null, "Fra", from), h("label", null, "Til", to),
        h("button", { class: "btn", type: "button", style: "padding:8px 12px", onclick: function () {
          if (!from.value || !to.value || from.value > to.value) { alert("Vælg en fra-dato før til-datoen."); return; }
          f.from = from.value; f.to = to.value; load();
        } }, "Vis")));
    }
    var sel = h("select", { "aria-label": "Land", onchange: function () { f.country = sel.value; load(); } },
      h("option", { value: "" }, "Alle lande"));
    (d.meta.countries || []).forEach(function (c) {
      var v = c.country == null ? "none" : c.country;
      sel.appendChild(h("option", { value: v, selected: f.country === v ? true : null }, countryName(c.country) + " (" + num(c.people) + ")"));
    });
    if (f.country && !(d.meta.countries || []).some(function (c) { return (c.country == null ? "none" : c.country) === f.country; }))
      sel.appendChild(h("option", { value: f.country, selected: true }, countryName(f.country)));
    add(bar, h("label", null, "Land", sel));
    return bar;
  }

  function render() {
    var d = S.data;
    if (!d) return;
    clear(app);
    add(app, filters(d));
    var per = d.period, people = (d.meta.countries || []).reduce(function (a, c) { return a + c.people; }, 0);
    var noCountry = (d.meta.countries || []).filter(function (c) { return c.country == null; }).reduce(function (a, c) { return a + c.people; }, 0);
    add(app, h("div", { class: "head" },
      h("div", null, h("div", { class: "eyebrow" }, "Winelingo · admin"),
        h("h1", null, "Sådan bruger folk appen sammen med vin")),
      h("div", { class: "muted small" }, day(per.from, true) + " – " + day(per.to, true) + " · " + (d.country ? countryName(d.country) : "Alle lande"))));
    var notes = h("ul", { class: "notes" },
      h("li", null, (d.meta.excluded_accounts === 1 ? "1 egen konto eller testkonto er" : num(d.meta.excluded_accounts) + " egne konti og testkonti er") + " udeladt overalt (report_exclusions, de samme som i partnerrapporten)."),
      noCountry ? h("li", null, "Land er ikke angivet for " + num(noCountry) + " af " + num(people) +
        " profiler. Appen spørger om land fra version 1.5.11, så landefilteret bliver først nyttigt derefter.") : null,
      h("li", null, d.meta.first_scan_with_wine
        ? "Scanninger kendes på vin og producent fra " + day(d.meta.first_scan_with_wine, true) + ". Ældre scanninger tæller med i antallet, men ikke på vinlisterne."
        : "Ingen scanning er koblet til en vin endnu."),
      h("li", null, d.meta.first_quick_answer
        ? "Hurtige svar (kunne lide, pengene værd, køb igen, hvor fik du den) findes fra " + day(d.meta.first_quick_answer, true) + "."
        : "Ingen har svaret på de hurtige spørgsmål endnu. De kommer med app-version 1.5.11."));
    add(app, notes);
    add(app, h("nav", { class: "jump", "aria-label": "Afsnit" },
      h("a", { href: "#bedommelser" }, "Bedømmelser"), h("a", { href: "#scanninger" }, "Scanninger"),
      h("a", { href: "#klik" }, "Klik på købslinks"), h("a", { href: "#partnere" }, "Partnere"), h("a", { href: "#links-i-dag" }, "Købslinks i dag")));
    add(app, ratingsBlock(d.ratings));
    add(app, scansBlock(d.scans));
    add(app, clicksBlock(d.clicks));
    add(app, partnersBlock(d.partners, d.clicks));
    add(app, linksTodayBlock());
    add(app, h("footer", { class: "foot" }, "Hentet " + new Date(d.generated_at).toLocaleString("da-DK") +
      ". Tallene kommer fra admin_dashboard (migration 0189). Der vises aldrig navne, mails, bruger-id'er, noter eller billeder."));
  }

  function kpis(list) {
    return h("div", { class: "kpis" }, list.map(function (k) { return h("div", { class: "kpi" }, h("div", { class: "v" }, k[0]), h("div", { class: "l" }, k[1])); }));
  }
  function weekLabel(r) { return "u" + weekNo(r.week); }

  function ratingsBlock(R) {
    var t = R.totals;
    var sec = h("section", { class: "block", id: "bedommelser" }, h("h2", null, "Bedømmelser"),
      h("p", { class: "sub" }, "Bedømmelser i journalen på skalaen 0,5–10. Gamle stjerner tæller som stjerner × 2."));
    add(sec, kpis([[num(t.ratings), "bedømmelser"], [num(t.people), "personer"], [dec(t.avg10), "gennemsnit ud af 10"],
      [t.loved_pct == null ? "–" : t.loved_pct + " %", "fik 8 eller mere"], [num(t.with_quick), "med hurtige svar"]]));
    var dist = R.distribution;
    add(sec, h("div", { class: "grid2" },
      h("div", { class: "panel" }, h("h3", null, "Bedømmelser pr. uge"), h("p", { class: "sub" }, "Uger fra mandag, dansk tid."),
        columns(R.per_week, "ratings", weekLabel, function (r) { return "Uge " + weekNo(r.week) + " (fra " + day(r.week) + "): " + num(r.ratings) + " bedømmelser fra " + num(r.people) + " personer"; }, { aria: "Bedømmelser pr. uge" }),
        asTable([{ t: "Uge" }, { t: "Bedømmelser", num: 1 }, { t: "Personer", num: 1 }], R.per_week.map(function (r) { return ["Uge " + weekNo(r.week) + " (" + day(r.week) + ")", num(r.ratings), num(r.people)]; }))),
      h("div", { class: "panel" }, h("h3", null, "Fordeling på skalaen"), h("p", { class: "sub" }, "Antal bedømmelser pr. karakter, 0,5 til 10."),
        columns(dist, "n", function (r) { return r.score % 1 === 0 && r.score % 2 === 0 ? String(r.score) : ""; },
          function (r) { return dec(r.score) + ": " + num(r.n) + " bedømmelser"; }, { aria: "Fordeling af karakterer", maxLabels: 20, allLabels: true }),
        asTable([{ t: "Karakter", num: 1 }, { t: "Antal", num: 1 }], dist.map(function (r) { return [dec(r.score), num(r.n)]; })))));

    var q = R.quick;
    var likedMax = Math.max.apply(null, q.liked.items.map(function (x) { return Math.max(x.plus, x.minus); }).concat([1]));
    var likedPart = [h("h3", null, "Hvad kunne folk lide?"),
      h("p", { class: "sub" }, num(q.liked.answered) + " bedømmelser har svaret."),
      q.liked.items.length ? [
        h("div", { class: "legend" }, h("span", null, h("i", { style: "background:var(--minus)" }), "Kunne ikke lide"), h("span", null, h("i", { style: "background:var(--plus)" }), "Kunne lide")),
        h("div", { class: "div" }, q.liked.items.map(function (x) {
          return h("div", { class: "row", title: (LIKED[x.key] || x.key) + ": " + x.plus + " kunne lide, " + x.minus + " kunne ikke lide" },
            h("span", null, LIKED[x.key] || x.key),
            h("span", { class: "neg" }, x.minus ? h("span", { class: "n" }, "−" + x.minus) : null, h("span", { class: "b", style: "width:" + (x.minus / likedMax * 80) + "%" })),
            h("span", { class: "pos" }, h("span", { class: "b", style: "width:" + (x.plus / likedMax * 80) + "%" }), x.plus ? h("span", { class: "n" }, "+" + x.plus) : null));
        }))] : h("p", { class: "muted small" }, "Ingen svar i perioden.")];
    var vfm = q.value_for_money, again = q.buy_again;
    var valuePanel = h("div", { class: "panel" },
      h("h3", null, "Pengene værd?"), h("p", { class: "sub" }, num(vfm.answered) + " svar."),
      vfm.answered ? shares([{ label: "Ja", n: vfm.yes }, { label: "Sådan da", n: vfm.so_so }, { label: "Nej", n: vfm.no }], vfm.answered) : h("p", { class: "muted small" }, "Ingen svar i perioden."),
      h("h3", { style: "margin-top:16px" }, "Køb igen?"), h("p", { class: "sub" }, num(again.answered) + " svar."),
      again.answered ? shares([{ label: "Ja", n: again.yes }, { label: "Nej", n: again.no }], again.answered) : h("p", { class: "muted small" }, "Ingen svar i perioden."));
    var w = q.where;
    var whereItems = Object.keys(w.items || {}).map(function (k) { return { label: WHERE[k] || k, n: w.items[k] }; }).sort(function (a, b) { return b.n - a.n; });
    var likedPanel = h("div", { class: "panel" }, likedPart,
      h("h3", { style: "margin-top:16px" }, "Hvor fik du den?"), h("p", { class: "sub" }, num(w.answered) + " svar."),
      barList(whereItems, { empty: "Ingen svar i perioden." }));
    add(sec, h("div", { class: "grid2", style: "margin-top:14px" }, likedPanel, valuePanel));
    add(sec, h("div", { class: "panel", style: "margin-top:14px" }, h("h3", null, "Gennemsnit pr. producent"), h("p", { class: "sub" }, "Hver person tæller én gang. Samlet på producenten i kataloget, ellers på navnet på etiketten."),
        R.top_producers.length ? tableOf([{ t: "Producent" }, { t: "Vine", num: 1 }, { t: "Bed.", num: 1 }, { t: "Pers.", num: 1 }, { t: "Gns.", num: 1 }],
          R.top_producers.map(function (p) { return h("tr", null, h("td", null, p.name), h("td", { class: "num" }, num(p.wines)), h("td", { class: "num" }, num(p.ratings)), h("td", { class: "num" }, num(p.people)), h("td", { class: "num" }, dec(p.avg10))); }))
          : h("p", { class: "muted small" }, "Ingen i perioden.")));
    add(sec, h("div", { class: "panel", style: "margin-top:14px" }, h("h3", null, "Gennemsnit pr. vin"),
      h("p", { class: "sub" }, "De 30 mest bedømte vine. Hver person tæller én gang pr. vin, med sin seneste bedømmelse."),
      R.top_wines.length ? tableOf([{ t: "Vin" }, { t: "Bed.", num: 1 }, { t: "Pers.", num: 1 }, { t: "Gns.", num: 1 }],
        R.top_wines.map(function (x) { return h("tr", null, wineCell(x), h("td", { class: "num" }, num(x.ratings)), h("td", { class: "num" }, num(x.people)), h("td", { class: "num" }, dec(x.avg10))); }))
        : h("p", { class: "muted small" }, "Ingen i perioden.")));
    add(sec, h("div", { class: "panel", style: "margin-top:14px" }, h("h3", null, "De nyeste bedømmelser"),
      h("p", { class: "sub" }, "De 25 nyeste i perioden. Kun dag, vin, karakter og hurtige svar: ingen navne, noter eller billeder."),
      R.recent.length ? tableOf([{ t: "Dag" }, { t: "Vin" }, { t: "Karakter", num: 1 }, { t: "Hurtige svar" }],
        R.recent.map(function (x) {
          var tags = [];
          if (x.liked) Object.keys(x.liked).forEach(function (k) { tags.push((x.liked[k] > 0 ? "+ " : "− ") + (LIKED[k] || k)); });
          if (x.value_for_money != null) tags.push("Pengene værd: " + (x.value_for_money === 1 ? "ja" : x.value_for_money === 0 ? "sådan da" : "nej"));
          if (x.buy_again != null) tags.push("Køb igen: " + (x.buy_again ? "ja" : "nej"));
          if (x.where) tags.push(WHERE[x.where] || x.where);
          return h("tr", null, h("td", { style: "white-space:nowrap" }, day(x.day)), wineCell(x.wine),
            h("td", { class: "num" }, h("span", { class: "score" }, dec(x.score10))),
            h("td", null, tags.length ? h("div", { class: "quick" }, tags.map(function (t) { return h("span", { class: "tag" }, t); })) : h("span", { class: "muted" }, "–")));
        })) : h("p", { class: "muted small" }, "Ingen i perioden.")));
    return sec;
  }

  function scansBlock(Sx) {
    var t = Sx.totals, src = t.by_source || {};
    var sec = h("section", { class: "block", id: "scanninger" }, h("h2", null, "Scanninger"),
      h("p", { class: "sub" }, "Alle scanninger af etiketter og vinkort, også dem appen ikke kunne genkende."));
    add(sec, kpis([[num(t.scans), "scanninger"], [num(t.people), "personer"], [num(src.label || 0), "etiketter genkendt"],
      [num((src.label_miss || 0) + (src.list_miss || 0)), "ikke genkendt"], [num((src.list || 0)), "vinkort"],
      [num(t.with_wine), "koblet til en vin (" + num(t.known_wine) + " kendte, " + num(t.new_wine) + " nye)"]]));
    add(sec, h("div", { class: "panel" }, h("h3", null, "Scanninger pr. uge"), h("p", { class: "sub" }, "Alle typer. Hold musen over en uge for at se fordelingen."),
      columns(Sx.per_week, "scans", weekLabel, function (r) {
        return "Uge " + weekNo(r.week) + " (fra " + day(r.week) + "): " + num(r.scans) + " scanninger fra " + num(r.people) + " personer. Etiketter " + num(r.label) + ", vinkort " + num(r.list) + ", ikke genkendt " + num(r.misses);
      }, { aria: "Scanninger pr. uge" }),
      asTable([{ t: "Uge" }, { t: "I alt", num: 1 }, { t: "Etiketter", num: 1 }, { t: "Vinkort", num: 1 }, { t: "Ikke genkendt", num: 1 }, { t: "Personer", num: 1 }],
        Sx.per_week.map(function (r) { return ["Uge " + weekNo(r.week) + " (" + day(r.week) + ")", num(r.scans), num(r.label), num(r.list), num(r.misses), num(r.people)]; }))));
    add(sec, h("div", { class: "grid2", style: "margin-top:14px" },
      h("div", { class: "panel" }, h("h3", null, "Mest scannede vine"), h("p", { class: "sub" }, "Kun scanninger, der er koblet til en vin."),
        Sx.top_wines.length ? tableOf([{ t: "Vin" }, { t: "Scan.", num: 1 }, { t: "Pers.", num: 1 }],
          Sx.top_wines.map(function (x) { return h("tr", null, wineCell(x), h("td", { class: "num" }, num(x.scans)), h("td", { class: "num" }, num(x.people))); }))
          : h("p", { class: "muted small" }, "Ingen i perioden.")),
      h("div", { class: "panel" }, h("h3", null, "Mest scannede producenter"), h("p", { class: "sub" }, "Samlet på producenten i kataloget, ellers på navnet."),
        Sx.top_producers.length ? tableOf([{ t: "Producent" }, { t: "Vine", num: 1 }, { t: "Scan.", num: 1 }, { t: "Pers.", num: 1 }],
          Sx.top_producers.map(function (x) { return h("tr", null, h("td", null, x.name), h("td", { class: "num" }, num(x.wines)), h("td", { class: "num" }, num(x.scans)), h("td", { class: "num" }, num(x.people))); }))
          : h("p", { class: "muted small" }, "Ingen i perioden."))));
    return sec;
  }

  function clicksBlock(C) {
    var sec = h("section", { class: "block", id: "klik" }, h("h2", null, "Klik på købslinks"),
      h("p", { class: "sub" }, "Klik på \"Køb hos …\" til partnernes butikker: vin, glas og andet. Talt af edgefunktionen go i tabellen buy_clicks (migration 0187)."));
    if (!C.available) {
      add(sec, h("div", { class: "callout" }, h("h3", null, "Ingen klik at vise endnu"),
        h("p", { style: "margin:0" }, "Tabellen buy_clicks findes ikke i databasen endnu. Den kommer med migration 0187, edgefunktionen go og \"Køb hos …\" i appen (byggeplanen afsnit 9, trin P1)."),
        h("ul", null, h("li", null, "Så snart 0187 er anvendt, viser denne side klikkene uden en ny version."),
          h("li", null, "Klik fra appen kræver et build med knappen, og flaget partner.buy skal være slået til."),
          h("li", null, "Se afsnittet \"Købslinks i dag\" nederst for de links, der findes nu, og hvordan de bliver målt."))));
      return sec;
    }
    var t = C.totals;
    add(sec, kpis([[num(t.clicks), "klik"], [num(t.partners), t.partners === 1 ? "partner" : "partnere"], [num(t.wines), t.wines === 1 ? "vin" : "vine"]]));
    add(sec, h("p", { class: "muted small", style: "margin:-6px 0 14px" }, "Et klik har ingen bruger, fordi linket åbner i Safari. Derfor tæller dine egne testklik med her."));
    add(sec, h("div", { class: "panel" }, h("h3", null, "Klik pr. uge"),
      columns(C.per_week, "clicks", weekLabel, function (r) { return "Uge " + weekNo(r.week) + " (fra " + day(r.week) + "): " + num(r.clicks) + " klik"; }, { aria: "Klik pr. uge" }),
      asTable([{ t: "Uge" }, { t: "Klik", num: 1 }], C.per_week.map(function (r) { return ["Uge " + weekNo(r.week) + " (" + day(r.week) + ")", num(r.clicks)]; }))));
    add(sec, h("div", { class: "grid2", style: "margin-top:14px" },
      h("div", { class: "panel" }, h("h3", null, "Pr. partner"),
        barList(C.by_partner.map(function (x) { return { label: (x.name || "Ukendt partner") + (x.type ? " · " + (TYPE[x.type] || x.type) : ""), n: x.clicks }; }))),
      h("div", { class: "panel" }, h("h3", null, "Pr. sted i appen"),
        barList(C.by_source.map(function (x) { return { label: x.key == null ? "Ikke angivet" : (SCREEN[x.key] || x.key), n: x.clicks }; }))),
      h("div", { class: "panel" }, h("h3", null, "Pr. land"),
        barList(C.by_country.map(function (x) { return { label: countryName(x.key), n: x.clicks }; }))),
      h("div", { class: "panel" }, h("h3", null, "Pr. vin"), h("p", { class: "sub" }, "Klik på glas og udstyr har ingen vin."),
        C.by_wine.length ? tableOf([{ t: "Vin" }, { t: "Klik", num: 1 }],
          C.by_wine.map(function (x) { return h("tr", null, wineCell(x), h("td", { class: "num" }, num(x.clicks))); }))
          : h("p", { class: "muted small" }, "Ingen i perioden."))));
    return sec;
  }

  function partnersBlock(P, C) {
    var sec = h("section", { class: "block", id: "partnere" }, h("h2", null, "Partnere"),
      h("p", { class: "sub" }, "Kodeindløsninger og klik i den valgte periode. Rapporten er den samme, som partneren får (mindst 10 personer bag hvert tal)."));
    var clicksBy = {};
    if (C.available) C.by_partner.forEach(function (x) { if (x.partner_id) clicksBy[x.partner_id] = x.clicks; });
    var list = h("div", { class: "partners" });
    P.items.forEach(function (p) { list.appendChild(partnerCard(p, C.available ? (clicksBy[p.id] || 0) : null)); });
    list.appendChild(partnerCard(null, null));
    add(sec, list);
    var u = P.unlinked_codes;
    if (u.codes) add(sec, h("p", { class: "muted small", style: "margin-top:10px" },
      (u.codes === 1 ? "1 kode hører" : num(u.codes) + " koder hører") + " ikke til en partner (fx testerprogrammet): " + num(u.redemptions_period) + " indløsninger i perioden, " + num(u.redemptions) + " i alt."));
    if (!P.items.length) add(sec, h("div", { class: "empty" }, "Ingen partnere i tabellen partners endnu."));
    return sec;
  }

  function monthOptions() {
    var opts = [h("option", { value: "" }, "Hele perioden")];
    var t = todayCph(), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
    for (var i = 0; i < 18; i++) {
      var v = y + "-" + String(m).padStart(2, "0") + "-01";
      if (v < "2026-08-01") break;
      opts.push(h("option", { value: v }, MONTHS_LONG[m - 1] + " " + y));
      m--; if (!m) { m = 12; y--; }
    }
    return opts;
  }

  function partnerCard(p, clicks) {
    var key = p ? p.id : "demo";
    var out = h("div", { class: "report", hidden: true });
    var month = h("select", { "aria-label": "Måned", disabled: S.demo ? true : null, title: S.demo ? "Eksempeldata: altid hele perioden" : null }, monthOptions());
    var btn = h("button", { class: "btn ghost", type: "button", style: "padding:7px 12px", onclick: function () {
      btn.disabled = true; out.hidden = false; clear(out); add(out, h("p", { class: "muted" }, "Henter rapport …"));
      fetchReport(p ? p.id : null, month.value || null).then(function (r) {
        btn.disabled = false; clear(out); add(out, reportView(r));
      }, function (e) { btn.disabled = false; clear(out); add(out, h("p", { class: "msg err" }, "Det gik ikke: " + (e.message || e))); });
    } }, "Vis rapport");
    if (!p) {
      return h("div", { class: "panel partner" }, h("h3", null, "Alle vine (demo-rapport)"),
        h("div", { class: "meta" }, "partner_report_demo: samme regler som en partnerrapport, men over alle vine i appen. Det er den, du kan vise en ny partner."),
        h("div", { class: "report-row" }, month, btn), out);
    }
    return h("div", { class: "panel partner" },
      h("div", { style: "display:flex;justify-content:space-between;gap:8px;align-items:baseline" }, h("h3", null, p.name),
        h("span", { class: "tag " + p.status }, STATUS[p.status] || p.status)),
      h("div", { class: "meta" }, [TYPE[p.type] || p.type, (p.countries || []).map(countryName).join(", ") || "Ingen lande",
        p.sourced_by ? "skaffet af " + p.sourced_by : null, num(p.wines) + (p.wines === 1 ? " vin" : " vine"), "siden " + day(p.since, true)].filter(Boolean).join(" · ")),
      h("dl", null,
        h("div", null, h("dt", null, "Indløsninger"), h("dd", null, num(p.redemptions_period), " ", h("small", null, "af " + num(p.redemptions) + " i alt"))),
        h("div", null, h("dt", null, "Klik"), h("dd", null, clicks == null ? "–" : num(clicks))),
        h("div", null, h("dt", null, "Aktive koder"), h("dd", null, num(p.codes_live), " ", h("small", null, "af " + num(p.codes))))),
      p.last_redemption ? h("p", { class: "muted small", style: "margin:-4px 0 8px" }, "Seneste indløsning " + day(p.last_redemption, true) + ".") : null,
      h("div", { class: "report-row" }, month, btn), out);
  }

  function fetchReport(id, month) {
    if (S.demo) {
      var src = S.demoReports;
      var r = src ? (id ? src.partners[id] : src.demo) : null;
      return r ? Promise.resolve(r) : Promise.reject(new Error("Ingen eksempelrapport for denne partner."));
    }
    return sb.rpc("admin_partner_report", { p_partner: id, p_month: month }).then(function (res) {
      if (res.error) throw res.error; return res.data;
    });
  }

  function reportView(r) {
    function few() { return h("span", { class: "few" }, "For få personer endnu (under " + r.min_people + ")."); }
    var rows = [];
    function row(label, cell) { rows.push(h("tr", null, h("td", null, label), h("td", null, cell))); }
    row("Scanninger", r.scans.enough ? num(r.scans.scans) + " fra " + num(r.scans.people) + " personer" : few());
    row("Bedømmelser", r.ratings.enough ? dec(r.ratings.avg10) + " i snit · " + r.ratings.loved_pct + " % gav 8+ · " + num(r.ratings.people) + " personer" : few());
    row("Pengene værd", r.value_for_money.enough ? "Ja " + r.value_for_money.yes_pct + " % · sådan da " + r.value_for_money.so_so_pct + " % · nej " + r.value_for_money.no_pct + " %" : few());
    row("Køb igen", r.buy_again.enough ? "Ja " + r.buy_again.yes_pct + " %" : few());
    row("Hvor fik de den", r.where.enough ? Object.keys(r.where.items).map(function (k) { return (WHERE[k] || k) + " " + r.where.items[k] + " %"; }).join(" · ") : few());
    if (r.mode === "partner") row("Andre vine i appen", r.benchmark && r.benchmark.enough ? dec(r.benchmark.avg10) + " i snit (" + num(r.benchmark.people) + " personer)" : few());
    row("Vine i rapporten", r.wines.length ? r.wines.map(function (w) { return w.name; }).join(", ") : (r.wines_below ? num(r.wines_below) + " vine, alle med under " + r.min_people + " personer" : "Ingen"));
    return h("div", null,
      h("p", { class: "small muted", style: "margin:0 0 6px" }, (r.mode === "demo" ? "Demo-rapport, alle vine" : "Rapport for " + (r.partner && r.partner.name)) + " · " +
        (r.month ? r.month : "hele perioden") + (r.wines_in_scope != null ? " · " + num(r.wines_in_scope) + " vine hører til partneren" : "")),
      tableOf([{ t: "" }, { t: "" }], rows),
      h("p", { class: "small muted", style: "margin:6px 0 0" }, "PDF'en laves stadig med scriptet partner-report.mjs."));
  }

  function linksTodayBlock() {
    var rows = [
      ["Appen", "Ingen links til at købe vin, glas eller udstyr i dag.", "–", "\"Køb hos …\" er bygget bag flaget partner.buy (PR #100, 0187), men ikke anvendt og ikke i et build."],
      ["Appen", "Premium (køb i appen via Apple)", "RevenueCat og PostHog (paywall-events)", "Ikke et køb af vin. Ses i RevenueCat."],
      ["Appen", "Partnerkode-siden (winelingo.app/partner) og vilkår", "PostHog partner_code_opened", "Ikke et køb."],
      ["winelingo.app", "App Store-knapper på næsten alle sider", "Umami appstore-click (med side)", "Umami → Events. Ikke et køb af vin."],
      ["winelingo.app", "Kurset på nettet og gavekort (/course/, /gift/)", "Umami course-checkout, course-purchase, gift-buy", "Umami. Betaling via Paddle, som endnu ikke er live."],
      ["winelingo.app", "Links til Vivino og andre apps på sammenligningssiderne", "Ingen måling", "Ikke købslinks."],
    ];
    return h("section", { class: "block", id: "links-i-dag" }, h("h2", null, "Købslinks i dag"),
      h("p", { class: "sub" }, "Gennemgang af app og site 20. december 2026: hvilke links fører til et køb, og hvordan måles de?"),
      h("div", { class: "panel linklist" }, rows.map(function (r) {
        return h("div", { class: "item" }, h("span", { class: "where" }, r[0]), h("span", { class: "what" }, r[1]),
          h("span", { class: "how" }, "Måles med: " + r[2]), h("span", { class: "note" }, r[3]));
      })),
      h("div", { class: "callout", style: "margin-top:12px" }, h("h3", null, "Det mangler for at måle køb af vin og glas"),
        h("ul", null,
          h("li", null, "Alle købslinks, både i appen og på sitet, skal gå gennem edgefunktionen go, så klikket lander i buy_clicks og vises her."),
          h("li", null, "Sitet har i dag ingen links til butikker. Får partnerne \"Køb her\" på sitet (fx på producentsider eller i parringsguides), skal linket være winelingo.app → go og ikke et direkte link."),
          h("li", null, "Umami-tal kan ikke vises på denne side: sitet har ingen server, og Umamis API kræver en hemmelig nøgle. Læs dem i Umami."),
          h("li", null, "Salg (ikke kun klik) kommer i commission_lines (0187, ikke anvendt) og månedsoversigten fra commission-report.mjs. Siden viser dem ikke endnu."))));
  }

  // ---------------------------------------------------------------- data
  function load() {
    if (S.demo) {
      var c = S.filter.country;
      S.data = c ? S.demo.by_country[c] : S.demo.all;
      if (!S.data) S.data = S.demo.all;
      render(); return;
    }
    var f = S.filter;
    if (!f.from || !f.to) { var per = periodFor(f.preset); f.from = per.from; f.to = per.to; }
    app.classList.add("loading");
    sb.rpc("admin_dashboard", { p_from: f.from, p_to: f.to, p_country: f.country || null }).then(function (res) {
      app.classList.remove("loading");
      if (res.error) {
        if (/admin only/.test(res.error.message || "")) { viewNoAccess(); return; }
        clear(app); viewError(res.error); return;
      }
      S.data = res.data; render();
    }, function (e) { app.classList.remove("loading"); clear(app); viewError(e); });
  }

  function logout() { sb.auth.signOut().then(function () { S.session = null; S.data = null; showWho(); viewLogin(); }); }
  function showWho() {
    var who = document.getElementById("who");
    who.hidden = !S.session;
    document.getElementById("who-email").textContent = S.session ? S.session.user.email || "" : "";
  }

  function afterLogin() {
    showWho();
    clear(app); add(app, h("p", { class: "muted" }, "Tjekker adgang …"));
    sb.rpc("admin_whoami").then(function (res) {
      if (res.error) { clear(app); viewError(res.error); return; }
      if (!res.data || !res.data.admin) { viewNoAccess(); return; }
      load();
    });
  }

  // ---------------------------------------------------------------- boot
  if (DEMO) {
    document.getElementById("demo-banner").hidden = false;
    document.title = "Eksempeldata · Admin · Winelingo";
    Promise.all([fetch("/admin/demo.json").then(function (r) { return r.json(); }),
                 fetch("/admin/demo-report.json").then(function (r) { return r.json(); })]).then(function (x) {
      S.demo = x[0]; S.demoReports = x[1]; S.filter.preset = "12w"; load();
    }, function (e) { clear(app); viewError(e); });
    return;
  }
  if (!window.supabase) { clear(app); viewError("supabase-js kunne ikke indlæses."); return; }
  sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", storageKey: "wl-admin-auth" }
  });
  var started = false;
  sb.auth.onAuthStateChange(function (ev, session) {
    var had = !!S.session;
    S.session = session;
    if (session && !had && started) afterLogin();
    if (!session && had) { showWho(); viewLogin(); }
  });
  sb.auth.getSession().then(function (res) {
    started = true;
    S.session = res.data && res.data.session;
    if (S.session) afterLogin(); else viewLogin();
  });
})();
