/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var PitRandom = require("../../shared/js/random.js");

var ROOT = path.join(__dirname, "..", "..");

// Every table engine draws through shared/js/random.js.
var ENGINES = ["baccarat", "bigsix", "blackjack", "craps", "fantan", "holdem", "keno", "pegboard",
  "reddog", "roulette", "sicbo", "slot", "threecard", "videopoker"];

test("a draw rejects the values that would favour the low numbers", function () {
  var values = [4294967295, 4294967294, 7];
  var calls = 0;
  var randomInt = PitRandom.from({ getRandomValues: function (buffer) { buffer[0] = values[calls++]; } });
  // 2^32 divided by 6 leaves 4, so the top four values are thrown back.
  assert.equal(randomInt(6), 1);
  assert.equal(calls, 3);
});

test("a draw takes a source of its own, and refuses a bad range or source", function () {
  var randomInt = PitRandom.from(null);
  assert.equal(randomInt(10, function () { return 0.55; }), 5);
  assert.throws(function () { randomInt(0); }, RangeError);
  assert.throws(function () { randomInt(2.5); }, RangeError);
  assert.throws(function () { randomInt(PitRandom.UINT32_RANGE + 1); }, RangeError);
  assert.throws(function () { randomInt(5, function () { return 1; }); }, /random source/);
  assert.throws(function () { randomInt(5); }, /No secure random source/);
});

test("a shuffle moves every item through the draws it is given", function () {
  var randomInt = PitRandom.from(null);
  var items = [1, 2, 3, 4, 5];
  assert.equal(PitRandom.shuffle(items, randomInt, function () { return 0; }), items, "in place");
  assert.deepEqual(items, [2, 3, 4, 5, 1]);
  assert.deepEqual(PitRandom.shuffle([1, 2, 3, 4, 5], randomInt, function () { return 0.999; }), [1, 2, 3, 4, 5]);
  var seen = {};
  var draws = [[0, 0], [0, 0.5], [0.5, 0], [0.5, 0.5], [0.9, 0], [0.9, 0.5]];
  draws.forEach(function (list) {
    var k = 0;
    seen[PitRandom.shuffle(["a", "b", "c"], randomInt, function () { return list[k++]; }).join("")] = true;
  });
  assert.equal(Object.keys(seen).length, 6, "all six orders of three items can come out");
});

test("the engines draw through the pit's one random source, not copies of it", function () {
  ENGINES.forEach(function (id) {
    var source = fs.readFileSync(path.join(ROOT, "games", id, "js", "engine.js"), "utf8");
    assert.match(source, /require\("\.\.\/\.\.\/\.\.\/shared\/js\/random\.js"\)/, id);
    assert.match(source, /root\.PitRandom/, id);
    assert.doesNotMatch(source, /getRandomValues\(/, id);
    assert.doesNotMatch(source, /Math\.random/, id + " never falls back to Math.random");
    assert.doesNotMatch(source, /cards\[i\] = cards\[j\]/, id + " shuffles with the shared shuffle");
    var page = fs.readFileSync(path.join(ROOT, "games", id, "index.html"), "utf8");
    assert.ok(page.indexOf("shared/js/random.js") >= 0 && page.indexOf("shared/js/random.js") < page.indexOf("js/engine.js"), id + " loads it before its engine");
  });
});
