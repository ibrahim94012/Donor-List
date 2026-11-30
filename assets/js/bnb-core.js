/* ============================================================
   BNB CORE — একটি মাত্র "সত্যের উৎস" (single source of truth)
   পাবলিক সাইট (index.html), ডোনার লিস্ট (list/) আর অ্যাডমিন (admin/)
   তিনটিই এই ফাইল থেকে একই Firebase কনফিগ, একই রক্তদান গণনার নিয়ম
   আর একই সারাংশ (siteStats) হিসাব ব্যবহার করে — তাই সংখ্যা সবখানে মিলে যায়।

   ডেটার প্রবাহ:
     donors (আসল তালিকা) ──► computeAggregateStats() ──► siteStats (সারাংশ)
                                                              │
                  ┌──────────────── লাইভ ────────────────────┤
              পাবলিক সাইট                 অ্যাডমিন         ডোনার লিস্ট
   লিস্ট বা অ্যাডমিন — যেটাই খোলা থাকুক — donors বদলালে siteStats নিজে মিলিয়ে দেয়।
   ============================================================ */
(function (w) {
  "use strict";

  /* ---- ১) একটাই Firebase কনফিগ (আগে তিন জায়গায় আলাদা কপি ছিল) ---- */
  var CFG_B64 = "eyJhcGlLZXkiOiJBSXphU3lDSDVvSEZ6dUM2cWJBalY3Y2dIV1FvcEh0R0ExODBqaVUiLCJhdXRoRG9tYWluIjoiYmxvb2QtbmV0d29yay1hODUxYi5maXJlYmFzZWFwcC5jb20iLCJkYXRhYmFzZVVSTCI6Imh0dHBzOi8vYmxvb2QtbmV0d29yay1hODUxYi1kZWZhdWx0LXJ0ZGIuYXNpYS1zb3V0aGVhc3QxLmZpcmViYXNlZGF0YWJhc2UuYXBwIiwicHJvamVjdElkIjoiYmxvb2QtbmV0d29yay1hODUxYiIsInN0b3JhZ2VCdWNrZXQiOiJibG9vZC1uZXR3b3JrLWE4NTFiLmZpcmViYXNlc3RvcmFnZS5hcHAiLCJtZXNzYWdpbmdTZW5kZXJJZCI6IjcxMzA1ODg2ODQyNCIsImFwcElkIjoiMTo3MTMwNTg4Njg0MjQ6d2ViOjU5OTQ0MWM5NTQ0OTBjYTVjYjE5ZmQiLCJtZWFzdXJlbWVudElkIjoiRy1TTDE2VEJKMkZRIn0=";
  function config() { return JSON.parse(atob(CFG_B64)); }

  /* ---- ২) একটাই গণনার নিয়ম ---- */
  /* সংগঠনের কাজ শুরু: ১৩ আগস্ট ২০২৬ — "মোট রক্তদান" শুধু এই তারিখ থেকে (ও পরের) রক্তদান গোনে। */
  var DONATION_COUNT_SINCE = "2026-08-13";
  var BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
  var ISO_DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

  function historyDate(entry) {
    return typeof entry === "string" ? entry : (entry && entry.date) || "";
  }
  function historyLocation(entry) {
    return typeof entry === "string" ? "" : (entry && entry.location) || "";
  }
  /* Firebase অ্যারেকে কখনো অবজেক্ট বানিয়ে ফেলে — দুই রূপই সামলায় */
  function toList(val) {
    if (Array.isArray(val)) return val.filter(Boolean);
    if (val && typeof val === "object" && !val._empty) return Object.keys(val).map(function (k) { return val[k]; }).filter(Boolean);
    return [];
  }

  /* একজন ডোনারের "গণনাযোগ্য" রক্তদান (১৩ আগস্ট ২০২৬ থেকে) */
  function countDonationsSince(d) {
    var hist = toList(d && d.donationHistory);
    if (hist.length) {
      return hist.filter(function (e) {
        var dt = String(historyDate(e)).slice(0, 10);
        return ISO_DAY.test(dt) && dt >= DONATION_COUNT_SINCE;
      }).length;
    }
    /* পূর্ণ ইতিহাস নেই (পুরনো/CSV): শেষ রক্তদান ১৩ আগস্ট ২০২৬ বা পরে হলে অন্তত ১টি ধরা হয় */
    var ld = String((d && d.lastDonateDate) || "").slice(0, 10);
    return (ISO_DAY.test(ld) && ld >= DONATION_COUNT_SINCE) ? 1 : 0;
  }

  /* donors তালিকা → siteStats সারাংশ (পাবলিক সাইট ও অ্যাডমিন দুজনেই এটাই পড়ে) */
  function computeAggregateStats(list) {
    var bloodGroups = {};
    BLOOD_GROUPS.forEach(function (g) { bloodGroups[g] = 0; });
    var totalDonations = 0, lastDonateDates = {};
    (list || []).forEach(function (d) {
      if (!d) return;
      totalDonations += countDonationsSince(d);
      var g = String(d.bloodGroup || "").trim().toUpperCase();
      if (Object.prototype.hasOwnProperty.call(bloodGroups, g)) bloodGroups[g]++;
      /* "গত ২৮ দিনে রক্তদান": ডোনারের সর্বশেষ তারিখ ধরে; শুধু বৈধ YYYY-MM-DD কী (ডেটাবেস রুলস অন্য কিছু নেয় না) */
      var ld = String(d.lastDonateDate || "").slice(0, 10);
      if (ISO_DAY.test(ld)) lastDonateDates[ld] = (lastDonateDates[ld] || 0) + 1;
    });
    return { donorCount: (list || []).filter(Boolean).length, totalDonations: totalDonations, bloodGroups: bloodGroups, lastDonateDates: lastDonateDates };
  }

  /* দুটি সারাংশ একই কি না — তুলনার ছাপ */
  function statsSig(s) {
    s = s || {};
    var bg = s.bloodGroups || {}, ld = s.lastDonateDates || {};
    return JSON.stringify([
      parseInt(s.donorCount, 10) || 0, parseInt(s.totalDonations, 10) || 0,
      BLOOD_GROUPS.map(function (g) { return parseInt(bg[g], 10) || 0; }),
      Object.keys(ld).sort().map(function (k) { return k + ":" + (parseInt(ld[k], 10) || 0); })
    ]);
  }

  /* ---- ৩) সারাংশ সার্ভারে মিলিয়ে রাখা (শুধু লগইন-করা অ্যাডমিন লিখতে পারে) ---- */
  function readStoredStats(db) {
    var s = db.ref("siteStats");
    return Promise.all([
      s.child("donorCount").once("value"), s.child("totalDonations").once("value"),
      s.child("bloodGroups").once("value"), s.child("lastDonateDates").once("value")
    ]).then(function (r) {
      return { donorCount: r[0].val(), totalDonations: r[1].val(), bloodGroups: r[2].val() || {}, lastDonateDates: r[3].val() || {} };
    });
  }
  /* সার্ভারে থাকা সারাংশ আসল তালিকার সাথে না মিললে ঠিক করে লেখে। না মিললে true দেয়। */
  function pushStatsIfChanged(db, stats) {
    return readStoredStats(db).then(function (stored) {
      if (statsSig(stored) === statsSig(stats)) return false;
      return db.ref("siteStats").update(stats).then(function () { return true; });
    });
  }

  /* ---- ৪) লাইভ ডোনার-সারাংশ (অ্যাডমিন ও লিস্টের জন্য) ----
     donors-এর child_added/changed/removed শোনে (একজন বদলালে শুধু সেই রেকর্ডই নামে),
     প্রতিটি পরিবর্তনের পর সারাংশ হিসাব করে onStats-এ দেয় এবং সার্ভারের siteStats মিলিয়ে দেয়।
     ফেরত দেয় { stop(), getDonors() }। */
  function watchDonorStats(db, onStats, opts) {
    opts = opts || {};
    var map = {}, ready = false, timer = null, stopped = false, lastPushedSig = "";
    var ref = db.ref("donors");

    function run() {
      if (stopped || !ready) return;
      var stats = computeAggregateStats(Object.keys(map).map(function (k) { return map[k]; }));
      try { onStats && onStats(stats); } catch (e) { console.log("onStats failed:", e); }
      if (opts.sync === false) return;
      var sig = statsSig(stats);
      if (sig === lastPushedSig) return;
      pushStatsIfChanged(db, stats).then(function () { lastPushedSig = sig; })
        .catch(function (err) { console.log("siteStats sync failed (retries on next change):", err); });
    }
    function schedule() { clearTimeout(timer); timer = setTimeout(run, 500); }
    function put(snap) { var v = snap.val(); if (v && typeof v === "object") { v.id = snap.key; map[snap.key] = v; } schedule(); }

    ref.on("child_added", put, function (err) { console.log("donors read failed:", err); });
    ref.on("child_changed", put);
    ref.on("child_removed", function (snap) { delete map[snap.key]; schedule(); });
    /* প্রথম পূর্ণ লোড শেষ হলেই "ready" — আগে আংশিক তালিকা দিয়ে সারাংশ লেখা হয় না */
    ref.once("value").then(function () { ready = true; run(); }).catch(function () {});

    return {
      stop: function () { stopped = true; clearTimeout(timer); ref.off("child_added", put); ref.off("child_changed", put); },
      getDonors: function () { return Object.keys(map).map(function (k) { return map[k]; }); },
      isReady: function () { return ready; }
    };
  }


  /* ---- ৫) ডোনেশন কার্ড (landingPage/donationRecords): প্রতি ডোনারের জন্য ঠিক একটি কার্ড ----
     কার্ডের সংখ্যা, তারিখ, মোট রক্তদান — সবই donors থেকে হিসাব হয়; হাতে আলাদা রাখা হয় না। */
  function genCardId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function donorCardFields(donor) {
    var entries = toList(donor.donationHistory).filter(function (e) { return historyDate(e); });
    var sorted = entries.slice().sort(function (a, b) { return String(historyDate(b)).localeCompare(String(historyDate(a))); });
    return {
      total: sorted.length || (parseInt(donor.donationCount, 10) || 0),
      lastDate: sorted.length ? historyDate(sorted[0]) : String(donor.lastDonateDate || "").slice(0, 10),
      lastLoc: sorted.length ? historyLocation(sorted[0]) : "",
      dates: sorted.map(historyDate)
    };
  }
  function upsertCardInList(list, donor) {
    var f = donorCardFields(donor);
    var mine = list.filter(function (r) { return r.donorId === donor.id; });
    var others = list.filter(function (r) { return r.donorId !== donor.id; });
    if (!f.total) return { list: others, existed: mine.length > 0 };
    var keep = mine.find(function (r) { return r.image; }) ||
      mine.slice().sort(function (a, b) { return String(b.date || "").localeCompare(String(a.date || "")); })[0] || null;
    var legacy = [];
    mine.forEach(function (r) {
      if (r.donationNo && r.donationNo !== donor.donorNo) legacy.push(r.donationNo); // পুরনো নম্বরে পুরনো QR লিংক চলবে
      (r.legacyNos || []).forEach(function (x) { legacy.push(x); });
    });
    var card = Object.assign(
      { id: genCardId(), image: "", hidePhoto: false, name: donor.name || "",
        gender: String(donor.gender || "").toLowerCase() === "female" ? "বোন" : "ভাই" },
      keep || {},
      { donationNo: donor.donorNo || "", donorId: donor.id, bloodGroup: donor.bloodGroup || (keep && keep.bloodGroup) || "",
        visitCount: f.total, date: f.lastDate, donationDate: f.lastDate,
        hospitalName: f.lastLoc || (keep && keep.hospitalName) || "", donationDates: f.dates,
        legacyNos: Array.from(new Set(legacy)) }
    );
    if (!card.legacyNos.length) delete card.legacyNos;
    if (!card.donationDates.length) delete card.donationDates;
    return { list: others.concat([card]), existed: mine.length > 0 };
  }

  /* কার্ড ও ডোনার তুলনা করে অমিল খোঁজে (কিছু বদলায় না):
     orphans = ডোনার মুছে গেছে কিন্তু কার্ড রয়ে গেছে; stale = কার্ডের সংখ্যা/তারিখ/ID ডোনারের সাথে মেলে না
     (বা একই ডোনারের একাধিক কার্ড); missing = রক্তদান আছে কিন্তু কার্ড নেই; unlinked = ডোনারের সাথে যুক্ত নয় (এগুলো ছোঁয়া হয় না) */
  function checkCards(donors, cards) {
    var byId = {}; (donors || []).forEach(function (d) { if (d && d.id) byId[d.id] = d; });
    var seen = {}, out = { orphans: [], stale: [], missing: [], unlinked: 0 };
    toList(cards).forEach(function (r) {
      if (!r.donorId) { out.unlinked++; return; }
      var d = byId[r.donorId];
      if (!d) { out.orphans.push(r); return; }
      var f = donorCardFields(d);
      var dup = !!seen[r.donorId]; seen[r.donorId] = true;
      if (dup || !f.total || (parseInt(r.visitCount, 10) || 0) !== f.total || String(r.date || "") !== f.lastDate ||
          String(r.donationNo || "") !== String(d.donorNo || "") || (d.bloodGroup && r.bloodGroup !== d.bloodGroup)) {
        out.stale.push({ card: r, donor: d });
      }
    });
    Object.keys(byId).forEach(function (id) {
      if (!seen[id] && donorCardFields(byId[id]).total > 0) out.missing.push(byId[id]);
    });
    return out;
  }

  /* অমিল ঠিক করে (একটি transaction-এ, তাই দুই ডিভাইস একসাথে চালালেও নিরাপদ):
     • ডোনার-নেই কার্ড সরায়, • পুরনো কার্ড ডোনারের তথ্যে মিলিয়ে দেয় (ছবি/প্রদর্শন-নাম অক্ষত থাকে)
     • opts.createMissing === true হলেই শুধু নতুন কার্ড বানায় (কারণ কার্ড পাবলিক সাইটে নাম সহ দেখায়) */
  function reconcileCards(db, donors, opts) {
    opts = opts || {};
    var byId = {}; (donors || []).forEach(function (d) { if (d && d.id) byId[d.id] = d; });
    var summary = { removed: 0, fixed: 0, created: 0 };
    return db.ref("landingPage/donationRecords").transaction(function (cur) {
      summary = { removed: 0, fixed: 0, created: 0 };
      var list = toList(cur);
      var chk = checkCards(donors, list);
      var orphanIds = {}; chk.orphans.forEach(function (r) { orphanIds[r.id] = true; });
      list = list.filter(function (r) { if (r.donorId && !byId[r.donorId]) { summary.removed++; return false; } return true; });
      var done = {};
      chk.stale.forEach(function (x) {
        if (done[x.donor.id]) return; done[x.donor.id] = true;
        list = upsertCardInList(list, x.donor).list; summary.fixed++;
      });
      if (opts.createMissing) chk.missing.forEach(function (d) { list = upsertCardInList(list, d).list; summary.created++; });
      return list.length ? list : { _empty: true };
    }).then(function (res) {
      return { committed: res.committed, summary: summary, list: toList(res.snapshot.val()) };
    });
  }


  /* ---- ৬) রক্তের অনুরোধ খাতা (bloodRequests) ↔ ডোনারের রক্তদান-ইতিহাস ----
     একটি অনুরোধ "সম্পন্ন" করলে তাতে donorName/donationDate (আর নতুনগুলোতে donorId/donorNo) থাকে,
     কিন্তু ডোনারের donationHistory আলাদা রেকর্ড — তাই দুটো আলাদা হয়ে যেতে পারে। এখানে মিলিয়ে দেখা হয়। */
  function normName(s) { return String(s || "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function indexDonors(donors) {
    var idx = { byId: {}, byNo: {}, byName: {} };
    (donors || []).forEach(function (d) {
      if (!d) return;
      if (d.id) idx.byId[d.id] = d;
      if (d.donorNo) idx.byNo[d.donorNo] = d;
      var n = normName(d.name); if (n) (idx.byName[n] = idx.byName[n] || []).push(d);
    });
    return idx;
  }
  /* অনুরোধের ডোনার খোঁজা: donorId → donorNo → (দুটোই না থাকলে) অনন্য নাম */
  function matchRequestDonor(idx, req) {
    if (req.donorId && idx.byId[req.donorId]) return { donor: idx.byId[req.donorId], via: "id" };
    if (req.donorNo && idx.byNo[req.donorNo]) return { donor: idx.byNo[req.donorNo], via: "no" };
    if (req.donorId || req.donorNo) return { gone: true };
    var n = normName(req.donorName);
    if (!n) return { none: true };
    var c = idx.byName[n] || [];
    if (c.length === 1) return { donor: c[0], via: "name" };
    if (c.length > 1) {
      /* একই নামের একাধিক ডোনার: যার ইতিহাসে ঠিক সেই রক্তদানের তারিখ আছে, শুধু সে-ই একজন হলে সেটাই ধরা হয় */
      var dt = day10(req.donationDate);
      var byDate = dt ? c.filter(function (d) { return toList(d.donationHistory).some(function (e) { return day10(historyDate(e)) === dt; }); }) : [];
      if (byDate.length === 1) return { donor: byDate[0], via: "name" };
      return { ambiguous: true };
    }
    return { gone: true };
  }
  function day10(v) { return String(v || "").slice(0, 10); }

  /* requests = অনুরোধের তালিকা (অ্যারে)। কিছু বদলায় না — শুধু হিসাব ও অমিলের তালিকা দেয়। */
  function checkRequests(donors, requests) {
    var idx = indexDonors(donors);
    var out = {
      counts: { total: 0, active: 0, completed: 0, cancelled: 0, returned: 0 },
      needLink: [], missingHistory: [], gone: [], ambiguous: [], noDonor: [], noDate: [], historyNoRequest: [],
      ledgerDonations: 0, historyDonations: 0
    };
    var covered = {};   // donorId|date — সম্পন্ন অনুরোধ দিয়ে যে রক্তদান ঢাকা পড়েছে
    toList(requests).forEach(function (r) {
      out.counts.total++;
      var st = r.status || "active";
      if (st === "completed") out.counts.completed++;
      else if (st === "cancelled") out.counts.cancelled++;
      else if (st === "returned") out.counts.returned++;
      else out.counts.active++;
      if (st !== "completed") return;
      var date = day10(r.donationDate);
      var m = matchRequestDonor(idx, r);
      if (m.none) { out.noDonor.push(r); return; }
      if (m.gone) { out.gone.push(r); return; }
      if (m.ambiguous) { out.ambiguous.push(r); return; }
      if (!date) { out.noDate.push(r); return; }
      covered[m.donor.id + "|" + date] = true;
      if (m.via === "name") out.needLink.push({ req: r, donor: m.donor });
      var has = toList(m.donor.donationHistory).some(function (e) { return day10(historyDate(e)) === date; });
      if (!has) out.missingHistory.push({ req: r, donor: m.donor, date: date });
    });
    out.ledgerDonations = out.counts.completed;
    out.historyDonations = computeAggregateStats(donors).totalDonations;
    (donors || []).forEach(function (d) {
      toList(d.donationHistory).forEach(function (e) {
        var dt = day10(historyDate(e));
        if (ISO_DAY.test(dt) && dt >= DONATION_COUNT_SINCE && !covered[d.id + "|" + dt]) out.historyNoRequest.push({ donor: d, date: dt });
      });
    });
    return out;
  }

  /* ঠিক করা:
     opts.link       → নাম দিয়ে মেলা সম্পন্ন অনুরোধে donorId/donorNo বসায় (পরে নাম বদলালেও যোগ ছিঁড়বে না)
     opts.addHistory → অনুরোধে রক্তদান আছে কিন্তু ডোনারের ইতিহাসে নেই — সেই তারিখ ইতিহাসে যোগ করে
                       (donationCount/lastDonateDate মিলিয়ে দেয়, আগে থেকে কার্ড থাকলে কার্ডও মেলায়; নতুন কার্ড বানায় না) */
  function reconcileRequests(db, donors, requests, opts) {
    opts = opts || {};
    var chk = checkRequests(donors, requests);
    var summary = { linked: 0, historyAdded: 0, cardsSynced: 0 };
    var chain = Promise.resolve();

    if (opts.link && chk.needLink.length) {
      chain = chain.then(function () {
        var upd = {};
        chk.needLink.forEach(function (x) {
          upd["bloodRequests/" + x.req.id + "/donorId"] = x.donor.id;
          if (x.donor.donorNo) upd["bloodRequests/" + x.req.id + "/donorNo"] = x.donor.donorNo;
        });
        return db.ref().update(upd).then(function () { summary.linked = chk.needLink.length; });
      });
    }

    var changed = {};
    if (opts.addHistory && chk.missingHistory.length) {
      var groups = {};
      chk.missingHistory.forEach(function (x) { (groups[x.donor.id] = groups[x.donor.id] || []).push(x); });
      Object.keys(groups).forEach(function (id) {
        chain = chain.then(function () {
          return db.ref("donors/" + id).transaction(function (cur) {
            if (!cur || typeof cur !== "object") return;           // ডোনার নেই — থামাও
            var h = toList(cur.donationHistory).slice(), added = 0;
            groups[id].forEach(function (x) {
              if (!h.some(function (e) { return day10(historyDate(e)) === x.date; })) {
                h.push({ date: x.date, location: x.req.hospital || "" }); added++;
              }
            });
            if (!added) return cur;
            h.sort(function (a, b) { return String(historyDate(b)).localeCompare(String(historyDate(a))); });
            cur.donationHistory = h; cur.donationCount = h.length; cur.lastDonateDate = day10(historyDate(h[0]));
            return cur;
          }).then(function (res) {
            if (res.committed && res.snapshot.val()) {
              var v = res.snapshot.val(); v.id = id; changed[id] = v;
              summary.historyAdded += groups[id].length;
            }
          });
        });
      });
    }

    return chain.then(function () {
      var ids = Object.keys(changed);
      if (!ids.length) return null;
      return db.ref("landingPage/donationRecords").transaction(function (cur) {
        var list = toList(cur), n = 0;
        ids.forEach(function (id) {
          if (list.some(function (r) { return r.donorId === id; })) { list = upsertCardInList(list, changed[id]).list; n++; }
        });
        summary.cardsSynced = n;
        return list.length ? list : { _empty: true };
      }).then(function (res) { return toList(res.snapshot.val()); });
    }).then(function (cards) {
      return { summary: summary, cards: cards, changedDonors: changed };
    });
  }

  w.BNB = {
    config: config,
    DONATION_COUNT_SINCE: DONATION_COUNT_SINCE,
    BLOOD_GROUPS: BLOOD_GROUPS,
    historyDate: historyDate,
    historyLocation: historyLocation,
    toList: toList,
    countDonationsSince: countDonationsSince,
    computeAggregateStats: computeAggregateStats,
    statsSig: statsSig,
    readStoredStats: readStoredStats,
    pushStatsIfChanged: pushStatsIfChanged,
    watchDonorStats: watchDonorStats,
    donorCardFields: donorCardFields,
    upsertCardInList: upsertCardInList,
    checkCards: checkCards,
    reconcileCards: reconcileCards,
    normName: normName,
    checkRequests: checkRequests,
    reconcileRequests: reconcileRequests
  };
})(window);
