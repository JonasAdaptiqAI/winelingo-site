/* Free-lesson cards (scripts/build-lesson-cta.mjs).
   The app is iPhone-only, so: on an iPhone or iPad the app button leads; on Android the app
   button is hidden; everywhere else the browser button leads and the app stays as the second
   choice. Clicks on the cards and on any course link are recorded in Umami. */
(function () {
  "use strict";
  var ua = navigator.userAgent || "";
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var cards = document.querySelectorAll(".lesson-cta");
  for (var i = 0; i < cards.length; i++) {
    var app = cards[i].querySelector(".lc-app"), web = cards[i].querySelector(".lc-web");
    if (!app || !web) continue;
    if (android) { app.hidden = true; web.className = "btn btn-primary lc-web"; }
    else if (!ios) {
      app.className = "btn btn-ghost lc-app"; web.className = "btn btn-primary lc-web";
      app.parentNode.insertBefore(web, app);
    }
  }
  // Cards that open with a question: show it, hold the lesson back until it is answered.
  function ask(card) {
    var q = card.querySelector(".lc-q"), body = card.querySelector(".lc-body");
    if (!q || !body) return;
    var opts = q.querySelectorAll(".lc-opt"), why = q.querySelector(".lc-why"), right = +q.getAttribute("data-right");
    q.hidden = false; body.hidden = true;
    for (var k = 0; k < opts.length; k++) (function (n) {
      opts[n].addEventListener("click", function () {
        if (card.hasAttribute("data-answered")) return;
        var ok = n === right;
        card.setAttribute("data-answered", ok ? "right" : "wrong");
        for (var m = 0; m < opts.length; m++) {
          opts[m].setAttribute("aria-disabled", "true");
          opts[m].className = "lc-opt" + (m === right ? " is-right" : m === n ? " is-wrong" : " is-off");
        }
        why.textContent = (ok ? "Right. " : "Not quite. ") + why.getAttribute("data-why");
        body.hidden = false;
        track("inline-question", { path: location.pathname, right: ok });
      });
    })(k);
  }
  for (var c = 0; c < cards.length; c++) ask(cards[c]);

  function track(name, data) { try { if (window.umami) window.umami.track(name, data); } catch (e) {} }
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var a = t.closest("a"); if (!a) return;
    var card = a.closest(".lesson-cta");
    if (card) {
      track("lesson-cta", { path: location.pathname, lesson: card.getAttribute("data-lesson"), target: a.classList.contains("lc-app") ? "app" : "web", device: ios ? "ios" : android ? "android" : "other", answered: card.getAttribute("data-answered") || "no" });
      return;
    }
    var href = a.getAttribute("href") || "";
    if (a.hasAttribute("data-course-cta")) return; // counted by get-app.js, with the device
    if (href.indexOf("/course/") === 0) track("course-click", { path: location.pathname, cta: a.getAttribute("data-cta") || a.className || "link" });
  }, true);
})();
