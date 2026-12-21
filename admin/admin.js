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
  var LOCALE = "en-GB";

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
  function num(n) { return n == null ? "–" : Number(n).toLocaleString(LOCALE); }
  function dec(n) { return n == null ? "–" : Number(n).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function pct(a, b) { return b ? Math.round(100 * a / b) + "%" : "–"; }
  function plural(n, one, many) { return num(n) + " " + (n === 1 ? one : many); }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function day(s, withYear) {
    if (!s) return "–";
    var p = String(s).slice(0, 10).split("-");
    return Number(p[2]) + " " + MONTHS[Number(p[1]) - 1] + (withYear ? " " + p[0] : "");
  }
  function monthName(s) {                                             // "2026-12-01" → "December 2026"
    var p = String(s).slice(0, 7).split("-");
    return MONTHS_LONG[Number(p[1]) - 1] + " " + p[0];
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
  var COUNTRY = { DK: "Denmark", SE: "Sweden", NO: "Norway", DE: "Germany", GB: "United Kingdom", US: "USA", IT: "Italy",
    FR: "France", ES: "Spain", NL: "Netherlands", FI: "Finland", IS: "Iceland", PT: "Portugal", AT: "Austria", CH: "Switzerland" };
  function countryName(c) { return c == null || c === "none" ? "Not given" : (COUNTRY[c] || c); }
  var LIKED = { fruit: "Fruit", acidity: "Acidity", body: "Body", oak: "Oak", tannin: "Tannin", sweetness: "Sweetness" };
  var WHERE = { supermarket: "Supermarket", shop: "Wine shop", restaurant: "Restaurant/bar", online: "Online", gift: "Gift" };
  // buy_clicks.source values (0187)
  var SCREEN = { wine_page: "Wine page", after_rating: "After rating", producer: "Producer page",
    lesson: "Lesson", club: "Partner club", web: "winelingo.app", card: "Card", other: "Other" };
  var TYPE = { producer: "Producer", shop: "Shop", venue: "Bar/restaurant", brand: "Brand" };
  var STATUS = { lead: "Lead", talking: "Talking", pilot: "Pilot", active: "Active", paused: "Paused", ended: "Ended" };
  var COLOR = { red: "red", white: "white", rose: "rosé", sparkling: "sparkling", orange: "orange", dessert: "dessert", fortified: "fortified" };

  function wineCell(w) {
    if (!w || !w.name) return h("td", null, h("span", { class: "muted" }, w && w.id === null ? "Not a wine (e.g. glasses)" : "No wine"));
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
    return h("details", { class: "as-table" }, h("summary", null, "Show as table"),
      tableOf(headers, rows.map(function (r) { return h("tr", null, r.map(function (c, i) { return h("td", { class: headers[i].num ? "num" : null }, c); })); })));
  }
  function barList(items, opts) {
    opts = opts || {};
    if (!items.length) return h("p", { class: "muted small" }, opts.empty || "Nothing in this period.");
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
      return h("div", { class: "row", title: x.label + ": " + num(x.n) + " of " + num(total) },
        h("span", null, x.label),
        h("span", { class: "track" }, h("span", { class: "b", style: "width:" + (p * 100) + "%" })),
        h("span", { class: "n" }, pct(x.n, total)));
    }));
  }
  function weekTip(r) { return "Week " + weekNo(r.week) + " (from " + day(r.week) + ")"; }
  function weekCell(r) { return "Week " + weekNo(r.week) + " (" + day(r.week) + ")"; }
  var NONE = "None in this period.";

  // ---------------------------------------------------------------- views
  function viewLogin(note) {
    clear(app);
    var email = h("input", { type: "email", autocomplete: "email", placeholder: "Your email", required: true, "aria-label": "Email" });
    var pw = h("input", { type: "password", autocomplete: "current-password", placeholder: "Password", "aria-label": "Password" });
    var msg = h("p", { class: "msg", role: "status" });
    var send = h("button", { class: "btn", type: "submit" }, "Send login link");
    function say(t, ok) { msg.textContent = t; msg.className = "msg " + (ok ? "ok" : "err"); }
    var form = h("form", { onsubmit: function (e) {
      e.preventDefault();
      var e1 = email.value.trim();
      if (!e1) { say("Enter your email."); return; }
      send.disabled = true; say("Sending …", true);
      sb.auth.signInWithOtp({ email: e1, options: { shouldCreateUser: false, emailRedirectTo: HERE } }).then(function (res) {
        send.disabled = false;
        if (res.error) say("That didn't work: " + res.error.message);
        else say("Check your email and open the link on this device.", true);
      });
    } }, email, send, msg);
    var pwBtn = h("button", { class: "btn ghost", type: "button", onclick: function () {
      if (!email.value.trim() || !pw.value) { say("Enter both email and password."); return; }
      pwBtn.disabled = true; say("Logging in …", true);
      sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value }).then(function (res) {
        pwBtn.disabled = false;
        if (res.error) say("Wrong email or password.");
      });
    } }, "Log in");
    add(app, h("div", { class: "card login" },
      h("h1", null, "Admin"),
      h("p", { class: "muted" }, "For the owner account only. Log in with the email you use in the app."),
      note ? h("p", { class: "msg err" }, note) : null,
      form,
      h("details", null, h("summary", null, "Log in with a password instead"),
        h("div", { style: "display:grid;gap:10px;margin-top:10px" }, pw, pwBtn)),
      h("p", { class: "muted small", style: "margin-top:16px" }, "Just want to see what the page looks like? ",
        h("a", { href: "/admin/?demo=1" }, "See example data"), ".")));
  }

  function viewNoAccess() {
    clear(app);
    add(app, h("div", { class: "card login" },
      h("h1", null, "No access"),
      h("p", null, "The account ", h("strong", null, (S.session && S.session.user.email) || ""), " doesn't have access to the admin page."),
      h("p", { class: "muted small" }, "Access is set by the admin_owners table in the database."),
      h("button", { class: "btn ghost", type: "button", onclick: logout }, "Log out")));
  }

  function viewError(e) {
    add(app, h("div", { class: "err-box" }, h("strong", null, "Couldn't load the numbers. "),
      String((e && (e.message || e.details)) || e),
      e && /admin_dashboard|function .* does not exist|schema cache/i.test(e.message || "") ?
        h("p", { class: "small" }, "Has migration 0189 (the admin functions) been applied to the database?") : null));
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
    var presets = [["4w", "4 weeks"], ["12w", "12 weeks"], ["26w", "6 months"], ["52w", "12 months"], ["all", "All"], ["custom", "Custom …"]];
    var chips = h("div", { class: "chips", role: "group", "aria-label": "Period" }, presets.map(function (p) {
      return h("button", { type: "button", class: "chip", "aria-pressed": String(f.preset === p[0]), disabled: S.demo ? true : null,
        onclick: function () {
          f.preset = p[0];
          if (p[0] !== "custom") { var per = periodFor(p[0]); f.from = per.from; f.to = per.to; load(); } else render();
        } }, p[1]);
    }));
    add(bar, h("label", null, "Period", chips));
    if (f.preset === "custom" && !S.demo) {
      var from = h("input", { type: "date", value: f.from || "", min: "2025-01-01", max: todayCph(), "aria-label": "From" });
      var to = h("input", { type: "date", value: f.to || "", min: "2025-01-01", max: todayCph(), "aria-label": "To" });
      add(bar, h("div", { class: "custom" }, h("label", null, "From", from), h("label", null, "To", to),
        h("button", { class: "btn", type: "button", style: "padding:8px 12px", onclick: function () {
          if (!from.value || !to.value || from.value > to.value) { alert("Pick a start date on or before the end date."); return; }
          f.from = from.value; f.to = to.value; load();
        } }, "Show")));
    }
    var sel = h("select", { "aria-label": "Country", onchange: function () { f.country = sel.value; load(); } },
      h("option", { value: "" }, "All countries"));
    (d.meta.countries || []).forEach(function (c) {
      var v = c.country == null ? "none" : c.country;
      sel.appendChild(h("option", { value: v, selected: f.country === v ? true : null }, countryName(c.country) + " (" + num(c.people) + ")"));
    });
    if (f.country && !(d.meta.countries || []).some(function (c) { return (c.country == null ? "none" : c.country) === f.country; }))
      sel.appendChild(h("option", { value: f.country, selected: true }, countryName(f.country)));
    add(bar, h("label", null, "Country", sel));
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
        h("h1", null, "How people use the app with wine")),
      h("div", { class: "muted small" }, day(per.from, true) + " – " + day(per.to, true) + " · " + (d.country ? countryName(d.country) : "All countries"))));
    var notes = h("ul", { class: "notes" },
      h("li", null, (d.meta.excluded_accounts === 1 ? "1 own or test account is" : num(d.meta.excluded_accounts) + " own and test accounts are") + " left out everywhere (report_exclusions, the same list the partner report uses)."),
      noCountry ? h("li", null, "Country isn't given for " + num(noCountry) + " of " + num(people) +
        " profiles. The app asks for it from version 1.5.11, so the country filter only becomes useful after that.") : null,
      h("li", null, d.meta.first_scan_with_wine
        ? "Scans are linked to a wine and producer from " + day(d.meta.first_scan_with_wine, true) + ". Older scans count in the totals, but not in the wine lists."
        : "No scan is linked to a wine yet."),
      h("li", null, d.meta.first_quick_answer
        ? "Quick answers (liked, value for money, buy again, where did you get it) exist from " + day(d.meta.first_quick_answer, true) + "."
        : "Nobody has answered the quick questions yet. They come with app version 1.5.11."));
    add(app, notes);
    add(app, h("nav", { class: "jump", "aria-label": "Sections" },
      h("a", { href: "#ratings" }, "Ratings"), h("a", { href: "#scans" }, "Scans"),
      h("a", { href: "#clicks" }, "Buy-link clicks"), h("a", { href: "#partners" }, "Partners"), h("a", { href: "#links-today" }, "Buy links today")));
    add(app, ratingsBlock(d.ratings));
    add(app, scansBlock(d.scans));
    add(app, clicksBlock(d.clicks));
    add(app, partnersBlock(d.partners, d.clicks));
    add(app, linksTodayBlock());
    add(app, h("footer", { class: "foot" }, "Loaded " + new Date(d.generated_at).toLocaleString(LOCALE) +
      ". The numbers come from admin_dashboard (migration 0189). Names, emails, user ids, notes and photos are never shown."));
  }

  function kpis(list) {
    return h("div", { class: "kpis" }, list.map(function (k) { return h("div", { class: "kpi" }, h("div", { class: "v" }, k[0]), h("div", { class: "l" }, k[1])); }));
  }
  function weekLabel(r) { return "W" + weekNo(r.week); }

  function ratingsBlock(R) {
    var t = R.totals;
    var sec = h("section", { class: "block", id: "ratings" }, h("h2", null, "Ratings"),
      h("p", { class: "sub" }, "Ratings in the journal on the 0.5–10 scale. Old star ratings count as stars × 2."));
    add(sec, kpis([[num(t.ratings), "ratings"], [num(t.people), "people"], [dec(t.avg10), "average out of 10"],
      [t.loved_pct == null ? "–" : t.loved_pct + "%", "scored 8 or more"], [num(t.with_quick), "with quick answers"]]));
    var dist = R.distribution;
    add(sec, h("div", { class: "grid2" },
      h("div", { class: "panel" }, h("h3", null, "Ratings per week"), h("p", { class: "sub" }, "Weeks start on Monday, Danish time."),
        columns(R.per_week, "ratings", weekLabel, function (r) { return weekTip(r) + ": " + plural(r.ratings, "rating", "ratings") + " from " + plural(r.people, "person", "people"); }, { aria: "Ratings per week" }),
        asTable([{ t: "Week" }, { t: "Ratings", num: 1 }, { t: "People", num: 1 }], R.per_week.map(function (r) { return [weekCell(r), num(r.ratings), num(r.people)]; }))),
      h("div", { class: "panel" }, h("h3", null, "Spread on the scale"), h("p", { class: "sub" }, "Number of ratings per score, 0.5 to 10."),
        columns(dist, "n", function (r) { return r.score % 1 === 0 && r.score % 2 === 0 ? String(r.score) : ""; },
          function (r) { return dec(r.score) + ": " + plural(r.n, "rating", "ratings"); }, { aria: "Spread of scores", maxLabels: 20, allLabels: true }),
        asTable([{ t: "Score", num: 1 }, { t: "Count", num: 1 }], dist.map(function (r) { return [dec(r.score), num(r.n)]; })))));

    var q = R.quick;
    var likedMax = Math.max.apply(null, q.liked.items.map(function (x) { return Math.max(x.plus, x.minus); }).concat([1]));
    var likedPart = [h("h3", null, "What did people like?"),
      h("p", { class: "sub" }, plural(q.liked.answered, "rating", "ratings") + " answered."),
      q.liked.items.length ? [
        h("div", { class: "legend" }, h("span", null, h("i", { style: "background:var(--minus)" }), "Didn't like"), h("span", null, h("i", { style: "background:var(--plus)" }), "Liked")),
        h("div", { class: "div" }, q.liked.items.map(function (x) {
          return h("div", { class: "row", title: (LIKED[x.key] || x.key) + ": " + x.plus + " liked, " + x.minus + " didn't like" },
            h("span", null, LIKED[x.key] || x.key),
            h("span", { class: "neg" }, x.minus ? h("span", { class: "n" }, "−" + x.minus) : null, h("span", { class: "b", style: "width:" + (x.minus / likedMax * 80) + "%" })),
            h("span", { class: "pos" }, h("span", { class: "b", style: "width:" + (x.plus / likedMax * 80) + "%" }), x.plus ? h("span", { class: "n" }, "+" + x.plus) : null));
        }))] : h("p", { class: "muted small" }, "No answers in this period.")];
    var vfm = q.value_for_money, again = q.buy_again;
    var valuePanel = h("div", { class: "panel" },
      h("h3", null, "Value for money?"), h("p", { class: "sub" }, plural(vfm.answered, "answer", "answers") + "."),
      vfm.answered ? shares([{ label: "Yes", n: vfm.yes }, { label: "So-so", n: vfm.so_so }, { label: "No", n: vfm.no }], vfm.answered) : h("p", { class: "muted small" }, "No answers in this period."),
      h("h3", { style: "margin-top:16px" }, "Buy again?"), h("p", { class: "sub" }, plural(again.answered, "answer", "answers") + "."),
      again.answered ? shares([{ label: "Yes", n: again.yes }, { label: "No", n: again.no }], again.answered) : h("p", { class: "muted small" }, "No answers in this period."));
    var w = q.where;
    var whereItems = Object.keys(w.items || {}).map(function (k) { return { label: WHERE[k] || k, n: w.items[k] }; }).sort(function (a, b) { return b.n - a.n; });
    var likedPanel = h("div", { class: "panel" }, likedPart,
      h("h3", { style: "margin-top:16px" }, "Where did you get it?"), h("p", { class: "sub" }, plural(w.answered, "answer", "answers") + "."),
      barList(whereItems, { empty: "No answers in this period." }));
    add(sec, h("div", { class: "grid2", style: "margin-top:14px" }, likedPanel, valuePanel));
    add(sec, h("div", { class: "panel", style: "margin-top:14px" }, h("h3", null, "Average per producer"), h("p", { class: "sub" }, "Each person counts once. Grouped by the producer in the catalogue, otherwise by the name on the label."),
        R.top_producers.length ? tableOf([{ t: "Producer" }, { t: "Wines", num: 1 }, { t: "Ratings", num: 1 }, { t: "People", num: 1 }, { t: "Avg.", num: 1 }],
          R.top_producers.map(function (p) { return h("tr", null, h("td", null, p.name), h("td", { class: "num" }, num(p.wines)), h("td", { class: "num" }, num(p.ratings)), h("td", { class: "num" }, num(p.people)), h("td", { class: "num" }, dec(p.avg10))); }))
          : h("p", { class: "muted small" }, NONE)));
    add(sec, h("div", { class: "panel", style: "margin-top:14px" }, h("h3", null, "Average per wine"),
      h("p", { class: "sub" }, "The 30 most rated wines. Each person counts once per wine, with their latest rating."),
      R.top_wines.length ? tableOf([{ t: "Wine" }, { t: "Ratings", num: 1 }, { t: "People", num: 1 }, { t: "Avg.", num: 1 }],
        R.top_wines.map(function (x) { return h("tr", null, wineCell(x), h("td", { class: "num" }, num(x.ratings)), h("td", { class: "num" }, num(x.people)), h("td", { class: "num" }, dec(x.avg10))); }))
        : h("p", { class: "muted small" }, NONE)));
    add(sec, h("div", { class: "panel", style: "margin-top:14px" }, h("h3", null, "Newest ratings"),
      h("p", { class: "sub" }, "The 25 newest in the period. Only day, wine, score and quick answers: no names, notes or photos."),
      R.recent.length ? tableOf([{ t: "Day" }, { t: "Wine" }, { t: "Score", num: 1 }, { t: "Quick answers" }],
        R.recent.map(function (x) {
          var tags = [];
          if (x.liked) Object.keys(x.liked).forEach(function (k) { tags.push((x.liked[k] > 0 ? "+ " : "− ") + (LIKED[k] || k)); });
          if (x.value_for_money != null) tags.push("Value for money: " + (x.value_for_money === 1 ? "yes" : x.value_for_money === 0 ? "so-so" : "no"));
          if (x.buy_again != null) tags.push("Buy again: " + (x.buy_again ? "yes" : "no"));
          if (x.where) tags.push(WHERE[x.where] || x.where);
          return h("tr", null, h("td", { style: "white-space:nowrap" }, day(x.day)), wineCell(x.wine),
            h("td", { class: "num" }, h("span", { class: "score" }, dec(x.score10))),
            h("td", null, tags.length ? h("div", { class: "quick" }, tags.map(function (t) { return h("span", { class: "tag" }, t); })) : h("span", { class: "muted" }, "–")));
        })) : h("p", { class: "muted small" }, NONE)));
    return sec;
  }

  function scansBlock(Sx) {
    var t = Sx.totals, src = t.by_source || {};
    var sec = h("section", { class: "block", id: "scans" }, h("h2", null, "Scans"),
      h("p", { class: "sub" }, "Every scan of a label or a wine list, including the ones the app couldn't recognise."));
    add(sec, kpis([[num(t.scans), "scans"], [num(t.people), "people"], [num(src.label || 0), "labels recognised"],
      [num((src.label_miss || 0) + (src.list_miss || 0)), "not recognised"], [num((src.list || 0)), "wine lists"],
      [num(t.with_wine), "linked to a wine (" + num(t.known_wine) + " known, " + num(t.new_wine) + " new)"]]));
    add(sec, h("div", { class: "panel" }, h("h3", null, "Scans per week"), h("p", { class: "sub" }, "All types. Hover over a week to see the split."),
      columns(Sx.per_week, "scans", weekLabel, function (r) {
        return weekTip(r) + ": " + plural(r.scans, "scan", "scans") + " from " + plural(r.people, "person", "people") + ". Labels " + num(r.label) + ", wine lists " + num(r.list) + ", not recognised " + num(r.misses);
      }, { aria: "Scans per week" }),
      asTable([{ t: "Week" }, { t: "Total", num: 1 }, { t: "Labels", num: 1 }, { t: "Wine lists", num: 1 }, { t: "Not recognised", num: 1 }, { t: "People", num: 1 }],
        Sx.per_week.map(function (r) { return [weekCell(r), num(r.scans), num(r.label), num(r.list), num(r.misses), num(r.people)]; }))));
    add(sec, h("div", { class: "grid2", style: "margin-top:14px" },
      h("div", { class: "panel" }, h("h3", null, "Most scanned wines"), h("p", { class: "sub" }, "Only scans linked to a wine."),
        Sx.top_wines.length ? tableOf([{ t: "Wine" }, { t: "Scans", num: 1 }, { t: "People", num: 1 }],
          Sx.top_wines.map(function (x) { return h("tr", null, wineCell(x), h("td", { class: "num" }, num(x.scans)), h("td", { class: "num" }, num(x.people))); }))
          : h("p", { class: "muted small" }, NONE)),
      h("div", { class: "panel" }, h("h3", null, "Most scanned producers"), h("p", { class: "sub" }, "Grouped by the producer in the catalogue, otherwise by name."),
        Sx.top_producers.length ? tableOf([{ t: "Producer" }, { t: "Wines", num: 1 }, { t: "Scans", num: 1 }, { t: "People", num: 1 }],
          Sx.top_producers.map(function (x) { return h("tr", null, h("td", null, x.name), h("td", { class: "num" }, num(x.wines)), h("td", { class: "num" }, num(x.scans)), h("td", { class: "num" }, num(x.people))); }))
          : h("p", { class: "muted small" }, NONE))));
    return sec;
  }

  function clicksBlock(C) {
    var sec = h("section", { class: "block", id: "clicks" }, h("h2", null, "Buy-link clicks"),
      h("p", { class: "sub" }, "Taps on \"Buy at …\" through to partners' shops: wine, glasses and more. Counted by the go edge function in the buy_clicks table (migration 0187)."));
    if (!C.available) {
      add(sec, h("div", { class: "callout" }, h("h3", null, "No clicks to show yet"),
        h("p", { style: "margin:0" }, "The buy_clicks table doesn't exist in the database yet. It comes with migration 0187, the go edge function and \"Buy at …\" in the app (build plan section 9, step P1)."),
        h("ul", null, h("li", null, "As soon as 0187 is applied, this page shows the clicks without a new version."),
          h("li", null, "Clicks from the app need a build with the button, and the partner.buy flag has to be on."),
          h("li", null, "See \"Buy links today\" at the bottom for the links that exist now and how they're measured."))));
      return sec;
    }
    var t = C.totals;
    add(sec, kpis([[num(t.clicks), t.clicks === 1 ? "click" : "clicks"], [num(t.partners), t.partners === 1 ? "partner" : "partners"], [num(t.wines), t.wines === 1 ? "wine" : "wines"]]));
    add(sec, h("p", { class: "muted small", style: "margin:-6px 0 14px" }, "A click has no user, because the link opens in Safari. So your own test clicks count here too."));
    add(sec, h("div", { class: "panel" }, h("h3", null, "Clicks per week"),
      columns(C.per_week, "clicks", weekLabel, function (r) { return weekTip(r) + ": " + plural(r.clicks, "click", "clicks"); }, { aria: "Clicks per week" }),
      asTable([{ t: "Week" }, { t: "Clicks", num: 1 }], C.per_week.map(function (r) { return [weekCell(r), num(r.clicks)]; }))));
    add(sec, h("div", { class: "grid2", style: "margin-top:14px" },
      h("div", { class: "panel" }, h("h3", null, "By partner"),
        barList(C.by_partner.map(function (x) { return { label: (x.name || "Unknown partner") + (x.type ? " · " + (TYPE[x.type] || x.type) : ""), n: x.clicks }; }))),
      h("div", { class: "panel" }, h("h3", null, "By place in the app"),
        barList(C.by_source.map(function (x) { return { label: x.key == null ? "Not given" : (SCREEN[x.key] || x.key), n: x.clicks }; }))),
      h("div", { class: "panel" }, h("h3", null, "By country"),
        barList(C.by_country.map(function (x) { return { label: countryName(x.key), n: x.clicks }; }))),
      h("div", { class: "panel" }, h("h3", null, "By wine"), h("p", { class: "sub" }, "Clicks on glasses and gear have no wine."),
        C.by_wine.length ? tableOf([{ t: "Wine" }, { t: "Clicks", num: 1 }],
          C.by_wine.map(function (x) { return h("tr", null, wineCell(x), h("td", { class: "num" }, num(x.clicks))); }))
          : h("p", { class: "muted small" }, NONE))));
    return sec;
  }

  function partnersBlock(P, C) {
    var sec = h("section", { class: "block", id: "partners" }, h("h2", null, "Partners"),
      h("p", { class: "sub" }, "Code redemptions and clicks in the chosen period. The report is the same one the partner gets (at least 10 people behind every number)."));
    var clicksBy = {};
    if (C.available) C.by_partner.forEach(function (x) { if (x.partner_id) clicksBy[x.partner_id] = x.clicks; });
    var list = h("div", { class: "partners" });
    P.items.forEach(function (p) { list.appendChild(partnerCard(p, C.available ? (clicksBy[p.id] || 0) : null)); });
    list.appendChild(partnerCard(null, null));
    add(sec, list);
    var u = P.unlinked_codes;
    if (u.codes) add(sec, h("p", { class: "muted small", style: "margin-top:10px" },
      (u.codes === 1 ? "1 code doesn't" : num(u.codes) + " codes don't") + " belong to a partner (e.g. the tester programme): " +
      plural(u.redemptions_period, "redemption", "redemptions") + " in the period, " + num(u.redemptions) + " in total."));
    if (!P.items.length) add(sec, h("div", { class: "empty" }, "No partners in the partners table yet."));
    return sec;
  }

  function monthOptions() {
    var opts = [h("option", { value: "" }, "Whole period")];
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
    var out = h("div", { class: "report", hidden: true });
    var month = h("select", { "aria-label": "Month", disabled: S.demo ? true : null, title: S.demo ? "Example data: always the whole period" : null }, monthOptions());
    var btn = h("button", { class: "btn ghost", type: "button", style: "padding:7px 12px", onclick: function () {
      btn.disabled = true; out.hidden = false; clear(out); add(out, h("p", { class: "muted" }, "Loading report …"));
      fetchReport(p ? p.id : null, month.value || null).then(function (r) {
        btn.disabled = false; clear(out); add(out, reportView(r));
      }, function (e) { btn.disabled = false; clear(out); add(out, h("p", { class: "msg err" }, "That didn't work: " + (e.message || e))); });
    } }, "Show report");
    if (!p) {
      return h("div", { class: "panel partner" }, h("h3", null, "All wines (demo report)"),
        h("div", { class: "meta" }, "partner_report_demo: the same rules as a partner report, but across every wine in the app. This is the one to show a new partner."),
        h("div", { class: "report-row" }, month, btn), out);
    }
    return h("div", { class: "panel partner" },
      h("div", { style: "display:flex;justify-content:space-between;gap:8px;align-items:baseline" }, h("h3", null, p.name),
        h("span", { class: "tag " + p.status }, STATUS[p.status] || p.status)),
      h("div", { class: "meta" }, [TYPE[p.type] || p.type, (p.countries || []).map(countryName).join(", ") || "No countries",
        p.sourced_by ? "sourced by " + p.sourced_by : null, plural(p.wines, "wine", "wines"), "since " + day(p.since, true)].filter(Boolean).join(" · ")),
      h("dl", null,
        h("div", null, h("dt", null, "Redemptions"), h("dd", null, num(p.redemptions_period), " ", h("small", null, "of " + num(p.redemptions) + " in total"))),
        h("div", null, h("dt", null, "Clicks"), h("dd", null, clicks == null ? "–" : num(clicks))),
        h("div", null, h("dt", null, "Live codes"), h("dd", null, num(p.codes_live), " ", h("small", null, "of " + num(p.codes))))),
      p.last_redemption ? h("p", { class: "muted small", style: "margin:-4px 0 8px" }, "Last redemption " + day(p.last_redemption, true) + ".") : null,
      h("div", { class: "report-row" }, month, btn), out);
  }

  function fetchReport(id, month) {
    if (S.demo) {
      var src = S.demoReports;
      var r = src ? (id ? src.partners[id] : src.demo) : null;
      return r ? Promise.resolve(r) : Promise.reject(new Error("No example report for this partner."));
    }
    return sb.rpc("admin_partner_report", { p_partner: id, p_month: month }).then(function (res) {
      if (res.error) throw res.error; return res.data;
    });
  }

  function reportView(r) {
    function few() { return h("span", { class: "few" }, "Too few people so far (under " + r.min_people + ")."); }
    var rows = [];
    function row(label, cell) { rows.push(h("tr", null, h("td", null, label), h("td", null, cell))); }
    row("Scans", r.scans.enough ? plural(r.scans.scans, "scan", "scans") + " from " + plural(r.scans.people, "person", "people") : few());
    row("Ratings", r.ratings.enough ? dec(r.ratings.avg10) + " average · " + r.ratings.loved_pct + "% gave 8+ · " + plural(r.ratings.people, "person", "people") : few());
    row("Value for money", r.value_for_money.enough ? "Yes " + r.value_for_money.yes_pct + "% · so-so " + r.value_for_money.so_so_pct + "% · no " + r.value_for_money.no_pct + "%" : few());
    row("Buy again", r.buy_again.enough ? "Yes " + r.buy_again.yes_pct + "%" : few());
    row("Where they got it", r.where.enough ? Object.keys(r.where.items).map(function (k) { return (WHERE[k] || k) + " " + r.where.items[k] + "%"; }).join(" · ") : few());
    if (r.mode === "partner") row("Other wines in the app", r.benchmark && r.benchmark.enough ? dec(r.benchmark.avg10) + " average (" + plural(r.benchmark.people, "person", "people") + ")" : few());
    row("Wines in the report", r.wines.length ? r.wines.map(function (w) { return w.name; }).join(", ") : (r.wines_below ? plural(r.wines_below, "wine", "wines") + ", all with under " + r.min_people + " people" : "None"));
    return h("div", null,
      h("p", { class: "small muted", style: "margin:0 0 6px" }, (r.mode === "demo" ? "Demo report, all wines" : "Report for " + (r.partner && r.partner.name)) + " · " +
        (r.month ? monthName(r.month) : "whole period") + (r.wines_in_scope != null ? " · " + plural(r.wines_in_scope, "wine belongs", "wines belong") + " to the partner" : "")),
      tableOf([{ t: "" }, { t: "" }], rows),
      h("p", { class: "small muted", style: "margin:6px 0 0" }, "The PDF is still made with the partner-report.mjs script."));
  }

  function linksTodayBlock() {
    var rows = [
      ["App", "No links to buy wine, glasses or gear today.", "–", "\"Buy at …\" is built behind the partner.buy flag (PR #100, 0187), but isn't applied or in a build."],
      ["App", "Premium (in-app purchase through Apple)", "RevenueCat and PostHog (paywall events)", "Not a wine purchase. See RevenueCat."],
      ["App", "The partner code page (winelingo.app/partner) and terms", "PostHog partner_code_opened", "Not a purchase."],
      ["winelingo.app", "App Store buttons on almost every page", "Umami appstore-click (with the page)", "Umami → Events. Not a wine purchase."],
      ["winelingo.app", "The web course and gift cards (/course/, /gift/)", "Umami course-checkout, course-purchase, gift-buy", "Umami. Payment goes through Paddle, which isn't live yet."],
      ["winelingo.app", "Links to Vivino and other apps on the comparison pages", "Not measured", "Not buy links."],
    ];
    return h("section", { class: "block", id: "links-today" }, h("h2", null, "Buy links today"),
      h("p", { class: "sub" }, "A review of the app and the site on 20 December 2026: which links lead to a purchase, and how are they measured?"),
      h("div", { class: "panel linklist" }, rows.map(function (r) {
        return h("div", { class: "item" }, h("span", { class: "where" }, r[0]), h("span", { class: "what" }, r[1]),
          h("span", { class: "how" }, "Measured with: " + r[2]), h("span", { class: "note" }, r[3]));
      })),
      h("div", { class: "callout", style: "margin-top:12px" }, h("h3", null, "What's missing to measure wine and glass purchases"),
        h("ul", null,
          h("li", null, "Every buy link, in the app and on the site, has to go through the go edge function, so the click lands in buy_clicks and shows up here."),
          h("li", null, "The site has no links to shops today. If partners get \"Buy here\" on the site (e.g. on producer pages or in pairing guides), the link must go winelingo.app → go, not straight to the shop."),
          h("li", null, "Umami numbers can't be shown on this page: the site has no server, and Umami's API needs a secret key. Read them in Umami."),
          h("li", null, "Sales (not just clicks) go into commission_lines (0187, not applied) and the monthly overview from commission-report.mjs. The page doesn't show them yet."))));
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
    clear(app); add(app, h("p", { class: "muted" }, "Checking access …"));
    sb.rpc("admin_whoami").then(function (res) {
      if (res.error) { clear(app); viewError(res.error); return; }
      if (!res.data || !res.data.admin) { viewNoAccess(); return; }
      load();
    });
  }

  // ---------------------------------------------------------------- boot
  if (DEMO) {
    document.getElementById("demo-banner").hidden = false;
    document.title = "Example data · Admin · Winelingo";
    Promise.all([fetch("/admin/demo.json").then(function (r) { return r.json(); }),
                 fetch("/admin/demo-report.json").then(function (r) { return r.json(); })]).then(function (x) {
      S.demo = x[0]; S.demoReports = x[1]; S.filter.preset = "12w"; load();
    }, function (e) { clear(app); viewError(e); });
    return;
  }
  if (!window.supabase) { clear(app); viewError("supabase-js couldn't load."); return; }
  sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", storageKey: "wl-admin-auth" }
  });
  document.getElementById("logout").addEventListener("click", logout);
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
