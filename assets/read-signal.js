/* Did the visitor read the page? Umami only knows the time between two page views, so someone
   who reads one page for three minutes and leaves looks like a 0-second bounce. This sends up
   to four events per page view, with no cookies and nothing that identifies the visitor:

     engaged-30s   the page was open and in view for 30 seconds
     engaged-2m    … for two minutes
     read-50       the visitor scrolled past half of the page's main content
     read-90       … to the end of it

   It also counts which call to action was on screen, so clicks can be read against views:

     cta-seen      at least half of a card or button was in view for a full second (once per
                   placement and page view; `cta` is the same name its click event carries)

   Time counts only while the tab is visible. Scroll depth counts only after a real scroll, so a
   short page that fits the screen sends no read-50/read-90; engaged-30s covers those.
   Each event carries the site section (the first folder of the path) for easy grouping. */
(function () {
  "use strict";
  var main = document.getElementById("main") || document.querySelector("main") || document.body;
  var section = location.pathname.split("/")[1] || "home";
  var sent = {}, seconds = 0, scrolled = false;

  function send(name) {
    if (sent[name]) return;
    sent[name] = true;
    try { if (window.umami) window.umami.track(name, { section: section }); } catch (e) {}
  }

  // Time in view: one tick a second, only while the tab is showing.
  var timer = setInterval(function () {
    if (document.visibilityState !== "visible") return;
    seconds++;
    if (seconds >= 30) send("engaged-30s");
    if (seconds >= 120) { send("engaged-2m"); clearInterval(timer); }
    if (scrolled) depth();
  }, 1000);

  // How far down the main content the bottom of the screen has reached, 0 to 1.
  function depth() {
    var r = main.getBoundingClientRect();
    if (r.height < 200) return;
    var seen = (window.innerHeight - r.top) / r.height;
    // A few seconds on the page first, so a fling straight to the footer is not a "read".
    if (seen >= 0.5 && seconds >= 5) send("read-50");
    if (seen >= 0.9 && seconds >= 10) send("read-90");
  }
  // Which calls to action were seen. The sticky bar is added later by get-app.js, so it is looked
  // for again for a few seconds; it also slides in and out, which the observer picks up by itself.
  var ZONES = [[".shelf-cta", "pairing-shelf"], [".lesson-cta", "lesson-cta"], [".appband.exam-band", "exam-band"], [".appband:not(.exam-band)", "appband"], [".getbar", "sticky-bar"], [".qz-cta", "test-result"]];
  if ("IntersectionObserver" in window) {
    var watched = [], waiting = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var w = watched.filter(function (x) { return x.el === e.target; })[0];
        if (!w) return;
        clearTimeout(waiting[w.cta]);
        if (e.intersectionRatio < 0.5 || sent["cta-" + w.cta]) return;
        waiting[w.cta] = setTimeout(function () {
          if (document.visibilityState !== "visible" || sent["cta-" + w.cta]) return;
          sent["cta-" + w.cta] = true;
          io.unobserve(w.el);
          try { if (window.umami) window.umami.track("cta-seen", { cta: w.cta, section: section }); } catch (err) {}
        }, 1000);
      });
    }, { threshold: 0.5 });
    var find = function () {
      ZONES.forEach(function (z) {
        var el = document.querySelector(z[0]);
        if (!el || watched.some(function (x) { return x.el === el; })) return;
        watched.push({ el: el, cta: z[1] });
        io.observe(el);
      });
    };
    find();
    setInterval(find, 3000);
  }

  window.addEventListener("scroll", function () { scrolled = true; depth(); }, { passive: true });
})();
