/*! BNB — হিরো ম্যাপ অ্যানিমেশন (ধূসর ম্যাপে নির্বাচিত অঞ্চল রক্তলাল, অনন্ত লুপ)
 * বাড়ৈখালী ইউনিয়ন → শ্রীনগরের সব ইউনিয়ন একে একে লাল → মুন্সিগঞ্জের সব উপজেলা একে একে লাল → বাংলাদেশের সব জেলা একে একে লাল → মিলিয়ে গিয়ে আবার শুরু।
 * মসৃণতার জন্য: জুম চলতে চলতেই পরের ধাপের লাল হওয়া শুরু হয় (থেমে থেমে নয়), প্রতিটি স্তর পুরোটা একসঙ্গে ফোটে (আলাদা আলাদা অঞ্চলের অ্যানিমেশন নেই)।
 * ডেস্কটপে হিরোর ডানে, মোবাইলে আলাদা সেকশনে বসে (এডমিন থেকে মোবাইলের সেকশনটির ক্রম/দেখানো-লুকানো নিয়ন্ত্রণ করা যায়); ম্যাপের নিচের নাম/লক্ষ্যের লেখাও ম্যাপের সঙ্গে সরে যায়।
 * ডেটা: assets/js/bd-map-data.js (তৈরি করে _tools/build_hero_map_data.py)।
 * হিরো পর্দার বাইরে বা ট্যাব লুকানো থাকলে থেমে থাকে। prefers-reduced-motion চালু থাকলে অ্যানিমেশন ছাড়াই পুরো বাংলাদেশের স্থির ম্যাপ দেখায়।
 */
(function () {
  "use strict";
  var D = window.BNB_MAP, root = document.getElementById("heroMap");
  if (!D || !root) return;

  var svg = document.getElementById("heroMapSvg");
  var capEl = document.getElementById("heroMapCap");
  var capBlock = document.getElementById("mapCapBlock");
  var stepEls = capBlock ? capBlock.querySelectorAll(".mapCapSteps i") : [];
  var CAPS = ["বাড়ৈখালী ইউনিয়ন", "শ্রীনগর উপজেলা", "মুন্সিগঞ্জ জেলা", "বাংলাদেশ"];
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var mq = window.matchMedia ? window.matchMedia("(max-width: 959px)") : { matches: false };
  var hero = document.getElementById("top"), mbody = document.getElementById("mapSectionBody"), msec = document.getElementById("mapSection");

  /* ---------- SVG তৈরি ---------- */
  // নির্বাচিত অঞ্চল প্রতিটি স্তরে সবার শেষে আঁকা হয় — তাই সবার ওপরে (z-index) থাকে, নিচে ছায়ার বলয়সহ
  function layer(list, cls, selCls, selIdx, kf) {
    var out = "", sel = "";
    list.forEach(function (d, i) {
      if (i === selIdx) sel = '<path class="hmShadow" d="' + d + '"/><path class="' + cls + " " + selCls + '" d="' + d + '"/>';
      else out += '<path class="' + cls + '" data-i="' + i + '" d="' + d + '"/>';
    });
    return out + sel;
  }

  function build() {
    var m = D.mun_d, s = D.sree_d;
    var h = "";
    h += '<g class="hmL1">' + layer(D.districts, "hmDist", "isMun", D.mun, function () { return 0; }) + "</g>";
    h += '<g class="hmL2"><path class="hmMunO" d="' + m.outline + '"/>' + layer(m.upazilas, "hmUp", "isSel", m.sel, function (i) { return i; }) + "</g>";
    var tc = s.tc, dot = "M" + tc[0] + "," + tc[1] + " h0.01";
    h += '<g class="hmL3"><path class="hmSreeO" d="' + s.outline + '"/>' + layer(s.unions, "hmUn", "isSel", s.sel, function (i) { return i; }) +
      '<path class="hmPing" d="' + dot + '"/><path class="hmTgtW" d="' + dot + '"/><path class="hmTgt" d="' + dot + '"/></g>';
    svg.innerHTML = h;
  }

  /* ---------- ভিউবক্স / জুম ---------- */
  var cur = null, curTarget = null;
  function size() { var r = svg.getBoundingClientRect(); return [r.width || 1, r.height || 1]; }
  function fit(b, pad) {                       // বক্সটাকে পর্দার অনুপাতে মাঝখানে বসায়
    var p = size(), ar = p[0] / p[1], k = 1 + pad;
    var w = Math.max(b[2] * k, b[3] * k * ar), h = w / ar;
    return [b[0] + b[2] / 2 - w / 2, b[1] + b[3] / 2 - h / 2, w, h];
  }
  function setVB(v) { cur = v; svg.setAttribute("viewBox", v[0].toFixed(2) + " " + v[1].toFixed(2) + " " + v[2].toFixed(2) + " " + v[3].toFixed(2)); }
  function ease(t) { return t * t * t * (t * (6 * t - 15) + 10); }   // smootherstep — শুরু ও শেষে খুব নরম
  function zoom(to, ms, midAt, midFn) {
    return new Promise(function (res) {
      var from = cur, t0 = null, fired = !midFn;
      function step(ts) {
        if (t0 === null) t0 = ts;
        var t = Math.min(1, (ts - t0) / ms), e = ease(t);
        var w = from[2] * Math.pow(to[2] / from[2], e), h = w * from[3] / from[2];
        var f = Math.abs(from[2] - to[2]) < 1e-6 ? e : (from[2] - w) / (from[2] - to[2]);   // লক্ষ্যের দিকে সোজা টান
        var cx = from[0] + from[2] / 2 + (to[0] + to[2] / 2 - from[0] - from[2] / 2) * f;
        var cy = from[1] + from[3] / 2 + (to[1] + to[3] / 2 - from[1] - from[3] / 2) * f;
        setVB([cx - w / 2, cy - h / 2, w, h]);
        if (!fired && t >= midAt) { fired = true; midFn(); }
        if (t < 1) requestAnimationFrame(step); else { setVB(to); res(); }
      }
      requestAnimationFrame(step);
    });
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // ---------- একে একে লাল: কেন্দ্র থেকে কাছের ক্রমে ----------
  function ctr(d) {
    var m = d.match(/-?\d+\.?\d*/g), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i, x, y;
    for (i = 0; i + 1 < m.length; i += 2) { x = +m[i]; y = +m[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  function orderFrom(list, sel) {
    var c = list.map(ctr), s0 = c[sel];
    return list.map(function (_, i) { return i; }).filter(function (i) { return i !== sel; }).sort(function (a, b) {
      return Math.hypot(c[a][0] - s0[0], c[a][1] - s0[1]) - Math.hypot(c[b][0] - s0[0], c[b][1] - s0[1]);
    });
  }
  var ORD_UN = orderFrom(D.sree_d.unions, D.sree_d.sel);
  var ORD_UP = orderFrom(D.mun_d.upazilas, D.mun_d.sel);
  var ORD_DI = orderFrom(D.districts, D.mun);                        // মুন্সিগঞ্জ থেকে কাছের ক্রমে — ঢাকাসহ ৬৩টি জেলাই (dEdgeTo-র ওপর নির্ভর করে না: ওটা ঢাকা থেকে শুরু, তাই ঢাকা বাদ পড়ত)
  async function lightUp(cls, order, gap, dead) {
    for (var k = 0; k < order.length; k++) {
      if (dead()) return false;
      var el = svg.querySelector("." + cls + '[data-i="' + order[k] + '"]');
      if (el) el.classList.add("lit");
      await sleep(gap);
    }
    return true;
  }
  function clearState() { ["a1", "a2", "a3", "a4"].forEach(function (c) { svg.classList.remove(c); }); }

  /* ---------- নাম ও ধাপ ---------- */
  var capTimer = 0;
  function caption(i) {
    if (!capEl) return;
    clearTimeout(capTimer);
    capEl.classList.remove("in");
    capTimer = setTimeout(function () { capEl.textContent = CAPS[i]; capEl.classList.add("in"); }, 260);
    Array.prototype.forEach.call(stepEls, function (el, k) { el.classList.toggle("on", k === i); el.classList.toggle("done", k < i); });
  }

  /* ---------- দৃশ্যক্রম (প্রতিবার নতুন করে মাপ নেয়, তাই রিসাইজেও ঠিক থাকে) ---------- */
  var token = 0, running = false;
  var BARA = function () { return [D.sree_d.tbox, 2.4]; };
  var SREE = function () { return [D.sree_d.box, 1.0]; };
  var MUN = function () { return [D.mun_d.box, 1.0]; };
  var FULL = function () { return [[0, 0, D.w, D.h], 0.1]; };
  function vb(t) { curTarget = t; return fit(t[0], t[1]); }

  function showStill() {                       // কম মোশন: স্থির পুরো বাংলাদেশ
    clearState();
    svg.classList.add("still", "a4");
    Array.prototype.forEach.call(svg.querySelectorAll(".hmDist"), function (el) { el.classList.add("lit"); });
    setVB(vb(FULL())); caption(3);
  }
  function resetToStart() {                    // অদৃশ্য অবস্থায় শুরুর দৃশ্যে ফেরা (বাড়ৈখালী)
    svg.classList.add("reset");
    Array.prototype.forEach.call(svg.querySelectorAll(".lit"), function (el) { el.classList.remove("lit"); });
    clearState();
    svg.classList.add("a1");
    setVB(vb(BARA()));
    void svg.getBoundingClientRect();
    svg.classList.remove("reset");
  }

  async function loop() {
    var my = ++token, dead = function () { return my !== token; };
    running = true;
    while (!dead()) {
      resetToStart(); caption(0);
      root.classList.remove("off");
      await sleep(2800); if (dead()) return;   // ১) শুধু বাড়ৈখালী

      caption(1);                              // ২) জুম আউট → শ্রীনগরের ইউনিয়ন ফোটে; জুম শেষ হওয়ার আগেই একে একে লাল শুরু
      await Promise.all([
        zoom(vb(SREE()), 3400, 0.1, function () { svg.classList.add("a2"); }),
        sleep(1900).then(function () { return lightUp("hmUn", ORD_UN, 300, dead); })
      ]); if (dead()) return;
      await sleep(1500); if (dead()) return;

      caption(2);                              // ৩) মুন্সিগঞ্জের উপজেলা ফোটে, একে একে লাল
      await Promise.all([
        zoom(vb(MUN()), 3400, 0.1, function () { svg.classList.remove("a1", "a2"); svg.classList.add("a3"); }),
        sleep(1900).then(function () { return lightUp("hmUp", ORD_UP, 420, dead); })
      ]); if (dead()) return;
      await sleep(1500); if (dead()) return;

      caption(3);                              // ৪) বাংলাদেশের সব জেলা ফোটে, একে একে লাল
      await Promise.all([
        zoom(vb(FULL()), 3600, 0.1, function () { svg.classList.remove("a3"); svg.classList.add("a4"); }),
        sleep(2100).then(function () { return lightUp("hmDist", ORD_DI, 50, dead); })
      ]); if (dead()) return;
      await sleep(3600); if (dead()) return;   // পুরো লাল বাংলাদেশ কিছুক্ষণ থাকে

      root.classList.add("off");               // মিলিয়ে গিয়ে আবার প্রথম থেকে
      await sleep(1300); if (dead()) return;
    }
  }
  function stop() { token++; running = false; }

  // কোথায় বসবে: চওড়া পর্দায় হিরোর ডানে (ম্যাপ + নিচের লেখা), মোবাইলে আলাদা সেকশনে
  function place() {
    var m = mq.matches;
    var mapHost = m && mbody ? mbody : hero, capHost = m && msec ? msec : hero;
    if (mapHost && root.parentNode !== mapHost) mapHost.appendChild(root);
    if (capBlock && capHost && capBlock.parentNode !== capHost) capHost.appendChild(capBlock);
    if (curTarget && size()[0] > 10) setVB(fit(curTarget[0], curTarget[1]));
  }

  /* ---------- চালু ---------- */
  place();
  build();
  setVB(vb(BARA()));
  svg.classList.add("a1");
  if (reduce) showStill();
  else {
    var visible = true, tabOn = !document.hidden;
    if (mq.addEventListener) mq.addEventListener("change", place);
    var sync = function () {
      var want = visible && tabOn && root.getBoundingClientRect().width > 10;
      if (want && !running) loop(); else if (!want && running) stop();
    };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { visible = e.isIntersecting; }); sync();
      }, { threshold: 0 }).observe(root);
    }
    document.addEventListener("visibilitychange", function () { tabOn = !document.hidden; sync(); });
    sync();
  }
  if ("ResizeObserver" in window) {
    new ResizeObserver(function () {
      if (curTarget && size()[0] > 10) setVB(fit(curTarget[0], curTarget[1]));
    }).observe(svg);
  }
})();
