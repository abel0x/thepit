# Changelog

All notable changes to ThePit are documented here. The project follows [Semantic Versioning](https://semver.org/).

## [1.0.10] - 2026-12-06

Every page has an address in each language for search engines, a first visit opens in the browser's language, and the browser tests run with Puppeteer 26 in eight parts on GitHub Actions.

- Every page has an address in each language, so search engines can find the Turkish pit as well as the English one. English keeps each page's own address and Turkish adds `?lang=tr` to it. Opened at either, the page shows that language and keeps it as the player's choice, as its button would. Switching language changes the address to match, so a copied address opens the page in the language it was copied in. Each page names both addresses with `hreflang` links, its canonical link is the address of the language shown, and `sitemap.xml` lists every page in both languages. A table opened offline at its Turkish address comes from the cache like the table itself, instead of falling back to the lobby.
- A first visit opens in the first of the browser's languages that the pit speaks, so a browser set to Turkish opens the pit in Turkish, and any other opens it in English as before. Nothing is saved until the player chooses, and a saved choice still wins. The browser suites now start both browsers in American English, so that a fresh profile opens in English on any machine.
- The browser suites run with Puppeteer 26.0.0 and the Chrome 158 it brings, in place of Puppeteer 25.13.0 and Chrome 155. Every browser test passes with it, in Chromium and in Firefox.
- GitHub Actions splits the browser suite into eight parts instead of six. A part takes every eighth file, so the two longest, blackjack and language, each share a part with one short file. Before, the language suite shared its part with Wheel 54 and Slot 5, and that part took more than three and a half minutes.

## [1.0.9] - 2026-12-06

The browser tests run on GitHub Actions before every publish, and no longer fail now and then.

- GitHub Actions runs the 462 Chromium browser tests for every push and pull request, not only the core suite, and the site is published only after both have passed. The browser suite is split by file into six parts that run at the same time, each installing the exact Puppeteer and Chrome that the new `package-lock.json` pins. A part that fails keeps the screenshots, markup and reports of its failed scenes with the run. Tests check that the parts cover every suite, that they run the same command as `npm run test:browser`, and that the lockfile carries the version of the pit.
- The browser suites no longer lose what a page wrote when it reloads or opens another page. On GitHub Actions a Wheel 54 spin, a Red Dog Raise and a cloth chosen in the lobby each vanished once: the next page found an empty profile and filled it again. Every suite filled its profile from a script that runs as each document starts, and in Chromium a document whose storage was touched that early now and then wrote nowhere, about once in two hundred pages on a busy machine. Each scene now writes its saved values from a loaded page of the same origin, the icon beside the page under test, and then opens that page. The same steps with the values written from a loaded page lost nothing in a thousand and six hundred runs on one busy processor, and twelve runs of the three suites that had failed, four at a time on one processor each, all passed. A test keeps storage out of the scripts that run as a document starts, and another checks that every page names its icon and has it beside it, so the language suite can leave aside the browser's look for /favicon.ico from the icon it fills the profile from.
- Three browser tests no longer fail now and then in Firefox, where the suites run with reduced motion. Table 9's first coup could deal and settle between two looks at the page, so the test waited for a deal it had already missed; Table 9 and Table 37 now wait for their count of coups or spins to grow instead. Keno 80's reload in the middle of five draws and Table 37's two tabs at one balance need a draw or a spin that lasts, which a 280 ms spin with reduced motion is not, so Firefox skips them with the other scenes that need motion: 433 of the 462 tests run there.

## [1.0.8] - 2026-12-06

The name of a table no longer runs under the balance on a phone, and every browser suite runs in Firefox as well as in Chromium.

- On a phone the name of a table no longer runs under the balance. With a balance in the millions, Wheel 54, Table 18, Table 21 and Poker 11 drew the number of their name under the balance pill at 320 px, and the first three still did at 360 px; at 320 px Wheel 54 and Table 18 did it even with the starting balance. On the narrowest phones every table now keeps the number of its name and drops the word, as Table 37 already did, and the heading still gives the whole name to screen readers. A balance too long for the bar, up to the pit's limit of a trillion, runs onto another line inside its pill instead of under the name, at every screen width. A browser test opens every page in both languages at the largest balance and fails if any word in the top bar runs under another.
- The browser suites run in Firefox as well as in Chromium. All sixteen share one way of starting the browser, in `tests/browser/engine.cjs`. With `PIT_BROWSER=firefox`, 435 of the 462 tests run and pass; the 27 that need motion or a page taken offline, which WebDriver BiDi cannot do for one page, are skipped with that reason. Running them in Firefox showed two tests that only passed by timing: Slot 5's autoplay test looked for the spin button resting after the ten spins could already be over, and now notes it each time autoplay counts down; Wheel 54's narrowest fit test asked for a wheel at least 150 px wide, which Chromium drew at 151 px and Firefox at 148 px, and now asks for 144 px.
- Before this release the pit was also played in WebKit, the engine of Safari, on an iPhone screen and a desktop one, in both languages: a round at every table, a reload of every page offline, the balance shared between two tabs, and the sounds chosen and played as an iPhone chooses them, in AAC. Nothing failed.

## [1.0.7] - 2026-12-05

Every page passes the W3C HTML validator without an error, Table 21's dealer stays quiet about a line that has faded, and a Firefox test no longer fails now and then.

- Every page passes the W3C HTML validator without an error. The sound sliders of the fourteen tables each sat in a label together with the box that shows their level, and a label may name only one control; the level is now plain text beside the slider, which still says its level to a screen reader. Slot 5's autoplay choices said whether they were chosen only once the dialog opened; the page now says it from the start. A test keeps both faults out of every page.
- On Table 21 a line from the dealer is gone once it has faded. A change of language used to write the faded line again in the new language, and a screen reader could read it a second time.
- Table 21's test of four split hands on the shortest landscape screen waits for the banner to finish fading before it measures. In Firefox, where the test cannot ask for reduced motion, it sometimes measured the banner halfway through its fade and failed.

## [1.0.6] - 2026-12-05

A page switched to the other language now reads exactly like one opened in it, chips are named in the page's number format, and a new browser suite checks every page in both directions.

- A page switched to Turkish now reads exactly as one opened in Turkish, and the other way round. Eleven tables kept their table maximum in the English number format ("$5,000" where Turkish writes "$5.000"), Poker 11, Slot 5 and Drop 16 kept the balance and the last win in it, and Table 21's chips kept their English hint about the largest safe wager.
- Screen readers hear the dice of Table 7 and Table 18 and the wheel of Wheel 54 in the page's language. Before the first roll or spin they were named in English on a Turkish page, and after a roll or a spin they kept the language it happened in.
- Every chip is named with its whole amount, written the way the page's language writes it, so "1K" is read as "1K: $1,000" in English and "1K: $1.000" in Turkish. The names were fixed in English and read "$1,000" on a Turkish page.
- The language engine keeps the locale of each language in one table, and Table 21 reads it from there instead of choosing between two languages itself. Tests check that each language has a locale of its own, that no other file chooses one, and that every page offers a button for each language.
- A new browser suite opens every page in each language and switches it to each other one. A switched page must read word for word as the same page opened in that language, no phrase of two or more words may stay in English unless the language's own words keep it, as names of games and bets do, and nothing may appear in the console.

## [1.0.5] - 2026-12-05

Three accessibility faults that only showed on some screens or in some dialogs, found by checking every page at six sizes in both languages, are fixed.

- An accessibility check with axe on every page, at six screen sizes from 320 px to 1366 px, in both languages and with every dialog open, found three faults, now fixed. On a narrow screen the lobby's "Your play" table scrolls sideways, and the keyboard can now reach and scroll it. Table 21 titles its insurance dialog one level under the page title, as its other dialogs are. Slot 5's pays table gives its first column a header a screen reader can read. A test now checks that no table header on any page is empty.

## [1.0.4] - 2026-12-05

One random source for all fourteen tables, Dependabot for the workflow's actions, names for the tool buttons on narrow screens, and Table 37 and Poker 11 drawn without a jump as they load.

- Table 21 and Table 37 draw from `shared/js/random.js` too, so all fourteen engines share one random source and Table 21 shuffles with the shared shuffle. Where a browser has no `crypto.getRandomValues`, these two tables no longer fall back to `Math.random`: like the other twelve, they refuse to deal or spin.
- Dependabot opens one pull request a month when the actions in the workflow have newer versions. Puppeteer is still updated by hand, since its version is named twice in `package.json` and only the local browser suite would try a new one.
- On a narrow screen the undo, clear, double and rebet buttons of nine tables still show only their icons, but screen readers can now read their names. The words were hidden with `display: none`, which left those buttons without a name. A test keeps the words in place.
- Table 37 no longer jumps on a phone or tablet as it loads. It used to draw the desktop layout and a 360 px wheel first and change both once its script ran; it now picks the layout before the first paint and starts the wheel close to its final size. Lighthouse measured the jump on a phone at 0.41 on the published site, and now at 0. Poker 11 keeps room for its pay table until the rows are laid, so its cards no longer move down while the page loads.

## [1.0.3] - 2026-12-05

Table 9's shoe has the same Turkish name as the other card tables', the site is published from a job of its own, the table engines share one file for their random draws and shuffles, and the comments say plainly what the code does.

- Table 9 calls its shoe "sabot" in Turkish, as the other card tables do, where it had read "ayakkabı".
- The site is packaged and published by two jobs, one after the other. Published from one job, the package was sometimes looked for a second after its upload, before GitHub showed it, and the publish failed.
- Twelve table engines draw their random numbers from one file, `shared/js/random.js`, instead of a copy each, and the five card tables among them shuffle with it too. A test keeps it that way. Table 21 and Table 37 keep their own.
- Comments in the source say plainly what the code does. Words of praise are gone, two comments that named files which no longer exist now name the right ones, and one that said an unfinished blackjack hand is not saved now says how it is.

## [1.0.2] - 2026-12-04

One address per page for search engines and a description of the pit they can read, evidence kept from any browser test that fails, plain punctuation everywhere, and a README written in paragraphs.

- Search engines get one address per page: the lobby and every table name their published address as canonical, `sitemap.xml` lists all fifteen, and the lobby carries the Google Search Console verification.
- The lobby describes ThePit to search engines as a free web application (schema.org `WebApplication` in JSON-LD): its address, version, languages, author and license, each checked against the rest of the site by a test.
- A browser test that fails now leaves its evidence behind and names the folder in its error: a screenshot, the page's markup, its stored state and its last console lines, filed under the test's name. Six full runs of the suite (2,574 tests) passed without the one failure seen before 1.0.0, so the next time it comes it can be read from what it left.
- Plain punctuation everywhere: losses read `-$500` with an ordinary minus, empty statistics show `-`, roulette ranges read `1-12` and the racetrack neighbours stepper draws its minus as long as its plus, Table 21's waiting messages end in `...`, its Turkish strategy hint reads "Temel strateji: İkiye katla (sert 11, krupiye 6)", and the source, comments and README use `-`, `:` and `->` instead of long dashes, arrows and special hyphens. A test keeps every file of the repository to plain punctuation.
- The README describes every table, the pit and the disclaimer in paragraphs rather than lists of bold labels, with each table's keys on one line.

## [1.0.1] - 2026-11-06

A picture of the whole pit, a site published only once the tests pass, and a README that matches the tables.

- The link preview shows all fourteen tables; it had shown only the four of the first day. `tools/generate-social-preview.cjs` now draws it from the lobby, so a new table joins it the next time it runs.
- The site is published to GitHub Pages by the test workflow, only from `main` and only once the core suite has passed on every Node version.
- The README names the chip trays of Table 13, Table 4 and Drop 16, the two hands a European blackjack table splits to, the card backs every card table takes from the cloth, and the current test counts.

## [1.0.0] - 2026-11-05

The first release of the pit: nine tables, a money wheel, a slot machine, a video poker machine, a keno machine and a peg board, one wallet, one lobby.

### The pit

- A lobby that shows the play-money balance and leads to each table, with the language, the table cloth and *Add play money* in its settings, its tables laid out in rows: one on a phone, two on a tablet, four on a wide screen, with a last row that is not full centred.
- The pit's mark: a gold spade on the green cloth, its point leaning right and cut through by a narrow arrow that parts the stem into two feet, on the app icons, in the lobby's header and on the link preview.
- A tab icon for every table that still reads at 16 pixels: each drawing fills its tile, Table 21 shows its number under an ivory spade, Wheel 54 twelve broad segments, Keno 80 a ball with its own number and Drop 16 large pegs above three slots. The card tables tell themselves apart by colour: a blue back at Table 2, purple at Table 3, amber at Table 9, a red third card face down at Table 13, and Poker 11's cards on a black screen. The mark in each table's header is the same drawing, kept in step with the icon by a test.
- The lobby's *Your play*: every table's rounds, wagered, returned, net and return per dollar, with the pit's total.
- One play-money balance shared by every table, guarded by a single Web Lock across pages and tabs; without Web Locks each tab keeps its own session balance.
- One round at a time across the pit: a hand or a spin left unfinished at one table is played out there before another table takes a bet, and the lobby marks that table.
- A save on file: the whole pit downloaded to one JSON backup and restored from it after a confirmation, under the account lock.
- The cloth and the language chosen anywhere follow the player to every page. Five cloths: Emerald, Midnight, Bordeaux, Onyx and Amethyst.
- English and Turkish throughout, with shares written the Turkish way in Turkish, the sign first (%97,11).
- Built for screen readers and speech control: every betting spot is named first by the words printed on it, then by what the layout leaves unsaid and the stake (WCAG 2.5.3, Label in Name), and the lobby, every table and every dialog pass an axe-core audit of WCAG 2.1 A and AA in both languages.
- One set of chips for the whole pit: the clay chips of Table 21 at every table, in the tray and stacked on the felt, and one colour per value everywhere, from the white $1 to the silver $100K; each table keeps its own tray.
- One language engine and one set of shared words, shared stylesheets, and shared cards, card sounds and chips for the lobby and every table.
- Every button within reach from wide screens down to the smallest phones, upright or on their side: where space is short the tray takes a row of its own or the chips and tools grow slimmer, so Deal, Spin, Roll and Play are never cut off by the edge of the table. A walk through twelve screen sizes checks every table but Table 21, whose page scrolls instead, while betting and in play.
- One installable app with one offline cache for the lobby and every table, plus the zero-setup `file://` route.
- Play money only, with a disclaimer on every page and in the README.
- Licensed under the GNU AGPL v3 or later.

### The tables

- Table 21, the blackjack table, brought in from its own project at version 1.0.0 with a way back to the lobby and the settings gear of every other table, and grown in the pit:
  - Perfect Pairs and 21+3 beside the main circle, each up to the main bet, settled on the opening cards and paid with the round, offered with six or eight decks and their house edges counted exactly over every draw of a full shoe.
  - A Hi-Lo card counting trainer: the running and true count on the shoe, or a quiz between hands that keeps score, with the hole card counted only once it is turned.
  - What it takes and pays back counted for *Your play*, side bets and insurance included.
- Table 37, the roulette table, brought in from its own project at version 1.0.0 with a way back to the lobby; its top bar no longer runs into the balance on the narrowest phones.
- Table 2, a Casino Hold'em table: Ante and Call against a dealer who qualifies with a pair of fours, the board turned flop, turn and river, the AA Bonus, and a hand left waiting for its decision brought back with the same cards.
- Table 3, a Three Card Poker table: Ante and Play against a dealer who qualifies with Queen high, the Ante Bonus and the Pair Plus under the Standard or Low flush pay table, a deck shuffled for every hand, an optional strategy hint, and a hand left waiting for its decision brought back with the same cards. Its 6-Card Bonus takes up to $100 on the best five of the player's and the dealer's six cards, is paid on a folded hand too, from 7 to 1 for three of a kind to 1000 to 1 for a royal flush, with its 8.56% house edge counted over all 20,358,520 six-card deals.
- Table 4, a Fan-Tan table: a pile of 41 to 104 beads counted off in fours, thirty-eight bets from Fan at 3 to 1 to Sheh Sam Hong at 1 to 3, every win paid its odds less 5% with the change kept in a box to the cent, house edges from 1.25% to 3.75% checked over every result, and the last results in the colour of each number.
- Table 7, a craps table: Pass and Don't pass with odds, Come and Don't come, Place, the Field, the Hardways and the one-roll bets, the puck and the last rolls, under real table rules and with every house edge checked exactly. Put bets go straight on a number once a point is on, seventeen one-roll hop bets pay 15 or 30 to 1, and the Fire Bet on the different points a new shooter makes pays up to 999 to 1 with a 20.76% house edge counted exactly, its points lit on the layout.
- Table 9, a Punto Banco baccarat table: an eight-deck shoe with a burn and a cut card, the complete drawing tableau, Player, Banker, Tie and both pairs under Classic or No-commission rules, the bead plate and the big road, and unfinished coups settled on the next visit.
  - A commission box as at a real table: Banker wins are paid at even money and the 5% commission is collected to the cent, a whole dollar at a time, so every stake pays exactly 19 to 20; without commission, the half dollar of an odd stake on a six is owed to the player in the same box.
  - The Dragon Bonus on the Player and on the Banker: a winning natural pays 1 to 1 and a tie of naturals is returned, other wins pay by their margin up to 30 to 1, with house edges of 2.65% and 9.37% counted over the whole shoe.
- Table 13, a Red Dog table: two cards from an eight-deck shoe set the spread, a Raise that doubles the Ante, the third card paid 5, 4, 2 or 1 to 1 by the spread and three of a kind 11 to 1, a ladder of the ranks between, an optional strategy hint, and a house edge of 2.75% counted over every deal of the shoe.
- Table 18, a Sic Bo table: three dice deciding Small and Big, Odd and Even, the totals, the triples, the doubles, the two-dice combinations and the single numbers in one roll, the classic pay table with every house edge checked against all 216 rolls, the winning spots lit after each roll, and a roll left unfinished settled with the same dice. Its statistics chart the last 500 results against their exact chances, with the rounds since each last came.
- Wheel 54, a Big Six money wheel: 54 segments from $1 to $20 with a Joker and the pit's logo, seven bets paying their number to 1 and 40 to 1, every house edge checked against the whole wheel, and a spin left unfinished settled on the same segment. Its statistics chart the last 500 results against their exact chances, with the spins since each last came.

### The machines

- Slot 5, a five-reel slot machine with 20 lines, a wild, scattered stars and ten free spins at triple pay, five sevens as its top prize, returning exactly 95.82%, with the bet on each line set by the pit's chips, and a fruit set that dresses the card ranks as watermelons, grapes, lemons and cherries without changing a single pay. Autoplay runs 10 to 100 spins with stops at a loss limit, on a big win, when free spins start or at a press of Stop, and is never saved across a reload.
- Poker 11, a video poker machine: one to five coins of a chip's value, hold and draw once, Jacks or Better at 9/6 or 8/5, Double Bonus and Deuces Wild returning 99.54%, 97.30%, 99.11% and 99.73% with the best play, an exact strategy hint with the value of all 32 holds and a count of how often your hold was the best, and a hand left waiting for its hold brought back with the same cards.
- Keno 80, a keno machine: mark 1 to 10 of 80 numbers or quick pick, twenty balls drawn one by one, a pay table for every count of marks with its exact return, and a game left unfinished settled with the same balls. One ticket plays 1, 5, 10 or 20 draws in a row, every draw paid for, drawn and saved before the first ball, and the lot paid together.
- Drop 16, a peg board machine: balls bounce down 8, 12 or 16 rows of pegs into slots that pay up to 1000 times the bet, under three risks with pay tables of its own and returns from 96.88% to 97.25% counted over every way down, with 1, 5, 10 or 20 balls a drop, all saved before the first one falls.

[1.0.10]: https://github.com/abel0x/thepit/releases/tag/v1.0.10
[1.0.9]: https://github.com/abel0x/thepit/releases/tag/v1.0.9
[1.0.8]: https://github.com/abel0x/thepit/releases/tag/v1.0.8
[1.0.7]: https://github.com/abel0x/thepit/releases/tag/v1.0.7
[1.0.6]: https://github.com/abel0x/thepit/releases/tag/v1.0.6
[1.0.5]: https://github.com/abel0x/thepit/releases/tag/v1.0.5
[1.0.4]: https://github.com/abel0x/thepit/releases/tag/v1.0.4
[1.0.3]: https://github.com/abel0x/thepit/releases/tag/v1.0.3
[1.0.2]: https://github.com/abel0x/thepit/releases/tag/v1.0.2
[1.0.1]: https://github.com/abel0x/thepit/releases/tag/v1.0.1
[1.0.0]: https://github.com/abel0x/thepit/tree/v1.0.0
