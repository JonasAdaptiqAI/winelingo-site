/* ============================================================
   "Get the app" — shared, progressive enhancement for every page.

   1. Phones: a slim App Store bar slides up once the reader is past the first
      screen, and steps aside whenever another App Store call-to-action (hero,
      .cta, .appband, footer) is already on screen. Dismissing it keeps it away
      for three days.
   2. Computers: an iPhone app can't be installed from a laptop, so the App Store
      badge alone is a dead end there. The same bar becomes a small QR card, and
      every .appband gets a QR next to its button. The QR opens /get, which
      counts the scan in Umami and forwards to the App Store. The band's button
      itself starts the course in the browser, which works on any computer.
   3. Android: Winelingo is iPhone-only, so the App Store leads nowhere there.
      The header badge, the band and the bar offer the wine course in the
      browser instead, and the footer badge is hidden.

   "The course in the browser" is the first lesson of the free unit, opened with
   ?try=<id> so it starts without an account (assets/course/course.js). iPhones
   and iPads are untouched.

   Clicks on App Store links are counted by the site's existing appstore-click
   handler; data-cta tells the placements apart. Clicks on the course links
   made here are counted as course-click, with the device. Pages work exactly
   the same without this file.
   ============================================================ */
(function () {
  var APP = 'https://apps.apple.com/app/id6785896824';
  var QR = '/assets/qr-get.svg';
  var QR_ALT = 'QR code that opens Winelingo on the App Store';
  var KEY = 'wl-getbar-dismissed';
  var QUIET_DAYS = 3;

  var android = /Android/i.test(navigator.userAgent || '');
  var desktop = !android && window.matchMedia('(hover:hover) and (pointer:fine) and (min-width:901px)').matches;
  var device = android ? 'android' : desktop ? 'desktop' : 'phone';

  // The wine course in the browser, in the page's language. FIRST is "Wine 101", the first lesson
  // of the free unit; ?try= plays it straight away, with no account (see course.js).
  var lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  var FIRST = 'd7170656-caab-47b9-85c2-d15fbf5fc6b1';
  var T = {
    en: { start: 'Start the course free', go: 'Start', nav: 'Start free', free: 'Free',
      line: 'Start the wine course in your browser',
      note: 'The app is for iPhone. The course runs in any browser, and the first lesson needs no account.',
      or: 'Or start the course in your browser',
      cardK: 'No iPhone?', cardH: 'Start in your browser', cardGo: 'Start the first lesson' },
    da: { start: 'Start kurset gratis', go: 'Start', nav: 'Start gratis', free: 'Gratis',
      line: 'Start vinkurset i din browser',
      note: 'Appen er til iPhone. Kurset kører i alle browsere, og første lektion kræver ingen konto.',
      or: 'Eller start kurset i din browser',
      cardK: 'Ingen iPhone?', cardH: 'Start i browseren', cardGo: 'Start første lektion' }
  }[lang === 'da' ? 'da' : 'en'];
  // The course app lives at /course/ for every language; &lang= sets Danish, Spanish or German.
  function courseHref(place) { return '/course/?try=' + FIRST + (/^(da|es|de)$/.test(lang) ? '&lang=' + lang : '') + '&src=cta-' + place; }
  // Point a link at the course and mark it, so the click is counted here (and only here).
  function toCourse(a, place, label) {
    a.setAttribute('href', courseHref(place));
    a.setAttribute('data-cta', place);
    a.setAttribute('data-course-cta', device);
    if (label) a.textContent = label;
    return a;
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[data-course-cta]');
    try { if (a && window.umami) window.umami.track('course-click', { path: location.pathname, cta: a.getAttribute('data-cta'), device: device }); } catch (err) {}
  }, true);

  // Tiny element builder: h('a', {class: 'x', href: '/'}, [child, 'text'])
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
    (kids || []).forEach(function (c) { n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function qrCard(extra) {
    return h('div', { class: 'qr-card' + (extra ? ' ' + extra : '') }, [
      h('img', { src: QR, alt: QR_ALT, width: 80, height: 80 }),
      h('span', { class: 'qr-txt' }, [h('b', {}, ['On a computer?']), 'Point your iPhone camera here to get the app.'])
    ]);
  }

  // ---- Not on an iPhone: "start on the web" links open the first lesson directly ---
  if (android || desktop) {
    document.querySelectorAll('a.hs-web-link').forEach(function (a) { toCourse(a, 'hero'); });
  }

  // ---- Computers: a QR beside every .appband button ---------------------------
  if (desktop) {
    document.querySelectorAll('.appband .in').forEach(function (inner) {
      var btn = inner.querySelector('a[href*="apps.apple.com"]');
      if (!btn || inner.querySelector('.qr-card')) return;
      var wrap = h('div', { class: 'ab-get' });
      btn.parentNode.insertBefore(wrap, btn);
      wrap.appendChild(toCourse(btn, 'appband', T.start));
      wrap.appendChild(qrCard('on-dark'));
      inner.parentNode.classList.add('has-qr');
    });
  }

  // ---- Android: no App Store dead ends; the course in the browser instead ------
  if (android) {
    document.querySelectorAll('.appband .in').forEach(function (inner) {
      var btn = inner.querySelector('a[href*="apps.apple.com"]');
      if (!btn) return;
      var wrap = h('div', { class: 'ab-get is-course' });
      btn.parentNode.insertBefore(wrap, btn);
      wrap.appendChild(toCourse(btn, 'appband', T.start));
      wrap.appendChild(h('span', { class: 'ab-note' }, [T.note]));
      // The band's own last line sends people to the App Store; the note above replaces it.
      var para = inner.querySelector('.ic p');
      if (para && !para.children.length) para.textContent = para.textContent.replace(/\s*(Free to download on the App\s?Store|Gratis at hente i App\s?Store)\.?\s*$/, '');
    });
    document.querySelectorAll('a.nav-badge[href*="apps.apple.com"]').forEach(function (a) {
      a.className = 'btn btn-primary nav-start';
      toCourse(a, 'nav', T.nav);
    });
    // Other App Store buttons in the page body (not the lesson and shelf cards, which have their
    // own scripts and tests). The footer badge has nothing to offer here.
    document.querySelectorAll('main a.btn[href*="apps.apple.com"]').forEach(function (a) {
      if (a.closest('.appband, .lesson-cta, .shelf-cta')) return;
      toCourse(a, a.getAttribute('data-cta') || 'button', T.start);
    });
    // App Store badges (an image in a link): where a "start on the web" link already sits beside
    // the badge (the homepage hero), the badge just goes; elsewhere it becomes the same button.
    document.querySelectorAll('main a[href*="apps.apple.com"]').forEach(function (a) {
      if (a.hasAttribute('data-course-cta') || !a.querySelector('img') || a.closest('.appband, .lesson-cta, .shelf-cta')) return;
      if (a.parentNode.querySelector('.hs-web-link')) { a.style.display = 'none'; return; }
      a.className = 'btn btn-primary btn-course';
      toCourse(a, a.getAttribute('data-cta') || 'badge', T.start);
    });
    // The homepage's "Scan a label" card sells the iPhone app. Here it says so and offers the
    // first lesson instead; the card keeps its place name (paths-app) in the click count.
    document.querySelectorAll('a.path[href*="apps.apple.com"]').forEach(function (a) {
      var set = function (sel, text) { var n = a.querySelector(sel); if (n) n.textContent = text; };
      set('.path-k', T.cardK); set('h3', T.cardH); set('p', T.note);
      var go = a.querySelector('.path-go');
      if (go) { go.textContent = T.cardGo + ' '; go.appendChild(h('span', { 'aria-hidden': 'true' }, ['→'])); }
      toCourse(a, a.getAttribute('data-cta') || 'paths-app');
    });
    document.querySelectorAll('.foot-badge').forEach(function (a) { a.hidden = true; });
  }

  // ---- The bar (iPhone: App Store button; Android: the course; computers: QR) ----
  // Not over a running quiz: its answer buttons sit where the bar would, and the
  // quiz ends on its own App Store card.
  var p = location.pathname;
  if (/^\/tests\/[^/]+\//.test(p)) return;
  try {
    var until = Number(localStorage.getItem(KEY) || 0);
    if (until && Date.now() < until) return;
  } catch (e) {}

  // A line that fits what the reader came for.
  var line = /^\/food-and-wine-pairing\//.test(p) ? 'In the shop? Scan a bottle before you buy'
    : /^\/(learn|wine-glossary|tests|wine-classifications)\//.test(p) ? 'Learn wine a little every day'
    : 'Scan any label, learn the wine';
  if (android) line = T.line;

  var x = h('button', { class: 'gb-x', type: 'button', 'aria-label': 'Hide' }, ['×']);
  var bar = desktop
    ? h('div', { class: 'getbar is-desktop', role: 'region', 'aria-label': 'Get the Winelingo app' }, [
        h('img', { class: 'gb-qr', src: QR, alt: QR_ALT, width: 76, height: 76 }),
        h('span', { class: 'gb-txt' }, [h('b', {}, ['Winelingo for iPhone']), h('span', {}, ['Point your phone’s camera here to get the app.']),
          toCourse(h('a', { class: 'gb-or' }, []), 'sticky-bar', T.or + ' →')]),
        x
      ])
    : h('div', { class: 'getbar', role: 'region', 'aria-label': 'Get the Winelingo app' }, [
        h('img', { class: 'gb-icon', src: '/assets/logo.png', alt: '', width: 40, height: 40 }),
        h('span', { class: 'gb-txt' }, [h('b', {}, ['Winelingo ', h('i', {}, ['· ' + (android ? T.free : 'Free')])]), h('span', {}, [line])]),
        android ? toCourse(h('a', { class: 'gb-btn' }, []), 'sticky-bar', T.go) : h('a', { class: 'gb-btn', href: APP, 'data-cta': 'sticky-bar' }, ['Get']),
        x
      ]);
  document.body.appendChild(bar);

  var root = document.documentElement;
  var dismissed = false;
  var inView = new Set();
  function update() {
    var scrolled = window.scrollY > window.innerHeight * (desktop ? 0.9 : 0.6);
    var show = !dismissed && scrolled && inView.size === 0;
    bar.classList.toggle('show', show);
    root.classList.toggle('getbar-on', show);
  }
  x.addEventListener('click', function () {
    dismissed = true;
    update();
    try { localStorage.setItem(KEY, String(Date.now() + QUIET_DAYS * 864e5)); } catch (e) {}
  });

  // Step aside while another App Store call-to-action is visible.
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target); });
      update();
    });
    document.querySelectorAll('[data-get-app-zone], .cta, .appband, .site-footer').forEach(function (z) { io.observe(z); });
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  }, { passive: true });
  update();
})();
