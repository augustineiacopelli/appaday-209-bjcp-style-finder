#!/usr/bin/env node
// extract_styles.js - AppADay 209 BJCP Style Finder
//
// Builds the GUIDE_DATA table embedded in index.html from four style
// guidelines. Only codes, names, categories and vital statistics are copied;
// no description text leaves the source files.
//
//   bjcp2021  styles.json from github.com/ascholer/bjcp-styleview (the JSON
//             version linked from bjcp.org/stylecenter.php), plus the 21B
//             Specialty IPA types from build/sources/bjcp_types.txt
//   bjcp2015  styleguide.xml from github.com/meanphil/bjcp-guidelines-2015
//             (the XML version linked from the BJCP style center), including
//             its Specialty IPA types, plus the 7C Kellerbier types
//   bjcp2008  DefaultContent001-OriginalDefaultData.xml from
//             github.com/Brewtarget/brewtarget (BeerXML of the 2008 guide),
//             spot checked against legacy.bjcp.org/2008styles
//   ba2026    build/sources/ba_2026_vitals.txt, captured from the 2026
//             Brewers Association Beer Style Guidelines web page
//
// Row: [id, label, name, catId, ogLo, ogHi, fgLo, fgHi, ibuLo, ibuHi,
//       srmLo, srmHi, abvLo, abvHi]
//   null = statistic not published for this style, -1 as a high = open ended
//   (for example SRM 40+). A style scored on fewer than three statistics, or
//   whose statistics vary by type, becomes [id, label, name, catId, {v:1}].
//
// Usage:
//   node build/extract_styles.js --bjcp2021 styles.json --bjcp2015 styleguide.xml \
//     --bjcp2008 DefaultContent001-OriginalDefaultData.xml \
//     --ba2026 build/sources/ba_2026_vitals.txt --types build/sources/bjcp_types.txt \
//     > build/styles.out.js

"use strict";
const fs = require("fs");

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
for (const k of ["bjcp2021", "bjcp2015", "bjcp2008", "ba2026", "types"]) {
  if (!args[k]) { console.error("Missing --" + k); process.exit(1); }
}

const KEYS = ["og", "fg", "ibu", "srm", "abv"];
const num = (v) => {
  if (v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
};
const asciiEscape = (s) => s.replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")).replace(/"/g, '\\"');
const codeKey = (code) => {
  const m = /^(\d+)([A-Z]*)/.exec(code);
  return m ? parseInt(m[1], 10) * 100 + (m[2] ? m[2].charCodeAt(0) - 64 : 0) : 99999;
};
// A range string like 1.040~1.052, 40~+ or v
function rangeOf(s) {
  if (!s || s === "v") return [null, null];
  const [lo, hi] = s.split("~");
  return [num(lo), hi === "+" ? -1 : num(hi)];
}
function finish(st) {
  const has = (i) => st.stats[i * 2] !== null && st.stats[i * 2 + 1] !== null;
  const published = KEYS.filter((k, i) => has(i));
  const bad = KEYS.some((k, i) => has(i) && st.stats[i * 2 + 1] !== -1 && st.stats[i * 2] > st.stats[i * 2 + 1]);
  if (bad) console.error("  inverted range: " + st.id + " " + st.name);
  st.v = st.v || bad || published.length < 3;
  return st;
}
function typeRows(guide) {
  return fs.readFileSync(args.types, "utf8").split("\n").filter((l) => l && !l.startsWith("#"))
    .map((l) => l.split("|")).filter((p) => p[0] === guide)
    .map((p) => ({ parent: p[1], type: p[2], stats: [].concat(rangeOf(p[3]), rangeOf(p[4]), rangeOf(p[5]), rangeOf(p[6]), rangeOf(p[7])) }));
}
const slugId = (s) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "");
function addTypes(out, guide) {
  for (const t of typeRows(guide)) {
    const parent = out.find((r) => r.id === t.parent);
    if (!parent) throw new Error("No parent " + t.parent + " in " + guide);
    out.push(finish({ id: t.parent + "-" + slugId(t.type), label: t.parent, name: parent.name + ": " + t.type, cat: parent.cat, catName: parent.catName, stats: t.stats }));
  }
}

// ---------- BJCP 2021 ----------
function bjcp2021() {
  const raw = JSON.parse(fs.readFileSync(args.bjcp2021, "utf8"));
  const CAT_FIX = { 19: "Amber and Brown American Beer", 20: "American Porter and Stout", 21: "IPA" };
  const NAME_FIX = { "5B": "K\u00f6lsch", "6A": "M\u00e4rzen" };
  // 21B carries the Brut IPA numbers in the JSON; bjcp.org lists 21B itself as
  // variable by type. 27A Kellerbier is "same as base style".
  const FORCE_VARIES = new Set(["21B", "27A"]);
  const out = [];
  for (const s of raw) {
    const code = String(s.number).trim(), cat = parseInt(s.categorynumber, 10);
    const stats = [];
    for (const k of KEYS) stats.push(num(s[k + "min"]), num(s[k + "max"]));
    out.push(finish({ id: code, label: cat === 27 ? "27" : code, name: NAME_FIX[code] || String(s.name).trim(), cat,
      catName: CAT_FIX[cat] || String(s.category).trim(), stats, v: FORCE_VARIES.has(code) }));
  }
  addTypes(out, "bjcp2021");
  return out;
}

// ---------- BJCP 2015 ----------
function bjcp2015() {
  const xml = fs.readFileSync(args.bjcp2015, "utf8");
  const start = xml.indexOf('<class type="beer">');
  const beer = xml.slice(start, xml.indexOf("</class>", start));
  const out = [];
  const tag = (s, t) => { const m = new RegExp("<" + t + ">([\\s\\S]*?)</" + t + ">").exec(s); return m ? m[1].trim() : null; };
  const statsOf = (block) => {
    const st = tag(block, "stats");
    return KEYS.reduce((a, k) => {
      const m = st && new RegExp("<" + k + "[^>]*>([\\s\\S]*?)</" + k + ">").exec(st);
      return a.concat(m ? [num(tag(m[1], "low")), num(tag(m[1], "high"))] : [null, null]);
    }, []);
  };
  const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  for (const cm of beer.matchAll(/<category id="(\d+)">([\s\S]*?)<\/category>/g)) {
    const cat = parseInt(cm[1], 10);
    const catName = decode(tag(cm[2].split("<subcategory")[0], "name"));
    for (const sm of cm[2].matchAll(/<subcategory id="([^"]+)">([\s\S]*?)<\/subcategory>/g)) {
      const code = sm[1], body = sm[2];
      const own = body.split("<specialty")[0];
      const name = decode(tag(own, "name"));
      const types = [...body.matchAll(/<specialty>([\s\S]*?)<\/specialty>/g)].map((m) => m[1]);
      const historical = cat === 27;
      out.push(finish({ id: code, label: historical ? "27" : code, name: historical ? "Historical Beer: " + name : name,
        cat, catName, stats: statsOf(own), v: types.length > 0 || code === "7C" }));
      for (const t of types) {
        const tn = decode(tag(t, "name"));
        out.push(finish({ id: code + "-" + slugId(tn), label: code, name: name + ": " + tn, cat, catName, stats: statsOf(t) }));
      }
    }
  }
  addTypes(out, "bjcp2015");
  return out;
}

// ---------- BJCP 2008 ----------
function bjcp2008() {
  // The Brewtarget file stores the accented letters as U+FFFD, so restore them.
  const NAME_FIX = { "3B": "Oktoberfest/M\u00e4rzen", "6C": "K\u00f6lsch", "7C": "D\u00fcsseldorf Altbier", "16D": "Bi\u00e8re de Garde" };
  const xml = fs.readFileSync(args.bjcp2008, "utf8");
  const seen = new Map();
  for (const m of xml.matchAll(/<STYLE>([\s\S]*?)<\/STYLE>/g)) {
    const f = (k) => { const r = new RegExp("<" + k + ">([^<]*)").exec(m[1]); return r ? r[1].trim() : ""; };
    const cat = parseInt(f("CATEGORY_NUMBER"), 10), letter = f("STYLE_LETTER");
    if (f("STYLE_GUIDE") !== "BJCP" || !(cat >= 1 && cat <= 23)) continue;
    const code = cat + letter;
    const stats = [f("OG_MIN"), f("OG_MAX"), f("FG_MIN"), f("FG_MAX"), f("IBU_MIN"), f("IBU_MAX"), f("COLOR_MIN"), f("COLOR_MAX"), f("ABV_MIN"), f("ABV_MAX")].map(num);
    // Brewtarget stores the "varies" styles as 1.000 to 1.200 and 0 to 100
    const placeholder = stats[0] === 1 && stats[1] === 1.2;
    const row = { id: code, label: code, name: NAME_FIX[code] || f("NAME"), cat, catName: f("CATEGORY"), stats: placeholder ? new Array(10).fill(null) : stats, v: placeholder };
    if (seen.has(code) && JSON.stringify(seen.get(code).stats) !== JSON.stringify(row.stats)) throw new Error("Conflicting 2008 rows for " + code);
    if (/\ufffd/.test(row.name + row.catName)) throw new Error("Unrepaired character in 2008 " + code);
    seen.set(code, row);
  }
  return [...seen.values()].map(finish);
}

// ---------- BA 2026 ----------
function ba2026() {
  const lines = fs.readFileSync(args.ba2026, "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  const NAME_FIX = { "French-Style Biere de Garde": "French-Style Bi\u00e8re de Garde" };
  // Catch-all styles whose published ranges cover most beers, so a fit says nothing.
  const FORCE_VARIES = new Set(["American-Style Fruit Beer", "Belgian-Style Fruit Beer", "Fruit Wheat Beer", "Pumpkin Spice Beer",
    "Pumpkin/Squash Beer", "Specialty Honey Beer", "Experimental India Pale Ale", "Session Beer", "Other Strong Ale or Lager"]);
  const fams = [];
  return lines.map((l) => {
    const p = l.split("|");
    if (p.length !== 8) throw new Error("Bad BA line: " + l);
    const fam = p[1];
    if (!fams.includes(fam)) fams.push(fam);
    const label = /Hybrid/.test(fam) ? "Hybrid" : /Lager/.test(fam) ? "Lager" : "Ale";
    return finish({ id: "BA" + p[7], label, name: NAME_FIX[p[0]] || p[0], cat: fams.indexOf(fam) + 1, catName: fam,
      stats: [].concat(rangeOf(p[2]), rangeOf(p[3]), rangeOf(p[4]), rangeOf(p[5]), rangeOf(p[6])), v: FORCE_VARIES.has(p[0]) });
  });
}

function emit(key, rows, sortCodes) {
  if (sortCodes) rows.sort((a, b) => (codeKey(a.id) - codeKey(b.id)) || (a.id.length - b.id.length) || a.id.localeCompare(b.id));
  const ids = new Set();
  rows.forEach((r) => { if (ids.has(r.id)) throw new Error("Duplicate id " + r.id + " in " + key); ids.add(r.id); });
  const cats = [];
  rows.forEach((r) => { if (!cats.some((c) => c[0] === r.cat)) cats.push([r.cat, r.catName]); });
  cats.sort((a, b) => a[0] - b[0]);
  const body = rows.map((r) => "  [" + ['"' + r.id + '"', '"' + asciiEscape(r.label) + '"', '"' + asciiEscape(r.name) + '"', r.cat].join(",") + "," +
    (r.v ? "{v:1}" : r.stats.map((x) => (x === null ? "null" : x)).join(",")) + "]").join(",\n");
  const catsJs = cats.map((c) => "[" + c[0] + ',"' + asciiEscape(c[1]) + '"]').join(",");
  console.error(key + ": " + rows.length + " styles, " + rows.filter((r) => r.v).length + " vary, " + cats.length + " categories");
  return key + ": { cats: [" + catsJs + "], rows: [\n" + body + "\n] }";
}

const parts = [emit("bjcp2021", bjcp2021(), true), emit("ba2026", ba2026(), false), emit("bjcp2015", bjcp2015(), true), emit("bjcp2008", bjcp2008(), true)];
process.stdout.write("var GUIDE_DATA = {\n" + parts.join(",\n") + "\n};\n");
