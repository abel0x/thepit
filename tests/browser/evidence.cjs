/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

// Keeps what it takes to explain a failed scene: which test it was, a
// screenshot, the page's markup, its stored state and its last console lines.
// A failure that happens once in many runs cannot be studied afterwards, so
// the evidence is written at the moment it fails and the error names the folder.
//
// Each suite runs in a process of its own: start() names the suite and follows
// the tests as they begin; watch() listens to a page from the moment it opens;
// record() is called from the scene's catch block and never throws.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const LOG_LINES = 200;
const STEP_TIMEOUT = 5000;
let suite = "browser";
let currentTest = "";

// The folder every failure goes into; PIT_FAILURES_DIR moves it.
const folder = () => process.env.PIT_FAILURES_DIR || path.join(os.tmpdir(), "thepit-failures");

function start(test, name) {
  suite = name;
  test.beforeEach(context => { currentTest = context.name; });
}

// Returns the page's log: console lines, page errors, failed requests and
// navigations, each stamped with the milliseconds since the page opened.
function watch(page) {
  const opened = Date.now();
  const log = [];
  const add = line => {
    log.push(String(Date.now() - opened).padStart(6) + " ms  " + line);
    if (log.length > LOG_LINES) log.shift();
  };
  page.on("console", message => add("console." + message.type() + ": " + message.text()));
  page.on("pageerror", error => add("page error: " + (error && error.message)));
  page.on("requestfailed", request => add("request failed: " + request.url() + " (" + ((request.failure() || {}).errorText || "?") + ")"));
  page.on("framenavigated", frame => { if (frame === page.mainFrame()) add("navigated: " + frame.url()); });
  return log;
}

// A page stuck mid-failure must not hold the evidence back or hide the error.
function within(promise) {
  return Promise.race([promise, new Promise((resolve, reject) => setTimeout(() => reject(new Error("no answer in " + STEP_TIMEOUT + " ms")), STEP_TIMEOUT))]);
}

// Test reporters print the message, the stack or both; the line goes in each.
function note(error, line) {
  if (!error || typeof error.message !== "string") return;
  error.message += "\n  " + line;
  if (typeof error.stack === "string") error.stack += "\n  " + line;
}

// Runs in the page.
function pageState() {
  const storage = store => {
    const out = {};
    for (let i = 0; i < store.length; i++) out[store.key(i)] = store.getItem(store.key(i));
    return out;
  };
  const describe = node => {
    if (!node || node === document.body) return null;
    const r = node.getBoundingClientRect();
    return node.tagName.toLowerCase() + (node.id ? "#" + node.id : "") +
      (node.className && typeof node.className === "string" ? "." + node.className.trim().split(/\s+/).join(".") : "") +
      " at " + [r.left, r.top, r.width, r.height].map(Math.round).join(",");
  };
  return {
    url: location.href,
    title: document.title,
    readyState: document.readyState,
    lang: document.documentElement.lang,
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio, scrollX, scrollY },
    body: Object.assign({}, document.body && document.body.dataset),
    focus: describe(document.activeElement),
    dialogs: Array.from(document.querySelectorAll("dialog[open], [role='dialog']:not([hidden]), .modal:not([hidden])"), describe),
    localStorage: storage(localStorage),
    sessionStorage: storage(sessionStorage)
  };
}

// Writes the evidence of a failed scene and adds its folder to the error.
async function record(page, log, error) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const slug = (currentTest || "unnamed").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  const dir = path.join(folder(), stamp + "-" + suite + "-" + slug);
  const report = {
    suite: suite,
    test: currentTest,
    time: new Date().toISOString(),
    error: error && (error.stack || String(error)),
    state: null,
    log: log || []
  };
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (problem) {
    note(error, "evidence not written: " + problem.message);
    return null;
  }
  try { await within(page.screenshot({ path: path.join(dir, "screenshot.png"), fullPage: true })); }
  catch (problem) { report.screenshot = "not taken: " + problem.message; }
  try { fs.writeFileSync(path.join(dir, "page.html"), await within(page.content())); }
  catch (problem) { report.markup = "not saved: " + problem.message; }
  try { report.state = await within(page.evaluate(pageState)); }
  catch (problem) { report.state = "not read: " + problem.message; }
  fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify(report, null, 2) + "\n");
  note(error, "evidence: " + dir);
  return dir;
}

module.exports = { start, watch, record };
