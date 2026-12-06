/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
"use strict";

// Ownership, licensing, versions and publishing for the whole repository.
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var Pit = require("../../shared/js/pit.js");
var loadI18n = require("../helpers/i18n.js").loadI18n;

var root = path.resolve(__dirname, "../..");
var read = function (file) { return fs.readFileSync(path.join(root, file), "utf8"); };
var pkg = JSON.parse(read("package.json"));
var PAGES = ["index.html"].concat(Object.keys(Pit.TABLES).map(function (id) { return "games/" + id + "/index.html"; }));
// Dependencies, private notes and hidden folders hold no source of the pit.
var IGNORED = ["node_modules", "audits"];

function sourceFiles(dir) {
  var found = [];
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).forEach(function (entry) {
    var rel = dir ? dir + "/" + entry.name : entry.name;
    if (entry.isDirectory()) {
      if (IGNORED.indexOf(entry.name) === -1 && entry.name.charAt(0) !== ".") found = found.concat(sourceFiles(rel));
    } else if (/\.(?:html|css|c?js|sh)$/.test(entry.name)) {
      found.push(rel);
    }
  });
  return found;
}

test("every source file names abel0x as its copyright holder and the license", function () {
  assert.equal(pkg.author, "abel0x");
  assert.equal(pkg.license, "AGPL-3.0-or-later");
  var files = sourceFiles("");
  assert.ok(files.length > 40, "found " + files.length + " source files");
  files.forEach(function (file) {
    var head = read(file).slice(0, 400);
    assert.match(head, /ThePit · Copyright \(C\) 2026 abel0x/, file);
    assert.match(head, /SPDX-License-Identifier: AGPL-3\.0-or-later/, file);
  });
});

test("the license texts stay verbatim", function () {
  // The AGPL's own terms forbid changing it, and GitHub only recognizes the
  // license when it matches the published text.
  var license = read("LICENSE");
  assert.match(license, /^\s+GNU AFFERO GENERAL PUBLIC LICENSE\n\s+Version 3, 19 November 2007\n/);
  assert.match(license, /END OF TERMS AND CONDITIONS/);
  assert.match(read("shared/fonts/OFL.txt"), /SIL OPEN FONT LICENSE/);
});

test("every page, the README and the changelog carry the same version", function () {
  var version = pkg.version.replace(/\./g, "\\.");
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  PAGES.forEach(function (page) {
    var about = read(page).match(/<section class="about"[\s\S]*?<\/section>/);
    assert.ok(about, page + " has an about section");
    assert.match(about[0], new RegExp("</span> " + version + "</span>"), page);
    ["disclaimerTitle", "disclaimerPlayMoney", "disclaimerOdds", "disclaimerWarranty", "licenseNotice", "sourceCode"].forEach(function (key) {
      assert.match(about[0], new RegExp('data-i18n="' + key + '"'), page + " " + key);
    });
  });
  assert.match(read("CHANGELOG.md"), new RegExp("## \\[" + version + "\\]"));
  assert.match(read("README.md"), new RegExp("Version " + version));
});

// Every text file of the repository, hidden configuration included.
function textFiles(dir) {
  var found = [];
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).forEach(function (entry) {
    var rel = dir ? dir + "/" + entry.name : entry.name;
    if (entry.isDirectory()) {
      if (IGNORED.indexOf(entry.name) === -1 && (entry.name.charAt(0) !== "." || entry.name === ".github")) found = found.concat(textFiles(rel));
    } else if (!/\.(?:png|jpg|ogg|m4a|woff2)$/.test(entry.name)) {
      found.push(rel);
    }
  });
  return found;
}

test("the pit writes with the keyboard's own punctuation", function () {
  // Long and short dashes, typographic minus signs, arrows, ellipses, curly
  // quotes, bullets and invisible spaces have plain forms: "-", ":", "->",
  // "...", straight quotes and a space. Written out or escaped, none of them
  // reaches the page or the source.
  var LITERAL = /[\u00a0\u2010-\u2015\u2018-\u201f\u2022\u2026\u2190-\u21ff\u2212\u200b-\u200d\u2060\ufeff]/;
  var ESCAPED = /\\u(?:00a0|201[0-5]|201[89a-f]|2022|2026|219[0-9a-f]|2212)\b|&(?:nbsp|[mn]dash|minus|hellip|[lr]arr|rArr|[lr][sd]quo|bull);/i;
  var files = textFiles("");
  assert.ok(files.length > 200, "found " + files.length + " text files");
  files.forEach(function (file) {
    var text = read(file);
    text.split("\n").forEach(function (line, i) {
      assert.doesNotMatch(line, LITERAL, file + ":" + (i + 1));
    });
  });
  files.filter(function (file) { return !/^tests\//.test(file); }).forEach(function (file) {
    var text = read(file);
    // The card count still reads a typographic minus someone pastes in.
    if (file === "games/blackjack/js/count.js") text = text.replace(/\\u2212/g, "");
    assert.doesNotMatch(text, ESCAPED, file);
  });
});

test("the README leads with the play-money disclaimer and names the license", function () {
  var readme = read("README.md");
  assert.match(readme, /^# ThePit\n/);
  assert.ok(readme.indexOf("**Disclaimer:**") < readme.indexOf("## Play"), "the disclaimer comes first");
  assert.match(readme, /play money only/i);
  assert.match(readme, /## License\n\nCopyright \(C\) 2026 abel0x\n/);
  assert.match(readme, /GNU Affero General Public License/);
});

test("the only way out of the pit is its source code, in a new tab", function () {
  PAGES.forEach(function (page) {
    var external = (read(page).match(/<a\b[^>]*>/gi) || []).filter(function (link) { return /href="https?:/.test(link); });
    assert.equal(external.length, 1, page);
    assert.match(external[0], /href="https:\/\/github\.com\/abel0x\/thepit"/, page);
    assert.match(external[0], /target="_blank"/, page);
    assert.match(external[0], /rel="noopener"/, page);
  });
  assert.equal(pkg.repository.url, "git+https://github.com/abel0x/thepit.git");
});

test("every header cell of every table on every page has words for a screen reader", function () {
  PAGES.forEach(function (page) {
    var empty = read(page).match(/<th\b[^>]*>\s*<\/th>/g) || [];
    assert.deepEqual(empty, [], page);
  });
});

// Two faults the W3C validator found and the page's own scripts hid: a label
// may name one control only, and a radio says whether it is chosen before
// any script runs.
test("every label names one control and every radio says whether it is chosen", function () {
  PAGES.forEach(function (page) {
    var html = read(page);
    (html.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) || []).forEach(function (label) {
      var controls = label.match(/<(?:input|select|textarea|button|meter|output|progress)\b/g) || [];
      assert.ok(controls.length <= 1, page + ": " + label.slice(0, 120));
    });
    (html.match(/<[^>]*\brole="radio"[^>]*>/g) || []).forEach(function (radio) {
      assert.match(radio, /\baria-checked="(?:true|false)"/, page + ": " + radio);
    });
  });
});

test("GitHub Pages serves the files as they are, with a matching link preview", function () {
  assert.ok(fs.existsSync(path.join(root, ".nojekyll")), "without .nojekyll Pages runs the site through Jekyll");
  var homepage = pkg.homepage;
  assert.equal(homepage, "https://abel0x.github.io/thepit/");
  PAGES.forEach(function (page) {
    var html = read(page);
    var meta = function (property) {
      var match = html.match(new RegExp('<meta property="' + property + '" content="([^"]+)"'));
      assert.ok(match, page + " " + property);
      return match[1];
    };
    assert.equal(meta("og:url"), homepage + page.replace(/index\.html$/, ""), page);
    assert.equal(meta("og:site_name"), "ThePit", page);
    var image = meta("og:image");
    assert.equal(image, homepage + "assets/social-preview.jpg", page);
    var jpeg = fs.readFileSync(path.join(root, image.slice(homepage.length)));
    assert.equal(jpeg.readUInt16BE(0), 0xffd8, "JPEG");
    var size = null;
    for (var offset = 2; offset < jpeg.length && !size; offset += 2 + jpeg.readUInt16BE(offset + 2)) {
      var marker = jpeg.readUInt16BE(offset);
      if (marker === 0xffc0 || marker === 0xffc2) size = jpeg.readUInt16BE(offset + 7) + "x" + jpeg.readUInt16BE(offset + 5);
    }
    assert.equal(size, meta("og:image:width") + "x" + meta("og:image:height"), page);
  });
});

test("search engines find every page in every language, each under an address of its own", function () {
  var languages = Array.from(loadI18n("lobby/js/strings.js", null).I18n.available);
  var english = PAGES.map(function (page) { return pkg.homepage + page.replace(/index\.html$/, ""); });
  // The page's address for English, ?lang= with the language for any other.
  var address = function (url, lang) { return lang === "en" ? url : url + "?lang=" + lang; };
  PAGES.forEach(function (page, i) {
    var html = read(page);
    var links = html.match(/<link rel="alternate" hreflang="[^"]+" href="[^"]+" \/>/g) || [];
    assert.deepEqual(links, languages.map(function (lang) {
      return '<link rel="alternate" hreflang="' + lang + '" href="' + address(english[i], lang) + '" />';
    }).concat('<link rel="alternate" hreflang="x-default" href="' + english[i] + '" />'), page);
    // The canonical link is the address of the language shown, so the
    // language engine writes it; a fixed one would name English on every page.
    assert.doesNotMatch(html, /rel="canonical"/, page);
  });
  var sitemap = read("sitemap.xml");
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n/);
  var listed = (sitemap.match(/<loc>[^<]*<\/loc>/g) || []).map(function (loc) { return loc.slice(5, -6); });
  assert.deepEqual(listed, [].concat.apply([], english.map(function (url) {
    return languages.map(function (lang) { return address(url, lang); });
  })));
  // Search Console keeps the site verified only while the lobby carries its token.
  var tokens = PAGES.map(function (page) { return (read(page).match(/name="google-site-verification"/g) || []).length; });
  assert.deepEqual(tokens, PAGES.map(function (page) { return page === "index.html" ? 1 : 0; }));
  assert.match(read("index.html"), /<meta name="google-site-verification" content="XacY5y52KIxRIvYicwvR-VJYq8Yw1od7nXy4N9m9evI" \/>/);
});

test("the lobby describes ThePit to search engines as a free web application", function () {
  var blocks = PAGES.map(function (page) {
    return Array.from(read(page).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g), function (match) { return match[1]; });
  });
  assert.deepEqual(blocks.map(function (found) { return found.length; }),
    PAGES.map(function (page) { return page === "index.html" ? 1 : 0; }), "only the lobby describes the whole pit");
  var lobby = read("index.html");
  var data = JSON.parse(blocks[0][0]);
  assert.equal(data["@context"], "https://schema.org");
  assert.equal(data["@type"], "WebApplication");
  assert.equal(data.name, "ThePit");
  // Every fact below already appears elsewhere; the description must not drift from it.
  assert.equal(data.url, pkg.homepage);
  assert.equal(data.softwareVersion, pkg.version);
  assert.equal(data.description, lobby.match(/<meta name="description" content="([^"]+)"/)[1]);
  assert.equal(data.description, lobby.match(/<meta property="og:description" content="([^"]+)"/)[1]);
  assert.equal(data.image, lobby.match(/<meta property="og:image" content="([^"]+)"/)[1]);
  // The sandbox builds its array in another realm; copy it before comparing.
  assert.deepEqual(data.inLanguage, Array.from(loadI18n("lobby/js/strings.js").I18n.available));
  assert.equal(data.applicationCategory, "GameApplication");
  assert.equal(data.isAccessibleForFree, true);
  assert.deepEqual(data.offers, { "@type": "Offer", price: "0", priceCurrency: "USD" });
  assert.deepEqual(data.author, { "@type": "Person", name: pkg.author, url: "https://github.com/abel0x" });
  assert.equal(pkg.license, "AGPL-3.0-or-later");
  assert.equal(data.license, "https://www.gnu.org/licenses/agpl-3.0.html");
});

test("the lobby and every table name ThePit on home screens", function () {
  PAGES.forEach(function (page) {
    var html = read(page);
    assert.match(html, /<meta name="application-name" content="ThePit" \/>/, page);
    // Without it iOS names the home-screen icon after the page title.
    assert.match(html, /<meta name="apple-mobile-web-app-title" content="ThePit" \/>/, page);
  });
  assert.match(read("index.html"), /<title>ThePit<\/title>/);
});

test("every browser suite keeps the evidence of a failed scene", function () {
  // A failure seen once in many runs can only be explained by what was written
  // when it happened; see tests/browser/evidence.cjs.
  var suites = fs.readdirSync(path.join(root, "tests/browser")).filter(function (file) { return /\.spec\.cjs$/.test(file); });
  assert.deepEqual(suites.map(function (file) { return file.replace(/\.spec\.cjs$/, ""); }).sort(),
    ["pit", "language"].concat(Object.keys(Pit.TABLES)).sort(), "one suite for the lobby, one for the languages and one per table");
  suites.forEach(function (file) {
    var source = read("tests/browser/" + file);
    assert.match(source, /\nconst evidence = require\("\.\/evidence\.cjs"\);\n/, file);
    assert.match(source, new RegExp('\\nevidence\\.start\\(test, "' + file.replace(/\.spec\.cjs$/, "") + '"\\);\\n'), file);
    assert.match(source, /const page = await context\.newPage\(\);\n  const log = evidence\.watch\(page\);\n/, file);
    assert.match(source, /\} catch \(error\) \{\n(?:    [^\n]*\n)*?    await evidence\.record\(page, log, error\);\n    throw error;\n  \} finally \{/, file);
    assert.doesNotMatch(source, /"failure-"/, file + " still names failures by itself");
  });
});

test("every browser suite fills its profile from a loaded page, never as a document starts", function () {
  // Storage touched by a script that runs as a document starts was now and
  // then lost in Chromium; see tests/browser/seed.cjs.
  var suites = fs.readdirSync(path.join(root, "tests/browser")).filter(function (file) { return /\.spec\.cjs$/.test(file); });
  suites.forEach(function (file) {
    var source = read("tests/browser/" + file);
    assert.match(source, /\nconst \{ openSeeded \} = require\("\.\/seed\.cjs"\);\n/, file);
    assert.match(source, /\n    await openSeeded\(page, /, file + " opens its first page with its seed");
    var early = source.slice(source.indexOf("evaluateOnNewDocument("));
    early = early.slice(0, early.search(/\n  \}(?:, \w+)?\);\n/));
    // An engine may keep a queue in localStorage, read when it is called.
    var start = early.replace(/\n      set\(api\) \{[\s\S]*$/, "");
    assert.doesNotMatch(start, /localStorage|sessionStorage/, file + " touches storage as a document starts");
  });
});

// The text of one job of the workflow, from its name to the next job.
function workflowJob(workflow, name) {
  var start = workflow.indexOf("\n  " + name + ":\n");
  assert.ok(start > 0, "the workflow has a " + name + " job");
  var next = workflow.slice(start + 1).search(/\n  [a-z]+:\n/);
  return next < 0 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

test("continuous integration runs the core suite without installing anything", function () {
  var core = workflowJob(read(".github/workflows/tests.yml"), "core");
  assert.match(core, /node: \[22, 24, 26\]/);
  assert.match(core, /- run: npm test/);
  assert.doesNotMatch(core, /npm (?:install|ci)/);
  assert.match(pkg.scripts.test, /^node --test /);
});

test("continuous integration runs every browser suite, split into parts that cover them all", function () {
  var browser = workflowJob(read(".github/workflows/tests.yml"), "browser");
  assert.match(browser, /\n      - run: npm ci\n/);
  assert.match(browser, /fail-fast: false/);
  var shards = browser.match(/shard: \[([\d, ]+)\]/);
  var command = browser.match(/- run: node --test --test-concurrency=1 --test-shard=\$\{\{ matrix\.shard \}\}\/(\d+) ("[^"]+")\n/);
  assert.ok(shards && command, "the browser job runs its share of the suite");
  var count = Number(command[1]);
  assert.deepEqual(shards[1].split(/, */).map(Number), Array.from({ length: count }, function (_, index) { return index + 1; }));
  // The same files, one at a time, as npm run test:browser.
  assert.equal(pkg.scripts["test:browser"], "node --test --test-concurrency=1 " + command[2]);
  // A failed scene leaves its evidence with the run.
  assert.match(browser, /PIT_FAILURES_DIR: \$\{\{ runner\.temp \}\}\/thepit-failures\n/);
  assert.match(browser, /- if: failure\(\)\n        uses: actions\/upload-artifact@v\d+\n(?:        .*\n)*?          path: \$\{\{ runner\.temp \}\}\/thepit-failures\n/);
});

test("package-lock.json pins the Puppeteer of package.json and carries its version", function () {
  var lock = JSON.parse(read("package-lock.json"));
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[""].version, pkg.version);
  assert.deepEqual(lock.packages[""].devDependencies, pkg.devDependencies);
  assert.equal(lock.packages["node_modules/puppeteer"].version, pkg.devDependencies.puppeteer);
  // The pit itself still needs nothing from npm.
  assert.equal(lock.packages[""].dependencies, undefined);
});

test("Dependabot watches the workflow's actions and leaves Puppeteer to be updated by hand", function () {
  var config = read(".github/dependabot.yml");
  var ecosystems = config.match(/package-ecosystem: \S+/g) || [];
  assert.deepEqual(ecosystems, ["package-ecosystem: github-actions"]);
  assert.match(config, /interval: monthly/);
  // A new Puppeteer would also need its allowScripts entry.
  assert.ok(pkg.allowScripts["puppeteer@" + pkg.devDependencies.puppeteer], "allowScripts names the Puppeteer in devDependencies");
});

test("the site is published only from main and only after the core and browser suites pass", function () {
  var workflow = read(".github/workflows/tests.yml");
  var start = workflow.indexOf("\n  package:");
  var end = workflow.indexOf("\n  pages:");
  assert.ok(start > 0 && end > start, "the workflow packages the site, then publishes it");
  var pack = workflow.slice(start, end);
  var pages = workflow.slice(end);
  var mainOnly = /\n    if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\n/;
  assert.match(pack, /\n    needs: \[core, browser\]\n/);
  assert.match(pack, mainOnly);
  assert.match(pack, /uses: actions\/upload-pages-artifact@v\d+/);
  // The package is published by a job of its own, which only starts once
  // the upload is done and visible.
  assert.match(pages, /\n    needs: package\n/);
  assert.match(pages, mainOnly);
  assert.match(pages, /uses: actions\/deploy-pages@v\d+/);
  assert.doesNotMatch(pages, /upload-pages-artifact/);
  assert.match(pages, /cancel-in-progress: false/);
});
