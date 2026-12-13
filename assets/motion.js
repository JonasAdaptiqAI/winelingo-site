/* Winelingo — small interface motion (winelingo.app).
   The design stays as it is; these are the movements between its states. Each one starts from
   wherever the element is right now, so a second click halfway through is answered at once.
   Loaded on every page by scripts/build-chrome.mjs. Styles: "Motion, part 2" in site.css.
   Nothing here runs for visitors who ask for reduced motion. */
(function () {
  "use strict";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var EASE = "cubic-bezier(.22,.61,.36,1)";
  var canAnimate = "animate" in Element.prototype;
  function closest(t, sel) { return t && t.closest ? t.closest(sel) : null; }

  /* ---- 1. Filter marker: one pill slides to the chosen filter ---- */
  var placers = [];
  document.querySelectorAll(".filterbar").forEach(function (bar) {
    var ind = document.createElement("span");
    ind.className = "filt-ind"; ind.setAttribute("aria-hidden", "true");
    bar.prepend(ind); bar.classList.add("has-ind");
    var placed = false;
    function place(glide) {
      var on = bar.querySelector(".filt.on");
      if (!on) { ind.style.opacity = "0"; placed = false; return; }
      var jump = !glide || !placed;
      if (jump) ind.style.transition = "none";
      ind.style.width = on.offsetWidth + "px"; ind.style.height = on.offsetHeight + "px";
      ind.style.transform = "translate(" + on.offsetLeft + "px," + on.offsetTop + "px)";
      ind.style.opacity = "1"; placed = true;
      if (jump) { void ind.offsetWidth; ind.style.transition = ""; }
    }
    place(false);
    new MutationObserver(function () { place(true); }).observe(bar, { subtree: true, attributes: true, attributeFilter: ["class"] });
    placers.push(place);
  });
  if (placers.length) {
    var replace = function () { placers.forEach(function (p) { p(false); }); };
    window.addEventListener("resize", replace);
    window.addEventListener("load", replace);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(replace);
  }

  /* ---- 2. Filtering: the cards that stay move to their new places, the ones that arrive fade in ---- */
  if (canAnimate) document.addEventListener("click", function (e) {
    if (!closest(e.target, ".filt")) return;
    var items = Array.prototype.slice.call(document.querySelectorAll("main .hub-card, main [data-tags]"));
    if (!items.length) return;
    var vh = window.innerHeight;
    function box(it) { var r = it.getBoundingClientRect(); return r.width || r.height ? r : null; }
    function near(r) { return r && r.bottom > -300 && r.top < vh + 300; }
    var first = items.map(box);                       // where each card is now, mid-flight included
    requestAnimationFrame(function () {               // the page's own filter script has run by now
      items.forEach(function (it) { if (it._flip) { it._flip.cancel(); it._flip = null; } });
      var last = items.map(box);
      items.forEach(function (it, k) {
        var f = first[k], l = last[k], frames;
        if (!l || !(near(l) || near(f))) return;
        if (!f) frames = [{ opacity: 0, transform: "scale(.94)" }, {}];
        else {
          var dx = f.left - l.left, dy = f.top - l.top;
          if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
          frames = [{ transform: "translate(" + dx + "px," + dy + "px)" }, {}];
        }
        it._flip = it.animate(frames, { duration: f ? 480 : 340, easing: EASE });
        it._flip.onfinish = it._flip.oncancel = function () { it._flip = null; };
      });
    });
  }, true);

  /* ---- 3. Numbers count up to their value (the visitor globe's figures) ---- */
  function countUp(el) {
    var shown = 0, raf = 0, mine = null, pending = null, visible = !("IntersectionObserver" in window);
    function group(n, sep) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep); }
    function write(t) { mine = t; el.textContent = t; }
    function run(to, text, sep) {
      var from = shown, t0 = performance.now(), ms = 1100;
      cancelAnimationFrame(raf);
      (function step(now) {
        var p = Math.min(1, Math.max(0, (now - t0) / ms)), eased = 1 - Math.pow(1 - p, 3);
        shown = from + (to - from) * eased;
        write(p < 1 ? group(Math.round(shown), sep) : text);
        if (p < 1) raf = requestAnimationFrame(step);
      })(t0);
    }
    function changed() {
      var text = el.textContent;
      if (text === mine) return;
      var m = /^\d{1,3}(?:([.,\s  '])?\d{3})*$|^\d+$/.exec(text.trim());
      if (!m) { cancelAnimationFrame(raf); mine = null; return; }
      var to = parseInt(text.replace(/\D/g, ""), 10), sep = m[1] || "";
      if (visible) { write(group(Math.round(shown), sep)); run(to, text, sep); }
      else { pending = [to, text, sep]; }
    }
    new MutationObserver(changed).observe(el, { childList: true, characterData: true, subtree: true });
    if (!visible) new IntersectionObserver(function (es, io) {
      if (!es.some(function (x) { return x.isIntersecting; })) return;
      visible = true; io.disconnect();
      if (pending) { write(group(0, pending[2])); run.apply(null, pending); pending = null; }
    }, { threshold: 0.2 }).observe(el);
    changed();
  }
  document.querySelectorAll("[data-vg], [data-countup]").forEach(countUp);

  /* ---- 4. Answers fold out from where they are, and fold back the moment you change your mind ---- */
  if (canAnimate) document.addEventListener("click", function (e) {
    var sum = closest(e.target, "summary");
    var d = sum && sum.parentNode;
    if (!d || d.tagName !== "DETAILS" || d.closest("#site-search-ui") || e.defaultPrevented) return;
    if (closest(e.target, "a")) return;
    e.preventDefault();
    var from = d.getBoundingClientRect().height;      // mid-flight height if an animation is running
    var open = !d.open || d._closing;
    if (d._fold) { d._fold.onfinish = null; d._fold.cancel(); }
    d._closing = !open;
    d.classList.toggle("closing", !open);
    var to;
    if (open) { d.open = true; to = d.getBoundingClientRect().height; }
    else {
      var cs = getComputedStyle(d);
      to = sum.getBoundingClientRect().height + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    }
    d.style.overflow = "hidden";
    var ms = Math.max(200, Math.min(460, Math.abs(to - from) * 1.6));
    d._fold = d.animate([{ height: from + "px" }, { height: to + "px" }], { duration: open ? ms : ms * 0.75, easing: EASE });
    d._fold.onfinish = function () {
      if (!open) d.open = false;
      d._closing = false; d._fold = null; d.style.overflow = ""; d.classList.remove("closing");
    };
  });

  /* ---- 5. Question cards: forward comes in from the right, back from the left ---- */
  if (canAnimate && document.querySelector("main") && document.querySelector('link[href*="quiz.css"]')) {
    var lastQ = null;
    new MutationObserver(function () {
      var opt = document.querySelector(".qz-card-play .qz-opt[id]");
      if (!opt) { lastQ = null; return; }
      var q = parseInt(opt.id.split("-")[1], 10);
      if (q === lastQ) return;
      var dir = lastQ === null || q > lastQ ? 1 : -1;
      lastQ = q;
      Array.prototype.forEach.call(opt.closest(".qz-card-play").children, function (kid, n) {
        kid.animate([{ opacity: 0, transform: "translateX(" + dir * 32 + "px)" }, {}], { duration: 380, delay: n * 35, easing: EASE, fill: "backwards" });
      });
    }).observe(document.querySelector("main"), { childList: true, subtree: true });
  }

  if (!fine) return;

  /* ---- 6. Spotlight: cards light up under the pointer ---- */
  /* ---- 7. Magnetic: the main buttons lean a few pixels toward the pointer ---- */
  var mags = [], magRaf = 0, held = null;
  function magLoop() {
    magRaf = 0;
    mags = mags.filter(function (m) {
      m.x += (m.tx - m.x) * 0.2; m.y += (m.ty - m.y) * 0.2;
      var rest = m.el !== held && Math.abs(m.x) < 0.05 && Math.abs(m.y) < 0.05;
      m.el.style.translate = rest ? "" : m.x.toFixed(2) + "px " + m.y.toFixed(2) + "px";
      if (rest) m.el._mag = null;
      return !rest;
    });
    if (mags.length) magRaf = requestAnimationFrame(magLoop);
  }
  function mag(el) {
    if (!el._mag) { el._mag = { el: el, x: 0, y: 0, tx: 0, ty: 0 }; mags.push(el._mag); }
    if (!magRaf) magRaf = requestAnimationFrame(magLoop);
    return el._mag;
  }
  function letGo() { if (held) { var m = mag(held); m.tx = 0; m.ty = 0; held = null; } }
  document.addEventListener("pointermove", function (e) {
    if (e.pointerType && e.pointerType !== "mouse") return;
    var card = closest(e.target, ".hub-card, .path, .tx-card");
    if (card) {
      var c = card.getBoundingClientRect();
      card.style.setProperty("--sx", (e.clientX - c.left) + "px");
      card.style.setProperty("--sy", (e.clientY - c.top) + "px");
    }
    var b = closest(e.target, ".btn-primary, .btn-light, .btn-lg");
    if (b && (b.disabled || b.closest(".getbar"))) b = null;
    if (b !== held) letGo();
    if (!b) return;
    held = b;
    var m = mag(b), r = b.getBoundingClientRect();
    var cx = r.left - m.x + r.width / 2, cy = r.top - m.y + r.height / 2;      // the button's resting centre
    m.tx = Math.max(-1, Math.min(1, (e.clientX - cx) / (r.width / 2))) * 5;
    m.ty = Math.max(-1, Math.min(1, (e.clientY - cy) / (r.height / 2))) * 3;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", letGo);
})();
