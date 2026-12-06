/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

// Every page in every language: a page switched to a language must read
// exactly like the same page opened in it, no words may stay behind in
// another language, and nothing may go wrong in the console on the way.
// npm run test:browser  (or: PIT_PUPPETEER_PATH=/absolute/path/to/puppeteer node --test this-file)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { startServer } = require("./server.cjs");
const evidence = require("./evidence.cjs");
const { launch, motion } = require("./engine.cjs");
const { openSeeded } = require("./seed.cjs");
const puppeteer = require(process.env.PIT_PUPPETEER_PATH || "puppeteer");
const root = path.resolve(__dirname, "../..");
let browser, server;
evidence.start(test, "language");

const PAGES = [""].concat(fs.readdirSync(path.join(root, "games")).sort().map(id => "games/" + id + "/"));

// The languages the pit offers, as the language engine lists them.
const LANGUAGES = (() => {
  const sandbox = { localStorage: { getItem: () => null, setItem() {} }, document: { querySelectorAll: () => [], documentElement: { setAttribute() {} } } };
  sandbox.window = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(root, "shared/js/i18n.js"), "utf8"), sandbox);
  return Array.from(sandbox.I18n.available);
})();

test.before(async () => {
  server = await startServer(root, () => "pit-v900");
  browser = await launch(puppeteer);
  console.log("Browser: " + await browser.version());
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
});

// Everything the page says, to sight or to a screen reader, keyed by where it
// is said, so that two pages can be compared word for word.
function said() {
  const out = {};
  const where = node => {
    const steps = [];
    for (let item = node; item && item !== document.documentElement; item = item.parentElement) {
      if (item.id) { steps.unshift("#" + item.id); break; }
      const siblings = item.parentElement ? Array.from(item.parentElement.children) : [item];
      steps.unshift(item.tagName.toLowerCase() + ":" + siblings.indexOf(item));
    }
    return steps.join(" > ");
  };
  // A line drawn at random from several, as the dealer's are, counts as said
  // when it is one of the lines the page's language offers for it.
  const picked = (node, words) => {
    const key = node.getAttribute("data-i18n-pick");
    if (!key) return words;
    const lines = [].concat(I18n._dict[document.documentElement.lang][key] || []);
    const matches = lines.some(line => new RegExp("^" + line.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".+") + "$").test(words));
    return matches ? "picked:" + key : words;
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const counts = new Map();
  let text;
  while ((text = walker.nextNode())) {
    const words = text.textContent.replace(/\s+/g, " ").trim();
    // Words inside a drawing belong to the art, as the bets printed on a felt
    // or the brand on a wheel do: a screen reader hears the drawing's name.
    if (words && !text.parentElement.closest("script, style, [aria-hidden=\"true\"], [role=\"img\"]")) {
      const count = counts.get(text.parentElement) || 0;
      counts.set(text.parentElement, count + 1);
      out[where(text.parentElement) + " text" + count] = picked(text.parentElement, words);
    }
  }
  document.querySelectorAll("*").forEach(node => {
    ["aria-label", "aria-description", "aria-valuetext", "aria-roledescription", "title", "placeholder", "alt"].forEach(name => {
      const value = node.getAttribute(name);
      if (value) out[where(node) + " @" + name] = value;
    });
  });
  out.title = document.title;
  out.lang = document.documentElement.lang;
  return out;
}

// Opens a page in a fresh profile in one language and runs a scene on it.
// The random source is replaced by a fixed sequence so that two openings deal
// the same reels. Anything that goes wrong in the console fails the scene.
async function scene(target, lang, run) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const log = evidence.watch(page);
  const problems = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => problems.push("pageerror: " + error.message));
  // The icon the profile is filled from, opened as a page, has no icon of its
  // own, so the browser looks for /favicon.ico. Every page of the pit names
  // its icon, which a site test checks.
  const favicon = url => url === server.origin + "/favicon.ico";
  page.on("console", message => {
    if (["error", "warn"].includes(message.type()) && !favicon(message.location().url)) problems.push(message.type() + ": " + message.text());
  });
  page.on("requestfailed", request => problems.push("request failed: " + request.url()));
  page.on("response", response => { if (response.status() >= 400 && !favicon(response.url())) problems.push(response.status() + ": " + response.url()); });
  await page.setViewport({ width: 1366, height: 900 });
  await motion(page, false);
  await page.evaluateOnNewDocument(() => {
    let seed = 20261205;
    crypto.getRandomValues = function (array) {
      for (let i = 0; i < array.length; i++) { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; array[i] = seed; }
      return array;
    };
  });
  try {
    await openSeeded(page, server.origin + "/" + target, language => localStorage.setItem("pit.lang", language), lang, { waitUntil: "load" });
    await settle(page);
    const result = await run(page);
    assert.deepEqual(problems, [], "console");
    return result;
  } catch (error) {
    await evidence.record(page, log, error);
    throw error;
  } finally {
    await context.close();
  }
}

// Waits for the fonts, two frames and what a page says just after it opens,
// as Table 21's dealer does 600 ms in.
async function settle(page) {
  await page.evaluate(() => document.fonts.ready.then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))));
  await new Promise(done => setTimeout(done, 800));
}

function differences(a, b) {
  return Object.keys(Object.assign({}, a, b)).filter(key => a[key] !== b[key]).map(key => key + ": " + JSON.stringify(a[key]) + " / " + JSON.stringify(b[key]));
}

for (const target of PAGES) {
  const name = target ? target.split("/")[1] : "lobby";

  test(name + ": a page switched to each language reads exactly like one opened in it", async () => {
    for (const to of LANGUAGES) {
      const fresh = await scene(target, to, page => page.evaluate(said));
      for (const from of LANGUAGES.filter(lang => lang !== to)) {
        await scene(target, from, async page => {
          await page.click('.lang-btn[data-lang="' + to + '"]');
          await settle(page);
          assert.deepEqual(differences(await page.evaluate(said), fresh), [], from + " switched to " + to);
        });
      }
    }
  });

  test(name + ": no words stay in English in another language", async () => {
    const english = await scene(target, "en", page => page.evaluate(said));
    for (const lang of LANGUAGES.filter(lang => lang !== "en")) {
      await scene(target, lang, async page => {
        const shown = await page.evaluate(said);
        // The phrases the language's own words keep as they are in English,
        // as names of games and bets often are.
        const own = await page.evaluate(language => {
          const words = [];
          const add = value => { if (typeof value === "string") words.push(value.toLowerCase()); else if (Array.isArray(value)) value.forEach(add); };
          Object.values(I18n._dict[language]).forEach(add);
          return words;
        }, lang);
        // A phrase of two or more words, the same in both, is a phrase nobody
        // translated, unless the language's words keep it on purpose. Single
        // words are left out: names and numbers read the same in every language.
        const kept = Object.keys(english).filter(key => shown[key] === english[key] && /[a-z]{2,} [a-z]{2,}/i.test(english[key]))
          .filter(key => !own.some(words => words.includes(english[key].toLowerCase())))
          .map(key => key + ": " + english[key]);
        assert.deepEqual(kept, [], lang);
      });
    }
  });
}
