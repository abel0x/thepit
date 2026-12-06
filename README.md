# ThePit

> [!IMPORTANT]
> **Disclaimer:** ThePit is a collection of casino table simulations made for entertainment and as a portfolio project. It uses play money only: there are no payments, deposits, withdrawals or prizes, and the chips have no cash value. It is not a gambling service, does not promote gambling and is not intended for any unlawful or harmful use. It is provided as is, without warranty, and the author accepts no liability for its use. Please read the full [disclaimer](#disclaimer).

A casino of play-money table games that runs entirely in the browser, offline. One lobby, one balance, every table on your own device. There is no build step, no runtime dependency and no network call: open `index.html` and play.

**[Enter ThePit in your browser](https://abel0x.github.io/thepit/)** · Version 1.0.10 · [GNU AGPL v3](LICENSE) · [![Tests](https://github.com/abel0x/thepit/actions/workflows/tests.yml/badge.svg)](https://github.com/abel0x/thepit/actions/workflows/tests.yml)

![The fourteen tables of ThePit on green felt: blackjack, roulette, baccarat, poker, slots, craps, sic bo, keno, the big six wheel, red dog, a peg board and fan-tan](assets/social-preview.jpg)

## Play

Play it online at https://abel0x.github.io/thepit/ and pick a table. Installing it from the browser menu (or *Add to Home Screen* on iOS) keeps a copy of the whole pit that works offline.

To play from your own copy, clone the repository and double-click `index.html`. Every table runs straight from `file://`, with no network at all:

```bash
git clone https://github.com/abel0x/thepit.git
```

Installing the app and the service worker's offline cache need a local server:

```bash
cd thepit
python3 -m http.server 8000   # or: npm run serve
# open http://localhost:8000
```

## The tables

### Table 21 · Blackjack

Three table profiles taken from real casinos: Las Vegas (6 decks, dealer hits soft 17), Atlantic City (8 decks, dealer stands on soft 17, late surrender) and European (6 decks, dealer stands on soft 17, no hole card). Each one deals, peeks, doubles, splits and surrenders by its own rules, and changing the deck count or the soft 17 rule in the advanced settings makes a custom table.

You can hit, stand, double down, split up to four hands (two under European rules), surrender late, and take insurance or even money. Blackjack pays 3:2. The shoe is shuffled with Fisher-Yates using `crypto.getRandomValues` and reshuffled at 75% penetration. Cards leave the shoe and end up in the discard tray, each split hand has its own wager, and winnings are paid in the chips that make up the amount.

The strategy coach is optional. It gives basic-strategy feedback or hints for the rules in play and keeps a strategy-accuracy figure. Beside the main circle sit two side bets, each up to the main bet, settled on the opening cards and paid with the round: Perfect Pairs on your first two cards (25, 12 and 6 to 1) and 21+3 on those two and the dealer's up-card (100, 40, 30, 10 and 5 to 1). They are offered with six or eight decks only. Their house edges are counted exactly over every draw from a full shoe: 6.11% and 4.62% with six decks, 4.10% and 3.70% with eight.

The card counting trainer shows the Hi-Lo running and true count on the shoe, or asks for the running count between hands and keeps score. The hole card is counted only once it is turned.

Keys: `Enter` deal, `D` deal or double, `H` hit, `S` stand, `P` split, `X` surrender, `R` rebet, `C` clear, `K` count quiz, `Y`/`N` insurance, `Esc` decline or close.

### Table 37 · Roulette

A single-zero wheel with two rule sets. Under European rules every bet loses on zero, a house edge of 2.70%. Under French rules La Partage gives back half of an even-money bet on zero, so those bets cost 1.35%. All 157 standard bets go on the cell, line or crossing they belong to, and the French racetrack adds Voisins du Zéro, Tiers du Cylindre, Orphelins, Jeu Zéro and neighbour bets.

The number is drawn with `crypto.getRandomValues` and rejection sampling before the ball is launched, and the wheel is then animated to land on it. The mahogany wheel is painted locally: the ball slows on the track, hits a deflector, hops across the frets and rocks into its pocket. Recent numbers, hot and cold numbers and the distributions cover the last 500 spins.

Keys: `Space` or `Enter` spin, `1` to `6` chips, `Z` or `Backspace` undo, `C` clear, `D` double, `R` rebet, `T` racetrack, `I` statistics, `M` sound, `Esc` close.

### Table 9 · Baccarat

Punto Banco from an eight-deck shoe shuffled with `crypto.getRandomValues`. A new shoe burns as many cards as its first card counts, and the cut card sits fourteen cards from the end. Naturals stop the coup, the Player draws on 0 to 5, and the Banker's third card depends on its total and on the Player's third card, as at a real table. Counting every coup an eight-deck shoe can deal gives the published odds: Banker 45.86%, Player 44.62%, Tie 9.52%.

Player pays 1:1. Banker pays 19:20 under *Classic* (5% commission), or 1:1 under *No commission*, where a winning six pays 1:2. Tie pays 8:1 and both pairs 11:1, and a tie returns the Player and Banker bets. The Dragon Bonus goes on either hand. A natural that wins pays 1:1 and a tie of naturals is returned; a win without a natural pays by its margin, from 1:1 at four points to 30:1 at nine. Over the whole shoe the house keeps 2.65% of the Player dragon and 9.37% of the Banker dragon.

Commission is kept in a box, as at a real table. A Banker win is paid at even money and its 5% is noted beside it to the cent; each whole dollar in the box comes off a later payout. That way every stake, even $5, pays exactly 19 to 20, and the Banker's house edge is 1.06% at any size. Without commission, the half dollar owed on an odd stake on a Banker six waits in the box for the player.

The cards are dealt the way a croupier deals them: four face down, the Player's hand turned, then the Banker's, and any third card laid sideways. Losing chips are swept away and winnings are paid beside the stake. The bead plate and the big road, with its dragon tails and tie marks, follow the shoe and start over with each new one.

Keys: `Space` or `Enter` deal, `1` to `6` chips, `P` Player, `B` Banker, `T` Tie, `Z` or `Backspace` undo, `C` clear, `D` double, `R` rebet, `M` sound.

### Table 3 · Three Card Poker

Ante and Play against the dealer, with one deck shuffled with `crypto.getRandomValues` for every hand. You see your three cards, then match the Ante to play, or fold. The dealer needs Queen high to qualify. If it misses, the Ante pays 1:1 and the Play bet comes back; if it qualifies, the better hand wins both bets at 1:1 and a tie returns both. A straight beats a flush, and A-2-3 is the lowest straight.

Every hand played gets the Ante Bonus: straight flush 5:1, three of a kind 4:1, straight 1:1. Pair Plus pays 40, 30, 6, 4 and 1 to 1 on the player's hand alone, or 3 to 1 on a flush under the Low flush pay table in the settings. Checking all 407,170,400 deals gives the published house edges: 3.37% of the Ante with the best strategy, 2.32% on Pair Plus and 7.28% under Low flush.

The 6-Card Bonus takes up to $100 on the best five-card hand among your three cards and the dealer's three, whether you play or fold: royal flush 1000:1, straight flush 200:1, four of a kind 100:1, full house 20:1, flush 15:1, straight 10:1, three of a kind 7:1. Counting all 20,358,520 six-card deals gives its 8.56% house edge.

An optional hint gives the strategy (play Queen-6-4 or better, fold anything less) on the banner and on the button it picks. The hand and its stake are saved before the first card, and the decision and the Play bet before the dealer's cards, so a reload brings the same cards back to the decision or settles a hand already decided.

Keys: `Space` or `Enter` deal or play, `1` to `6` chips, `A` Ante, `S` Pair Plus, `B` 6-Card Bonus, `P` play, `F` fold, `Z` or `Backspace` undo, `C` clear, `D` double, `R` rebet, `M` sound.

### Table 7 · Craps

The whole layout is here: Pass and Don't pass with odds up to 3, 4 and 5 times, Come and Don't come moving to their numbers with their own odds, Place 4 to 10, the Field (2 pays double, 12 triple), the four Hardways and the one-roll bets in the middle. Once a point is on, a come bet can be put straight on any number and take odds there. Seventeen hop bets win on one roll of their pair of dice, at 15 or 30 to 1.

The Fire Bet, up to $25, counts the different points a new shooter makes before the seven out. Four points pay 24 to 1, five pay 249 to 1 and all six pay 999 to 1, and each point lights up on the layout as it is made. An exact count over every shooter gives the Fire Bet a 20.76% edge.

Line bets go down before a point and come bets after. Place bets, Hardways and the odds behind a come bet are off on the come-out. A pass or come bet with a point stays until it is decided; other bets come down with a right-click. The dice come from `crypto.getRandomValues`, the puck marks the point and the last rolls sit beside the dice. Worked out exactly from the 36 rolls, every bet's house edge matches the published one: Pass 1.41%, Don't pass 1.36%, odds 0%.

While bets stand on the layout the round stays open and the other tables wait. The bets, the new money and the dice are saved before the dice are shown.

Keys: `Space` or `Enter` roll, `1` to `6` chips, `P` Pass line, `F` Field, `H` hop bets, `Z` or `Backspace` undo, `C` clear, `R` rebet, `M` sound.

### Table 2 · Casino Hold'em

Your two cards against the dealer's, from one deck shuffled for every hand. After your cards and the flop you call with twice the Ante or fold. The dealer qualifies with a pair of fours. If it misses, the Ante pays by your hand and the Call comes back. If it qualifies, the best five of seven cards win the Ante by your hand (up to 100 to 1 for a royal flush) and the Call at 1 to 1.

The AA Bonus pays up to 100 to 1 for a pair of aces or better among your two cards and the flop, whether you call or fold. Counting all 2,598,960 five-card hands confirms its 6.26% house edge. All nine cards and the stake are saved before the first card, and the decision and the Call before the turn; a reload brings the same flop back to the decision or settles a hand already decided.

Keys: `Space` or `Enter` deal or call, `1` to `6` chips, `A` Ante, `B` AA Bonus, `L` call, `F` fold, `Z` or `Backspace` undo, `C` clear, `D` double, `R` rebet, `M` sound.

### Slot 5 · Slot machine

An original machine with five reels, three rows and 20 lines. Its symbols are sevens, diamonds, bells, horseshoes and card ranks, and every reel is stopped with `crypto.getRandomValues`. In the settings the card ranks can turn into watermelons, grapes, lemons and cherries. Only the pictures change; the sevens, the pays and the return stay the same.

Five sevens on a line pay 1,000 times the line bet, the top prize, above five wilds at 750. The wild stands in for every symbol except the star. Stars pay anywhere, and three or more give ten free spins at triple pay, drawn together with the paid spin. The reel strips and pays return 95.82% over the long run, confirmed by counting all 33,554,432 stops of the reels, and free spins come about once in 140 paid spins.

A chip from $1 to $100 sets the bet on each of the 20 lines, and the total sits on the bet plate as the pit's chips. The spin, its free spins and the stake are saved before the reels turn, so a reload settles the same spin. Autoplay runs 10, 25, 50 or 100 spins. It stops early at a loss limit or on a big win (both counted in total bets), when free spins start, when the balance cannot pay for the next spin, or when you press Stop. It is never saved, so a reload always stops it.

Keys: `Space` or `Enter` spin or stop autoplay, `A` autoplay, `1` to `6` bet per line, `M` sound.

### Poker 11 · Video poker

Three games, each dealing five cards from one deck shuffled with `crypto.getRandomValues` for every hand. You hold any of them and draw once. In all three a natural royal flush pays 800 a coin when five coins are bet.

There are four pay tables. Jacks or Better comes as 9/6 (full house 9, flush 6) and as 8/5. Double Bonus 9/7/5 pays 160 for four aces and 80 for four twos, threes or fours. In Deuces Wild every two is wild, four deuces pay 200 and three of a kind is the lowest paying hand. Counting the best hold of all 2,598,960 deals gives the exact returns with five coins: 99.54%, 97.30%, 99.11% and 99.73%.

A chip from $1 to $500 sets the coin, *Bet one* counts one to five coins and *Bet max* bets five and deals. The strategy hint is exact: your device works out the hold with the best average return from every possible draw of all 32 holds. *All holds* lists the 32 with their value per coin, best first, and holds the one you pick. Pick a different hold and it tells you what you gave up. The statistics show how often your hold was the best one and what the others cost on average, in dollars.

The hand, the five cards of its draw and the stake are saved before the first card, and the hold before the new cards are turned. A reload brings the same hand back to the hold, or settles one already drawn.

Keys: `Space` or `Enter` deal or draw, `1` to `5` hold a card, `1` to `6` coin value between hands, `H` all holds, `B` bet one, `X` bet max, `M` sound.

### Table 18 · Sic Bo

Three dice and a single roll decide every bet on the layout: Small and Big, Odd and Even, the fourteen totals from 4 to 17, the six triples and Any triple, the six doubles, the fifteen two-dice combinations and the six single numbers. The pay table is the classic one. Totals pay from 6 to 1 up to 60 to 1, a triple 180 to 1, Any triple 30 to 1, a double 10 to 1 and a combination 5 to 1, and a single number pays 1, 2 or 3 to 1 for each die that shows it. Small, Big, Odd and Even lose to any triple.

All 52 bets are checked against the rules on each of the 216 rolls, and their house edges match the published ones, from 2.78% on Small and Big to 18.98% on the totals 9 and 12. After each roll every winning spot lights up, losing chips are swept away and winners are paid beside their stake. The last rolls beside the dice mark small, big and triples.

The bets, the stake and the dice are saved before the dice show, so a reload settles the same roll. The statistics chart the last 500 rolls by total, by single number and by Small, Big, Odd, Even and triples, each bar marked with its exact chance and the rolls since it last came.

Keys: `Space` or `Enter` roll, `1` to `6` chips, `S` Small, `B` Big, `I` statistics, `Z` or `Backspace` undo, `C` clear, `R` rebet, `M` sound.

### Keno 80 · Keno

Mark up to ten of the eighty numbers on the ticket, or let *Quick pick* do it. The machine draws twenty balls one by one with `crypto.getRandomValues` and lights each mark it catches. Every count of marks from 1 to 10 has its own pay table, shown in dollars for your bet beside the board, and ten marks pay even when none is caught.

Each pay table is checked with whole-number counts over all 3,535,316,142,212,174,320 possible draws. Three to ten marks return between 91.91% and 92.96%. Because the pays are whole dollars, one mark returns 75% and two marks 90.19%.

A chip from $1 to $100 sets the bet on a game, and the ticket stays marked for the next one. Multi-race plays the same ticket for 1, 5, 10 or 20 draws in a row: every draw is paid for, drawn and saved before the first ball, shown in turn with its catch and the winnings so far, and the lot is paid together. Since the ticket, the bet and every ball of every draw are saved first, a reload settles the same game and shows its last draw.

Keys: `Space` or `Enter` play, `1` to `6` bet, `D` draws, `Q` quick pick, `C` clear, `M` sound.

### Wheel 54 · Big Six

A money wheel of 54 segments: 24 of $1, 15 of $2, 7 of $5, 4 of $10, 2 of $20, a Joker and the pit's logo, each value spread around the wheel. The segment is drawn with `crypto.getRandomValues`, and the wheel turns four times or more before it slows to a stop under the pointer. There are seven bets. A dollar symbol pays its number to 1, the Joker and the logo 40 to 1. Each bet is checked on all 54 segments, and its house edge matches the published one, from 11.11% on $1 to 24.07% on the Joker and the logo.

The winning spot lights up, losing chips are swept away, winners are paid beside their stake, and the last spins line up beside the banner in the colours of the wheel. The bets, the stake and the segment are saved before the wheel turns; a reload settles the same spin and shows the wheel where it stopped. The statistics chart the last 500 spins by symbol, each bar marked with its share of the wheel and the spins since it last came.

Keys: `Space` or `Enter` spin, `1` to `6` chips, `I` statistics, `Z` or `Backspace` undo, `C` clear, `R` rebet, `M` sound.

### Table 13 · Red Dog

An eight-deck shoe, shuffled with `crypto.getRandomValues` for every hand, deals two cards face up. The spread is the number of ranks between them, with the ace always high, and a ladder of the thirteen ranks lights the ones in between. You raise to double the Ante or call, and the third card is dealt. If it falls between the first two, both bets are paid by the spread: 5 to 1 for a spread of 1, 4 to 1 for 2, 2 to 1 for 3 and even money from 4 to 11. A card of either rank loses.

Two ranks in a row are a push, with no third card. A pair always draws a third card and cannot be raised; it pays 11 to 1 if it makes three of a kind and is a push otherwise. Counting every three-card deal from the 416-card shoe gives a house edge of 2.75% of the Ante when you raise every spread of 7 or more, which is the best strategy, and 7.88% if you never raise. The optional strategy hint says which to do.

All three cards and the stake are saved before the first card, and the decision and the Raise before the third. A reload brings the same cards back to the decision, or settles a hand already decided.

Keys: `Space` or `Enter` deal or call, `1` to `6` chips, `A` Ante, `R` raise or rebet, `C` call or clear, `Z` or `Backspace` undo, `D` double, `M` sound.

### Drop 16 · Peg board

Drop a ball down 8, 12 or 16 rows of pegs at low, medium or high risk. At every row it bounces left or right with an even chance drawn by `crypto.getRandomValues`, and the slot it lands in pays its multiple of the bet. Low risk pays something back on most drops. High risk pays little in the middle and up to 1000 times the bet at the edges of the 16-row board.

The pay tables are this machine's own. Each return is counted over every way down a board (256, 4,096 or 65,536 of them) and checked again path by path, and they run from 96.88% to 97.25%. A chip from $10 to $5,000 sets the bet on each ball, so every multiple with one decimal pays whole dollars.

You can drop 1, 5, 10 or 20 balls at a time. Every ball's way down is drawn and saved before the first one falls. Each lights the pegs it meets and the slot it lands in, and they are paid together. With the board, the bet and every path saved first, a reload settles the same drop.

Keys: `Space` or `Enter` drop, `1` to `6` bet, `B` balls, `W` rows, `K` risk, `M` sound.

### Table 4 · Fan-Tan

The croupier's pile holds 41 to 104 beads, drawn with `crypto.getRandomValues`. The bowl is lifted, the beads are taken away four at a time, and what is left, one to four, is the winning number. Each number is left by sixteen of the sixty-four piles.

There are thirty-eight bets: Fan on one number at 3 to 1; Kwok on the two numbers at a corner, and Odd and Even, at 1 to 1; Sheh Sam Hong on three numbers at 1 to 3; twelve Nim that win on one number at 2 to 1 and are returned on another; and twelve Nga Tan that win on two numbers at 1 to 2 and are returned on a third.

Every win is paid its odds less a 5% commission, to the cent. The whole dollars are paid at once and the change waits in the box beside the plaque for a later win. Checked over every result, the house edge is 3.75% on Fan, 2.50% on Nim, Kwok, Odd and Even, and 1.25% on Nga Tan and Sheh Sam Hong.

The spots the number wins light up and their stacks grow to what they return, the spots returned are marked, losing chips are swept away, and the last results line up above the layout in each number's colour. The bets, the stake and the pile are saved before the bowl is lifted; a reload settles the same round and shows the beads counted.

Keys: `Space` or `Enter` open, `1` to `6` chips, `O` Odd, `E` Even, `Z` or `Backspace` undo, `C` clear, `D` double, `R` rebet, `M` sound.

## One pit

All tables share one balance, so chips won at Table 37 can be played at Table 21. In browsers that support it, a single Web Lock across every page and tab guards the balance, so a hand at one table and a spin at another can never overwrite each other. Without that API each tab plays its own session balance and says so.

Only one round is open at a time. An unfinished hand or spin is saved before it is played, so a reload, a crash, a closed tab or a trip back to the lobby picks it up again with the same cards or the same result. Until it is played out its stake stays on that table: the lobby marks the table, and the other tables wait instead of spending it.

Every table bets with the same clay chips, and each value keeps one colour wherever it appears, in a tray, on the felt or in a payout: $1 white, $5 red, $10 brown, $25 green, $50 orange, $100 black, $500 purple, $1K yellow, $5K blue, $25K pink, $100K silver, and All-in bordeaux. Each table offers its own tray of them. Table 21 starts at $100; Table 37, Table 9, Table 7, Table 2, Table 18, Table 4 and Wheel 54 at $5; Table 3 and Table 13 at $10. Slot 5 has a chip for each line from $1, Poker 11 a coin from $1, Keno 80 a bet from $1 and Drop 16 a bet from $10.

The lobby shows the balance, every table with its rules and limits, and the settings the whole pit shares. *Add play money* only adds free chips. *Your play* reads each table's own statistics and lists its rounds, what it took and paid back, the net and the return for every dollar staked, with the pit's total. *Download a backup* writes the balance, every table's statistics and settings, the last bets and any unfinished round to one JSON file. *Restore from a file* checks that the file is a ThePit backup, asks first, and replaces everything under the account lock, so no table can be in the middle of a round while it does.

There are five cloths, Emerald, Midnight, Bordeaux, Onyx and Amethyst, each with its own card back at every card table. The cloth and the language, English or Turkish, follow the player from the lobby to every table and back. A first visit opens in the first of the browser's languages that the pit speaks, and in English when it speaks none of them. Every page has an address in each language, its own address for English and the same with `?lang=tr` for Turkish. Opened at one, the page shows that language; switched to another, it shows that language's address, so a copied address opens the page as it was. The pages and `sitemap.xml` give search engines both addresses of every page.

The pit installs as one app, with one manifest and one offline cache for the lobby and every table. Updates wait until no round is in play and never force another open tab to reload. It fits screens from 320 px phones to large desktops, and supports keyboard play, keeps focus inside open dialogs, leaves zoom available and respects reduced motion. The sounds are local Ogg Vorbis samples with AAC (`.m4a`) copies for Safari, and the font is a WOFF2 family bundled under the OFL.

## Privacy

ThePit has no accounts, analytics, cookies or trackers, and it talks to no server beyond loading its own files. Settings, statistics, results history, the play-money balance and any unfinished round are kept in your browser's `localStorage` and never leave your device; clearing the site's data resets them. The online version is hosted on GitHub Pages, which may log visits as described in [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The site is registered with Google Search Console, which only reports how the pages appear in Google's results: nothing on the pages runs for it, and a visit tells Google nothing.

## Verify

The core test suite uses only Node's built-in test runner (Node.js 22.12 or newer); there is nothing to install:

```bash
npm test                 # node --test "tests/**/*.test.js" "tests/**/*.test.cjs"
```

The suite currently runs 976 deterministic cases. It covers every table's engine, rules, payouts and strategy charts (baccarat's odds against an exhaustive count of every coup an eight-deck shoe can deal, Three Card Poker's against every one of its 407,170,400 deals and its 6-Card Bonus against all 20,358,520 six-card deals, the blackjack side bets against every draw of a full shoe, the slot machine's against all 33,554,432 stops of its reels, every craps bet against the 36 rolls of two dice and the Fire Bet against every shooter, the AA Bonus against all 2,598,960 five-card hands, video poker's best play in each of its three games against every one of its 2,598,960 deals, every Sic Bo bet against the 216 rolls of three dice, every keno pay table against all 3,535,316,142,212,174,320 draws, every Big Six bet against the 54 segments of the wheel, Red Dog against every deal of three cards from its 416-card shoe, every peg board against each of its 256, 4,096 or 65,536 ways down, and every Fan-Tan bet against the four results), a pit-wide economy check that every table settles in whole dollars and accounts for every dollar staked over thousands of seeded rounds, that long runs return what the exact odds say and that whole-dollar rounding costs exactly what the rules texts say, the shared wallet and its Web Locks, the one-round-at-a-time rule, saved-state validation, translation parity on every page, a locale of its own and a button on every page for each language, the service worker and its safe updates, the complete offline shell of the lobby and every table, the address of every page in each language that the pages and the sitemap give search engines, the language a page opens in from its address, a saved choice or the browser's languages, the lobby's structured description of the pit, the browser suites' failure evidence and how they fill a profile, the one random source the table engines share, one control to a label and a chosen state on every radio button in every page, and plain keyboard punctuation in every file. GitHub Actions runs it on Node 22, 24 and 26 for every push and pull request, and publishes a push to `main` on GitHub Pages only after it has passed on all three and the browser suite below has passed as well.

The real-browser suite adds 464 Chromium tests: `file://` play, the shared balance between the lobby and every table, rounds resumed after reloads and closed tabs, offline PWA reloads, multiple tabs, keyboard use, both languages, the address of each language and a first visit in the browser's language, every page switched from one language to the other reading word for word as it does when opened in it, with no phrase left in English and nothing in the console, no word in any top bar running under another even at the largest balance, screen sizes from 320 px to 1920 px, and every control within reach at twelve screen sizes on every table but Table 21, whose page scrolls instead. Puppeteer is declared as a development-only dependency in `package.json` and pinned with everything it pulls in by `package-lock.json`; the pit itself never loads it:

```bash
npm ci                   # also downloads the Chrome build Puppeteer drives
npm run test:browser
```

The same suites run in Firefox with `PIT_BROWSER=firefox npm run test:browser`; `PIT_BROWSER_PATH` names the binary when it is not `/usr/bin/firefox`. Puppeteer drives Firefox through WebDriver BiDi, which cannot turn motion on or the network off for one page, so Firefox starts with reduced motion and skips the 29 scenes that need either: 435 run there.

When a browser test fails, its error ends with the folder that keeps the evidence, by default under the system's temporary folder in `thepit-failures/` (set `PIT_FAILURES_DIR` to move it): a full-page screenshot, the page's markup, and `report.json` with the test's name, the error, the page's address, viewport, focus, open dialogs, `localStorage` and `sessionStorage`, and its last 200 console lines, page errors, failed requests and navigations. A failure that comes once in many runs can be studied from it afterwards.

GitHub Actions runs the Chromium suite for every push and pull request as well, split by file into eight parts that run at the same time (`--test-shard`). Each part installs from `package-lock.json` with `npm ci`, and a part that fails keeps the evidence folder of its failed scenes with the run, as an artifact named after the part. Each scene fills its empty profile from `tests/browser/seed.cjs`, which writes the saved values from a loaded page of the same origin, the icon beside the page under test, before that page opens: values written by a script that runs as a document starts were now and then lost in Chromium on a busy runner.

## Development

There is no build step: edit a file and reload the page. Whenever a change touches a file the pit ships, bump `CACHE_VERSION` in `sw.js` so that installed copies pick up the new version; the update waits until no round is in play. `tools/generate-card-audio.sh` rebuilds the card-table samples in `shared/audio/` and `tools/generate-roulette-audio.sh` the roulette ones, with ffmpeg; `tools/generate-icons.sh` rebuilds the install icons from `icon.svg` with rsvg-convert and ImageMagick, `node tools/sync-brand-marks.cjs` redraws each table's header mark from its `icon.svg`, and `node tools/generate-social-preview.cjs` draws `assets/social-preview.jpg` from the lobby with Puppeteer and ImageMagick, so run it after adding a table.

A new table lives in its own folder under `games/`. It loads `shared/css/pit.css` and `shared/css/table.css` before its own stylesheet, `shared/js/pit.js` and `shared/js/i18n.js` first and `shared/js/pwa.js` last, adds its own words with `I18n.define()` (a word the pit already has can never be redefined), keeps its own data under `pit.<table>.*`, and joins `Pit.TABLES`, the lobby and the cache list in `sw.js`. Its engine draws and shuffles with `PitRandom` from `shared/js/random.js`, which the page loads just before it.

## Files

```
index.html                 the lobby
lobby/                     lobby look, its own words (EN/TR) and behaviour
shared/js/pit.js           what every page shares: the wallet, its lock, the cloth
shared/js/i18n.js          the language engine and the words every page shares (EN/TR)
shared/css/pit.css         the look every page shares: font, cloths, top bar, dialogs
shared/css/table.css       the look every table shares: sound, mixer, rule profiles, chips, buttons
shared/css/cards.css       the look of a playing card, with a back for every cloth
shared/js/cards.js         the card maker every card table draws its cards with
shared/js/card-sound.js    card, chip and shuffle sounds with Web Audio cues for card tables
shared/js/chips.js         the pit's one chip palette, the clay chip drawn at every table and its name
shared/js/random.js        the table engines' unbiased draws from crypto.getRandomValues and their shuffle
shared/css/chip-tables.css the look the chip tables share: frame, dialogs, tray, stacks, bet tools
shared/audio/              the card-table samples (Ogg + AAC)
shared/js/pwa.js           optional service-worker registration and safe updates
shared/fonts/              local WOFF2 interface font + OFL license
games/blackjack/           Table 21: page, look, engine, rules, strategy coach
games/roulette/            Table 37: page, look, engine, layout, wheel, sounds
games/baccarat/            Table 9: page, look, engine, saved state
games/threecard/           Table 3: page, look, engine, saved state
games/slot/                Slot 5: page, look, engine, saved state
games/craps/               Table 7: page, look, engine, saved state
games/holdem/              Table 2: page, look, engine, saved state
games/videopoker/          Poker 11: page, look, engine, saved state
games/sicbo/               Table 18: page, look, engine, saved state
games/keno/                Keno 80: page, look, engine, saved state
games/bigsix/              Wheel 54: page, look, engine, saved state
games/reddog/              Table 13: page, look, engine, saved state
games/pegboard/            Drop 16: page, look, engine, saved state
games/fantan/              Table 4: page, look, engine, saved state
manifest.json              installable PWA metadata
sitemap.xml                the lobby and every table in both languages, for search engines
sw.js                      offline cache for the whole pit (only used over http)
icon.svg                   app icon (apple-touch-icon.png: iOS home-screen PNG)
assets/icons/              PNG install icons (192, 512 and a maskable 512)
assets/social-preview.jpg  1200×630 link-preview image
tools/                     reproducible local audio, icon, header-mark and preview generators
tests/                     dependency-free tests for every table, the lobby and the site
tests/browser/             real-browser suites (Puppeteer, development only)
.github/workflows/         continuous integration for both suites and the Pages publish
.github/dependabot.yml     a monthly pull request for newer versions of those actions
package.json               test scripts + dev-only Puppeteer (not needed to play)
package-lock.json          the exact Puppeteer and its dependencies the browser suites install
CHANGELOG.md               release notes
LICENSE                    GNU Affero General Public License v3
```

## Disclaimer

ThePit is a free collection of casino table simulations, made for entertainment, for practising basic strategy and as a portfolio project.

It uses play money only. Chips and balances have no cash value: they cannot be bought, sold or exchanged for money or prizes, and *Add play money* only adds free chips. ThePit is not a gambling service. It offers no real-money play, does not promote gambling and is not intended for any unlawful or harmful use.

The strategy coach teaches textbook basic strategy for learning, and every spin and every hand is independent. Neither the coach, the statistics nor any result is a guide to real-money play. Like other simulated casino games, ThePit is meant for adults, not minors.

ThePit is not affiliated with any casino; the Las Vegas, Atlantic City, European and French rules only describe common rule sets. The software is provided as is, without warranty of any kind, and the author accepts no liability for its use; see sections 15 and 16 of the [license](LICENSE). You are responsible for following the laws that apply where you live.

If gambling is causing problems for you or someone close to you, please seek help.

## License

Copyright (C) 2026 abel0x

ThePit is free software: you can redistribute it and/or modify it under the terms of the [GNU Affero General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.

The bundled interface font is licensed separately under the SIL Open Font License 1.1 ([`shared/fonts/OFL.txt`](shared/fonts/OFL.txt)).
