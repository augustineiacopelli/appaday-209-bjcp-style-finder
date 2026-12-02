
var STAT_KEYS = ["og", "fg", "ibu", "srm", "abv"];
var STAT_META = {
  og:  { label: "OG",  eps: 0.002, dec: 3, lo: 0.98, hi: 1.2,  unit: "" },
  fg:  { label: "FG",  eps: 0.002, dec: 3, lo: 0.98, hi: 1.12, unit: "" },
  ibu: { label: "IBU", eps: 2,     dec: 0, lo: 0,    hi: 200,  unit: "" },
  srm: { label: "SRM", eps: 1,     dec: 1, lo: 0,    hi: 80,   unit: "" },
  abv: { label: "ABV", eps: 0.2,   dec: 1, lo: 0,    hi: 25,   unit: "%" }
};

var SRM_HEX = ["#FFE699","#FFD878","#FFCA5A","#FFBF42","#FBB123","#F8A600","#F39C00","#EA8F00","#E58500","#DE7C00",
  "#D77200","#CF6900","#CB6200","#C35900","#BB5100","#B54C00","#B04500","#A63E00","#A13700","#9B3200",
  "#952D00","#8E2900","#882300","#821E00","#7B1A00","#771900","#701400","#6A0E00","#660D00","#5E0B00",
  "#5A0A02","#600903","#520907","#4C0505","#470606","#440607","#3F0708","#3B0607","#3A070B","#36080A"];

function srmHex(v) {
  var i = Math.round(Number(v));
  if (!isFinite(i) || i < 1) i = 1;
  if (i > 40) i = 40;
  return SRM_HEX[i - 1];
}

var DEFAULT_GUIDE = "bjcp2021";
var GUIDE_ORDER = ["bjcp2021", "ba2026", "bjcp2015", "bjcp2008"];
var GUIDE_META = {
  bjcp2021: { label: "BJCP 2021", long: "BJCP 2021 Beer Style Guidelines", note: "Current BJCP beer guidelines", numbered: true, site: "bjcp.org" },
  ba2026:   { label: "BA 2026", long: "Brewers Association 2026 Beer Style Guidelines", note: "The basis for GABF and World Beer Cup", numbered: false, site: "brewersassociation.org" },
  bjcp2015: { label: "BJCP 2015", long: "BJCP 2015 Beer Style Guidelines", note: "Replaced by the 2021 edition", numbered: true, site: "bjcp.org" },
  bjcp2008: { label: "BJCP 2008", long: "BJCP 2008 Style Guidelines", note: "Deprecated in 2015, kept for older recipes and scoresheets", numbered: true, site: "legacy.bjcp.org" }
};

function styleObj(row, gkey, catNames) {
  var st = { code: row[0], label: row[1], name: row[2], catNum: row[3], catName: catNames[row[3]] || "", guide: gkey, v: false, r: {} };
  if (row.length === 5 && row[4] && row[4].v) { st.v = true; }
  else {
    for (var i = 0; i < STAT_KEYS.length; i++) {
      var lo = row[4 + i * 2], hi = row[5 + i * 2];
      st.r[STAT_KEYS[i]] = (lo === null || hi === null) ? null : [lo, hi === -1 ? Infinity : hi];
    }
  }
  var c = st.name.indexOf(": ");
  st.short = c > 0 ? st.name.slice(c + 2) : st.name;
  return st;
}

var GUIDES = {};
GUIDE_ORDER.forEach(function (k) {
  var d = GUIDE_DATA[k], names = {};
  d.cats.forEach(function (c) { names[c[0]] = c[1]; });
  var g = { key: k, meta: GUIDE_META[k], cats: d.cats.map(function (c) { return { num: c[0], name: c[1] }; }), list: [], byCode: {} };
  d.rows.forEach(function (row) { var s = styleObj(row, k, names); g.list.push(s); g.byCode[s.code] = s; });
  GUIDES[k] = g;
});
function getGuide(k) { return GUIDES[k] || GUIDES[DEFAULT_GUIDE]; }
var STYLE_LIST = GUIDES[DEFAULT_GUIDE].list;
var STYLE_BY_CODE = GUIDES[DEFAULT_GUIDE].byCode;

function slugify(s) {
  return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function styleUrl(st) {
  if (st.guide === "ba2026") {
    return "https://www.brewersassociation.org/edu/brewers-association-beer-style-guidelines/#" + st.code.slice(2);
  }
  if (st.guide === "bjcp2008") {
    var m = /^(\d+)([A-Z]?)$/.exec(st.code);
    var page = "https://legacy.bjcp.org/2008styles/style" + (m[1].length < 2 ? "0" : "") + m[1] + ".php";
    return m[2] ? page + "#1" + m[2].toLowerCase() : page;
  }
  var year = st.guide === "bjcp2015" ? "2015" : "2021";
  var sub = st.catNum === 27 ? "27A" : st.code.indexOf("-") > 0 ? st.label : st.code;
  return "https://www.bjcp.org/style/" + year + "/" + st.catNum + "/" + sub + "/" + slugify(st.name) + "/";
}

function validGravity(g) { return typeof g === "number" && isFinite(g) && g >= 0.98 && g <= 1.2; }

function calcAbv(og, fg) {
  if (!validGravity(og) || !validGravity(fg) || fg >= og) return null;
  return Math.round((og - fg) * 1312.5 + 1e-9) / 10;
}

function cleanNum(v, key) {
  if (v === null || v === undefined || v === "") return null;
  var n = typeof v === "number" ? v : parseFloat(v);
  var m = STAT_META[key];
  if (!isFinite(n) || n < m.lo || n > m.hi) return null;
  return n;
}

function normalizeInput(input) {
  input = input || {};
  var out = { abvDerived: false };
  STAT_KEYS.forEach(function (k) { out[k] = cleanNum(input[k], k); });
  if (out.abv === null && out.og !== null && out.fg !== null) {
    var a = calcAbv(out.og, out.fg);
    if (a !== null) { out.abv = a; out.abvDerived = true; }
  }
  return out;
}

// Width used to measure a miss. An open ended range (SRM 40+) has no width,
// so a miss below it is measured against half its lower bound.
function rangeWidth(range, key) {
  var lo = range[0], hi = range[1];
  if (hi === Infinity) return Math.max(lo * 0.5, STAT_META[key].eps * 4);
  return Math.max(hi - lo, STAT_META[key].eps);
}

function statCheck(range, value, key) {
  var lo = range[0], hi = range[1];
  var w = rangeWidth(range, key);
  var tol = 1e-9;
  var open = hi === Infinity;
  if (value >= lo - tol && value <= hi + tol) {
    return { status: "in", dist: 0, gap: 0, dir: "", mid: open ? 0.25 : Math.abs(value - (lo + hi) / 2) / w };
  }
  var under = value < lo;
  var gap = under ? lo - value : value - hi;
  var d = gap / w;
  return { status: d <= 0.5 + tol ? "near" : "far", dist: d, gap: gap, dir: under ? "under" : "over", mid: open ? 0.25 + d : Math.abs(value - (lo + hi) / 2) / w };
}

function checkStyle(st, inp, keys) {
  return keys.map(function (k) {
    var range = st.r[k];
    if (inp[k] === null) return { key: k, value: null, range: range, status: "none", dist: 0, gap: 0, dir: "", mid: 0 };
    if (!range) return { key: k, value: inp[k], range: null, status: "na", dist: 0, gap: 0, dir: "", mid: 0 };
    var c = statCheck(range, inp[k], k);
    c.key = k; c.value = inp[k]; c.range = range;
    return c;
  });
}

function scoreStyles(input, opts) {
  var g = getGuide(opts && opts.guide);
  var inp = normalizeInput(input);
  var keys = STAT_KEYS.filter(function (k) { return inp[k] !== null; });
  if (!keys.length) return { empty: true, guide: g.key, keys: [], fits: [], close: [], varies: [], abv: null, abvDerived: false };
  var cat = opts && opts.cat ? Number(opts.cat) : 0;
  var fits = [], close = [], varies = [];
  g.list.forEach(function (st) {
    if (cat && st.catNum !== cat) return;
    if (st.v) { varies.push({ code: st.code, style: st }); return; }
    var checks = checkStyle(st, inp, keys);
    var scored = checks.filter(function (c) { return c.status !== "na"; });
    if (!scored.length) return;
    var misses = scored.filter(function (c) { return c.status !== "in"; });
    var hits = scored.length - misses.length;
    var score = scored.reduce(function (a, c) { return a + c.mid; }, 0) / scored.length;
    if (!misses.length) {
      fits.push({ code: st.code, style: st, checks: checks, misses: [], score: score, scored: scored.length });
    } else if (hits >= 1 && misses.every(function (c) { return c.status === "near"; })) {
      var pen = misses.reduce(function (a, c) { return a + c.dist; }, 0);
      close.push({ code: st.code, style: st, checks: checks, misses: misses, penalty: pen, score: score, scored: scored.length });
    }
  });
  // More statistics checked ranks higher, then nearest the middle of each range.
  fits.sort(function (a, b) { return (b.scored - a.scored) || (a.score - b.score); });
  close.sort(function (a, b) { return (a.misses.length - b.misses.length) || (a.penalty - b.penalty) || (a.score - b.score); });
  return { empty: false, guide: g.key, keys: keys, fits: fits, close: close.slice(0, 15), varies: varies, abv: inp.abv, abvDerived: inp.abvDerived };
}

function judgeStyle(code, input, guideKey) {
  var g = getGuide(guideKey);
  var st = g.byCode[code];
  if (!st) return null;
  if (st.v) return { varies: true, code: st.code, style: st };
  var inp = normalizeInput(input);
  var checks = checkStyle(st, inp, STAT_KEYS);
  var entered = checks.filter(function (c) { return c.status !== "none" && c.status !== "na"; });
  var misses = entered.filter(function (c) { return c.status !== "in"; });
  var verdict = !entered.length ? "none" : !misses.length ? "in" :
    misses.every(function (c) { return c.status === "near"; }) ? "close" : "out";
  return { varies: false, code: st.code, style: st, checks: checks, entered: entered.length,
           hits: entered.length - misses.length, misses: misses, verdict: verdict, abvDerived: inp.abvDerived };
}
