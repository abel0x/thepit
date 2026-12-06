/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

const { isFirefox } = require("./engine.cjs");

// Reloads a page once the browser holds everything the page has written to
// localStorage. Chromium hands a page's writes to the browser on its own
// time, and a reload on a busy machine once started before they arrived: the
// new page found none of them, not even the stake of the round it had to
// settle.
//
// The page writes a mark last. A second page of the same origin, the icon
// beside it, sees a write only once the browser has it, and the writes of one
// page arrive in the order they were made, so when the mark shows there,
// every write before it has arrived as well. The page is then brought back
// to the front, where a hidden page would stop its animation frames.
//
// Firefox reloads at once. It has never lost a write here, and with reduced
// motion its rounds are short enough to end while a second page opens.
async function reload(page, options) {
  if (!isFirefox) {
    const mark = Date.now() + "-" + Math.random().toString(36).slice(2);
    await page.evaluate(value => localStorage.setItem("spec.reload", value), mark);
    const probe = await page.browserContext().newPage();
    try {
      await probe.goto(new URL("icon.svg", page.url()).href, { waitUntil: "load" });
      await probe.waitForFunction(value => localStorage.getItem("spec.reload") === value, { timeout: 8000 }, mark);
    } finally {
      await probe.close();
    }
    await page.bringToFront();
  }
  return page.reload(options);
}

module.exports = { reload };
