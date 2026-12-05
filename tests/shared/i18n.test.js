/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var vm = require("node:vm");
var loadI18n = require("../helpers/i18n.js").loadI18n;

var root = path.resolve(__dirname, "../..");
var engine = fs.readFileSync(path.join(root, "shared/js/i18n.js"), "utf8");
var PAGES = { lobby: "lobby/js/strings.js", blackjack: "games/blackjack/js/strings.js", roulette: "games/roulette/js/strings.js" };

// The engine alone, before any page has added its words.
function bare(saved) {
  var storage = { "pit.lang": saved };
  var sandbox = {
    localStorage: { getItem: function (key) { return storage[key] == null ? null : storage[key]; }, setItem: function (key, value) { storage[key] = value; } },
    document: { querySelectorAll: function () { return []; }, documentElement: { setAttribute: function () {} } }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(engine, sandbox);
  return sandbox.I18n;
}

function placeholders(text) {
  return [].concat(text).join(" ").match(/\{\w+\}/g) || [];
}

test("the shared words exist in English and Turkish with the same placeholders", function () {
  var I18n = bare();
  var dict = I18n._dict;
  assert.deepEqual(Array.from(I18n.available), ["en", "tr"]);
  assert.deepEqual(Object.keys(dict.tr), Object.keys(dict.en));
  assert.deepEqual(Array.from(I18n.sharedKeys), Object.keys(dict.en));
  assert.ok(I18n.sharedKeys.length >= 40);
  I18n.sharedKeys.forEach(function (key) {
    assert.equal(typeof dict.tr[key], "string", key);
    assert.ok(dict.tr[key].trim().length > 0, key);
    assert.deepEqual(placeholders(dict.tr[key]).sort(), placeholders(dict.en[key]).sort(), key);
  });
});

test("every page adds its own words without touching a shared one", function () {
  Object.keys(PAGES).forEach(function (page) {
    var I18n = loadI18n(PAGES[page]).I18n;
    var shared = bare()._dict;
    I18n.sharedKeys.forEach(function (key) {
      assert.equal(I18n._dict.en[key], shared.en[key], page + " changed " + key);
      assert.equal(I18n._dict.tr[key], shared.tr[key], page + " changed " + key);
    });
    assert.deepEqual(Object.keys(I18n._dict.tr).sort(), Object.keys(I18n._dict.en).sort(), page);
    // A page's own file never even mentions a shared word as a key.
    var own = fs.readFileSync(path.join(root, PAGES[page]), "utf8");
    I18n.sharedKeys.forEach(function (key) {
      assert.doesNotMatch(own, new RegExp("^\\s+" + key + ":", "m"), page + " redefines " + key);
    });
  });
});

test("define refuses to redefine a word, and adds nothing when it refuses", function () {
  var I18n = bare();
  assert.throws(function () { I18n.define({ en: { balance: "Cash" }, tr: { balance: "Nakit" } }); }, /cannot redefine "balance"/);
  assert.throws(function () { I18n.define({ en: { fresh: "New", close: "Shut" }, tr: { fresh: "Yeni", close: "Kapa" } }); }, /cannot redefine "close"/);
  assert.equal(I18n.t("fresh"), "fresh", "a refused definition leaves no half-added words");
  assert.equal(I18n.t("close"), "Close");
  I18n.define({ en: { fresh: "New" }, tr: { fresh: "Yeni" } });
  assert.equal(I18n.t("fresh"), "New");
  assert.throws(function () { I18n.define({ en: { fresh: "Again" }, tr: { fresh: "Yine" } }); }, /cannot redefine "fresh"/);
  assert.throws(function () { I18n.define({ en: { other: "Other" } }); }, /needs every language: tr/);
});

test("lookups never reach inherited names and fall back to the key", function () {
  var I18n = bare();
  ["constructor", "toString", "__proto__", "hasOwnProperty"].forEach(function (key) {
    assert.equal(I18n.t(key), key);
  });
  assert.equal(I18n.t("noSuchWord"), "noSuchWord");
  assert.equal(I18n.t("deposited", { amount: "$5" }), "Added $5 to your balance");
  assert.equal(I18n.t("roundElsewhere", {}), "Finish the round still open at {table} first.", "a missing value keeps its placeholder");
  I18n.define({ en: { lines: ["first {n}", "second {n}"] }, tr: { lines: ["birinci {n}", "ikinci {n}"] } });
  assert.equal(I18n.t("lines", { n: 1 }), "first 1");
  assert.match(I18n.pick("lines", { n: 2 }), /^(?:first|second) 2$/);
  assert.equal(I18n.pick("balance"), "Balance");
});

test("the saved language is shared by every page and only known languages are kept", function () {
  assert.equal(bare(null).get(), "en");
  assert.equal(bare("tr").get(), "tr");
  ["de", "__proto__", "constructor", ""].forEach(function (saved) {
    assert.equal(bare(saved).get(), "en", JSON.stringify(saved));
  });
  var loaded = loadI18n(PAGES.lobby, null);
  loaded.I18n.setLanguage("tr");
  assert.equal(loaded.storage["pit.lang"], "tr");
  assert.equal(loaded.I18n.locale(), "tr-TR");
  assert.equal(loaded.I18n.t("balance"), "Bakiye");
  loaded.I18n.setLanguage("toString");
  assert.equal(loaded.I18n.get(), "en");
});

test("apply fills text and every translated attribute", function () {
  var nodes = {
    "[data-i18n]": { attr: "data-i18n", key: "settings" },
    "[data-i18n-title]": { attr: "data-i18n-title", key: "close" },
    "[data-i18n-aria-label]": { attr: "data-i18n-aria-label", key: "languageSelector" },
    "[data-i18n-aria-roledescription]": { attr: "data-i18n-aria-roledescription", key: "controlsLabel" },
    "[data-i18n-placeholder]": { attr: "data-i18n-placeholder", key: "amount" },
    "[data-i18n-content]": { attr: "data-i18n-content", key: "appDescription" }
  };
  Object.keys(nodes).forEach(function (selector) {
    var node = nodes[selector];
    node.attributes = {};
    node.getAttribute = function (name) { return name === node.attr ? node.key : null; };
    node.setAttribute = function (name, value) { node.attributes[name] = value; };
  });
  var lang = null;
  var sandbox = {
    localStorage: { getItem: function () { return "tr"; }, setItem: function () {} },
    document: {
      querySelectorAll: function (selector) { return nodes[selector] ? [nodes[selector]] : []; },
      documentElement: { setAttribute: function (name, value) { lang = value; } },
      title: ""
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(engine + "\n" + fs.readFileSync(path.join(root, PAGES.lobby), "utf8"), sandbox);
  sandbox.I18n.apply(sandbox.document);
  assert.equal(nodes["[data-i18n]"].textContent, "Ayarlar");
  assert.equal(nodes["[data-i18n-title]"].attributes.title, "Kapat");
  assert.equal(nodes["[data-i18n-aria-label]"].attributes["aria-label"], "Dil seçimi");
  assert.equal(nodes["[data-i18n-aria-roledescription]"].attributes["aria-roledescription"], "Oyun kontrolleri");
  assert.equal(nodes["[data-i18n-placeholder]"].attributes.placeholder, "Tutar");
  assert.match(nodes["[data-i18n-content]"].attributes.content, /çevrimdışı/);
  assert.equal(lang, "tr");
  assert.equal(sandbox.document.title, "ThePit");
});

test("a share is written the way each language writes it: the sign goes first in Turkish", function () {
  var en = bare("en"), tr = bare("tr");
  assert.equal(en.percent(0.9711, 2), "97.11%");
  assert.equal(tr.percent(0.9711, 2), "%97,11");
  assert.equal(en.percent(0.444, 1), "44.4%");
  assert.equal(tr.percent(0.444, 1), "%44,4");
  assert.equal(en.percent(0.5), "50%");
  assert.equal(tr.percent(0.5), "%50");
  assert.equal(tr.percent(0), "%0");
  assert.equal(tr.percent(2 / 3), "%67", "no decimals unless asked");
  assert.equal(tr.percent(0.9954, 2), "%99,54");
});

// Every share a page prints goes through I18n.percent, so none can put the
// sign after the number in Turkish. A "%" joined to a number in a script is
// only a CSS length (a fill, a position, a width).
test("no page writes a share by appending a percent sign", function () {
  var scripts = [];
  fs.readdirSync(path.join(root, "games")).forEach(function (game) {
    var file = path.join(root, "games", game, "js", "game.js");
    if (fs.existsSync(file)) scripts.push(file);
  });
  scripts.push(path.join(root, "lobby/js/lobby.js"));
  scripts.forEach(function (file) {
    fs.readFileSync(file, "utf8").split("\n").forEach(function (line, index) {
      if (!/\+ ?["']%|["']%["']/.test(line)) return;
      assert.match(line, /style\.(left|top|width|height)\s*=|setProperty\("--fill"|gradient\(/, path.relative(root, file) + ":" + (index + 1) + " " + line.trim());
    });
  });
});

// A stand-in for the few DOM members shownText reads.
function text(value) { return { nodeType: 3, nodeValue: value }; }
function el(className, children) {
  return {
    nodeType: 1,
    childNodes: children,
    matches: function (selector) {
      return selector.split(",").some(function (s) { return className.split(" ").indexOf(s.trim().slice(1)) !== -1; });
    }
  };
}

test("a control's name begins with the words it shows, then what they leave out", function () {
  var I18n = bare("en");
  // <button><span>4</span><span>9 TO 5</span><span class="spot-stack">$25</span></button>
  var place = el("spot", [el("box-number", [text("4")]), el("spot-pay", [text("9 TO 5")]), el("spot-stack", [text("$25")])]);
  assert.equal(I18n.shownText(place), "4 9 TO 5", "pieces apart, the stacked chips left out");
  assert.equal(I18n.labelFor(place, ["Place 4", "9 to 5", "Bet: $25"]), "4 9 TO 5. Place 4. Bet: $25");
  var player = el("spot", [text("\n  "), el("spot-name", [text("Player")]), text("\n  "), el("spot-pay", [text("1 TO 1")]), el("bet-stack", [])]);
  assert.equal(I18n.labelFor(player, ["Player", "Bet: $0"]), "Player 1 TO 1. Bet: $0", "a name already shown is not repeated");
  assert.equal(I18n.labelFor(player, [null, "", "Bet: $0"]), "Player 1 TO 1. Bet: $0", "empty parts are skipped");
  assert.equal(I18n.labelFor(el("spot", [el("die", [])]), ["Triple 1", "Bet: $0"]), "Triple 1. Bet: $0", "a control that shows no words starts with its name");
});

test("in Turkish a shown word in capitals still counts as said", function () {
  var I18n = bare("tr");
  var nim = el("spot", [el("spot-name", [text("1")]), el("spot-sub", [text("NIM 2")])]);
  assert.equal(I18n.labelFor(nim, ["1 Nim 2", "Bahis: $0"]), "1 NIM 2. Bahis: $0");
  var small = el("spot", [el("spot-name", [text("Küçük")]), el("spot-pay", [text("1'E 1")])]);
  assert.equal(I18n.labelFor(small, ["KÜÇÜK", "Bahis: $0"]), "Küçük 1'E 1. Bahis: $0");
});

// A third language must not fall back to another language's numbers, nor be
// missing from a page's language buttons.
var ALL_PAGES = ["index.html"].concat(fs.readdirSync(path.join(root, "games")).map(function (id) { return "games/" + id + "/index.html"; }));

test("every language writes its numbers in a locale of its own", function () {
  var I18n = bare(null);
  var seen = {};
  I18n.available.forEach(function (lang) {
    I18n.setLanguage(lang);
    var locale = I18n.locale();
    assert.equal(Intl.NumberFormat.supportedLocalesOf([locale]).length, 1, lang + ": " + locale);
    assert.equal(locale.split("-")[0], lang, lang + " is written in " + locale);
    assert.ok(!seen[locale], locale + " is used twice");
    seen[locale] = true;
  });
});

test("only the language engine chooses a locale", function () {
  var dirs = ["shared/js", "lobby/js"].concat(fs.readdirSync(path.join(root, "games")).map(function (id) { return "games/" + id + "/js"; }));
  dirs.forEach(function (dir) {
    fs.readdirSync(path.join(root, dir)).filter(function (file) { return /\.js$/.test(file); }).forEach(function (file) {
      var where = dir + "/" + file;
      if (where === "shared/js/i18n.js") return;
      var source = fs.readFileSync(path.join(root, where), "utf8");
      assert.doesNotMatch(source, /["'][a-z]{2}-[A-Z]{2}["']/, where + " names a locale");
      assert.doesNotMatch(source, /I18n\.get\(\)\s*===?\s*["']/, where + " branches on one language");
    });
  });
});

test("every page offers a button for every language, marked with its language", function () {
  var languages = Array.from(bare(null).available);
  assert.equal(ALL_PAGES.length, 15);
  ALL_PAGES.forEach(function (page) {
    var html = fs.readFileSync(path.join(root, page), "utf8");
    ["data-lang", "data-set-lang"].forEach(function (attr) {
      var offered = (html.match(new RegExp("<button[^>]*\\b" + attr + '="[^"]*"[^>]*>', "g")) || []).map(function (tag) {
        var lang = tag.match(new RegExp(attr + '="([^"]*)"'))[1];
        assert.match(tag, new RegExp('\\blang="' + lang + '"'), page + ": " + tag);
        return lang;
      });
      assert.deepEqual(offered.slice().sort(), languages.slice().sort(), page + " " + attr);
    });
  });
});
