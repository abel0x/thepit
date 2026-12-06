/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

// Real-browser suite for the pit as a whole: the lobby, the shared wallet and
// the way the tables live together. Puppeteer is a development dependency
// only; the pit never loads it.
// npm run test:browser  (or: PIT_PUPPETEER_PATH=/absolute/path/to/puppeteer node --test this-file)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const Pit = require("../../shared/js/pit.js");
const { pathToFileURL } = require("node:url");
const { startServer } = require("./server.cjs");
const evidence = require("./evidence.cjs");
const { launch, motion } = require("./engine.cjs");
const { openSeeded } = require("./seed.cjs");
const puppeteer = require(process.env.PIT_PUPPETEER_PATH || "puppeteer");
const root = path.resolve(__dirname, "../..");
const artifacts = fs.mkdtempSync(path.join(os.tmpdir(), "thepit-lobby-"));
let browser, server, workerRevision = 0;
evidence.start(test, "pit");

test.before(async () => {
  server = await startServer(root, () => "pit-v" + (700 + workerRevision));
  browser = await launch(puppeteer);
  console.log("Browser: " + await browser.version());
  console.log("Screenshots: " + artifacts);
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
});

function fileURL(page) { return pathToFileURL(path.join(root, page)).href; }

// What the empty profile of a scene holds before its first page opens.
function seed(config) {
  localStorage.setItem("pit.bankroll", JSON.stringify(config.bankroll == null ? 10000 : config.bankroll));
  if (config.lang !== null) localStorage.setItem("pit.lang", config.lang || "en");
  if (config.theme) localStorage.setItem("pit.theme", JSON.stringify(config.theme));
  localStorage.setItem("pit.blackjack.settings", JSON.stringify({ ruleProfile: "atlanticCity", animationSpeed: "fast" }));
  localStorage.setItem("pit.roulette.settings", JSON.stringify({ animationSpeed: "fast" }));
  localStorage.setItem("pit.blackjack.sound", "false");
  localStorage.setItem("pit.roulette.sound", "false");
}

// Opens a page of the pit in a fresh profile. options: web (serve over http
// instead of file://), page, width, height, bankroll, lang (null saves none),
// languages (the browser's, in its order), theme, results (forced roulette
// numbers) and draw (forced blackjack cards, in deal order).
async function scene(options, run) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const log = evidence.watch(page);
  const errors = [], remote = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(server.origin + "/")) remote.push(request.url());
  });
  await page.setViewport({ width: options.width || 1280, height: options.height || 800 });
  await motion(page, false);
  await page.evaluateOnNewDocument(config => {
    if (!["file:", "http:", "https:"].includes(location.protocol)) return;
    if (config.languages) {
      Object.defineProperty(navigator, "languages", { configurable: true, get: () => config.languages.slice() });
      Object.defineProperty(navigator, "language", { configurable: true, get: () => config.languages[0] });
    }
    Object.defineProperty(window, "RouletteEngine", {
      configurable: true,
      set(api) {
        const queue = (config.results || []).slice();
        const draw = api.spin;
        api.spin = function () { return queue.length ? queue.shift() : draw.apply(api, arguments); };
        Object.defineProperty(window, "RouletteEngine", { value: api, writable: true, configurable: true });
      }
    });
    Object.defineProperty(window, "BlackjackEngine", {
      configurable: true,
      set(api) {
        if (config.draw) {
          // The shoe deals from its end, so the forced cards go there in reverse.
          api.shuffle = function (shoe) {
            const selected = config.draw.map(rank => shoe.splice(shoe.findIndex(card => card.rank === rank), 1)[0]);
            return shoe.concat(selected.reverse());
          };
        }
        Object.defineProperty(window, "BlackjackEngine", { value: api, writable: true, configurable: true });
      }
    });
  }, options);
  try {
    await openSeeded(page, options.web ? server.origin + "/" + (options.page || "index.html") : fileURL(options.page || "index.html"), seed, options, { waitUntil: "load" });
    await run(page, context);
    assert.deepEqual(errors, [], "page errors");
    assert.deepEqual(remote, [], "remote requests");
  } catch (error) {
    await evidence.record(page, log, error);
    throw error;
  } finally {
    await context.close();
  }
}

async function follow(page, selector) {
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.click(selector)]);
}
const enterTable = (page, id) => follow(page, '.table-card-link[href="games/' + id + '/index.html"]');
const backToLobby = page => follow(page, ".lobby-link");
const balance = page => page.$eval("#bankroll", node => node.textContent);
const stored = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);

async function rouletteReady(page) {
  await page.waitForFunction(() => document.getElementById("board").style.width !== "");
}
// Waits for the count of spins to grow rather than for the spin to be seen,
// which with reduced motion is over in a moment.
async function spinAndSettle(page) {
  const before = await page.evaluate(() => (JSON.parse(localStorage.getItem("pit.roulette.stats")) || { spins: 0 }).spins);
  await page.click("#btnSpin");
  await page.waitForFunction(spins => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false" &&
    (JSON.parse(localStorage.getItem("pit.roulette.stats")) || { spins: 0 }).spins === spins + 1, { timeout: 20000 }, before);
}
// Places one chip on a bet of the roulette layout.
async function rouletteBet(page, key) {
  const point = await page.evaluate(key => {
    const board = document.getElementById("board");
    const rect = board.getBoundingClientRect();
    const model = BoardLayout.createBoard("horizontal");
    const scale = { sx: rect.width / (model.bounds.x1 - model.bounds.x0), sy: rect.height / (model.bounds.y1 - model.bounds.y0) };
    const anchor = model.anchor(key);
    const view = model.toView(anchor.x, anchor.y, scale);
    return { x: rect.left + view.x, y: rect.top + view.y };
  }, key);
  await page.mouse.click(point.x, point.y);
}
async function toast(page, pattern) {
  await page.waitForFunction(source => new RegExp(source, "i").test(document.getElementById("toast").textContent), {}, pattern.source);
}

test("from file:// the lobby leads to every table and each back to the lobby", async () => {
  await scene({}, async page => {
    assert.equal(await page.title(), "ThePit");
    assert.equal(await balance(page), "10,000");
    await enterTable(page, "blackjack");
    assert.equal(await page.title(), "Table 21 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    assert.equal(await page.title(), "ThePit");
    await enterTable(page, "roulette");
    assert.equal(await page.title(), "Table 37 · ThePit");
    await rouletteReady(page);
    await backToLobby(page);
    await enterTable(page, "baccarat");
    assert.equal(await page.title(), "Table 9 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "threecard");
    assert.equal(await page.title(), "Table 3 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "slot");
    assert.equal(await page.title(), "Slot 5 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "craps");
    assert.equal(await page.title(), "Table 7 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "holdem");
    assert.equal(await page.title(), "Table 2 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "videopoker");
    assert.equal(await page.title(), "Poker 11 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "sicbo");
    assert.equal(await page.title(), "Table 18 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "keno");
    assert.equal(await page.title(), "Keno 80 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "bigsix");
    assert.equal(await page.title(), "Wheel 54 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "reddog");
    assert.equal(await page.title(), "Table 13 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "pegboard");
    assert.equal(await page.title(), "Drop 16 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    await enterTable(page, "fantan");
    assert.equal(await page.title(), "Table 4 · ThePit");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await balance(page), "10,000");
    await backToLobby(page);
    assert.match(page.url(), /\/index\.html$/);
  });
});

test("chips won at one table are on the balance in the lobby and at the other table", async () => {
  await scene({ results: [17] }, async page => {
    await enterTable(page, "roulette");
    await rouletteReady(page);
    await rouletteBet(page, "straight:17");
    await spinAndSettle(page);
    assert.equal(await stored(page, "pit.bankroll"), 10000 - 25 + 25 * 36);
    await backToLobby(page);
    assert.equal(await balance(page), "10,875");
    await enterTable(page, "blackjack");
    await page.waitForFunction(() => document.getElementById("bankroll").textContent === "10,875");
  });
});

test("play money added in the lobby waits for the shared lock and reaches an open table", async () => {
  await scene({}, async (page, context) => {
    const table = await context.newPage();
    await table.goto(fileURL("games/roulette/index.html"), { waitUntil: "load" });
    await rouletteReady(table);
    // The table keeps the wallet busy, as it does while a spin is in play,
    // until the test lets it go.
    await table.evaluate(() => {
      window.held = navigator.locks.request("pit.account", () => new Promise(resolve => { window.releaseWallet = resolve; }));
    });
    await table.waitForFunction(() => typeof window.releaseWallet === "function");
    await page.bringToFront();
    await page.click("#settingsBtn");
    await page.click('[data-deposit="5000"]');
    await toast(page, /still in play at another table or tab/);
    assert.equal(await stored(page, "pit.bankroll"), 10000);
    await table.evaluate(() => { window.releaseWallet(); return window.held; });
    await page.click('[data-deposit="5000"]');
    await toast(page, /Added \$5,000/);
    assert.equal(await stored(page, "pit.bankroll"), 15000);
    assert.equal(await balance(page), "15,000");
    await table.waitForFunction(() => document.getElementById("bankroll").textContent === "15,000");
    // Fractions and blanks are refused rather than rounded.
    await page.type("#depositAmount", "1.5");
    await page.click("#btnDeposit");
    await toast(page, /whole-number/);
    assert.equal(await stored(page, "pit.bankroll"), 15000);
    await table.close();
  });
});

test("a hand left open at Table 21 holds back every other table until it is played out", async () => {
  // You 10 and 9; the dealer 7, 8 and then a 10 to bust.
  await scene({ draw: ["10", "7", "9", "8", "10"], results: [5] }, async page => {
    await enterTable(page, "blackjack");
    await page.click('.chip[data-value="100"]');
    await page.click("#btnDeal");
    await page.waitForFunction(() => document.body.dataset.phase === "player");
    await backToLobby(page);

    assert.ok(await stored(page, "pit.blackjack.round"), "the hand was saved before leaving");
    assert.equal(await page.$eval('.table-card[data-game="blackjack"]', node => node.classList.contains("round-open")), true);
    assert.equal(await page.$eval('.table-card[data-game="roulette"]', node => node.classList.contains("round-open")), false);
    assert.equal(await page.$eval('.table-card[data-game="blackjack"] .table-card-status', node => getComputedStyle(node).display !== "none"), true);
    assert.equal(await balance(page), "10,000", "the stake is still on Table 21, not lost");

    await enterTable(page, "roulette");
    await rouletteReady(page);
    // The table left mid-hand let go of the wallet's lock as it closed; on a
    // slow machine that can take a moment, and until then the wallet is busy.
    await page.waitForFunction(async () => (await navigator.locks.query()).held.length === 0);
    await rouletteBet(page, "straight:5");
    await page.click("#btnSpin");
    await toast(page, /Finish the round still open at Table 21 first/);
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && document.body.dataset.busy === "false");
    assert.equal(await stored(page, "pit.bankroll"), 10000);
    assert.equal(await stored(page, "pit.roulette.round"), null);

    await backToLobby(page);
    await enterTable(page, "blackjack");
    await page.waitForFunction(() => document.body.dataset.phase === "player");
    assert.equal(await page.$$eval("#playerHands .card", nodes => nodes.length), 2, "the same hand is back on the felt");
    await page.click("#btnStand");
    await page.waitForFunction(() => document.body.dataset.phase === "betting" && localStorage.getItem("pit.blackjack.round") === null, { timeout: 15000 });
    assert.equal(await stored(page, "pit.bankroll"), 10100, "the dealer busts and the $100 hand is paid");

    await backToLobby(page);
    assert.equal(await page.$eval('.table-card[data-game="blackjack"]', node => node.classList.contains("round-open")), false);
    await enterTable(page, "roulette");
    await rouletteReady(page);
    await rouletteBet(page, "straight:5");
    await spinAndSettle(page);
    assert.equal(await stored(page, "pit.bankroll"), 10100 - 25 + 25 * 36);
  });
});

test("the cloth and the language chosen anywhere dress the whole pit", async () => {
  await scene({}, async page => {
    await page.click("#settingsBtn");
    await page.click('.theme-option[data-set-theme="midnight"]');
    await page.click('[data-set-lang="tr"]');
    assert.equal(await page.$eval("body", node => node.dataset.theme), "midnight");
    assert.equal(await page.$eval(".floor-intro h2", node => node.textContent), "Masanızı seçin");
    assert.equal(await page.$eval('meta[name="theme-color"]', node => node.content), "#102c49");
    await page.keyboard.press("Escape");

    await enterTable(page, "blackjack");
    assert.equal(await page.$eval("body", node => node.dataset.theme), "midnight");
    assert.equal(await page.$eval("html", node => node.lang), "tr");
    assert.equal(await page.$eval(".lobby-link", node => node.getAttribute("aria-label")), "Lobiye dön");
    await backToLobby(page);

    await enterTable(page, "roulette");
    await rouletteReady(page);
    assert.equal(await page.$eval("body", node => node.dataset.theme), "midnight");
    assert.equal(await page.$eval("html", node => node.lang), "tr");
    await page.click("#settingsBtn");
    await page.click('.theme-option[data-set-theme="bordeaux"]');
    await page.keyboard.press("Escape");
    await backToLobby(page);
    assert.equal(await page.$eval("body", node => node.dataset.theme), "bordeaux");
    assert.equal(await page.$eval('.theme-option[data-set-theme="bordeaux"]', node => node.getAttribute("aria-checked")), "true");
  });
});

// Search engines find each page in each language at an address of its own,
// and a player who copies the address gets the page in the language shown.
const published = page => "https://abel0x.github.io/thepit/" + page;
const address = page => page.evaluate(() => location.pathname + location.search);
const canonical = page => page.$$eval('link[rel="canonical"]', links => links.map(link => link.href));

test("each language has an address of its own, and the address follows the language shown", async () => {
  await scene({ web: true, page: "games/keno/?lang=tr" }, async page => {
    assert.equal(await page.$eval("html", node => node.lang), "tr");
    assert.equal(await page.evaluate(() => localStorage.getItem("pit.lang")), "tr", "the address is a choice, as a click on its button is");
    assert.deepEqual(await canonical(page), [published("games/keno/?lang=tr")]);
    await page.click('.lang-btn[data-lang="en"]');
    assert.equal(await address(page), "/games/keno/");
    assert.deepEqual(await canonical(page), [published("games/keno/")]);
    await page.click('.lang-btn[data-lang="tr"]');
    assert.equal(await address(page), "/games/keno/?lang=tr");
    // A reload keeps the language, and the lobby opens in it too.
    await page.reload({ waitUntil: "load" });
    assert.equal(await page.$eval("html", node => node.lang), "tr");
    await backToLobby(page);
    assert.equal(await address(page), "/index.html?lang=tr");
    assert.deepEqual(await canonical(page), [published("?lang=tr")]);
  });
});

test("a first visit opens in the first of the browser's languages the pit speaks", async () => {
  for (const [languages, lang] of [[["tr-TR", "tr", "en-US"], "tr"], [["de-DE", "de", "tr"], "tr"], [["de-DE", "fr-FR"], "en"]]) {
    await scene({ web: true, lang: null, languages }, async page => {
      assert.equal(await page.$eval("html", node => node.lang), lang, languages.join());
      assert.equal(await page.evaluate(() => localStorage.getItem("pit.lang")), null, "nothing is chosen until the player chooses");
      assert.equal(await address(page), lang === "en" ? "/index.html" : "/index.html?lang=" + lang);
    });
  }
});

test("your play sums every table's statistics, and the total", async () => {
  await scene({}, async page => {
    await page.evaluate(() => {
      localStorage.setItem("pit.slot.stats", JSON.stringify({ spins: 40, wagered: 4000, returned: 3500 }));
      localStorage.setItem("pit.craps.stats", JSON.stringify({ rolls: 12, wagered: 600, returned: 900 }));
    });
    await page.click("#statsBtn");
    await page.waitForFunction(() => !document.getElementById("statsModal").hidden);
    const row = selector => page.$eval(selector, tr => [...tr.children].map(cell => cell.textContent));
    assert.deepEqual(await row('#playRows tr[data-game="slot"]'), ["Slot 5", "40", "$4,000", "$3,500", "-$500", "87.5%"]);
    assert.deepEqual(await row('#playRows tr[data-game="craps"]'), ["Table 7", "12", "$600", "$900", "+$300", "150.0%"]);
    assert.deepEqual(await row('#playRows tr[data-game="keno"]'), ["Keno 80", "0", "$0", "$0", "$0", "-"]);
    assert.deepEqual(await row("#playTotal tr"), ["All tables", "52", "$4,600", "$4,400", "-$200", "95.7%"]);
    assert.equal(await page.$$eval("#playRows tr", rows => rows.length), Object.keys(Pit.TABLES).length, "a line for every table");
    await page.keyboard.press("Escape");
    assert.equal(await page.$eval("#statsModal", node => node.hidden), true);
  });
});

test("a backup downloads the whole pit, and a backup restores it after a confirmation", async () => {
  await scene({ bankroll: 4321 }, async page => {
    await page.evaluate(() => localStorage.setItem("pit.keno.stats", JSON.stringify({ games: 3, wagered: 15, returned: 0 })));
    await page.click("#settingsBtn");
    // The backup the page would download, read back the way it is written.
    const save = await page.evaluate(() => Pit.exportSave(localStorage, Date.UTC(2026, 10, 2, 9, 30)));
    assert.equal(save.format, "thepit-save");
    assert.equal(save.data["pit.bankroll"], 4321);
    assert.deepEqual(save.data["pit.keno.stats"], { games: 3, wagered: 15, returned: 0 });
    assert.ok(!Object.keys(save.data).some(key => /^spec\.|^pit\.session\./.test(key)), "only the pit's own keys");

    const file = path.join(artifacts, "thepit-save.json");
    save.data["pit.bankroll"] = 777;
    fs.writeFileSync(file, JSON.stringify(save));
    await page.evaluate(() => localStorage.setItem("pit.slot.stats", JSON.stringify({ spins: 9 })));
    const input = await page.$("#restoreFile");
    await input.uploadFile(file);
    await page.waitForFunction(() => !document.getElementById("restoreConfirm").hidden);
    assert.match(await page.$eval("#restoreQuestion", node => node.textContent), /backup from .*2026.*\? Its balance is \$777\.$/);
    await page.click("#btnRestoreCancel");
    assert.equal(await stored(page, "pit.bankroll"), 4321, "nothing changes until the player confirms");
    await input.uploadFile(file);
    await page.waitForFunction(() => !document.getElementById("restoreConfirm").hidden);
    await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.click("#btnRestore")]);
    assert.equal(await stored(page, "pit.bankroll"), 777);
    assert.equal(await balance(page), "777");
    assert.equal(await stored(page, "pit.slot.stats"), null, "what the backup does not hold is gone");
    assert.deepEqual(await stored(page, "pit.keno.stats"), { games: 3, wagered: 15, returned: 0 });

    fs.writeFileSync(file, JSON.stringify({ format: "something-else", data: { "pit.bankroll": 1 } }));
    await page.click("#settingsBtn");
    await (await page.$("#restoreFile")).uploadFile(file);
    await toast(page, /not a ThePit backup/);
    assert.equal(await stored(page, "pit.bankroll"), 777);
  });
});

test("the lobby's settings keep focus inside and give it back on Escape", async () => {
  await scene({}, async page => {
    await page.focus("#settingsBtn");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.matches("#settingsModal .modal-head [data-close]")), true);
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => !!document.activeElement.closest("#settingsModal")), true, "focus stays in the dialog");
    }
    await page.keyboard.press("Escape");
    assert.equal(await page.$eval("#settingsModal", node => node.hidden), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), "settingsBtn");
    // Arrow keys move through the cloths like a radio group.
    await page.click("#settingsBtn");
    await page.focus('.theme-option[data-set-theme="emerald"]');
    await page.keyboard.press("ArrowRight");
    assert.equal(await stored(page, "pit.theme"), "midnight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.setTheme), "midnight");
  });
});

for (const size of [[320, 568], [360, 640], [390, 844], [768, 1024], [844, 390], [1280, 720], [1920, 1080]]) {
  test("the lobby fits " + size[0] + "×" + size[1] + " without sideways scrolling", async () => {
    await scene({ width: size[0], height: size[1] }, async page => {
      const box = await page.evaluate(() => {
        const cards = [...document.querySelectorAll(".table-card")].map(node => node.getBoundingClientRect());
        const actions = document.querySelector(".topbar-actions").getBoundingClientRect();
        const brand = document.querySelector(".brand").getBoundingClientRect();
        return {
          scrollW: document.documentElement.scrollWidth, w: innerWidth,
          cards: cards.every(r => r.left >= 0 && r.right <= innerWidth + 1 && r.width > 200),
          topbar: brand.right <= actions.left + 1
        };
      });
      assert.ok(box.scrollW <= box.w, JSON.stringify(box));
      assert.ok(box.cards, "every table card is fully on screen");
      assert.ok(box.topbar, "the brand never runs under the balance");
      await page.screenshot({ path: path.join(artifacts, "lobby-" + size.join("x") + ".png"), fullPage: true });
    });
  });
}

test("installed, the whole pit opens offline: the lobby, both tables and a table in Turkish", async () => {
  workerRevision++;
  await scene({ web: true }, async page => {
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== null, { timeout: 15000 }).catch(async () => {
      await page.reload();
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 15000 });
    });
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: "load" });
    assert.equal(await balance(page), "10,000");
    await enterTable(page, "blackjack");
    await page.waitForFunction(() => document.body.dataset.phase === "betting");
    assert.equal(await page.evaluate(() => document.fonts.check('16px "ThePit Sans"')), true, "the shared font came from the cache");
    await backToLobby(page);
    await enterTable(page, "roulette");
    await rouletteReady(page);
    // A table opened at the address of a language is the cached table. The
    // worker itself is not taken offline with the page, so the server notes
    // whether anything of Keno 80 was asked of it.
    const served = server.requests.length;
    await page.goto(server.origin + "/games/keno/?lang=tr", { waitUntil: "load" });
    assert.equal(await page.$eval("html", node => node.lang), "tr");
    assert.ok(await page.$(".lobby-link"), "Keno 80 opened in Turkish");
    assert.deepEqual(server.requests.slice(served).filter(url => url.startsWith("/games/keno/")), [], "nothing of Keno 80 came from the server");
    await page.setOfflineMode(false);
  });
});

// The suites' own safety net: a failure seen once in many runs is explained by
// what evidence.cjs wrote at that moment, so it must keep working.
test("a failed scene leaves its evidence behind and names the folder in the error", async () => {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const log = evidence.watch(page);
  const saved = process.env.PIT_FAILURES_DIR;
  process.env.PIT_FAILURES_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "thepit-evidence-"));
  try {
    await page.goto(fileURL("index.html"), { waitUntil: "load" });
    await page.evaluate(() => { localStorage.setItem("spec.marker", "kept"); console.warn("a line worth keeping"); });
    const error = new Error("a deliberate failure");
    const dir = await evidence.record(page, log, error);
    assert.ok(dir.startsWith(process.env.PIT_FAILURES_DIR + path.sep), dir);
    assert.match(path.basename(dir), /-pit-a-failed-scene-leaves-its-evidence-behind/);
    assert.match(error.message, new RegExp("\\n  evidence: " + dir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"));
    assert.deepEqual(fs.readdirSync(dir).sort(), ["page.html", "report.json", "screenshot.png"]);
    assert.equal(fs.readFileSync(path.join(dir, "screenshot.png")).readUInt32BE(0), 0x89504e47, "PNG");
    assert.match(fs.readFileSync(path.join(dir, "page.html"), "utf8"), /<title>ThePit<\/title>/);
    const report = JSON.parse(fs.readFileSync(path.join(dir, "report.json"), "utf8"));
    assert.equal(report.suite, "pit");
    assert.equal(report.test, "a failed scene leaves its evidence behind and names the folder in the error");
    assert.match(report.error, /a deliberate failure/);
    assert.equal(report.state.localStorage["spec.marker"], "kept");
    assert.equal(report.state.url, fileURL("index.html"));
    assert.ok(report.log.some(line => /console\.warn: a line worth keeping$/.test(line)), report.log.join("\n"));
  } finally {
    fs.rmSync(process.env.PIT_FAILURES_DIR, { recursive: true, force: true });
    if (saved === undefined) delete process.env.PIT_FAILURES_DIR; else process.env.PIT_FAILURES_DIR = saved;
    await context.close();
  }
});

// Everything a top bar paints, word by word and drawing by drawing, that runs
// under something from another of its parts, or past the right edge.
function topbarOverlaps() {
  const bar = document.querySelector(".topbar");
  const parts = ".brand, .balance-pill, .topbar-actions > *";
  const boxes = [];
  const walker = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT);
  let text;
  while ((text = walker.nextNode())) {
    const node = text.parentElement;
    if (!text.textContent.trim() || node.closest("[hidden], .sr-only") || getComputedStyle(node).visibility === "hidden") continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const box of range.getClientRects()) if (box.width > 1 && box.height > 1) boxes.push({ what: text.textContent.trim(), box, part: node.closest(parts) });
  }
  bar.querySelectorAll("svg").forEach(svg => {
    const box = svg.getBoundingClientRect();
    if (box.width > 1) boxes.push({ what: "<svg>", box, part: svg.closest(parts) });
  });
  const found = [];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => {
    if (a.part && b.part && (a.part.contains(b.part) || b.part.contains(a.part))) return;
    const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
    const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
    if (x > 1 && y > 1) found.push(a.what + " under " + b.what);
  }));
  if (boxes.some(entry => entry.box.right > innerWidth + 1)) found.push("past the right edge");
  return found;
}

// On a phone the name of the table, the balance and three buttons share one
// bar. The narrowest phones drop the word of the name, and a balance too long
// for the bar runs onto another line inside its pill.
test("no word in a top bar runs under another, even at the largest balance", async () => {
  const pages = ["index.html"].concat(Object.keys(Pit.TABLES).map(id => "games/" + id + "/index.html"));
  for (const target of pages) for (const lang of ["en", "tr"]) for (const [width, height] of [[320, 568], [600, 900]]) {
    await scene({ page: target, lang, width, height, bankroll: Pit.MAX_BANKROLL }, async page => {
      assert.deepEqual(await page.evaluate(topbarOverlaps), [], target + " in " + lang + " at " + width + "x" + height);
    });
  }
});
