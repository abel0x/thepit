/* ThePit · Copyright (C) 2026 abel0x
   SPDX-License-Identifier: AGPL-3.0-or-later
   Free software with ABSOLUTELY NO WARRANTY; see LICENSE for the terms. */
/* =========================================================
   Table 21: the table
   Betting, the deal, the dealer and settlement, all on this device. The
   shoe is shuffled with crypto.getRandomValues.
   ========================================================= */
(function () {
  "use strict";

  var global = window;
  var Engine = global.BlackjackEngine;
  if (!Engine) throw new Error("BlackjackEngine must load before game.js");
  var Rules = global.TableRules;
  if (!Rules) throw new Error("TableRules must load before game.js");
  var BetChipStack = global.BetChipStack;
  if (!BetChipStack) throw new Error("BetChipStack must load before game.js");
  var Chips = global.ChipArt;
  if (!Chips) throw new Error("ChipArt must load before game.js");
  var Strategy = global.BlackjackStrategy;
  if (!Strategy) throw new Error("BlackjackStrategy must load before game.js");
  var RoundStore = global.RoundStore;
  if (!RoundStore) throw new Error("RoundStore must load before game.js");
  var Pit = global.Pit;
  if (!Pit) throw new Error("Pit must load before game.js");
  var PitCards = global.PitCards;
  if (!PitCards) throw new Error("PitCards must load before game.js");
  var SideBets = global.SideBets;
  if (!SideBets) throw new Error("SideBets must load before game.js");
  var CardCount = global.CardCount;
  if (!CardCount) throw new Error("CardCount must load before game.js");

  var buildShoe = Engine.buildShoe;
  var shuffle = Engine.shuffle;
  var cardValue = Engine.cardValue;
  var handValue = Engine.handValue;
  var isBlackjack = Engine.isBlackjack;
  var payoutFor = Engine.payoutFor;

  /* ---------------- Persistence ---------------- */
  // The bankroll and the cloth belong to the whole pit (shared/js/pit.js);
  // everything else here belongs to this table.
  var KEYS = {
    bankroll: Pit.KEYS.bankroll,
    stats: Pit.gameKey("blackjack", "stats"),
    settings: Pit.gameKey("blackjack", "settings"),
    sound: Pit.gameKey("blackjack", "sound"),
    audio: Pit.gameKey("blackjack", "audio"),
    round: Pit.roundKey("blackjack")
  };
  function load(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  /* ---------------- State ---------------- */
  var DEFAULT_SETTINGS = Rules.applyProfile({
    theme: Pit.DEFAULT_THEME,
    animationSpeed: "normal",
    coach: "off",
    count: "off"
  }, "atlanticCity");
  var DEFAULT_STATS = {
    hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, strategyDecisions: 0, strategyCorrect: 0,
    sideWagered: 0, sideReturned: 0, countChecks: 0, countCorrect: 0, wagered: 0, returned: 0
  };
  var START_BANKROLL = Pit.START_BANKROLL;
  var MIN_BET = 100;            // smallest chip on this table
  var MAX_BANKROLL = Pit.MAX_BANKROLL;
  var PENETRATION = 0.75;        // reshuffle once 75% of shoe is dealt
  var ROUND_CARD_RESERVE = 60;   // never begin a round close to exhausting the shoe
  var ALLOWED_DECKS = [1, 2, 6, 8];
  var ALLOWED_THEMES = Pit.THEMES;
  var ALLOWED_ANIMATION_SPEEDS = ["fast", "normal", "cinematic"];
  var ALLOWED_COACH_MODES = ["off", "feedback", "hints"];
  var ANIMATION_SCALES = { fast: 0.65, normal: 1, cinematic: 1.35 };

  function safeCount(value) {
    value = Math.floor(Number(value));
    return isFinite(value) && value >= 0 ? value : 0;
  }
  var normalizeBankroll = Pit.normalizeBankroll;
  function normalizeSettings(value) {
    value = value && typeof value === "object" ? value : {};
    var decks = safeCount(value.decks);
    var theme = typeof value.theme === "string" ? value.theme : DEFAULT_SETTINGS.theme;
    var animationSpeed = typeof value.animationSpeed === "string" ? value.animationSpeed : DEFAULT_SETTINGS.animationSpeed;
    var explicitProfile = Rules.isProfile(value.ruleProfile) ? value.ruleProfile : null;
    var settings = {
      ruleProfile: "custom",
      hitSoft17: value.hitSoft17 === true,
      decks: ALLOWED_DECKS.indexOf(decks) !== -1 ? decks : DEFAULT_SETTINGS.decks,
      dealerHoleCard: value.dealerHoleCard !== false,
      dealerPeeks: value.dealerPeeks !== false,
      surrender: value.surrender !== false,
      doubleRule: value.doubleRule === "hard9to11" ? "hard9to11" : "any",
      doubleAfterSplit: value.doubleAfterSplit !== false,
      maxHands: value.maxHands === 2 ? 2 : 4,
      theme: ALLOWED_THEMES.indexOf(theme) !== -1 ? theme : DEFAULT_SETTINGS.theme,
      animationSpeed: ALLOWED_ANIMATION_SPEEDS.indexOf(animationSpeed) !== -1 ? animationSpeed : DEFAULT_SETTINGS.animationSpeed,
      coach: ALLOWED_COACH_MODES.indexOf(value.coach) !== -1 ? value.coach : DEFAULT_SETTINGS.coach,
      count: CardCount.MODES.indexOf(value.count) !== -1 ? value.count : DEFAULT_SETTINGS.count
    };
    if (explicitProfile) Rules.applyProfile(settings, explicitProfile);
    // A no-hole-card table cannot perform an American peek. Keep malformed or
    // older saved preferences internally consistent before profile detection.
    if (!settings.dealerHoleCard) settings.dealerPeeks = false;
    if (!explicitProfile) settings.ruleProfile = Rules.detectProfile(settings);
    return settings;
  }
  function normalizeStats(value) {
    value = value && typeof value === "object" ? value : {};
    return {
      hands: safeCount(value.hands),
      wins: safeCount(value.wins),
      losses: safeCount(value.losses),
      pushes: safeCount(value.pushes),
      blackjacks: safeCount(value.blackjacks),
      strategyDecisions: safeCount(value.strategyDecisions),
      strategyCorrect: Math.min(safeCount(value.strategyCorrect), safeCount(value.strategyDecisions)),
      sideWagered: safeCount(value.sideWagered),
      sideReturned: safeCount(value.sideReturned),
      countChecks: safeCount(value.countChecks),
      countCorrect: Math.min(safeCount(value.countCorrect), safeCount(value.countChecks)),
      // Every dollar staked on a round, side bets and insurance included,
      // and every dollar it paid back.
      wagered: safeCount(value.wagered),
      returned: safeCount(value.returned)
    };
  }

  // The cloth belongs to the whole pit; the other settings belong to this table.
  function loadSettings() {
    var settings = normalizeSettings(load(KEYS.settings, DEFAULT_SETTINGS));
    settings.theme = Pit.normalizeTheme(load(Pit.KEYS.theme, null));
    return settings;
  }

  var state = {
    bankroll: normalizeBankroll(load(KEYS.bankroll, START_BANKROLL)),
    stats: normalizeStats(load(KEYS.stats, DEFAULT_STATS)),
    settings: loadSettings(),
    shoe: [],
    discarded: 0,
    discardTrayCount: 0,
    bet: 0,
    lastBet: 0,
    phase: "betting",       // betting | dealing | insurance | player | dealer | payout
    dealer: { cards: [], hideHole: true },
    hands: [],              // [{cards, bet, done, doubled, splitAces, result, payoutAmount}]
    active: 0,
    pendingDeal: [],        // opening cards already drawn, still to be laid out
    insurance: 0,
    insuranceMode: null,
    evenMoney: false,
    pendingPayoutVisual: false,
    roundStakeLimit: 0,
    // Perfect Pairs and 21+3 on the felt between hands, those of the last
    // round, and where the next chip goes: "main", "pairs" or "trio".
    sideBets: { pairs: 0, trio: 0 },
    lastSideBets: { pairs: 0, trio: 0 },
    betTarget: "main",
    // The side bets of the round in play: { stakes, returned, lines },
    // returned null until the opening cards settle them.
    side: null,
    busy: false
  };

  // A round owns the shared account until its settlement is finished. Web Locks
  // work across tabs without a server, including file:// in supporting browsers.
  // If unavailable, use a separate session balance instead of unsafe shared writes.
  var sharedAccount = !!(navigator.locks && navigator.locks.request);
  var accountPending = false;
  var accountHeld = false;
  var releaseRoundAccount = null;
  function loadAccount(key, fallback) {
    if (sharedAccount) return load(key, fallback);
    try {
      var value = sessionStorage.getItem(Pit.sessionKey(key));
      return value == null ? fallback : JSON.parse(value);
    } catch (e) { return fallback; }
  }
  function saveAccount(key, value) {
    if (sharedAccount) save(key, value);
    else {
      try { sessionStorage.setItem(Pit.sessionKey(key), JSON.stringify(value)); } catch (e) {}
    }
  }
  function removeAccount(key) {
    try {
      if (sharedAccount) localStorage.removeItem(key);
      else sessionStorage.removeItem(Pit.sessionKey(key));
    } catch (e) {}
  }
  function readAccountState() {
    state.bankroll = normalizeBankroll(loadAccount(KEYS.bankroll, state.bankroll));
    state.stats = normalizeStats(loadAccount(KEYS.stats, state.stats));
  }
  function syncIdleAccount() {
    if (state.phase !== "betting" || state.busy || accountHeld || accountPending) return;
    readAccountState();
    renderBankroll(true);
    renderStats();
    updateControls();
  }
  function withAccount(action, holdForRound, patience) {
    if (accountHeld) return Promise.resolve(action());
    if (accountPending) return Promise.resolve(false);
    accountPending = true;
    updateControls();
    var started = false;
    var lockTimer = null;
    async function run(lock) {
      clearTimeout(lockTimer);
      accountPending = false;
      if (!lock) { toastKey("accountBusy", "lose"); updateControls(); return false; }
      started = true;
      accountHeld = true;
      readAccountState();
      var finished = holdForRound ? new Promise(function (resolve) { releaseRoundAccount = resolve; }) : null;
      try {
        var result = await action();
        if (finished && state.phase !== "betting") await finished;
        return result;
      } finally {
        releaseRoundAccount = null;
        accountHeld = false;
        updateControls();
      }
    }
    if (!sharedAccount) return run(true);
    // Short writes wait their turn. If another tab holds an unfinished hand,
    // the table says so after a short wait instead of leaving its controls hanging.
    var controller = new AbortController();
    lockTimer = setTimeout(function () { controller.abort(); }, patience || 700);
    return navigator.locks.request(Pit.LOCK_NAME, { signal: controller.signal }, run).catch(function (error) {
      clearTimeout(lockTimer);
      if (started) throw error;
      if (error.name === "AbortError") {
        accountPending = false;
        toastKey("accountBusy", "lose");
        updateControls();
        return false;
      }
      sharedAccount = false;
      toastKey("temporaryAccount", "");
      return run(true);
    });
  }

  /* ---------------- DOM ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    bankroll: $("bankroll"),
    currentBet: $("currentBet"),
    betStack: $("betStack"),
    payoutStack: $("payoutStack"),
    dealerHand: $("dealerHand"),
    dealerScore: $("dealerScore"),
    playerHands: $("playerHands"),
    playerScore: $("playerScore"),
    banner: $("banner"),
    bannerText: $("bannerText"),
    toast: $("toast"),
    insuranceOverlay: $("insuranceOverlay"),
    dealerLine: $("dealerLine"),
    resultBadge: $("resultBadge"),
    balancePill: $("balancePill"),
    shoe: document.querySelector(".shoe"),
    shoeCards: $("shoeCards"),
    shoeCount: $("shoeCount"),
    shoeMouth: document.querySelector(".shoe-mouth"),
    discardTray: $("discardTray"),
    discardStack: $("discardStack"),
    discardCount: $("discardCount"),
    tableFelt: document.querySelector(".table-felt"),
    sideSpots: [].slice.call(document.querySelectorAll("[data-side-bet]")),
    countBadge: $("countBadge"),
    countModal: $("countModal"),
    countAnswer: $("countAnswer"),
    btn: {
      clear: $("btnClear"), deal: $("btnDeal"), rebet: $("btnRebet"),
      hit: $("btnHit"), stand: $("btnStand"), double: $("btnDouble"),
      split: $("btnSplit"), surrender: $("btnSurrender"),
      insYes: $("btnInsYes"), insNo: $("btnInsNo"),
      count: $("btnCount")
    }
  };

  // Every chip on the felt breaks down into the pit's own denominations and
  // colours (shared/js/chips.js), the same at every table.
  var CHIP_DENOMS = Chips.DENOMS;

  /* ---------------- Helpers ---------------- */
  var t = function (k, p) { return I18n.t(k, p); };
  function fmt(n) { return n.toLocaleString(I18n.locale()); }
  function wagerLimit() {
    // The account itself can retain every safe integer. Only new wagers are
    // restricted when there is insufficient headroom for a winning return.
    return Math.max(0, Math.min(Engine.MAX_WAGER, Math.floor((MAX_BANKROLL - state.bankroll) / 2)));
  }
  /* ---------------- Side bets ---------------- */
  var SIDE_OUTCOME_WORDS = {
    perfect: "outcomePerfect", coloured: "outcomeColoured", mixed: "outcomeMixed",
    suitedTrips: "outcomeSuitedTrips", straightFlush: "outcomeStraightFlush", trips: "outcomeTrips",
    straight: "outcomeStraight", flush: "outcomeFlush"
  };
  function sideOffered() {
    return SideBets.offered(state.settings.decks);
  }
  function sideTotal() {
    return state.sideBets.pairs + state.sideBets.trio;
  }
  // Everything on the felt before the deal: the bet and the side bets.
  function stakeOnFelt() {
    return state.bet + sideTotal();
  }
  function canFundStake(amount) {
    var committed = state.insurance;
    state.hands.forEach(function (hand) { committed += hand.bet; });
    return amount <= state.bankroll && committed + amount <= state.roundStakeLimit;
  }
  var motionPreference = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)");
  var reducedMotion = !!(motionPreference && motionPreference.matches);
  function updateMotionPreference(event) {
    reducedMotion = event.matches;
    if (reducedMotion) renderBankroll(true);
  }
  if (motionPreference) {
    if (motionPreference.addEventListener) motionPreference.addEventListener("change", updateMotionPreference);
    else if (motionPreference.addListener) motionPreference.addListener(updateMotionPreference);
  }
  function motionTime(ms) {
    if (reducedMotion) return 0;
    return Math.round(ms * (ANIMATION_SCALES[state.settings.animationSpeed] || 1));
  }
  function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, motionTime(ms)); }); }

  function setBanner(text, cls) {
    el.banner.classList.remove("flash-win", "flash-lose");
    if (cls) el.banner.classList.add(cls);
    el.bannerText.removeAttribute("data-i18n");
    el.bannerText.removeAttribute("data-i18n-pick");
    el.bannerText.removeAttribute("data-i18n-amount");
    el.bannerText.textContent = text;
  }
  function setBannerKey(key, cls) {
    setBanner(t(key), cls);
    el.bannerText.setAttribute("data-i18n", key);
  }
  function setRestakeBanner(amount) {
    setBanner(I18n.pick("restake", { amount: fmt(amount) }), "flash-win");
    el.bannerText.setAttribute("data-i18n-pick", "restake");
    el.bannerText.setAttribute("data-i18n-amount", String(amount));
  }

  // A line from the dealer under the dealer's cards, gone after a few seconds.
  var dealerTimer = null;
  function dealerSay(eventKey) {
    if (!el.dealerLine) return;
    var line = I18n.pick(eventKey);
    el.dealerLine.textContent = line;
    el.dealerLine.setAttribute("data-i18n-pick", eventKey);
    el.dealerLine.classList.add("show");
    clearTimeout(dealerTimer);
    dealerTimer = setTimeout(dealerQuiet, 3200);
  }
  function dealerQuiet() {
    clearTimeout(dealerTimer);
    if (!el.dealerLine) return;
    el.dealerLine.classList.remove("show");
    // Once the line has faded it is gone, so a change of language has nothing
    // to write again, and a screen reader nothing to read twice. The slowest
    // fade takes .47 s.
    dealerTimer = setTimeout(function () {
      el.dealerLine.textContent = "";
      el.dealerLine.removeAttribute("data-i18n-pick");
    }, 600);
  }

  // Big centered outcome splash (BLACKJACK / WIN / PUSH / BUST / LOSE) with the
  // round's net amount. It is the single visual verdict: while it shows, the
  // banner below it is visually hidden (still announced) and the dealer stays quiet.
  function signedMoney(amount) {
    return (amount > 0 ? "+" : (amount < 0 ? "-" : "")) + "$" + fmt(Math.abs(amount));
  }
  function renderResultAmount() {
    var amountNode = el.resultBadge && el.resultBadge.querySelector(".result-amount");
    if (amountNode) amountNode.textContent = signedMoney(parseInt(amountNode.getAttribute("data-amount"), 10));
  }
  function showResult(variant, translationKey, amount) {
    if (!el.resultBadge) return;
    el.resultBadge.hidden = false;
    el.resultBadge.innerHTML = '<span class="result-word" data-i18n="' + translationKey + '"></span>' +
      (amount ? '<span class="result-amount" data-amount="' + amount + '"></span>' : "");
    el.resultBadge.querySelector(".result-word").textContent = t(translationKey);
    renderResultAmount();
    dealerQuiet();
    el.resultBadge.className = "result-badge " + variant;
    void el.resultBadge.offsetWidth; // restart animation
    el.resultBadge.classList.add("show");
  }
  function flashBalance() {
    if (!el.balancePill) return;
    el.balancePill.classList.remove("win-flash");
    void el.balancePill.offsetWidth;
    el.balancePill.classList.add("win-flash");
  }
  function hideResult(immediate) {
    if (!el.resultBadge) return;
    if (immediate) {
      el.resultBadge.hidden = true;
      el.resultBadge.className = "result-badge";
      el.resultBadge.textContent = "";
      return;
    }
    el.resultBadge.classList.remove("show");
    el.resultBadge.classList.add("fade");
  }

  var toastTimer = null;
  var toastHideTimer = null;
  var toastContent = null;
  function renderToast() {
    if (toastContent && !el.toast.hidden) el.toast.textContent = toastContent();
  }
  function hideToast() {
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    el.toast.classList.remove("show");
    el.toast.hidden = true;
    toastContent = null;
  }
  function toast(text, cls) {
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    el.toast.hidden = false;
    toastContent = typeof text === "function" ? text : function () { return text; };
    renderToast();
    el.toast.className = "toast " + (cls || "");
    void el.toast.offsetWidth;
    el.toast.classList.add("show");
    toastTimer = setTimeout(function () {
      el.toast.classList.remove("show");
      toastHideTimer = setTimeout(function () { el.toast.hidden = true; }, 300);
    }, 2200);
  }
  function toastKey(key, cls, params) {
    toast(function () {
      var localized = {};
      Object.keys(params || {}).forEach(function (name) {
        var value = params[name];
        localized[name] = typeof value === "function" ? value() : (typeof value === "number" ? fmt(value) : value);
      });
      return t(key, localized);
    }, cls);
  }
  function moneyToast(amount, cls, key) {
    toast(function () {
      return (key ? t(key) + " " : "") + (amount > 0 ? "+" : (amount < 0 ? "-" : "")) + "$" + fmt(Math.abs(amount));
    }, cls);
  }

  /* ---------------- Rendering ---------------- */
  // Cards are drawn by the pit's card maker, shared by every card table.
  var cardAriaLabel = PitCards.label;
  var cardEl = PitCards.create;

  // Measure the real shoe/card positions after layout, then animate from the
  // mouth of the shoe. This stays correct as the table changes size or shape.
  function startCardDeal(cardNode) {
    if (!cardNode) return;
    var target = cardNode.getBoundingClientRect();
    var mouth = el.shoeMouth && el.shoeMouth.getBoundingClientRect();
    var shoe = el.shoe && el.shoe.getBoundingClientRect();
    var sourceX;
    var sourceY;

    if (mouth && mouth.width > 0 && mouth.height > 0) {
      sourceX = mouth.left + mouth.width * .42;
      sourceY = mouth.top + mouth.height * .48;
    } else if (shoe && shoe.width > 0 && shoe.height > 0) {
      sourceX = shoe.left + shoe.width * .4;
      sourceY = shoe.top + shoe.height * .7;
    } else {
      var felt = el.tableFelt.getBoundingClientRect();
      sourceX = felt.left + felt.width * .78;
      sourceY = felt.top + felt.height * .17;
    }

    var dx = sourceX - (target.left + target.width * .5);
    var dy = sourceY - (target.top + target.height * .5);
    var arc = Math.min(18, Math.max(7, Math.abs(dy) * .06));
    var asPx = function (value) { return (Math.round(value * 10) / 10) + "px"; };
    cardNode.style.setProperty("--shoe-x", asPx(dx));
    cardNode.style.setProperty("--shoe-y", asPx(dy));
    cardNode.style.setProperty("--deal-x", asPx(dx));
    cardNode.style.setProperty("--deal-y", asPx(dy));
    cardNode.style.setProperty("--deal-mid-x", asPx(dx * .46));
    cardNode.style.setProperty("--deal-mid-y", asPx(dy * .46 - arc));
    if (!cardNode.classList.contains("deal-ready")) return;
    void cardNode.offsetWidth;
    cardNode.classList.remove("deal-ready");
    cardNode.classList.add("dealing");
  }

  function prepareCardForDiscard(cardNode, index) {
    if (!cardNode || !el.discardTray) return;
    var cardRect = cardNode.getBoundingClientRect();
    var trayRect = el.discardTray.getBoundingClientRect();
    var targetX = trayRect.left + trayRect.width * .5;
    var targetY = trayRect.top + trayRect.height * .48;
    var sourceX = cardRect.left + cardRect.width * .5;
    var sourceY = cardRect.top + cardRect.height * .5;
    var asPx = function (value) { return (Math.round(value * 10) / 10) + "px"; };
    cardNode.style.setProperty("--discard-x", asPx(targetX - sourceX));
    cardNode.style.setProperty("--discard-y", asPx(targetY - sourceY));
    cardNode.style.setProperty("--discard-mid-x", asPx((targetX - sourceX) * .52));
    cardNode.style.setProperty("--discard-mid-y", asPx((targetY - sourceY) * .52 - 12));
    cardNode.style.setProperty("--discard-turn", ((index % 3) - 1) * 2.2 + "deg");
  }

  function renderDealer() {
    el.dealerHand.innerHTML = "";
    state.dealer.cards.forEach(function (c, i) {
      var hidden = state.dealer.hideHole && i === 1;
      var animate = !c._shown; c._shown = true;
      var cardNode = cardEl(c, hidden, animate);
      cardNode.classList.add("dealer-card");
      if (i === 0) cardNode.classList.add("up-card");
      if (i === 1) {
        cardNode.classList.add("hole-card");
        cardNode.style.setProperty("--card-turn", "2.1deg");
        cardNode.style.setProperty("--card-lift", "3px");
      }
      el.dealerHand.appendChild(cardNode);
      startCardDeal(cardNode);
    });
    if (state.dealer.hideHole) {
      el.dealerScore.textContent = state.dealer.cards.length ? Engine.totalLabel([state.dealer.cards[0]], true) : "";
      el.dealerScore.className = "score-chip";
    } else {
      var v = handValue(state.dealer.cards);
      // A lone up-card (no-hole-card tables) is still a live soft count: "1/11".
      el.dealerScore.textContent = state.dealer.cards.length ? Engine.totalLabel(state.dealer.cards, state.dealer.cards.length === 1) : "";
      el.dealerScore.className = "score-chip" +
        (v.total > 21 ? " bust" : (isBlackjack(state.dealer.cards) ? " bj" : ""));
    }
    // The hole card counts once it is turned.
    renderCount();
  }

  function handIsLive(hand) {
    return state.phase !== "dealer" && state.phase !== "payout" && !hand.done && !hand.result;
  }

  // Tags stay compact: a bust shows its red total (the centre badge says
  // "bust"), and a single hand's result is the badge's job. Split hands add
  // their own net result after settlement, which the badge's round total
  // cannot show. "Hand 2" stays in the text for assistive technology only.
  function renderHandTag(tag, hand, idx) {
    var v = handValue(hand.cards);
    var split = state.hands.length > 1;
    var naturalBlackjack = !split && !hand.fromSplit && isBlackjack(hand.cards);
    var bust = v.total > 21;
    var scoreTxt = bust ? String(v.total) : (naturalBlackjack ? "BJ" : Engine.totalLabel(hand.cards, handIsLive(hand)));
    tag.innerHTML = (split ? '<span class="htag-hand">' + t("handLabel") + " " + (idx + 1) + ' · </span>' : "") +
      '<span class="htag-score' + (bust ? " bust" : "") + '">' + scoreTxt + '</span><span class="htag-bet">$' + fmt(hand.bet) + '</span>';
    if (split && hand.result) {
      var net = payoutFor(hand.result, hand.bet) - hand.bet;
      tag.innerHTML += '<span class="htag-res' + (net > 0 ? " win" : (net < 0 ? " lose" : "")) + '">' +
        (net ? signedMoney(net) : t("pushShort")) + '</span>';
    }
  }

  // Once play leaves the player, soft totals collapse to a single number.
  function refreshHandTotals() {
    el.playerHands.querySelectorAll(".player-hand").forEach(function (wrap, index) {
      if (state.hands[index]) renderHandTag(wrap.querySelector(".hand-tag"), state.hands[index], index);
    });
  }

  // Translation never replaces cards or payment nodes: their in-flight CSS
  // classes, transforms and animation identity must survive a language change.
  function translateHands() {
    el.dealerHand.querySelectorAll(".card").forEach(function (node, index) {
      var card = state.dealer.cards[index];
      if (card) node.setAttribute("aria-label", cardAriaLabel(card, state.dealer.hideHole && index === 1));
    });
    el.playerHands.querySelectorAll(".player-hand").forEach(function (wrap, index) {
      var hand = state.hands[index];
      if (!hand) return;
      wrap.querySelectorAll(".card").forEach(function (node, cardIndex) {
        if (hand.cards[cardIndex]) node.setAttribute("aria-label", cardAriaLabel(hand.cards[cardIndex], false));
      });
      renderHandTag(wrap.querySelector(".hand-tag"), hand, index);
      wrap.querySelector(".hand-wager").setAttribute("aria-label", t("handWagerLabel", { hand: index + 1, amount: fmt(hand.bet) }));
    });
  }

  function renderPlayer() {
    document.body.setAttribute("data-hands", String(state.hands.length));
    el.playerHands.innerHTML = "";
    el.playerHands.className = "hands-row hand-count-" + state.hands.length;
    var cardsToPosition = [];
    state.hands.forEach(function (hand, idx) {
      var wrap = document.createElement("div");
      wrap.className = "player-hand" + (idx === state.active && state.phase === "player" ? " active" : "");

      var handRow = document.createElement("div");
      handRow.className = "hand";
      hand.cards.forEach(function (c, cardIndex) {
        var animate = !c._shown; c._shown = true;
        var ce = cardEl(c, false, animate);
        // The double-down card lies sideways, as dealt at a real table.
        // Crowded layouts lower it across the hand through --double-lift.
        if (hand.doubled && cardIndex === 2) {
          ce.classList.add("double-card");
          ce.style.setProperty("--card-turn", "90deg");
          ce.style.setProperty("--card-lift", "var(--double-lift, 0px)");
        }
        if (hand.result === "win" || hand.result === "blackjack" || hand.result === "evenMoney" || hand.result === "dealerBust") {
          ce.classList.add("win-glow");
        }
        handRow.appendChild(ce);
        cardsToPosition.push(ce);
      });

      var tag = document.createElement("div");
      tag.className = "hand-tag";
      renderHandTag(tag, hand, idx);

      var footer = document.createElement("div");
      footer.className = "hand-footer";
      var wager = document.createElement("div");
      var wagerMotion = hand.wagerMotion || (!hand.wagerShown ? "enter" : "");
      wager.className = "hand-wager" + (wagerMotion ? " wager-" + wagerMotion : "");
      wager.setAttribute("role", "img");
      wager.setAttribute("aria-label", t("handWagerLabel", { hand: idx + 1, amount: fmt(hand.bet) }));
      wager.setAttribute("data-hand-index", String(idx));
      var handBetStack = document.createElement("div");
      renderChipPile(handBetStack, hand.bet, "bet-stack hand-bet-stack");
      handBetStack.setAttribute("aria-hidden", "true");
      var handPayoutStack = document.createElement("div");
      handPayoutStack.className = "bet-stack payout-stack hand-payout-stack";
      handPayoutStack.setAttribute("aria-hidden", "true");
      wager.appendChild(handBetStack);
      wager.appendChild(handPayoutStack);
      footer.appendChild(wager);
      footer.appendChild(tag);
      hand.wagerShown = true;
      hand.wagerMotion = null;

      wrap.appendChild(handRow);
      wrap.appendChild(footer);
      el.playerHands.appendChild(wrap);
    });

    // All hands must be connected first: adding a split hand changes every
    // flex item's final position and therefore the vector from the shoe.
    cardsToPosition.forEach(startCardDeal);

    // Single-hand score chip near header
    if (state.hands.length === 1) {
      var hv = handValue(state.hands[0].cards);
      el.playerScore.textContent = state.hands[0].cards.length ? Engine.totalLabel(state.hands[0].cards, handIsLive(state.hands[0])) : "";
      el.playerScore.className = "score-chip" +
        (hv.total > 21 ? " bust" : (!state.hands[0].fromSplit && isBlackjack(state.hands[0].cards) ? " bj" : ""));
    } else {
      el.playerScore.textContent = "";
    }
  }

  function handReturnsWager(result) {
    return result === "blackjack" || result === "evenMoney" || result === "win" ||
      result === "dealerBust" || result === "push";
  }

  function handPaymentAmount(hand) {
    var fullReturn = payoutFor(hand.result, hand.bet);
    return Math.max(0, fullReturn - (handReturnsWager(hand.result) ? hand.bet : 0));
  }

  // The balance counts up or down to its new amount instead of jumping.
  var bankrollShown = state.bankroll;
  var bankrollRAF = null;
  function renderBankroll(instant) {
    var target = Math.max(0, Math.floor(state.bankroll));
    if (bankrollRAF) { cancelAnimationFrame(bankrollRAF); bankrollRAF = null; }
    if (instant) {
      bankrollShown = target;
      el.bankroll.textContent = fmt(target);
      return;
    }
    var from = bankrollShown;
    var start = (global.performance && performance.now) ? performance.now() : Date.now();
    var dur = 520;
    function step(now) {
      var t2 = Math.min(1, ((now || Date.now()) - start) / dur);
      var eased = 1 - Math.pow(1 - t2, 3);
      bankrollShown = Math.round(from + (target - from) * eased);
      el.bankroll.textContent = fmt(bankrollShown);
      if (t2 < 1) { bankrollRAF = requestAnimationFrame(step); }
      else { bankrollShown = target; el.bankroll.textContent = fmt(target); bankrollRAF = null; }
    }
    if (global.requestAnimationFrame) bankrollRAF = requestAnimationFrame(step);
    else { bankrollShown = target; el.bankroll.textContent = fmt(target); }
  }
  function renderBet() {
    el.currentBet.textContent = fmt(state.bet);
    renderBetStack();
    renderSideBets();
  }

  // The two side circles: their stakes, which one takes the next chip, and
  // once the opening cards are out, whether each won.
  function renderSideBets() {
    document.body.setAttribute("data-side-bets", String(sideOffered()));
    document.body.setAttribute("data-bet-target", state.betTarget);
    var lines = state.side && state.side.lines;
    el.sideSpots.forEach(function (spot) {
      var bet = spot.getAttribute("data-side-bet");
      var stake = state.side ? state.side.stakes[bet] : state.sideBets[bet];
      var line = lines && lines.filter(function (l) { return l.bet === bet; })[0];
      spot.querySelector(".side-value").textContent = stake ? "$" + fmt(stake) : "";
      renderChipPile(spot.querySelector(".side-stack"), stake, "bet-stack side-stack");
      spot.setAttribute("aria-pressed", String(state.betTarget === bet));
      spot.classList.toggle("won", !!(line && line.returned));
      spot.classList.toggle("lost", !!(line && !line.returned));
      // "PP" or "21+3" as printed, then the bet's full name and stake.
      spot.setAttribute("aria-label", I18n.labelFor(spot, [t(bet === "pairs" ? "sidePairsLabel" : "sideTrioLabel", { amount: "$" + fmt(stake) })]));
    });
  }

  // A tap on a side circle sends the next chips there; another tap sends
  // them back to the main bet.
  function chooseBetTarget(bet) {
    if (state.phase !== "betting" || state.busy || !sideOffered()) return;
    state.betTarget = state.betTarget === bet ? "main" : bet;
    Sound.chip();
    renderSideBets();
  }

  // The words for the side bets the opening cards won.
  function sideWinText(lines) {
    return lines.filter(function (line) { return line.returned; }).map(function (line) {
      return t("sideWin", {
        bet: t(line.bet === "pairs" ? "sidePairs" : "sideTrio"),
        outcome: t(SIDE_OUTCOME_WORDS[line.outcome]),
        amount: "$" + fmt(line.returned)
      });
    }).join(" · ");
  }

  // The side bets are settled the moment the player's two cards and the
  // dealer's up-card are out. What they return is paid with the round.
  function settleSideBets() {
    var side = state.side;
    if (!side || side.returned !== null) return;
    var settled = SideBets.settle(side.stakes, state.hands[0].cards, state.dealer.cards[0]);
    side.returned = settled.returned;
    side.lines = settled.lines;
    renderSideBets();
    if (settled.returned) {
      Sound.win();
      toastKey("sideWins", "win", { wins: function () { return sideWinText(settled.lines); } });
    }
  }

  // The side bets of the round end with it: what they won is paid, and
  // both are counted. Returns what they pay and what they staked.
  function closeSideBets() {
    var side = state.side;
    if (!side) return { stake: 0, returned: 0 };
    var stake = SideBets.totalStake(side.stakes);
    var paid = side.returned || 0;
    state.stats.sideWagered += stake;
    state.stats.sideReturned += paid;
    return { stake: stake, returned: paid };
  }

  // Counts the money of a finished round in the statistics.
  function countRound(stake, returned) {
    state.stats.wagered = Math.min(Number.MAX_SAFE_INTEGER, state.stats.wagered + stake);
    state.stats.returned = Math.min(Number.MAX_SAFE_INTEGER, state.stats.returned + returned);
  }

  // A side bet return saved with a round is trusted only when the stakes
  // can make it.
  function sideReturnPossible(side) {
    var possible = [0];
    SideBets.BETS.forEach(function (bet) {
      var stake = side.stakes[bet];
      if (!stake) return;
      var next = [];
      possible.forEach(function (sum) {
        next.push(sum);
        SideBets.OUTCOMES[bet].forEach(function (outcome) { next.push(sum + stake * (SideBets.PAYS[bet][outcome] + 1)); });
      });
      possible = next;
    });
    return possible.indexOf(side.returned) !== -1;
  }

  /* ---------------- Card counting trainer ---------------- */
  // The cards the player has not seen: those in the shoe, the opening cards
  // drawn but not yet laid out, and the dealer's hole card while it is down.
  function unseenCards() {
    var total = state.settings.decks * 52;
    if (state.shoe.length === 0 && state.discarded === 0) return null;
    var unseen = state.shoe.concat(state.pendingDeal || []);
    if (state.dealer.hideHole && state.dealer.cards[1]) unseen.push(state.dealer.cards[1]);
    return unseen.length <= total ? unseen : null;
  }

  function currentCount() {
    var unseen = unseenCards();
    if (!unseen) return { running: 0, true: 0 };
    var running = CardCount.runningCount(unseen);
    return { running: running, true: CardCount.trueCount(running, unseen.length) };
  }

  function renderCount() {
    var mode = state.settings.count;
    document.body.setAttribute("data-count", mode);
    if (!el.countBadge) return;
    var count = currentCount();
    el.countBadge.hidden = mode !== "show";
    el.countBadge.textContent = t("countBadge", {
      running: CardCount.signed(count.running),
      true: CardCount.signed(count.true, 1)
    });
  }

  function openCountCheck() {
    if (state.settings.count !== "check" || state.phase !== "betting" || state.busy) return;
    countReturnFocus = document.activeElement;
    el.countAnswer.value = "";
    el.countModal.hidden = false;
    el.countAnswer.focus();
  }

  function closeCountCheck() {
    if (el.countModal.hidden) return;
    el.countModal.hidden = true;
    if (countReturnFocus && typeof countReturnFocus.focus === "function") countReturnFocus.focus();
    countReturnFocus = null;
  }

  function answerCountCheck() {
    var answer = CardCount.parseAnswer(el.countAnswer.value);
    if (answer === null) { toastKey("countInvalid", "lose"); return; }
    var running = currentCount().running;
    closeCountCheck();
    withAccount(function () {
      state.stats.countChecks++;
      if (answer === running) state.stats.countCorrect++;
      persistStats();
      renderStats();
    });
    if (answer === running) toastKey("countRight", "win", { count: CardCount.signed(running) });
    else toastKey("countWrong", "lose", { count: CardCount.signed(running), answer: CardCount.signed(answer) });
  }
  var countReturnFocus = null;

  function renderChipPile(target, amount, className) {
    target.className = className;
    target.innerHTML = "";
    target.removeAttribute("data-actual-chips");
    target.removeAttribute("data-visible-chips");
    target.removeAttribute("data-compressed");
    target.removeAttribute("data-amount");
    target.removeAttribute("data-remainder");
    target.removeAttribute("data-row-count");

    var isHandStack = /\bhand-(?:bet|payout)-stack\b/.test(className);
    var stackOptions = { maxColumnsPerRow: isHandStack ? 3 : 6 };
    if (isHandStack && state.hands.length >= 3) {
      stackOptions.maxColumnsPerRow = 2;
      stackOptions.exactChipLimit = 8;
      stackOptions.growthPerDoubling = 2;
    } else if (isHandStack && state.hands.length === 2) {
      stackOptions.exactChipLimit = 12;
      stackOptions.growthPerDoubling = 3;
    }
    var stack = BetChipStack.build(amount, CHIP_DENOMS, stackOptions);
    var chips = stack.chips;
    if (chips.length === 0) return;

    target.classList.add("pile-" + stack.layout.density);
    target.setAttribute("data-actual-chips", String(stack.actualChipCount));
    target.setAttribute("data-visible-chips", String(stack.visibleChipCount));
    target.setAttribute("data-compressed", String(stack.compressed));
    target.setAttribute("data-amount", String(Math.max(0, Math.floor(Number(amount) || 0))));
    target.setAttribute("data-remainder", String(stack.remainder));
    target.setAttribute("data-row-count", String(stack.layout.rowColumnCounts.length));

    // Build compact front/back rows. Small wagers remain literal; large wagers
    // gain both height and breadth without spilling across the cards or viewport.
    var chipOffset = 0;
    var columnIndex = 0;
    stack.layout.rowColumnCounts.forEach(function (rowColumnCount, rowIndex) {
      var row = document.createElement("div");
      row.className = "pile-row pile-row-" + rowIndex;
      row.style.zIndex = String(rowIndex + 1);

      for (var rowColumn = 0; rowColumn < rowColumnCount; rowColumn++) {
        var columnChipCount = stack.layout.columnChipCounts[columnIndex];
        var colChips = chips.slice(chipOffset, chipOffset + columnChipCount);
        var ci = columnIndex;
        chipOffset += columnChipCount;
        columnIndex++;

        var col = document.createElement("div");
        col.className = "chip-col stack-count-" + colChips.length;
        col.style.setProperty("--stack-count", String(colChips.length));
        colChips.forEach(function (d, idx) {
          var c = document.createElement("div");
          var isTop = idx === colChips.length - 1;
          c.className = "stack-chip" + (isTop ? " cap" : "");
          Chips.paint(c, d);
          c.style.setProperty("--level", String(idx));
          c.style.zIndex = String(idx);                  // top chip paints above the rest
          var visualIndex = (ci * 2 + idx) % 5;
          var shifts = [0, -.75, .55, -.35, .8];
          var turns = [-.18, .28, -.22, .2, -.12];
          c.style.setProperty("--stack-shift", shifts[visualIndex] + "px");
          c.style.setProperty("--stack-chip-turn", turns[visualIndex] + "deg");
          c.appendChild(Chips.cylinder(document, isTop ? Chips.label(d) : ""));
          col.appendChild(c);
        });
        row.appendChild(col);
      }
      target.appendChild(row);
    });
  }

  function renderBetStack() {
    renderChipPile(el.betStack, state.bet, "bet-stack");
  }

  function renderPayoutStack(amount) {
    renderChipPile(el.payoutStack, amount, "bet-stack payout-stack");
  }

  function renderStats() {
    $("stHands").textContent = state.stats.hands;
    $("stWins").textContent = state.stats.wins;
    $("stLosses").textContent = state.stats.losses;
    $("stPushes").textContent = state.stats.pushes;
    $("stBj").textContent = state.stats.blackjacks;
    var decided = state.stats.wins + state.stats.losses;
    $("stRate").textContent = I18n.percent(decided ? state.stats.wins / decided : 0);
    var decisions = state.stats.strategyDecisions;
    $("stStrategy").textContent = decisions
      ? I18n.percent(state.stats.strategyCorrect / decisions) + " (" + fmt(decisions) + ")"
      : "-";
    var sideNet = state.stats.sideReturned - state.stats.sideWagered;
    $("stSide").textContent = state.stats.sideWagered
      ? (sideNet < 0 ? "-" : "") + "$" + fmt(Math.abs(sideNet)) + " / $" + fmt(state.stats.sideWagered)
      : "-";
    var checks = state.stats.countChecks;
    $("stCount").textContent = checks
      ? I18n.percent(state.stats.countCorrect / checks) + " (" + fmt(checks) + ")"
      : "-";
  }

  /* ---------------- Strategy coach ---------------- */
  // Which optional plays the table offers for the active hand right now. The
  // buttons and the coach share this, so advice never names a disabled play.
  function availablePlays(hand) {
    var firstMove = hand.cards.length === 2 && !hand.doubled;
    return {
      double: firstMove && Rules.canDouble(hand, state.settings, handValue) &&
        canFundStake(hand.bet) && hand.bet * 2 <= Engine.MAX_WAGER,
      split: firstMove && cardValue(hand.cards[0].rank) === cardValue(hand.cards[1].rank) &&
        state.hands.length < state.settings.maxHands && canFundStake(hand.bet),
      // Late surrender: only on the very first decision of a single, unsplit hand
      surrender: state.settings.surrender && firstMove && state.hands.length === 1
    };
  }

  function strategyAdvice() {
    var hand = state.hands[state.active];
    if (!hand || !state.dealer.cards.length) return null;
    return Strategy.recommend(hand.cards, state.dealer.cards[0].rank, state.settings, availablePlays(hand));
  }

  function coachSituation(advice, upRank) {
    var up = upRank === "A" ? "A" : String(cardValue(upRank));
    if (advice.kind === "pair") return t("coachPair", { rank: advice.pairRank, up: up });
    return t(advice.kind === "soft" ? "coachSoft" : "coachHard", { total: advice.total, up: up });
  }

  // Score one decision before it is carried out. A different play gets a short,
  // localized note when the coach is on; the accuracy statistic always counts.
  function judgeDecision(action) {
    var advice = strategyAdvice();
    if (!advice) return;
    var upRank = state.dealer.cards[0].rank;
    state.stats.strategyDecisions++;
    if (action === advice.action) { state.stats.strategyCorrect++; return; }
    if (state.settings.coach === "off") return;
    toastKey("coachMiss", "coach", {
      play: function () { return t(advice.action); },
      situation: function () { return coachSituation(advice, upRank); }
    });
  }

  // Returns true when the coach should comment; the caller words the toast so
  // it can share it with the insurance result.
  function judgeInsurance(taken) {
    state.stats.strategyDecisions++;
    if (taken === Strategy.takeInsurance()) { state.stats.strategyCorrect++; return false; }
    return state.settings.coach !== "off";
  }

  function renderCoachHint(canAct) {
    var pick = null;
    if (state.settings.coach === "hints") {
      if (state.phase === "insurance") pick = el.btn.insNo;
      else if (canAct) {
        var advice = strategyAdvice();
        if (advice) pick = el.btn[advice.action];
      }
    }
    [el.btn.hit, el.btn.stand, el.btn.double, el.btn.split, el.btn.surrender, el.btn.insYes, el.btn.insNo].forEach(function (button) {
      button.classList.toggle("coach-pick", button === pick);
    });
  }

  /* ---------------- Controls availability ---------------- */
  function updateControls() {
    var p = state.phase;
    document.body.setAttribute("data-phase", p);
    document.body.setAttribute("data-busy", String(state.busy || accountPending));
    document.body.setAttribute("data-wager", String(state.bet));
    document.body.setAttribute("data-hands", String(state.hands.length));
    var betting = p === "betting" && !accountPending;
    var playing = p === "player";
    var hand = state.hands[state.active];

    // Betting controls
    el.btn.deal.disabled = !(betting && state.bet > 0 && stakeOnFelt() <= state.bankroll && stakeOnFelt() <= wagerLimit()) || state.busy;
    el.btn.clear.disabled = !betting || stakeOnFelt() === 0 || state.busy;
    el.btn.rebet.disabled = !(betting && state.lastBet > 0 && stakeOnFelt() === 0) || state.busy;
    if (el.btn.count) el.btn.count.disabled = !betting || state.busy || state.settings.count !== "check";
    el.sideSpots.forEach(function (spot) { spot.disabled = !betting || state.busy || !sideOffered(); });

    // Play money is added only between hands. A round in play is saved with
    // the balance from before its deal, so money added mid-hand would make a
    // reload restore a balance and a wager that do not belong together.
    var depositDisabled = !betting || state.busy;
    var depositInput = $("depositAmount");
    var depositButton = $("btnDeposit");
    if (depositInput) depositInput.disabled = depositDisabled;
    if (depositButton) depositButton.disabled = depositDisabled;
    document.querySelectorAll("[data-deposit]").forEach(function (button) {
      button.disabled = depositDisabled;
    });

    // Chips
    document.querySelectorAll(".chip").forEach(function (chip) {
      var raw = chip.getAttribute("data-value");
      if (raw === "allin") {
        // All-in is available whenever there's a balance left to wager.
        chip.disabled = !betting || state.busy || state.bankroll - sideTotal() < MIN_BET || state.bankroll <= stakeOnFelt() || state.bankroll > wagerLimit();
      } else {
        var v = parseInt(raw, 10);
        chip.disabled = !betting || state.busy || (stakeOnFelt() + v) > Math.min(state.bankroll, wagerLimit());
      }
    });
    var limitHint = t("wagerLimit", { amount: "$" + fmt(wagerLimit()) });
    document.querySelectorAll(".chip").forEach(function (chip) { chip.title = limitHint; });

    // The insurance prompt is modal: keep pointer and keyboard focus out of the
    // top bar until the player accepts or declines it.
    document.querySelectorAll(".topbar button").forEach(function (button) {
      button.disabled = p === "insurance";
    });

    // Action controls
    var canAct = playing && hand && !state.busy;
    el.btn.hit.disabled = !canAct;
    el.btn.stand.disabled = !canAct;

    var plays = canAct ? availablePlays(hand) : { double: false, split: false, surrender: false };
    el.btn.double.disabled = !plays.double;
    el.btn.split.disabled = !plays.split;
    el.btn.surrender.disabled = !plays.surrender;
    renderCoachHint(canAct);

    if (p === "insurance") {
      var insuranceAmount = Math.min(Math.floor(state.hands[0].bet / 2), state.bankroll);
      el.btn.insYes.disabled = state.insuranceMode !== "evenMoney" && (insuranceAmount <= 0 || !canFundStake(insuranceAmount));
    } else el.btn.insYes.disabled = false;

    updateRuleAvailability();
  }

  function compactNumber(value) {
    if (value >= 1e9) return (value / 1e9) + "B";
    if (value >= 1e6) return (value / 1e6) + "M";
    if (value >= 1e3) return (value / 1e3) + "K";
    return String(value);
  }

  function profileDisplayName(profileId) {
    var key = {
      lasVegas: "profileLasVegas",
      atlanticCity: "profileAtlanticCity",
      european: "profileEuropean",
      custom: "profileCustom"
    }[profileId] || "profileCustom";
    return t(key);
  }

  function activeRulesText() {
    var profileId = Rules.detectProfile(state.settings);
    return profileDisplayName(profileId) + ": " + t("ruleSummary", {
      decks: t(state.settings.decks === 1 ? "deckValue" : "decksValue", { count: state.settings.decks }),
      dealer: t(state.settings.hitSoft17 ? "dealerRuleH17Short" : "dealerRuleS17Short"),
      hole: t(state.settings.dealerHoleCard ? "ruleHoleCard" : "ruleNoHoleCard"),
      double: t(state.settings.doubleRule === "hard9to11" ? "ruleDoubleHard" : "ruleDoubleAny"),
      surrender: t(state.settings.surrender ? "ruleSurrender" : "ruleNoSurrender"),
      splits: t("ruleSplitLimit", { count: state.settings.maxHands })
    });
  }

  function renderRuleProfileUI() {
    var profileId = Rules.detectProfile(state.settings);
    state.settings.ruleProfile = profileId;
    var buttons = [].slice.call(document.querySelectorAll("[data-rule-profile]"));
    buttons.forEach(function (button, index) {
      var active = button.getAttribute("data-rule-profile") === profileId;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
      button.tabIndex = active || (profileId === "custom" && index === 0) ? 0 : -1;
    });
    var summary = $("activeRulesSummary");
    if (summary) summary.textContent = activeRulesText();
  }

  function chooseRuleProfile(profileId) {
    if (state.phase !== "betting" || state.busy || !Rules.isProfile(profileId)) return;
    var previousProfile = Rules.detectProfile(state.settings);
    Rules.applyProfile(state.settings, profileId);
    // Selecting a different ruleset represents moving to another table. Start
    // it with a fresh shoe even when both profiles happen to use six decks.
    if (profileId !== previousProfile) {
      state.shoe = [];
      state.discarded = 0;
      state.discardTrayCount = 0;
    }
    persistSettings();
    applySettingsUI();
    renderShoeStatus();
    toastKey("profileApplied", "", { profile: function () { return profileDisplayName(profileId); } });
    Sound.chip();
  }

  function renderTableSpecs() {
    var limits = $("tableLimits");
    var profile = $("tableProfile");
    var decks = $("tableDecks");
    var rule = $("tableDealerRule");
    if (limits) limits.textContent = "$" + compactNumber(MIN_BET);
    if (profile) {
      var profileId = Rules.detectProfile(state.settings);
      var profileKey = {
        lasVegas: "profileShortLasVegas",
        atlanticCity: "profileShortAtlanticCity",
        european: "profileShortEuropean",
        custom: "profileShortCustom"
      }[profileId];
      profile.textContent = t(profileKey);
      profile.setAttribute("title", profileDisplayName(profileId));
    }
    if (decks) decks.textContent = t(state.settings.decks === 1 ? "deckValue" : "decksValue", { count: state.settings.decks });
    if (rule) {
      var ruleKey = state.settings.hitSoft17 ? "dealerRuleH17Short" : "dealerRuleS17Short";
      var fullRuleKey = state.settings.hitSoft17 ? "dealerRuleHitSoft17" : "dealerRuleStand17";
      rule.textContent = t(ruleKey);
      rule.setAttribute("title", t(fullRuleKey));
    }
  }

  function renderShoeStatus() {
    renderCount();
    var total = state.settings.decks * 52;
    var untouched = state.shoe.length === 0 && state.discarded === 0;
    // Opening cards drawn for the snapshot are still physically in the shoe.
    var remaining = untouched ? total : state.shoe.length + state.pendingDeal.length;
    var fill = total ? remaining / total : 1;
    var depletion = Math.round((1 - Math.max(.08, fill)) * 24);

    if (el.shoeCards) el.shoeCards.style.setProperty("--shoe-depletion", depletion + "px");
    if (el.shoe) {
      el.shoe.style.setProperty("--shoe-depletion", depletion + "px");
      el.shoe.classList.toggle("cut-near", fill <= .34 && remaining > 0);
      el.shoe.setAttribute("aria-label", t("shoeCards", { count: remaining }));
    }
    if (el.shoeCount) el.shoeCount.textContent = String(remaining);

    var trayCount = Math.max(0, state.discardTrayCount);
    if (el.discardTray) {
      el.discardTray.classList.toggle("has-cards", trayCount > 0);
      el.discardTray.style.setProperty("--discard-depth", Math.min(10, Math.ceil(trayCount / Math.max(1, total) * 18)) + "px");
      el.discardTray.setAttribute("aria-label", trayCount
        ? t("discardTrayCards", { count: trayCount })
        : t("emptyDiscardTray"));
    }
    if (el.discardCount) el.discardCount.textContent = String(trayCount);
    renderTableSpecs();
  }

  function animateShuffleHardware(hadDiscard) {
    if (el.shoe) {
      el.shoe.classList.remove("shuffling");
      void el.shoe.offsetWidth;
      el.shoe.classList.add("shuffling");
    }
    if (hadDiscard && el.discardTray) {
      el.discardTray.classList.remove("returning");
      void el.discardTray.offsetWidth;
      el.discardTray.classList.add("returning");
    }
    Sound.shuffle();
    setTimeout(function () {
      if (el.shoe) el.shoe.classList.remove("shuffling");
      if (el.discardTray) el.discardTray.classList.remove("returning");
    }, Math.max(20, motionTime(760)));
  }

  /* ---------------- Shoe management ---------------- */
  function ensureShoe() {
    var needed = state.settings.decks * 52;
    // Small shoes must still reach the advertised 75% penetration. A fixed
    // sixty-card reserve would otherwise reshuffle one deck after every hand
    // and two decks far too early. Emergency reshuffling remains available for
    // the rare exceptionally long round.
    var penetrationReserve = Math.ceil(needed * (1 - PENETRATION));
    var reserve = Math.min(ROUND_CARD_RESERVE, Math.max(12, penetrationReserve));
    if (state.shoe.length < reserve || state.discarded / needed >= PENETRATION) {
      var hadDiscard = state.discardTrayCount > 0;
      state.shoe = shuffle(buildShoe(state.settings.decks));
      state.discarded = 0;
      state.discardTrayCount = 0;
      renderShoeStatus();
      animateShuffleHardware(hadDiscard);
      return true;
    }
    return false;
  }

  function emergencyReshuffle() {
    // The reserve above should make this unreachable. If an unusually long round
    // does exhaust the shoe, recycle only cards that are not currently on the table.
    var inPlay = {};
    state.dealer.cards.forEach(function (card) { inPlay[card.id] = true; });
    state.hands.forEach(function (hand) {
      hand.cards.forEach(function (card) { inPlay[card.id] = true; });
    });
    state.shoe = shuffle(buildShoe(state.settings.decks).filter(function (card) {
      return !inPlay[card.id];
    }));
    state.discarded = Object.keys(inPlay).length;
    state.discardTrayCount = 0;
    renderShoeStatus();
    animateShuffleHardware(true);
  }

  function draw() {
    if (state.shoe.length === 0) emergencyReshuffle();
    if (state.shoe.length === 0) throw new Error("No cards remain outside the active hand");
    state.discarded++;
    var card = state.shoe.pop();
    renderShoeStatus();
    return card;
  }

  /* ---------------- Betting ---------------- */
  var betClicks = 0;
  function addChip(value) {
    if (state.phase !== "betting" || state.busy || accountPending) return;
    syncIdleAccount();
    if (value === "allin") {
      // All in is always the main bet, beside any side bets already down.
      state.betTarget = "main";
      if (state.bankroll - sideTotal() < MIN_BET) { toastKey("insufficientFunds", "lose"); return; }
      if (state.bankroll > wagerLimit()) { toastKey("wagerLimit", "lose", { amount: function () { return "$" + fmt(wagerLimit()); } }); return; }
      state.bet = state.bankroll - sideTotal();   // wager everything
      Sound.chipStack(4);
      renderBet();
      updateControls();
      return;
    }
    value = Math.floor(Number(value));
    if (!isFinite(value) || value <= 0) return;
    if (stakeOnFelt() + value > wagerLimit()) { toastKey("wagerLimit", "lose", { amount: function () { return "$" + fmt(wagerLimit()); } }); return; }
    if (stakeOnFelt() + value > state.bankroll) {
      toastKey("insufficientFunds", "lose");
      return;
    }
    var target = sideOffered() ? state.betTarget : "main";
    if (target !== "main") {
      // A side bet is at most the main bet.
      if (state.sideBets[target] + value > state.bet) { toastKey("sideBetCap", "lose"); return; }
      state.sideBets[target] += value;
      Sound.chip(betClicks++);
      renderBet();
      updateControls();
      return;
    }
    state.bet += value;
    Sound.chip(betClicks++);
    renderBet();
    updateControls();
  }
  function clearBet() {
    if (state.phase !== "betting") return;
    state.bet = 0;
    state.sideBets = { pairs: 0, trio: 0 };
    state.betTarget = "main";
    renderBet();
    updateControls();
  }
  function rebet() {
    if (state.phase !== "betting" || state.lastBet <= 0) return;
    syncIdleAccount();
    var target = Math.min(state.lastBet, state.bankroll, wagerLimit());
    if (target < MIN_BET) return;
    state.bet = target;
    // The side bets come back too when they fit beside the bet.
    var sides = state.lastSideBets;
    if (sideOffered() && sides.pairs <= target && sides.trio <= target &&
        target + sides.pairs + sides.trio <= Math.min(state.bankroll, wagerLimit())) {
      state.sideBets = { pairs: sides.pairs, trio: sides.trio };
    }
    Sound.chip();
    renderBet();
    updateControls();
  }

  // Loads a chosen amount onto the table between hands, never during a round,
  // so a reload always finds the balance the round was saved with.
  function deposit(amount) {
    if (state.phase !== "betting" || state.busy) return false;
    amount = Number(amount);
    if (!Number.isSafeInteger(amount) || amount <= 0) { toastKey("invalidDeposit", "lose"); return false; }
    return withAccount(function () {
      var nextBankroll = state.bankroll + Math.min(amount, MAX_BANKROLL - state.bankroll);
      var added = nextBankroll - state.bankroll;
      if (added <= 0) return false;
      state.bankroll = nextBankroll;
      persistBankroll();
      renderBankroll();
      flashBalance();
      updateControls();
      Sound.chipStack(2);
      toastKey("deposited", "win", { amount: function () { return "$" + fmt(added); } });
      return true;
    });
  }

  /* ---------------- Deal ---------------- */
  function bindText(node, key) {
    node.setAttribute("data-i18n", key);
    node.textContent = t(key);
  }

  function openInsurance(evenMoneyOffer) {
    state.phase = "insurance";
    state.insuranceMode = evenMoneyOffer ? "evenMoney" : "insurance";
    bindText($("insEyebrow"), evenMoneyOffer ? "evenMoneyLabel" : "insuranceLabel");
    bindText($("insTitle"), evenMoneyOffer ? "evenMoneyTitle" : "insuranceTitle");
    bindText($("insDesc"), evenMoneyOffer ? "evenMoneyDesc" : "insuranceDesc");
    bindText(el.btn.insYes, evenMoneyOffer ? "takeEvenMoney" : "takeInsurance");
    bindText(el.btn.insNo, "declineOffer");
    el.insuranceOverlay.hidden = false;
    updateControls();
    saveRound("insurance");
    setTimeout(function () { (el.btn.insYes.disabled ? el.btn.insNo : el.btn.insYes).focus(); }, 0);
  }

  function closeInsurance() {
    el.insuranceOverlay.hidden = true;
  }

  async function deal() {
    if (state.phase !== "betting" || state.busy) return;
    return withAccount(dealRound, true);
  }

  async function dealRound() {
    // A round left unfinished by another tab or a crash is played out first.
    if (resumeRound()) return;
    // So is a round left open at another table of the pit, over there.
    var elsewhere = Pit.roundsElsewhere(loadAccount, "blackjack");
    if (elsewhere.length) {
      toastKey("roundElsewhere", "lose", { table: Pit.TABLES[elsewhere[0]] });
      return;
    }
    if (!sideOffered()) state.sideBets = { pairs: 0, trio: 0 };
    if (state.bet < MIN_BET) { toastKey("minBet", "lose"); return; }
    if (state.sideBets.pairs > state.bet || state.sideBets.trio > state.bet) { toastKey("sideBetCap", "lose"); return; }
    if (stakeOnFelt() > state.bankroll) { toastKey("insufficientFunds", "lose"); return; }
    if (stakeOnFelt() > wagerLimit()) { toastKey("wagerLimit", "lose", { amount: function () { return "$" + fmt(wagerLimit()); } }); return; }

    // Preserve the pre-hand balance on reload; other tabs cannot overwrite it
    // while this tab owns the account lock.
    persistBankroll();
    persistStats();

    state.busy = true;
    hideToast();
    state.phase = "dealing";
    updateControls();
    if (ensureShoe()) {
      setBannerKey("shuffling");
      await delay(760);
    }
    state.roundStakeLimit = Math.floor((MAX_BANKROLL - state.bankroll) / 2);
    state.bankroll -= stakeOnFelt();
    state.lastBet = state.bet;
    state.lastSideBets = { pairs: state.sideBets.pairs, trio: state.sideBets.trio };
    state.side = sideTotal() ? { stakes: state.lastSideBets, returned: null, lines: null } : null;
    state.betTarget = "main";
    renderBankroll();
    Sound.chipStack(2);

    state.insurance = 0;
    state.evenMoney = false;
    state.dealer = { cards: [], hideHole: state.settings.dealerHoleCard };
    state.hands = [{
      cards: [], bet: state.bet, done: false, doubled: false,
      splitAces: false, fromSplit: false, result: null, payoutAmount: 0
    }];
    state.active = 0;
    el.banner.classList.remove("flash-win", "flash-lose");
    setBannerKey("yourTurn");
    updateControls();

    // American tables deal a hole card now. European no-hole-card tables wait
    // until every player decision is complete before taking the second card.
    // The opening cards are fixed and saved the moment the stake is down, so a
    // reload during the deal resumes with these exact cards.
    var hand = state.hands[0];
    state.pendingDeal = [draw(), draw(), draw()];
    if (state.settings.dealerHoleCard) state.pendingDeal.push(draw());
    renderShoeStatus();
    saveRound("deal");
    hand.cards.push(state.pendingDeal.shift()); renderPlayer(); renderShoeStatus(); Sound.card(); await delay(440);
    state.dealer.cards.push(state.pendingDeal.shift()); renderDealer(); renderShoeStatus(); Sound.card(); await delay(440);
    hand.cards.push(state.pendingDeal.shift()); renderPlayer(); renderShoeStatus(); Sound.card(); await delay(440);
    if (state.pendingDeal.length) {
      state.dealer.cards.push(state.pendingDeal.shift()); renderDealer(); renderShoeStatus(); Sound.card(); await delay(520);
    }
    return afterOpeningDeal();
  }

  function afterOpeningDeal() {
    var hand = state.hands[0];
    state.busy = false;
    dealerSay("sayDeal");
    settleSideBets();

    var dealerUp = state.dealer.cards[0];
    var playerBJ = isBlackjack(hand.cards);

    // A natural blackjack always gets the even-money choice; ordinary insurance
    // is offered only when its half-bet stake is affordable.
    if (dealerUp.rank === "A" && (playerBJ || state.bankroll >= Math.floor(state.bet / 2))) {
      openInsurance(playerBJ);
      return;
    }

    // Dealer peeks for blackjack on A or 10-value
    if (state.settings.dealerPeeks && (dealerUp.rank === "A" || cardValue(dealerUp.rank) === 10)) {
      if (isBlackjack(state.dealer.cards)) { return revealAndSettle(); }
    }

    if (playerBJ) { return revealAndSettle(); }

    awaitPlayer();
  }

  // The table waits for the player: show it and keep the round resumable.
  function awaitPlayer() {
    state.phase = "player";
    updateControls();
    saveRound("player");
  }

  function takeInsurance(yes) {
    if (state.phase !== "insurance") return;
    if (yes && el.btn.insYes.disabled) return;
    var coachNote = judgeInsurance(yes);
    if (coachNote) toastKey("coachInsurance", "coach");
    var evenMoneyOffer = state.insuranceMode === "evenMoney";
    closeInsurance();

    if (evenMoneyOffer && yes) {
      state.evenMoney = true;
      state.insuranceMode = null;
      return revealAndSettle();
    }

    if (yes) {
      var amt = Math.floor(state.hands[0].bet / 2);
      amt = Math.min(amt, state.bankroll);
      state.insurance = amt;
      state.bankroll -= amt;
      renderBankroll();
      Sound.chipStack(1);
    }
    state.insuranceMode = null;
    // Hole-card games check now. ENHC insurance remains live until the dealer
    // takes the second card after every player decision.
    if (state.settings.dealerPeeks && isBlackjack(state.dealer.cards)) { return revealAndSettle(); }
    // No dealer blackjack -> insurance (if any) is lost; continue
    if (state.insurance > 0 && state.settings.dealerPeeks) {
      toastKey(coachNote ? "insuranceLostCoach" : "insuranceLost", "lose", { amount: state.insurance });
    }
    if (isBlackjack(state.hands[0].cards)) { return revealAndSettle(); }
    awaitPlayer();
    el.btn.hit.focus();
  }

  /* ---------------- Player actions ---------------- */
  async function hit() {
    if (state.phase !== "player" || state.busy) return;
    var hand = state.hands[state.active];
    judgeDecision("hit");
    state.busy = true;
    updateControls();          // lock the table the instant the action starts
    hand.cards.push(draw());
    renderPlayer();
    Sound.card();
    await delay(360);
    var v = handValue(hand.cards);
    if (v.total > 21) {
      hand.done = true;
      Sound.bust();
      state.busy = false;
      await advanceHand();
    } else if (v.total === 21) {
      hand.done = true;
      state.busy = false;
      await advanceHand();
    } else {
      state.busy = false;
      awaitPlayer();
    }
  }

  async function stand() {
    if (state.phase !== "player" || state.busy) return;
    judgeDecision("stand");
    state.hands[state.active].done = true;
    await advanceHand();
  }

  async function doubleDown() {
    if (state.phase !== "player" || state.busy) return;
    var hand = state.hands[state.active];
    if (!Rules.canDouble(hand, state.settings, handValue) || !canFundStake(hand.bet) || hand.bet * 2 > Engine.MAX_WAGER) return;
    judgeDecision("double");
    state.busy = true;
    updateControls();          // lock the table the instant the action starts
    state.bankroll -= hand.bet;
    hand.bet *= 2;
    hand.doubled = true;
    hand.wagerMotion = "double";
    renderBankroll();
    Sound.chip();
    hand.cards.push(draw());
    renderPlayer();
    Sound.card();
    await delay(360);
    if (handValue(hand.cards).total > 21) Sound.bust();
    hand.done = true;
    state.busy = false;
    await advanceHand();
  }

  async function split() {
    if (state.phase !== "player" || state.busy) return;
    var hand = state.hands[state.active];
    if (hand.cards.length !== 2) return;
    if (cardValue(hand.cards[0].rank) !== cardValue(hand.cards[1].rank)) return;
    if (!canFundStake(hand.bet) || state.hands.length >= state.settings.maxHands) return;
    judgeDecision("split");

    state.busy = true;
    updateControls();          // lock the table the instant the action starts
    state.bankroll -= hand.bet;
    renderBankroll();
    Sound.chip();

    var moved = hand.cards.pop();
    hand.fromSplit = true;
    hand.wagerMotion = "split-left";
    var newHand = {
      cards: [moved], bet: hand.bet, done: false, doubled: false,
      splitAces: hand.cards[0].rank === "A", fromSplit: true, result: null,
      payoutAmount: 0, wagerMotion: "split-right"
    };
    if (hand.cards[0].rank === "A") hand.splitAces = true;
    state.hands.splice(state.active + 1, 0, newHand);

    // Deal one card to current hand
    hand.cards.push(draw());
    renderPlayer();
    Sound.card();
    await delay(360);

    // Split aces receive exactly one card each and auto-stand
    if (hand.splitAces) {
      hand.done = true;
      // newHand will also receive one card when it becomes active
    }
    state.busy = false;

    if (hand.splitAces) {
      await advanceHand();
    } else if (handValue(hand.cards).total === 21) {
      // A split hand that reaches 21 auto-stands and we move on.
      hand.done = true;
      await advanceHand();
    } else {
      renderPlayer();
      awaitPlayer();
    }
  }

  async function surrender() {
    if (state.phase !== "player" || state.busy) return;
    if (!state.settings.surrender) return;
    if (state.hands.length !== 1) return;
    var hand = state.hands[0];
    if (hand.cards.length !== 2 || hand.doubled) return;
    judgeDecision("surrender");
    hand.result = "surrender";
    hand.done = true;
    var refund = Math.floor(hand.bet / 2);
    var loss = hand.bet - refund;
    hand.payoutAmount = refund;
    // Side bets settled on the opening cards are paid however the hand ends.
    var side = closeSideBets();
    state.bankroll = Math.min(MAX_BANKROLL, state.bankroll + refund + side.returned);
    state.pendingPayoutVisual = refund + side.returned > 0;
    state.stats.hands++;
    state.stats.losses++;
    countRound(hand.bet + side.stake, refund + side.returned);
    persistAll();
    clearRound();
    renderStats();
    state.phase = "payout";
    renderPlayer();
    setBannerKey("surrendered", "flash-lose");
    Sound.lose();
    showResult("lose", "surrenderShort", -loss);
    finishRound(-loss, refund + side.returned, { sidePaymentAmount: side.returned });
  }

  // Move to next hand needing action, dealing the first card to freshly-split hands.
  async function advanceHand() {
    // If current active hand was just split and needs its second card:
    var cur = state.hands[state.active];
    if (cur && cur.cards.length === 1) {
      state.busy = true;
      updateControls();        // lock while the freshly-split hand draws
      cur.cards.push(draw());
      renderPlayer();
      Sound.card();
      await delay(360);
      if (cur.splitAces || handValue(cur.cards).total === 21) cur.done = true;
      state.busy = false;
    }

    // Find next not-done hand
    var next = -1;
    for (var i = state.active + 1; i < state.hands.length; i++) {
      if (!state.hands[i].done) { next = i; break; }
    }
    // Re-scan from start in case earlier hands exist (shouldn't, but safe)
    if (next === -1) {
      for (var j = 0; j < state.hands.length; j++) {
        if (!state.hands[j].done) { next = j; break; }
      }
    }

    if (next !== -1) {
      state.active = next;
      var nh = state.hands[next];
      // freshly split hand with a single card needs a draw
      if (nh.cards.length === 1) {
        state.busy = true;
        updateControls();      // lock while the next split hand draws
        nh.cards.push(draw());
        renderPlayer();
        Sound.card();
        await delay(360);
        if (nh.splitAces || handValue(nh.cards).total === 21) {
          nh.done = true;
          state.busy = false;
          return advanceHand();
        }
        state.busy = false;
      }
      renderPlayer();
      awaitPlayer();
      return;
    }

    // All hands done -> dealer plays
    await dealerPlay();
  }

  /* ---------------- Dealer ---------------- */
  function revealHole() {
    if (!state.settings.dealerHoleCard || state.dealer.cards.length < 2) return;
    state.dealer.hideHole = false;
    // Flip the existing hole card in place for a real 3D reveal (no rebuild).
    var holeNode = el.dealerHand.children[1];
    var inner = holeNode && holeNode.querySelector ? holeNode.querySelector(".card-inner") : null;
    if (inner) {
      holeNode.classList.add("hole-reveal-motion");
      inner.classList.remove("facedown");
      inner.classList.add("revealing");
      holeNode.setAttribute("aria-label", cardAriaLabel(state.dealer.cards[1], false));
    } else {
      // Fallback (e.g. headless tests): just re-render face-up.
      renderDealer();
    }
    // Update the dealer score to reflect the full hand.
    var v = handValue(state.dealer.cards);
    el.dealerScore.textContent = state.dealer.cards.length ? String(v.total) : "";
    el.dealerScore.className = "score-chip" +
      (v.total > 21 ? " bust" : (isBlackjack(state.dealer.cards) ? " bj" : ""));
    Sound.flip();
  }

  async function revealAndSettle() {
    saveRound("reveal");
    state.busy = true;
    state.phase = "dealer";
    setBannerKey("dealerTurn");
    updateControls();
    refreshHandTotals();
    if (state.settings.dealerHoleCard) {
      revealHole();
      await delay(700);
    } else {
      state.dealer.cards.push(draw());
      renderDealer();
      Sound.card();
      await delay(620);
    }
    state.busy = false;
    settle();
  }

  async function dealerPlay() {
    // If every hand busted/surrendered, dealer need not draw, but still reveal.
    saveRound("dealer");
    state.phase = "dealer";
    setBannerKey("dealerTurn");
    updateControls();
    refreshHandTotals();
    state.busy = true;
    if (state.settings.dealerHoleCard) {
      revealHole();
      await delay(820);
    } else {
      state.dealer.cards.push(draw());
      renderDealer();
      Sound.card();
      await delay(620);
    }

    var anyLive = state.hands.some(function (h) {
      return handValue(h.cards).total <= 21 && h.result !== "surrender";
    });

    if (anyLive) {
      while (true) {
        var v = handValue(state.dealer.cards);
        var mustHit = v.total < 17 || (v.total === 17 && v.soft && state.settings.hitSoft17);
        if (!mustHit) break;
        await delay(360);          // brief beat before the dealer commits to a card
        state.dealer.cards.push(draw());
        renderDealer();
        Sound.card();
        await delay(620);
      }
      if (handValue(state.dealer.cards).total > 21) Sound.bust();
    }

    state.busy = false;
    settle();
  }

  /* ---------------- Settlement ---------------- */
  function settle() {
    state.phase = "payout";
    var summaryKey = null;
    var summaryClass = "";
    var round = Engine.settleRound(state.hands, state.dealer.cards, {
      insuranceStake: state.insurance,
      evenMoney: state.evenMoney
    });
    var hadInsurance = round.insuranceStake > 0;

    state.hands.forEach(function (hand, index) {
      hand.result = round.outcomes[index];
      hand.payoutAmount = handPaymentAmount(hand);
    });
    Object.keys(round.counts).forEach(function (key) {
      state.stats[key] += round.counts[key];
    });

    // The side bets were settled on the opening cards; what they won is paid
    // now, with the round.
    var side = closeSideBets();
    var sideReturn = side.returned;
    var totalReturn = round.totalReturn + sideReturn;
    countRound(round.totalStake + side.stake, totalReturn);
    state.bankroll = Math.min(MAX_BANKROLL, state.bankroll + totalReturn);
    state.pendingPayoutVisual = totalReturn > 0;
    state.insurance = 0;
    state.evenMoney = false;
    renderDealer();
    renderPlayer();
    persistAll();
    clearRound();
    renderStats();

    var profit = round.profit;

    // Banner + sound + dealer remark + centered result splash
    if (state.hands.length === 1) {
      var r = state.hands[0].result;
      if (r === "evenMoney") {
        summaryKey = "evenMoneyPaid";
        summaryClass = "flash-win";
        Sound.blackjack(); showResult("bj", "evenMoneyShort", profit);
      } else if (hadInsurance) {
        // Present the real net result, not just the main hand. A winning insurance
        // bet normally offsets a dealer blackjack exactly.
        if (profit > 0) {
          summaryKey = "playerWin"; summaryClass = "flash-win";
          Sound.win(); showResult("win", "youWin", profit);
        } else if (profit < 0) {
          summaryKey = "insuranceNetLoss"; summaryClass = "flash-lose";
          Sound.lose(); showResult("lose", "youLose", profit);
        } else {
          summaryKey = "insuranceSaved";
          Sound.push(); showResult("push", "pushShort");
        }
      } else {
        switch (r) {
          case "blackjack": summaryKey = "blackjackWin"; summaryClass = "flash-win"; Sound.blackjack(); showResult("bj", "bjShort", profit); break;
          case "win": summaryKey = "playerWin"; summaryClass = "flash-win"; Sound.win(); showResult("win", "youWin", profit); break;
          case "dealerBust": summaryKey = "dealerBust"; summaryClass = "flash-win"; Sound.win(); showResult("win", "youWin", profit); break;
          case "push": summaryKey = "push"; summaryClass = ""; Sound.push(); showResult("push", "pushShort"); break;
          case "bust": summaryKey = "bust"; summaryClass = "flash-lose"; showResult("lose", "bustShort", profit); break;
          case "lose": summaryKey = "dealerWin"; summaryClass = "flash-lose"; Sound.lose(); showResult("lose", "youLose", profit); break;
        }
      }
    } else {
      // Multi-hand: summarise net
      if (profit > 0) { summaryKey = "playerWin"; summaryClass = "flash-win"; Sound.win(); showResult("win", "youWin", profit); }
      else if (profit < 0) { summaryKey = "dealerWin"; summaryClass = "flash-lose"; Sound.lose(); showResult("lose", "youLose", profit); }
      else { summaryKey = "push"; summaryClass = ""; Sound.push(); showResult("push", "pushShort"); }
    }
    if (summaryKey) setBannerKey(summaryKey, summaryClass);
    finishRound(profit, totalReturn, { sidePaymentAmount: round.insuranceReturn + sideReturn });
  }

  function prepareHandSettlements() {
    var hasPayment = false;
    state.hands.forEach(function (hand, index) {
      var wager = el.playerHands.querySelector('.hand-wager[data-hand-index="' + index + '"]');
      if (!wager) return;
      var payout = wager.querySelector(".hand-payout-stack");
      if (!payout || hand.payoutAmount <= 0) return;
      renderChipPile(payout, hand.payoutAmount, "bet-stack payout-stack hand-payout-stack");
      void payout.offsetWidth;
      payout.classList.add("arriving");
      hasPayment = true;
    });
    return hasPayment;
  }

  function moveHandSettlements() {
    var moved = false;
    state.hands.forEach(function (hand, index) {
      var wager = el.playerHands.querySelector('.hand-wager[data-hand-index="' + index + '"]');
      if (!wager) return;
      var original = wager.querySelector(".hand-bet-stack");
      var payout = wager.querySelector(".hand-payout-stack");
      var returns = handReturnsWager(hand.result);
      if (original) {
        original.classList.remove("to-player", "to-dealer", "to-push");
        original.classList.add(returns ? "to-player" : "to-dealer");
        moved = true;
      }
      if (payout && hand.payoutAmount > 0) {
        payout.classList.remove("arriving");
        payout.classList.add("to-player");
        moved = true;
      }
    });
    return moved;
  }

  // Sweep all cards on the table into the discard tray.
  function collectCards() {
    var nodes = [];
    if (el.dealerHand.querySelectorAll) {
      nodes = nodes.concat([].slice.call(el.dealerHand.querySelectorAll(".card")));
      nodes = nodes.concat([].slice.call(el.playerHands.querySelectorAll(".card")));
    }
    nodes.forEach(function (c, i) {
      prepareCardForDiscard(c, i);
      c.style.animationDelay = (motionTime(i * 40) / 1000) + "s";
      c.classList.add("collecting");
    });
    if (nodes.length) {
      Sound.collect();
      setTimeout(function () {
        state.discardTrayCount = state.discarded;
        renderShoeStatus();
      }, motionTime(420 + nodes.length * 40));
    }
  }

  // Round end: hold the result, then clear the table before betting reopens.
  function finishRound(profit, totalReturn, visual) {
    visual = visual || {};
    state.phase = "payout";
    updateControls(); // betting stays locked until the table is clear

    // Let the result register before the dealer physically settles the wager.
    setTimeout(function () {
      state.phase = "clearing";
      updateControls();
      setBannerKey("settlingWager");

      var sidePaymentAmount = Math.max(0, Math.floor(visual.sidePaymentAmount || 0));
      var hasHandPayment = prepareHandSettlements();
      if (sidePaymentAmount > 0) {
        renderPayoutStack(sidePaymentAmount);
        void el.payoutStack.offsetWidth;
        el.payoutStack.classList.add("arriving");
      }
      if (hasHandPayment || sidePaymentAmount > 0) Sound.payout();

      setTimeout(function () {
        // The balance changes only when the chips actually leave the table.
        state.pendingPayoutVisual = false;
        renderBankroll();
        if (totalReturn > 0) flashBalance();

        if (moveHandSettlements()) Sound.chipsPush();
        if (sidePaymentAmount > 0) {
          el.payoutStack.classList.remove("arriving");
          el.payoutStack.classList.add("to-player");
        }

        setTimeout(function () {
          collectCards();
          hideResult();
          setBannerKey("clearing");
        }, motionTime(120));

        // Clear the settled layout only after cards have reached the discard tray.
        setTimeout(function () {
          el.dealerHand.innerHTML = "";
          el.playerHands.innerHTML = "";
          el.playerHands.className = "hands-row hand-count-0";
          el.dealerScore.textContent = ""; el.dealerScore.className = "score-chip";
          el.playerScore.textContent = ""; el.playerScore.className = "score-chip";
          hideResult(true);
          state.dealer = { cards: [], hideHole: true };
          state.hands = [];
          state.phase = "betting";
          state.bet = 0;
          state.sideBets = { pairs: 0, trio: 0 };
          state.side = null;
          state.betTarget = "main";
          state.insurance = 0;
          state.insuranceMode = null;
          state.evenMoney = false;
          el.insuranceOverlay.hidden = true;
          renderPayoutStack(0);
          renderBet();

          if (!restakeIfBroke()) setBannerKey("placeBetPrompt");
          if (releaseRoundAccount) releaseRoundAccount();
          updateControls();
        }, motionTime(1250));
      }, motionTime(hasHandPayment || sidePaymentAmount > 0 ? 730 : 90));
    }, reducedMotion ? 520 : motionTime(1300));
  }

  // A balance below the smallest chip cannot open a hand, so the house
  // re-stakes the player. The shared wallet can arrive here that low from
  // another table, so this also runs when the table opens.
  function restakeIfBroke() {
    if (state.bankroll >= MIN_BET) return false;
    state.bankroll = START_BANKROLL;
    renderBankroll(true);
    persistAll();
    setRestakeBanner(START_BANKROLL);
    moneyToast(START_BANKROLL, "win");
    return true;
  }

  /* ---------------- Settings & persistence ---------------- */
  function persistBankroll() {
    saveAccount(KEYS.bankroll, state.bankroll);
  }

  function persistStats() {
    saveAccount(KEYS.stats, state.stats);
  }

  function persistSettings() {
    save(KEYS.settings, state.settings);
    save(Pit.KEYS.theme, state.settings.theme);
  }

  function persistAll() {
    persistBankroll();
    persistStats();
    persistSettings();
  }

  /* ---------------- Unfinished rounds ---------------- */
  // The saved balance stays the pre-round balance; the live round is saved
  // beside it whenever the table waits for the player or hands over to the
  // dealer. A reload, a crash or a closed tab therefore resumes the same hand,
  // and a snapshot that cannot be trusted voids the round, returning its stake.
  function saveRound(resume) {
    saveAccount(KEYS.round, RoundStore.capture(state, resume, Rules.RULE_FIELDS));
    persistStats();
  }
  function clearRound() {
    removeAccount(KEYS.round);
  }

  function resumeRound() {
    var raw = loadAccount(KEYS.round, null);
    if (raw == null) return false;
    var round = RoundStore.restore(raw, {
      rules: state.settings, ruleFields: Rules.RULE_FIELDS,
      ranks: Engine.RANKS, suits: Engine.SUITS, maxWager: Engine.MAX_WAGER
    });
    if (!round || round.stake > state.bankroll || (round.side && round.side.returned !== null && !sideReturnPossible(round.side))) {
      clearRound();
      toastKey("roundVoided", "");
      return false;
    }
    state.bankroll -= round.stake;
    state.bet = round.bet;
    state.lastBet = round.lastBet;
    state.roundStakeLimit = round.roundStakeLimit;
    state.hands = round.hands.map(function (hand) {
      return Object.assign(hand, { result: null, payoutAmount: 0, wagerShown: true });
    });
    state.active = round.active;
    state.dealer = round.dealer;
    state.pendingDeal = round.pending;
    state.insurance = round.insurance;
    state.insuranceMode = round.insuranceMode;
    state.evenMoney = round.evenMoney;
    state.side = round.side ? { stakes: round.side.stakes, returned: round.side.returned, lines: null } : null;
    state.sideBets = round.side ? { pairs: round.side.stakes.pairs, trio: round.side.stakes.trio } : { pairs: 0, trio: 0 };
    state.betTarget = "main";
    state.shoe = round.shoe;
    state.discarded = round.discarded;
    state.discardTrayCount = round.discardTrayCount;
    state.pendingPayoutVisual = false;
    state.busy = false;
    // Cards already on the table reappear in place instead of being dealt again.
    state.dealer.cards.concat(state.pendingDeal).forEach(function (card) { card._shown = true; });
    state.hands.forEach(function (hand) { hand.cards.forEach(function (card) { card._shown = true; }); });
    if (round.resume === "deal") {
      var opening = state.pendingDeal;
      state.pendingDeal = [];
      state.hands[0].cards = [opening[0], opening[2]];
      state.dealer.cards = opening[3] ? [opening[1], opening[3]] : [opening[1]];
    }

    state.phase = { deal: "dealing", insurance: "insurance", player: "player" }[round.resume] || "dealer";
    hideResult(true);
    renderBankroll(true);
    renderBet();
    renderShoeStatus();
    renderStats();
    renderDealer();
    renderPlayer();
    setBannerKey("yourTurn");
    updateControls();
    toastKey("roundRestored", "");

    switch (round.resume) {
      case "deal": afterOpeningDeal(); break;
      case "insurance": openInsurance(state.insuranceMode === "evenMoney"); break;
      case "player": awaitPlayer(); break;
      case "dealer": dealerPlay(); break;
      default: revealAndSettle();
    }
    return true;
  }

  function applySettingsUI() {
    $("setHitSoft17").checked = !!state.settings.hitSoft17;
    applySoundUI();
    document.querySelectorAll("[data-set-decks]").forEach(function (b) {
      var active = parseInt(b.getAttribute("data-set-decks"), 10) === state.settings.decks;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-set-lang]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-set-lang") === I18n.get());
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-lang") === I18n.get()));
    });
    applyTheme();
    applyAnimationSpeed();
    applyCoachUI();
    applyCountUI();
    renderSideBets();
    renderRuleProfileUI();
    renderTableRules();
    updateRuleAvailability();
  }

  function applyTheme() {
    document.body.setAttribute("data-theme", state.settings.theme);
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute("content", Pit.THEME_COLORS[state.settings.theme]);
    document.querySelectorAll("[data-set-theme]").forEach(function (button) {
      var active = button.getAttribute("data-set-theme") === state.settings.theme;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
      button.tabIndex = active ? 0 : -1;
    });
  }

  function applyAnimationSpeed() {
    document.body.setAttribute("data-animation-speed", state.settings.animationSpeed);
    document.querySelectorAll("[data-set-animation]").forEach(function (button) {
      var active = button.getAttribute("data-set-animation") === state.settings.animationSpeed;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
      button.tabIndex = active ? 0 : -1;
    });
  }

  function applyCountUI() {
    document.querySelectorAll("[data-set-count]").forEach(function (button) {
      var active = button.getAttribute("data-set-count") === state.settings.count;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
      button.tabIndex = active ? 0 : -1;
    });
    renderCount();
  }

  function applyCoachUI() {
    document.querySelectorAll("[data-set-coach]").forEach(function (button) {
      var active = button.getAttribute("data-set-coach") === state.settings.coach;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
      button.tabIndex = active ? 0 : -1;
    });
  }

  function applySoundUI() {
    var soundEnabled = Sound.isEnabled();
    $("setSound").checked = soundEnabled;
    $("soundMixer").classList.toggle("muted", !soundEnabled);
    var soundButton = $("soundToggle");
    if (soundButton) {
      var soundKey = soundEnabled ? "muteSound" : "unmuteSound";
      soundButton.setAttribute("aria-pressed", String(soundEnabled));
      soundButton.setAttribute("aria-label", t(soundKey));
      soundButton.setAttribute("title", t(soundKey));
      soundButton.setAttribute("data-i18n-aria-label", soundKey);
      soundButton.setAttribute("data-i18n-title", soundKey);
    }
    var levels = Sound.getVolumes();
    document.querySelectorAll("[data-sound-level]").forEach(function (input) {
      var channel = input.getAttribute("data-sound-level");
      var percent = Math.round((levels[channel] == null ? 1 : levels[channel]) * 100);
      input.value = percent;
      input.style.setProperty("--fill", percent + "%");
      input.setAttribute("aria-valuetext", I18n.percent(percent / 100));
      var output = $(input.id + "Value");
      if (output) output.textContent = I18n.percent(percent / 100);
    });
  }

  function renderTableRules() {
    var dealerRule = $("feltDealerRule");
    if (dealerRule) bindText(dealerRule, state.settings.hitSoft17 ? "dealerRuleHitSoft17" : "dealerRuleStand17");
    renderTableSpecs();
  }

  function updateRuleAvailability() {
    var canChange = state.phase === "betting" && !state.busy;
    var soft17 = $("setHitSoft17");
    if (soft17) soft17.disabled = !canChange;
    document.querySelectorAll("[data-set-decks]").forEach(function (button) {
      button.disabled = !canChange;
      button.setAttribute("aria-disabled", String(!canChange));
    });
    document.querySelectorAll("[data-rule-profile]").forEach(function (button) {
      button.disabled = !canChange;
      button.setAttribute("aria-disabled", String(!canChange));
    });
    var hint = $("rulesHint");
    if (hint) bindText(hint, canChange ? "rulesChangeHint" : "rulesLockedHint");
  }

  /* ---------------- Language UI ---------------- */
  function syncLangButtons() {
    document.querySelectorAll(".lang-btn").forEach(function (b) {
      var active = b.getAttribute("data-lang") === I18n.get();
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
  }

  /* ---------------- Dialog focus management ---------------- */
  var settingsReturnFocus = null;

  function focusableElements(container) {
    return [].slice.call(container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function (node) { return !node.hidden && node.tabIndex >= 0; });
  }

  function trapFocus(container, event) {
    var focusable = focusableElements(container);
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function openSettings(modal) {
    settingsReturnFocus = document.activeElement;
    applySettingsUI();
    renderStats();
    modal.hidden = false;
    var focusable = focusableElements(modal);
    if (focusable.length) focusable[0].focus();
  }

  function closeSettings(modal) {
    if (modal.hidden) return;
    modal.hidden = true;
    if (settingsReturnFocus && typeof settingsReturnFocus.focus === "function") settingsReturnFocus.focus();
    settingsReturnFocus = null;
  }

  /* ---------------- Wire up ---------------- */
  function init() {
    // Apply the persisted visual theme before the table is rendered.
    document.body.setAttribute("data-theme", state.settings.theme);
    document.body.setAttribute("data-animation-speed", state.settings.animationSpeed);
    // Apply saved language to DOM
    I18n.apply(document);
    syncLangButtons();
    Chips.decorateTray($("chipTray"));
    Chips.nameTray($("chipTray"), I18n.locale(), "");

    // Sound preference
    var soundOn = load(KEYS.sound, true);
    if (typeof soundOn !== "boolean") soundOn = true;
    Sound.setVolumes(load(KEYS.audio, null));
    Sound.setEnabled(soundOn);
    var st = $("soundToggle");
    st.setAttribute("aria-pressed", String(soundOn));

    renderBankroll(true);
    renderBet();
    renderStats();
    renderShoeStatus();
    applySettingsUI();
    updateControls();
    persistSettings();
    // A reload replaces this tab's previous page, which may still be letting go
    // of the lock it held for an unfinished hand. Waiting only 700ms here took a
    // slow release for another tab: the table came back empty and the hand only
    // resumed on the next deal.
    var navigation = window.performance && performance.getEntriesByType
      ? performance.getEntriesByType("navigation")[0] : null;
    withAccount(function () {
      if (resumeRound()) return;
      if (!restakeIfBroke()) persistBankroll();
      persistStats(); renderBankroll(true); renderStats();
    }, true, navigation && navigation.type === "reload" ? 4000 : 0);
    if (!sharedAccount) toastKey("temporaryAccount", "");
    window.addEventListener("storage", function (event) {
      if (event.key === Pit.KEYS.theme) {
        state.settings.theme = Pit.normalizeTheme(load(Pit.KEYS.theme, null));
        applyTheme();
      }
      if (event.key === KEYS.bankroll || event.key === KEYS.stats || event.key === null) syncIdleAccount();
    });
    window.addEventListener("focus", syncIdleAccount);
    window.addEventListener("pageshow", syncIdleAccount);

    // Unlock audio on first user gesture
    var unlock = function () { Sound.unlock(); window.removeEventListener("pointerdown", unlock); };
    window.addEventListener("pointerdown", unlock);

    // Chips
    document.querySelectorAll(".chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var raw = chip.getAttribute("data-value");
        addChip(raw === "allin" ? "allin" : parseInt(raw, 10));
      });
    });

    // Buttons
    el.btn.clear.addEventListener("click", clearBet);
    el.btn.rebet.addEventListener("click", rebet);
    el.btn.deal.addEventListener("click", deal);
    el.btn.hit.addEventListener("click", hit);
    el.btn.stand.addEventListener("click", stand);
    el.btn.double.addEventListener("click", doubleDown);
    el.btn.split.addEventListener("click", split);
    el.btn.surrender.addEventListener("click", surrender);
    el.btn.insYes.addEventListener("click", function () { takeInsurance(true); });
    el.btn.insNo.addEventListener("click", function () { takeInsurance(false); });
    el.sideSpots.forEach(function (spot) {
      spot.addEventListener("click", function () { chooseBetTarget(spot.getAttribute("data-side-bet")); });
    });
    el.btn.count.addEventListener("click", openCountCheck);
    $("btnCountAnswer").addEventListener("click", answerCountCheck);
    el.countModal.querySelectorAll("[data-close]").forEach(function (node) { node.addEventListener("click", closeCountCheck); });
    el.countAnswer.addEventListener("keydown", function (event) {
      if (event.key === "Enter") { event.preventDefault(); answerCountCheck(); }
    });

    // Language switch (topbar)
    document.querySelectorAll(".lang-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        I18n.setLanguage(b.getAttribute("data-lang"));
      });
    });
    I18n.onChange(function () {
      syncLangButtons();
      applySettingsUI();
      Chips.nameTray($("chipTray"), I18n.locale(), "");
      updateControls();
      // re-render dynamic text that isn't data-i18n bound
      if (!state.pendingPayoutVisual) renderBankroll(true);
      else el.bankroll.textContent = fmt(bankrollShown);
      el.currentBet.textContent = fmt(state.bet);
      translateHands();
      renderToast();
      renderResultAmount();
      renderStats();
      renderShoeStatus();
      var dealerKey = el.dealerLine && el.dealerLine.getAttribute("data-i18n-pick");
      if (dealerKey) el.dealerLine.textContent = I18n.pick(dealerKey);
      var bannerPick = el.bannerText.getAttribute("data-i18n-pick");
      if (bannerPick === "restake") {
        var restakeAmount = parseInt(el.bannerText.getAttribute("data-i18n-amount"), 10);
        el.bannerText.textContent = I18n.pick("restake", { amount: fmt(restakeAmount) });
      }
    });

    // Sound toggle
    st.addEventListener("click", function () {
      var on = !Sound.isEnabled();
      Sound.setEnabled(on);
      save(KEYS.sound, on);
      st.setAttribute("aria-pressed", String(on));
      applySoundUI();
      if (on) Sound.chip();
    });

    // Settings modal
    var modal = $("settingsModal");
    $("settingsBtn").addEventListener("click", function () {
      openSettings(modal);
    });
    modal.querySelectorAll("[data-close]").forEach(function (c) {
      c.addEventListener("click", function () { closeSettings(modal); });
    });
    var ruleProfileButtons = [].slice.call(document.querySelectorAll("[data-rule-profile]"));
    ruleProfileButtons.forEach(function (button, index) {
      button.addEventListener("click", function () {
        chooseRuleProfile(button.getAttribute("data-rule-profile"));
      });
      button.addEventListener("keydown", function (event) {
        var next = index;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % ruleProfileButtons.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + ruleProfileButtons.length) % ruleProfileButtons.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = ruleProfileButtons.length - 1;
        else return;
        event.preventDefault();
        ruleProfileButtons[next].click();
        ruleProfileButtons[next].focus();
      });
    });
    $("setHitSoft17").addEventListener("change", function (e) {
      if (state.phase !== "betting" || state.busy) { applySettingsUI(); return; }
      state.settings.hitSoft17 = e.target.checked;
      state.settings.ruleProfile = Rules.detectProfile(state.settings);
      persistSettings();
      applySettingsUI();
    });
    $("setSound").addEventListener("change", function (e) {
      Sound.setEnabled(e.target.checked);
      save(KEYS.sound, e.target.checked);
      st.setAttribute("aria-pressed", String(e.target.checked));
      applySoundUI();
      if (e.target.checked) Sound.push();
    });
    document.querySelectorAll("[data-sound-level]").forEach(function (input) {
      input.addEventListener("input", function () {
        var channel = input.getAttribute("data-sound-level");
        Sound.setVolume(channel, Number(input.value) / 100);
        save(KEYS.audio, Sound.getVolumes());
        applySoundUI();
      });
      input.addEventListener("change", function () {
        if (!Sound.isEnabled()) return;
        var channel = input.getAttribute("data-sound-level");
        if (channel === "cards") Sound.card();
        else if (channel === "chips") Sound.chipStack(2);
        else Sound.push();
      });
    });
    document.querySelectorAll("[data-set-decks]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (state.phase !== "betting" || state.busy) return;
        state.settings.decks = parseInt(b.getAttribute("data-set-decks"), 10);
        state.settings.ruleProfile = Rules.detectProfile(state.settings);
        state.shoe = []; // force reshuffle with new deck count next round
        state.discarded = 0;
        state.discardTrayCount = 0;
        if (!sideOffered()) { state.sideBets = { pairs: 0, trio: 0 }; state.betTarget = "main"; renderBet(); }
        persistSettings();
        applySettingsUI();
        renderShoeStatus();
      });
    });
    document.querySelectorAll("[data-set-lang]").forEach(function (b) {
      b.addEventListener("click", function () {
        I18n.setLanguage(b.getAttribute("data-set-lang"));
      });
    });
    var themeButtons = [].slice.call(document.querySelectorAll("[data-set-theme]"));
    themeButtons.forEach(function (button, index) {
      button.addEventListener("click", function () {
        var theme = button.getAttribute("data-set-theme");
        if (ALLOWED_THEMES.indexOf(theme) === -1) return;
        state.settings.theme = theme;
        persistSettings();
        applyTheme();
      });
      button.addEventListener("keydown", function (event) {
        var next = index;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % themeButtons.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + themeButtons.length) % themeButtons.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = themeButtons.length - 1;
        else return;
        event.preventDefault();
        themeButtons[next].click();
        themeButtons[next].focus();
      });
    });
    var animationButtons = [].slice.call(document.querySelectorAll("[data-set-animation]"));
    animationButtons.forEach(function (button, index) {
      button.addEventListener("click", function () {
        var speed = button.getAttribute("data-set-animation");
        if (ALLOWED_ANIMATION_SPEEDS.indexOf(speed) === -1) return;
        state.settings.animationSpeed = speed;
        persistSettings();
        applyAnimationSpeed();
      });
      button.addEventListener("keydown", function (event) {
        var next = index;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % animationButtons.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + animationButtons.length) % animationButtons.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = animationButtons.length - 1;
        else return;
        event.preventDefault();
        animationButtons[next].click();
        animationButtons[next].focus();
      });
    });
    var countButtons = [].slice.call(document.querySelectorAll("[data-set-count]"));
    countButtons.forEach(function (button, index) {
      button.addEventListener("click", function () {
        var mode = button.getAttribute("data-set-count");
        if (CardCount.MODES.indexOf(mode) === -1) return;
        state.settings.count = mode;
        persistSettings();
        applyCountUI();
        updateControls();
      });
      button.addEventListener("keydown", function (event) {
        var next = index;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % countButtons.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + countButtons.length) % countButtons.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = countButtons.length - 1;
        else return;
        event.preventDefault();
        countButtons[next].click();
        countButtons[next].focus();
      });
    });
    var coachButtons = [].slice.call(document.querySelectorAll("[data-set-coach]"));
    coachButtons.forEach(function (button, index) {
      button.addEventListener("click", function () {
        var mode = button.getAttribute("data-set-coach");
        if (ALLOWED_COACH_MODES.indexOf(mode) === -1) return;
        state.settings.coach = mode;
        persistSettings();
        applyCoachUI();
        updateControls();
      });
      button.addEventListener("keydown", function (event) {
        var next = index;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % coachButtons.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + coachButtons.length) % coachButtons.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = coachButtons.length - 1;
        else return;
        event.preventDefault();
        coachButtons[next].click();
        coachButtons[next].focus();
      });
    });
    // Deposit: load any amount onto the balance (replaces the old hard reset).
    var depositInput = $("depositAmount");
    async function commitDeposit() {
      if (await deposit(depositInput.value)) depositInput.value = "";
      depositInput.focus();
    }
    $("btnDeposit").addEventListener("click", commitDeposit);
    depositInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); commitDeposit(); }
    });
    document.querySelectorAll("[data-deposit]").forEach(function (b) {
      b.addEventListener("click", function () {
        deposit(parseInt(b.getAttribute("data-deposit"), 10));
      });
    });
    $("btnResetStats").addEventListener("click", function () {
      withAccount(function () {
        state.stats = Object.assign({}, DEFAULT_STATS);
        persistStats(); renderStats();
      });
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if (modal.hidden === false) {
        if (e.key === "Escape") closeSettings(modal);
        else if (e.key === "Tab") trapFocus(modal, e);
        return;
      }
      if (el.countModal.hidden === false) {
        if (e.key === "Escape") closeCountCheck();
        else if (e.key === "Tab") trapFocus(el.countModal, e);
        return;
      }
      if (state.phase === "insurance") {
        if (e.key === "Escape") { e.preventDefault(); takeInsurance(false); }
        else if (e.key === "Tab") trapFocus(el.insuranceOverlay, e);
        else {
          var insuranceKey = e.key.toLowerCase();
          if (insuranceKey === "y") takeInsurance(true);
          else if (insuranceKey === "n") takeInsurance(false);
        }
        return;
      }
      var target = e.target;
      if (target && target.closest && target.closest('button, input, select, textarea, a[href], [contenteditable="true"], [role="button"]')) return;
      var k = e.key.toLowerCase();
      if (state.phase === "betting") {
        if (k === "enter" || k === "d") { if (!el.btn.deal.disabled) deal(); }
        else if (k === "r") { if (!el.btn.rebet.disabled) rebet(); }
        else if (k === "c") { if (!el.btn.clear.disabled) clearBet(); }
        else if (k === "k") {
          // The key opens the question; it must not become the first letter of the answer.
          if (!el.btn.count.disabled) { e.preventDefault(); openCountCheck(); }
        }
      } else if (state.phase === "player") {
        if (k === "h") { if (!el.btn.hit.disabled) hit(); }
        else if (k === "s") { if (!el.btn.stand.disabled) stand(); }
        else if (k === "d") { if (!el.btn.double.disabled) doubleDown(); }
        else if (k === "p") { if (!el.btn.split.disabled) split(); }
        else if (k === "x") { if (!el.btn.surrender.disabled) surrender(); }
      }
    });

    // A resumed hand is already in play (without Web Locks it resumes
    // synchronously above); the prompt and welcome belong to an empty table,
    // unless the house has just re-staked the player.
    var restaked = el.bannerText.getAttribute("data-i18n-pick") === "restake";
    if (state.phase === "betting" && !restaked) setBannerKey("placeBetPrompt");
    setTimeout(function () { if (state.phase === "betting") dealerSay("sayWelcome"); }, 600);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
