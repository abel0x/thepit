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

// The engines that draw through shared/js/random.js. Table 21 and Table 37
// keep the draws they brought with them.
var ENGINES = ["baccarat", "bigsix", "craps", "fantan", "holdem", "keno", "pegboard",
  "reddog", "sicbo", "slot", "threecard", "videopoker"];

test("a draw rejects the values that would favour the low numbers", function () {
  var values = [4294967295, 4294967294, 7];
  var calls = 0;
  var randomInt = PitRandom.from({ getRandomValues: function (buffer) { buffer[0] = values[calls++]; } });
  // 2^32 leaves a remainder of 4 when shared by 6: the top four values are thrown back.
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

test("the engines draw through the pit's one random source, not copies of it", function () {
  ENGINES.forEach(function (id) {
    var source = fs.readFileSync(path.join(ROOT, "games", id, "js", "engine.js"), "utf8");
    assert.match(source, /require\("\.\.\/\.\.\/\.\.\/shared\/js\/random\.js"\)/, id);
    assert.match(source, /root\.PitRandom/, id);
    assert.doesNotMatch(source, /getRandomValues\(/, id);
    var page = fs.readFileSync(path.join(ROOT, "games", id, "index.html"), "utf8");
    assert.ok(page.indexOf("shared/js/random.js") >= 0 && page.indexOf("shared/js/random.js") < page.indexOf("js/engine.js"), id + " loads it before its engine");
  });
});
