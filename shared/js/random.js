/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
/* =========================================================
   ThePit: the random numbers the tables draw
   Every table engine takes its draws and its shuffle from here, except
   those of Table 21 and Table 37, which began as projects of their own
   and keep the draws they came with. Loaded before the engine on each
   page; the engines require it in Node.
   Exposed as window.PitRandom and CommonJS.
   ========================================================= */
(function (root, factory) {
  "use strict";

  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PitRandom = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var UINT32_RANGE = 0x100000000;

  // randomInt(n, source) for one table: an unbiased integer in [0, n) from
  // crypto.getRandomValues, with rejection sampling so that no value is
  // favoured by the 2^32 range. A source, a function giving numbers in
  // [0, 1), takes the place of crypto; the tests use it to replay draws.
  function from(cryptoSource) {
    return function randomInt(n, source) {
      if (!(n >= 1) || n > UINT32_RANGE || Math.floor(n) !== n) throw new RangeError("Bad range: " + n);
      if (typeof source === "function") {
        var sample = source();
        if (!(sample >= 0 && sample < 1)) throw new RangeError("Bad random source value");
        return Math.floor(sample * n);
      }
      var crypto = cryptoSource;
      if (!crypto || typeof crypto.getRandomValues !== "function") throw new Error("No secure random source");
      var limit = UINT32_RANGE - (UINT32_RANGE % n);
      var buffer = new Uint32Array(1);
      do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
      return buffer[0] % n;
    };
  }

  // Fisher-Yates, in place: every order of the items is equally likely.
  function shuffle(items, randomInt, source) {
    for (var i = items.length - 1; i > 0; i--) {
      var j = randomInt(i + 1, source);
      var swap = items[i];
      items[i] = items[j];
      items[j] = swap;
    }
    return items;
  }

  return { from: from, shuffle: shuffle, UINT32_RANGE: UINT32_RANGE };
});
