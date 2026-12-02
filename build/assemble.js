// assemble.js - rebuilds the <script id="core"> block of index.html from
// build/styles.out.js (generated data) and build/core.part.js (pure logic).
// Run from the app root: node build/assemble.js
"use strict";
const fs = require("fs");
const html = fs.readFileSync("index.html", "utf8");
const open = '<script id="core">', close = "</script>";
const a = html.indexOf(open), b = html.indexOf(close, a);
if (a < 0 || b < 0 || html.indexOf(open, a + 1) >= 0) throw new Error("core block not found exactly once");
const core = fs.readFileSync("build/styles.out.js", "utf8") + fs.readFileSync("build/core.part.js", "utf8");
if (/[^\x00-\x7e\n]/.test(core)) throw new Error("core is not ASCII clean");
fs.writeFileSync("index.html", html.slice(0, a + open.length) + "\n" + core + html.slice(b));
console.log("core block rebuilt, " + core.length + " chars");
