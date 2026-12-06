/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

// The browser a suite runs in: Chromium by default, Firefox with
// PIT_BROWSER=firefox (PIT_BROWSER_PATH names its binary).
//
// Puppeteer drives Firefox through WebDriver BiDi, which cannot change a
// page's media features. Firefox therefore starts with reduced motion for the
// whole browser, and a scene that needs motion is skipped there.
const isFirefox = process.env.PIT_BROWSER === "firefox";

// Both browsers speak American English, whatever the machine speaks, since a
// page opens a first visit in the browser's language.
function launch(puppeteer) {
  return puppeteer.launch(isFirefox
    ? { browser: "firefox", executablePath: process.env.PIT_BROWSER_PATH || "/usr/bin/firefox", headless: true, protocolTimeout: 20000, extraPrefsFirefox: { "ui.prefersReducedMotion": 1, "intl.accept_languages": "en-US" } }
    : { headless: true, protocolTimeout: 20000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--lang=en-US", "--accept-lang=en-US"] });
}

// The reason a scene that needs motion is skipped in Firefox, or false.
const needsMotion = isFirefox && "it needs motion, which WebDriver BiDi cannot turn on for one page";

// Asks a page for reduced motion, or for motion when `moving` is true.
async function motion(page, moving) {
  if (!isFirefox) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: moving ? "no-preference" : "reduce" }]);
}

module.exports = { isFirefox, needsMotion, launch, motion };
