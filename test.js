// test.js - AppADay 209 BJCP Style Finder
// Extracts <script id="core"> from index.html, runs it in a vm sandbox with no
// DOM, and checks the scoring logic. Run: node test.js
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const m = /<script id="core">([\s\S]*?)<\/script>/.exec(html);
assert(m, "core script block not found");
const ctx = vm.createContext({});
vm.runInContext(m[1], ctx, { filename: "core.js" });
const { scoreStyles, judgeStyle, calcAbv, STYLE_BY_CODE } = ctx;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("ok   " + name); }
  catch (e) { console.error("FAIL " + name + "\n     " + e.message); process.exitCode = 1; }
}
const codes = (arr) => arr.map((x) => x.code);
const mid = (r) => (r[0] + r[1]) / 2;
const near = (a, b) => Math.abs(a - b) < 1e-9;

const s1A = STYLE_BY_CODE["1A"];
const mids1A = { og: mid(s1A.r.og), fg: mid(s1A.r.fg), ibu: mid(s1A.r.ibu), srm: mid(s1A.r.srm), abv: mid(s1A.r.abv) };

test("1A midpoints land in fits", () => {
  const r = scoreStyles(mids1A);
  assert.strictEqual(r.empty, false);
  assert(codes(r.fits).includes("1A"), "1A missing from fits: " + codes(r.fits).join(" "));
  assert(!codes(r.close).includes("1A"), "1A also in close");
});

test("IBU just past the 1A max moves 1A to close with one near miss", () => {
  const r = scoreStyles(Object.assign({}, mids1A, { ibu: 13 }));
  assert(!codes(r.fits).includes("1A"), "1A still in fits");
  const c = r.close.find((x) => x.code === "1A");
  assert(c, "1A missing from close");
  assert.strictEqual(c.misses.length, 1);
  assert.strictEqual(c.misses[0].key, "ibu");
  assert.strictEqual(c.misses[0].status, "near");
  assert.strictEqual(c.misses[0].dir, "over");
  assert(near(c.misses[0].dist, (13 - 12) / (12 - 8)), "distance " + c.misses[0].dist);
  assert(r.close.length <= 15, "close not capped");
});

test("IBU plus SRM entry scores only those two stats", () => {
  const r = scoreStyles({ ibu: 35, srm: 10 });
  assert.strictEqual(Array.from(r.keys).join(","), "ibu,srm");
  assert(r.fits.length > 0, "expected some fits");
  r.fits.concat(r.close).forEach((x) => {
    assert.strictEqual(x.checks.map((c) => c.key).join(","), "ibu,srm", x.code + " scored extra stats");
  });
});

test("21B appears only in varies", () => {
  const r = scoreStyles({ og: 1.065, fg: 1.012, ibu: 60, srm: 6, abv: 7 });
  assert(codes(r.varies).includes("21B"), "21B missing from varies");
  assert(!codes(r.fits).includes("21B") && !codes(r.close).includes("21B"), "21B was scored");
  const j = judgeStyle("21B", { ibu: 60 });
  assert.strictEqual(j.varies, true);
});

test("empty input returns empty with empty arrays", () => {
  const r = scoreStyles({});
  assert.strictEqual(r.empty, true);
  assert.strictEqual(r.fits.length + r.close.length + r.varies.length, 0);
  const r2 = scoreStyles({ og: "", fg: null, ibu: undefined });
  assert.strictEqual(r2.empty, true);
});

test("calcAbv", () => {
  assert.strictEqual(calcAbv(1.050, 1.010), 5.3);
  assert.strictEqual(calcAbv(1.010, 1.050), null);
  assert.strictEqual(calcAbv(1.050, null), null);
});

test("every guide loads with the expected style counts", () => {
  const n = (k) => ctx.GUIDES[k].list.length;
  assert.deepStrictEqual([n("bjcp2021"), n("ba2026"), n("bjcp2015"), n("bjcp2008")].join(","), "123,168,120,80");
  for (const k of ["bjcp2021", "ba2026", "bjcp2015", "bjcp2008"]) {
    ctx.GUIDES[k].list.forEach((s) => assert(s.catName, k + " " + s.code + " has no category"));
  }
});

test("2021 Specialty IPA types are scored while 21B itself varies", () => {
  const black = ctx.GUIDES.bjcp2021.byCode["21B-BLACKIPA"];
  const r = scoreStyles({ og: mid(black.r.og), fg: mid(black.r.fg), ibu: mid(black.r.ibu), srm: mid(black.r.srm) });
  assert(codes(r.fits).includes("21B-BLACKIPA"), "Black IPA missing from fits");
  assert.strictEqual(ctx.styleUrl(black), "https://www.bjcp.org/style/2021/21/21B/specialty-ipa-black-ipa/");
});

test("BA open ended SRM 40 and up: inside above, near below", () => {
  const j = judgeStyle("BA870", { og: 1.042, fg: 1.009, ibu: 35, srm: 60 }, "ba2026");
  assert.strictEqual(j.verdict, "in");
  const srm = judgeStyle("BA870", { srm: 35 }, "ba2026").checks.find((c) => c.key === "srm");
  assert.strictEqual(srm.status, "near");
  assert.strictEqual(judgeStyle("BA870", { srm: 10 }, "ba2026").verdict, "out");
});

test("a stat a guide does not publish is skipped, not missed", () => {
  const j = judgeStyle("BA902", { og: 1.09, fg: 1.02, ibu: 30 }, "ba2026");
  assert.strictEqual(j.checks.find((c) => c.key === "fg").status, "na");
  assert.strictEqual(j.verdict, "in");
});

test("BA catch-all styles are in varies, never scored", () => {
  const r = scoreStyles({ og: 1.05, fg: 1.01, ibu: 20, srm: 6 }, { guide: "ba2026" });
  const fruit = ctx.GUIDES.ba2026.list.find((s) => s.name === "American-Style Fruit Beer");
  assert(codes(r.varies).includes(fruit.code));
  assert(!codes(r.fits).includes(fruit.code));
});

test("2008 codes keep their own meaning and links", () => {
  const ipa = ctx.GUIDES.bjcp2008.byCode["14B"];
  assert.strictEqual(ipa.name, "American IPA");
  assert.strictEqual(ctx.GUIDES.bjcp2021.byCode["14B"].name, "Scottish Heavy");
  assert.strictEqual(ctx.styleUrl(ipa), "https://legacy.bjcp.org/2008styles/style14.php#1b");
  const r = scoreStyles({ og: 1.065, fg: 1.012, ibu: 55, srm: 8 }, { guide: "bjcp2008" });
  assert(codes(r.fits).includes("14B"), "14B not in 2008 fits");
});

test("2015 Kellerbier types and historical links", () => {
  const pale = ctx.GUIDES.bjcp2015.byCode["7C-PALEKELLERBIER"];
  assert.strictEqual(ctx.styleUrl(pale), "https://www.bjcp.org/style/2015/7/7C/kellerbier-pale-kellerbier/");
  assert.strictEqual(ctx.styleUrl(ctx.GUIDES.bjcp2015.byCode["27B"]), "https://www.bjcp.org/style/2015/27/27A/historical-beer-kentucky-common/");
  assert.strictEqual(ctx.GUIDES.bjcp2015.byCode["7C"].v, true);
});

console.log(passed + " passed");
