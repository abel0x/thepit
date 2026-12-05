/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");

var GAMES = path.join(__dirname, "..", "..", "games");

// On a narrow screen the undo, clear, double and rebet buttons show only
// their icon. The word stays in the button for screen readers: hidden with
// display: none it would leave the button without a name.
test("a tool button keeps its word for screen readers when only the icon shows", function () {
  var checked = 0;
  fs.readdirSync(GAMES).forEach(function (id) {
    var file = path.join(GAMES, id, "css", "styles.css");
    if (!fs.existsSync(file)) return;
    var css = fs.readFileSync(file, "utf8");
    var rules = css.match(/\.btn-tool span\s*\{[^}]*\}/g) || [];
    rules.forEach(function (rule) {
      assert.doesNotMatch(rule, /display:\s*none|visibility:\s*hidden/, id + ": " + rule);
      if (/position:\s*absolute/.test(rule)) {
        assert.match(rule, /clip-path: inset\(50%\)/, id + " hides the word only from sight");
        checked++;
      }
    });
  });
  assert.equal(checked, 18, "nine tables, two narrow layouts each");
});
