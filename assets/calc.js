/*
 * Miles Map — calculation engine (pure functions, no DOM).
 * Works in the browser (window.MilesCalc) and in Node (module.exports) so it can be tested.
 *
 * All earn rules below were researched on 12 Dec 2026 from the banks' own pages and
 * Singapore miles blogs. Banks change these without notice — always confirm with the issuer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MilesCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RULES = {
    verifiedOn: '2026-12-12',
    fallbackRate: 49.42, // PHP per 1 SGD, mid-market (approx. Dec 2026) — only used if the live lookup fails

    dbs: {
      name: 'DBS Altitude Visa Signature',
      localMpd: 1.3,          // miles per S$1, spend charged in SGD
      fcyMpd: 2.2,            // miles per S$1, spend charged in a foreign currency (PHP counts)
      ptsPer5Local: 3.25,     // DBS Points per S$5 (3.25 pts x 2 = 6.5 miles per S$5 = 1.3 mpd)
      ptsPer5Fcy: 5.5,        // DBS Points per S$5 (5.5 x 2 = 11 miles per S$5 = 2.2 mpd)
      milesPerPoint: 2,       // 1 DBS Point = 2 KrisFlyer miles
      transferBlockPts: 5000, // transfers happen in blocks of 5,000 pts (= 10,000 miles)
      transferFeeSGD: 27.25,  // per transfer, incl. GST
      fxFee: 0.0325           // foreign currency transaction fee
    },

    citi: {
      name: 'Citi Cash Back+ Mastercard',
      cashback: 0.016,        // 1.6% on eligible spend, no minimum, no cap
      fxFee: 0.0325           // per third-party listings; Citi's product page does not state it — verify
    },

    bpi: {
      name: 'BPI Signature Visa',
      ptsPerBlock: 2,         // 2 BPI points ...
      blockPhp: 20,           // ... for every PHP 20
      fxFee: 0.0185,          // foreign currency conversion fee
      kfBlockPts: 25000,      // KrisFlyer conversion happens in blocks of 25,000 points
      kfMilesOptions: { high: 5000, low: 3500 }, // BPI pages disagree: 1,000 + 4,000 bonus vs 1,000 + 2,500 bonus
      shoppingBlockPts: 20000, // 20,000 pts = PHP 1,000 shopping credits (the "cashback" route)
      shoppingBlockPhp: 1000
    },

    ocbc90: {
      name: 'OCBC 90°N Mastercard',
      milesPer5Local: 6.5,    // 90°N Miles per S$5 local spend (1.3 mpd)
      milesPer5Fcy: 10.5,     // 90°N Miles per S$5 foreign-currency spend (2.1 mpd)
      milesPerMile: 1,        // 1 90°N Mile = 1 KrisFlyer mile
      minTransferMiles: 1000,
      transferFeeSGD: 25,     // per conversion request
      fxFee: 0.0325
    },

    ocbcInf: {
      name: 'OCBC INFINITY Cashback Card',
      cashback: 0.016,        // 1.6%, no minimum, no cap
      fxFee: 0.0325
    },

    // Rates effective 1 Nov 2026 (OCBC T&Cs wef 1 Nov 2026).
    ocbc365: {
      name: 'OCBC 365 Credit Card',
      minSpend: 800,          // S$ per calendar month, needed for the bonus categories
      monthlyCap: 160,        // S$ cashback cap per month on bonus categories (shared across categories)
      baseRate: 0.0025,       // 0.25% on everything else, with or without the minimum spend
      fxFee: 0.0325,
      categories: {
        dining:    { label: 'Dining & food delivery', rate: 0.06 },
        groceries: { label: 'Groceries',              rate: 0.06 },
        transport: { label: 'Land transport',         rate: 0.06 },
        petrol:    { label: 'Petrol',                 rate: 0.06 },
        watsons:   { label: 'Watsons (until 31 Mar 2027)', rate: 0.03 },
        other:     { label: 'Anything else',          rate: 0.0025 }
      }
    }
  };

  function floorEps(x) { return Math.floor(x + 1e-9); }
  function round2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
  function clean(n) { n = Number(n); return isFinite(n) && n > 0 ? n : 0; }

  /** Convert the entered amount into both currencies at the given PHP-per-SGD rate. */
  function toAmounts(amount, currency, rate) {
    amount = clean(amount);
    rate = clean(rate) || RULES.fallbackRate;
    return {
      sgd: currency === 'SGD' ? amount : amount / rate,
      php: currency === 'PHP' ? amount : amount * rate
    };
  }

  function dbs(sgd, isForeign, mileValueCents) {
    var r = RULES.dbs;
    var ptsPer5 = isForeign ? r.ptsPer5Fcy : r.ptsPer5Local;
    var points = floorEps(sgd / 5 * ptsPer5);
    var miles = points * r.milesPerPoint;
    var fxFeeSGD = isForeign ? sgd * r.fxFee : 0;
    var blocks = floorEps(points / r.transferBlockPts);
    var valueSGD = miles * mileValueCents / 100;
    var transferFeeAmortised = miles * (r.transferFeeSGD / (r.transferBlockPts * r.milesPerPoint)); // worst case: one 10,000-mile transfer
    return {
      rateLabel: (isForeign ? r.fcyMpd : r.localMpd) + ' miles per S$1',
      mpdRule: isForeign ? r.fcyMpd : r.localMpd,
      points: points,
      miles: miles,
      effectiveMpd: sgd > 0 ? miles / sgd : 0,
      fxFeeSGD: fxFeeSGD,
      transferableBlocks: blocks,
      transferableMiles: blocks * r.transferBlockPts * r.milesPerPoint,
      pointsToNextBlock: r.transferBlockPts - (points % r.transferBlockPts),
      spendForFirstBlockSGD: r.transferBlockPts * 5 / ptsPer5,
      valueSGD: valueSGD,
      transferFeeAmortisedSGD: transferFeeAmortised,
      netValueSGD: valueSGD - fxFeeSGD - transferFeeAmortised
    };
  }

  function citi(sgd, isForeign, mileValueCents) {
    var r = RULES.citi;
    var cashbackSGD = Math.floor(sgd * r.cashback * 100 + 1e-9) / 100;
    var fxFeeSGD = isForeign ? sgd * r.fxFee : 0;
    return {
      cashbackSGD: cashbackSGD,
      equivMiles: mileValueCents > 0 ? cashbackSGD * 100 / mileValueCents : 0,
      effectiveMpd: sgd > 0 && mileValueCents > 0 ? (cashbackSGD * 100 / mileValueCents) / sgd : 0,
      fxFeeSGD: fxFeeSGD,
      netValueSGD: cashbackSGD - fxFeeSGD
    };
  }

  function ocbc90(sgd, isForeign, mileValueCents) {
    var r = RULES.ocbc90;
    var per5 = isForeign ? r.milesPer5Fcy : r.milesPer5Local;
    // OCBC rounds the charged amount down to the whole dollar, then awards per full S$5 block.
    var blocks = floorEps(Math.floor(sgd + 1e-9) / 5);
    // 6.5 / 10.5 miles per block: the transaction total is rounded to a whole number (half-miles round up, e.g. S$5 = 7 miles).
    var miles = Math.floor(blocks * per5 + 0.5 + 1e-9) * r.milesPerMile;
    var fxFeeSGD = isForeign ? sgd * r.fxFee : 0;
    var valueSGD = miles * mileValueCents / 100;
    var transferFeeAmortised = miles * (r.transferFeeSGD / 10000); // spread over a 10,000-mile transfer
    return {
      mpdRule: per5 / 5,
      miles: miles,
      effectiveMpd: sgd > 0 ? miles / sgd : 0,
      fxFeeSGD: fxFeeSGD,
      readyToTransfer: miles >= r.minTransferMiles,
      milesToMinimum: Math.max(0, r.minTransferMiles - miles),
      valueSGD: valueSGD,
      transferFeeAmortisedSGD: transferFeeAmortised,
      netValueSGD: valueSGD - fxFeeSGD - transferFeeAmortised
    };
  }

  function ocbcInf(sgd, isForeign, mileValueCents) {
    var r = RULES.ocbcInf;
    var cashbackSGD = Math.floor(sgd * r.cashback * 100 + 1e-9) / 100;
    var fxFeeSGD = isForeign ? sgd * r.fxFee : 0;
    return {
      cashbackSGD: cashbackSGD,
      equivMiles: mileValueCents > 0 ? cashbackSGD * 100 / mileValueCents : 0,
      effectiveMpd: sgd > 0 && mileValueCents > 0 ? (cashbackSGD * 100 / mileValueCents) / sgd : 0,
      fxFeeSGD: fxFeeSGD,
      netValueSGD: cashbackSGD - fxFeeSGD
    };
  }

  /**
   * OCBC 365: bonus rate only when the S$800 monthly minimum is met; bonus cashback capped at S$160 per month.
   * The entered amount is treated as the only bonus-category spend in that month.
   */
  function ocbc365(sgd, isForeign, mileValueCents, category, minMet) {
    var r = RULES.ocbc365;
    var cat = r.categories[category] || r.categories.other;
    var isBonus = category !== 'other' && r.categories[category];
    var met = minMet || sgd >= r.minSpend;
    var rate = isBonus && met ? cat.rate : r.baseRate;
    var uncapped = Math.floor(sgd * rate * 100 + 1e-9) / 100;
    var capped = isBonus && met && uncapped > r.monthlyCap;
    var cashbackSGD = capped ? r.monthlyCap : uncapped;
    var fxFeeSGD = isForeign ? sgd * r.fxFee : 0;
    return {
      category: isBonus ? category : 'other',
      categoryLabel: cat.label,
      rate: rate,
      minMet: met,
      isBonus: !!isBonus,
      bonusApplied: !!(isBonus && met),
      capped: capped,
      spendToHitCap: cat.rate > 0 ? r.monthlyCap / cat.rate : 0,
      cashbackSGD: cashbackSGD,
      equivMiles: mileValueCents > 0 ? cashbackSGD * 100 / mileValueCents : 0,
      effectiveMpd: sgd > 0 && mileValueCents > 0 ? (cashbackSGD * 100 / mileValueCents) / sgd : 0,
      fxFeeSGD: fxFeeSGD,
      netValueSGD: cashbackSGD - fxFeeSGD
    };
  }

  function bpi(php, sgd, rate, isForeign, mileValueCents, kfPer25k) {
    var r = RULES.bpi;
    var points = floorEps(php / r.blockPhp) * r.ptsPerBlock;
    var milesPerPoint = kfPer25k / r.kfBlockPts;
    var milesProrated = points * milesPerPoint;
    var kfBlocks = floorEps(points / r.kfBlockPts);
    var fxFeePHP = isForeign ? php * r.fxFee : 0;
    var fxFeeSGD = fxFeePHP / rate;
    var cashbackPHP = points * (r.shoppingBlockPhp / r.shoppingBlockPts);
    var cashbackSGD = cashbackPHP / rate;
    var valueSGD = milesProrated * mileValueCents / 100;
    return {
      points: points,
      milesProrated: milesProrated,
      effectiveMpd: sgd > 0 ? milesProrated / sgd : 0,
      kfBlocks: kfBlocks,
      kfMilesRedeemable: kfBlocks * kfPer25k,
      pointsToNextKfBlock: r.kfBlockPts - (points % r.kfBlockPts),
      fxFeePHP: fxFeePHP,
      fxFeeSGD: fxFeeSGD,
      cashbackPHP: cashbackPHP,
      cashbackSGD: cashbackSGD,
      cashbackPct: php > 0 ? cashbackPHP / php : 0,
      shoppingBlocks: floorEps(points / r.shoppingBlockPts),
      valueSGD: valueSGD,
      netValueMilesSGD: valueSGD - fxFeeSGD,
      netValueCashSGD: cashbackSGD - fxFeeSGD
    };
  }

  /**
   * @param {{amount:number, currency:'SGD'|'PHP', rate:number, mileValueCents:number, bpiKfPer25k:number}} input
   */
  function compute(input) {
    var currency = input.currency === 'PHP' ? 'PHP' : 'SGD';
    var rate = clean(input.rate) || RULES.fallbackRate;
    var mileValueCents = clean(input.mileValueCents) || 2;
    var kfPer25k = clean(input.bpiKfPer25k) || RULES.bpi.kfMilesOptions.high;
    var amt = toAmounts(input.amount, currency, rate);

    var isForeignForSG = currency === 'PHP';   // PHP charge on an SG card = foreign currency
    var isForeignForPH = currency === 'SGD';   // SGD charge on a PH card = foreign currency

    var d = dbs(amt.sgd, isForeignForSG, mileValueCents);
    var c = citi(amt.sgd, isForeignForSG, mileValueCents);
    var b = bpi(amt.php, amt.sgd, rate, isForeignForPH, mileValueCents, kfPer25k);

    var o = ocbc90(amt.sgd, isForeignForSG, mileValueCents);
    var oi = ocbcInf(amt.sgd, isForeignForSG, mileValueCents);
    var category = input.category || 'other';
    var o365 = ocbc365(amt.sgd, isForeignForSG, mileValueCents, category, input.ocbc365Min !== 'no');

    var contenders = [
      { id: 'dbs', net: d.netValueSGD },
      { id: 'citi', net: c.netValueSGD },
      { id: 'o90', net: o.netValueSGD },
      { id: 'oinf', net: oi.netValueSGD },
      { id: 'o365', net: o365.netValueSGD },
      { id: 'bpi', net: b.netValueMilesSGD }
    ].sort(function (x, y) { return y.net - x.net; });

    return {
      input: { amount: clean(input.amount), currency: currency, rate: rate, mileValueCents: mileValueCents, bpiKfPer25k: kfPer25k },
      amounts: amt,
      dbs: d, citi: c, bpi: b, o90: o, oinf: oi, o365: o365,
      ranking: contenders,
      winner: amt.sgd > 0 ? contenders[0].id : null
    };
  }

  return { RULES: RULES, compute: compute, toAmounts: toAmounts, floorEps: floorEps, round2: round2 };
});
