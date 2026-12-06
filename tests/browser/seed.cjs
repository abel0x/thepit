/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

// Opens url in page once seed(config) has filled the scene's empty profile.
//
// seed runs in the icon beside url, a page of the same origin that has
// finished loading, and never in a script that runs as a document starts.
// When such a script touched localStorage, Chromium now and then left that
// document's storage unconnected: everything it wrote afterwards was gone
// once it reloaded or went to another page, about once in two hundred pages
// on a busy machine. A seed written from a loaded page was never lost.
async function openSeeded(page, url, seed, config, options) {
  await page.goto(new URL("icon.svg", url).href, { waitUntil: "load" });
  await page.evaluate(seed, config);
  return page.goto(url, options);
}

module.exports = { openSeeded };
