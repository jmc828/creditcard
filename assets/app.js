/* Miles Map — UI wiring. Calculation logic lives in calc.js */
(function () {
  'use strict';
  var MC = window.MilesCalc;
  var R = MC.RULES;

  var state = {
    amount: 1000,
    currency: 'SGD',
    period: 'once',
    rate: R.fallbackRate,
    rateSource: 'fallback',
    rateDate: '',
    mileValue: 2,
    bpiKf: 5000,
    category: 'dining',
    min365: 'yes'
  };

  var $ = function (id) { return document.getElementById(id); };
  var nf0 = new Intl.NumberFormat('en-SG', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('en-SG', { maximumFractionDigits: 1 });
  var nf2 = new Intl.NumberFormat('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var n0 = function (x) { return nf0.format(x); };
  var sgd = function (x) { return (x < 0 ? '−' : '') + 'S$' + nf2.format(Math.abs(x)); };
  var php = function (x) { return (x < 0 ? '−' : '') + '₱' + nf2.format(Math.abs(x)); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function fact(label, value, cls) {
    return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + label + '</dt><dd>' + value + '</dd></div>';
  }

  /* ---------- Hero example (always S$1,000 in SGD) ---------- */
  function renderHero() {
    var r = MC.compute({ amount: 1000, currency: 'SGD', rate: state.rate, mileValueCents: state.mileValue, bpiKfPer25k: state.bpiKf, category: 'dining', ocbc365Min: 'yes' });
    $('heroDbs').textContent = n0(r.dbs.miles) + ' mi';
    $('heroCiti').textContent = sgd(r.citi.cashbackSGD).replace('.00', '') + ' cash';
    $('heroBpi').textContent = n0(r.bpi.milesProrated) + ' mi';
    $('heroO90').textContent = n0(r.o90.miles) + ' mi';
    $('heroOinf').textContent = sgd(r.oinf.cashbackSGD).replace('.00', '') + ' cash';
    $('heroO365').textContent = sgd(r.o365.cashbackSGD).replace('.00', '') + ' cash';
  }

  /* ---------- Main render ---------- */
  function render() {
    var r = MC.compute({ amount: state.amount, currency: state.currency, rate: state.rate, mileValueCents: state.mileValue, bpiKfPer25k: state.bpiKf, category: state.category, ocbc365Min: state.min365 });
    var monthly = state.period === 'monthly';
    var isPHP = state.currency === 'PHP';
    var d = r.dbs, c = r.citi, b = r.bpi, o = r.o90, oi = r.oinf, o3 = r.o365;

    $('amountSym').textContent = isPHP ? '₱' : 'S$';
    $('equiv').textContent = r.amounts.sgd > 0
      ? (isPHP ? php(state.amount) + ' ≈ ' + sgd(r.amounts.sgd) : sgd(state.amount) + ' ≈ ' + php(r.amounts.php))
      : '';
    $('rateShow').textContent = nf2.format(state.rate);
    $('mileValueShow').textContent = nf1.format(state.mileValue) + '¢';

    /* DBS */
    $('dbsTag').textContent = isPHP ? 'Foreign-currency spend · 2.2 mpd' : 'Local spend · 1.3 mpd';
    $('dbsMiles').textContent = n0(d.miles);
    var dh = '';
    dh += fact('Spend counted', sgd(r.amounts.sgd));
    dh += fact('DBS Points earned', n0(d.points) + ' pts');
    dh += fact('Effective rate', nf2.format(d.effectiveMpd) + ' mpd');
    if (isPHP) dh += fact('Foreign fee (3.25%)', '−' + sgd(d.fxFeeSGD), 'neg');
    if (monthly) {
      dh += fact('Miles per year', n0(d.miles * 12), 'pos');
      if (d.points > 0) dh += fact('First transfer after', Math.ceil(R.dbs.transferBlockPts / d.points) + ' month(s)');
    } else if (d.transferableBlocks > 0) {
      dh += fact('Ready to transfer', n0(d.transferableMiles) + ' miles', 'pos');
    } else if (d.points > 0) {
      var ptsPer5 = isPHP ? R.dbs.ptsPer5Fcy : R.dbs.ptsPer5Local;
      dh += fact('Until first transfer', sgd(d.pointsToNextBlock * 5 / ptsPer5) + ' more spend');
    }
    dh += fact('Value after fees', sgd(d.netValueSGD), d.netValueSGD < 0 ? 'neg' : '');
    $('dbsFacts').innerHTML = dh + '<p class="rc__note">Transfers go in blocks of 5,000 pts (10,000 miles) for S$27.25 each. Bigger transfers cost less per mile.</p>';

    /* Citi */
    $('citiCash').textContent = sgd(c.cashbackSGD);
    var ch = '';
    ch += fact('Spend counted', sgd(r.amounts.sgd));
    ch += fact('Cash back rate', '1.6%');
    if (isPHP) ch += fact('Foreign fee (~3.25%)', '−' + sgd(c.fxFeeSGD), 'neg');
    ch += fact('Equivalent in miles', '≈ ' + n0(c.equivMiles) + ' mi');
    if (monthly) ch += fact('Cash back per year', sgd(c.cashbackSGD * 12), 'pos');
    ch += fact('Value after fees', sgd(c.netValueSGD), c.netValueSGD < 0 ? 'neg' : '');
    $('citiFacts').innerHTML = ch + '<p class="rc__note">Cash back can\'t be converted to KrisFlyer. "Equivalent" assumes you value a mile at ' + nf1.format(state.mileValue) + '¢.</p>';

    /* BPI */
    $('bpiTag').textContent = isPHP ? 'Peso spend · no foreign fee' : 'Foreign spend · 1.85% fee';
    $('bpiMiles').textContent = n0(b.milesProrated);
    var bh = '';
    bh += fact('Spend counted', php(r.amounts.php));
    bh += fact('BPI points earned', n0(b.points) + ' pts');
    if (!isPHP) bh += fact('Foreign fee (1.85%)', '−' + php(b.fxFeePHP) + ' (' + sgd(b.fxFeeSGD) + ')', 'neg');
    if (monthly) {
      bh += fact('Miles per year (pro-rated)', n0(b.milesProrated * 12), 'pos');
      if (b.points > 0) bh += fact('First 25,000-pt block after', Math.ceil(R.bpi.kfBlockPts / b.points) + ' month(s)');
    } else if (b.kfBlocks > 0) {
      bh += fact('Ready to convert', n0(b.kfMilesRedeemable) + ' miles', 'pos');
    } else if (b.points > 0) {
      bh += fact('Until first block', n0(b.pointsToNextKfBlock) + ' more pts');
    }
    bh += fact('Cash route (credits)', php(b.cashbackPHP) + ' · ' + nf2.format(b.cashbackPct * 100) + '%');
    bh += fact('Miles value after fees', sgd(b.netValueMilesSGD), b.netValueMilesSGD < 0 ? 'neg' : '');
    $('bpiFacts').innerHTML = bh +
      '<p class="rc__note warn"><b>Check eligibility:</b> BPI offers KrisFlyer conversion to cardholders <b>residing in the Philippines</b>. Miles are shown pro-rated; in practice you convert in 25,000-point blocks.</p>';

    /* OCBC 90°N */
    $('o90Tag').textContent = isPHP ? 'Foreign-currency spend · 2.1 mpd' : 'Local spend · 1.3 mpd';
    $('o90Miles').textContent = n0(o.miles);
    var oh = '';
    oh += fact('Spend counted', sgd(r.amounts.sgd));
    oh += fact('Earn rule', (isPHP ? '10.5' : '6.5') + ' miles per S$5');
    oh += fact('Effective rate', nf2.format(o.effectiveMpd) + ' mpd');
    if (isPHP) oh += fact('Foreign fee (3.25%)', '−' + sgd(o.fxFeeSGD), 'neg');
    if (monthly) {
      oh += fact('Miles per year', n0(o.miles * 12), 'pos');
    } else if (o.readyToTransfer) {
      oh += fact('Ready to transfer', n0(o.miles) + ' miles', 'pos');
    } else if (o.miles > 0 || r.amounts.sgd > 0) {
      oh += fact('Until 1,000-mile minimum', n0(o.milesToMinimum) + ' more miles');
    }
    oh += fact('Value after fees', sgd(o.netValueSGD), o.netValueSGD < 0 ? 'neg' : '');
    $('o90Facts').innerHTML = oh + '<p class="rc__note">1 90°N Mile = 1 KrisFlyer mile. S$25 per conversion, min. 1,000 miles. Miles are awarded per full S$5, so small purchases can earn nothing.</p>';

    /* OCBC INFINITY */
    $('oinfCash').textContent = sgd(oi.cashbackSGD);
    var ih = '';
    ih += fact('Spend counted', sgd(r.amounts.sgd));
    ih += fact('Cash back rate', '1.6%');
    if (isPHP) ih += fact('Foreign fee (~3.25%)', '−' + sgd(oi.fxFeeSGD), 'neg');
    ih += fact('Equivalent in miles', '≈ ' + n0(oi.equivMiles) + ' mi');
    if (monthly) ih += fact('Cash back per year', sgd(oi.cashbackSGD * 12), 'pos');
    ih += fact('Value after fees', sgd(oi.netValueSGD), oi.netValueSGD < 0 ? 'neg' : '');
    $('oinfFacts').innerHTML = ih + '<p class="rc__note">Cash back can\'t be converted to KrisFlyer. "Equivalent" assumes you value a mile at ' + nf1.format(state.mileValue) + '¢.</p>';

    /* OCBC 365 */
    $('o365Tag').textContent = o3.bonusApplied ? o3.categoryLabel + ' · ' + nf1.format(o3.rate * 100) + '%' : (o3.isBonus ? 'S$800 minimum not met · 0.25%' : 'Not a bonus category · 0.25%');
    $('o365Cash').textContent = sgd(o3.cashbackSGD);
    var th = '';
    th += fact('Spend counted', sgd(r.amounts.sgd));
    th += fact('Cash back rate', nf2.format(o3.rate * 100) + '%');
    th += fact('S$800 monthly minimum', o3.minMet ? 'Met' : 'Not met', o3.minMet ? 'pos' : 'neg');
    if (o3.capped) th += fact('Monthly cap (S$160)', 'Hit', 'neg');
    if (isPHP) th += fact('Foreign fee (3.25%)', '−' + sgd(o3.fxFeeSGD), 'neg');
    th += fact('Equivalent in miles', '≈ ' + n0(o3.equivMiles) + ' mi');
    if (monthly) th += fact('Cash back per year', sgd(o3.cashbackSGD * 12), 'pos');
    th += fact('Value after fees', sgd(o3.netValueSGD), o3.netValueSGD < 0 ? 'neg' : '');
    var tnote = o3.capped
      ? 'You\'ve hit the S$160 monthly cap. Spend beyond about S$' + n0(o3.spendToHitCap) + ' a month in bonus categories earns nothing extra.'
      : 'Bonus rates need S$800 of posted spend a month and the shop\'s merchant code must match the category. Cash back can\'t be converted to miles.';
    $('o365Facts').innerHTML = th + '<p class="rc__note">' + tnote + '</p>';

    /* best-value badge */
    ['dbs', 'citi', 'bpi', 'o90', 'oinf', 'o365'].forEach(function (id) {
      $('rc' + id.charAt(0).toUpperCase() + id.slice(1)).classList.toggle('is-best', r.winner === id);
    });

    renderVerdict(r, monthly, isPHP);
    renderBars(r);
  }

  function renderVerdict(r, monthly, isPHP) {
    var el = $('verdict');
    if (!(r.amounts.sgd > 0)) { el.innerHTML = '<p>Enter an amount to see how many miles each card earns.</p>'; return; }
    var names = { dbs: 'DBS Altitude', citi: 'Citi Cash Back+', bpi: 'BPI Signature (miles route)', o90: 'OCBC 90°N', oinf: 'OCBC INFINITY', o365: 'OCBC 365' };
    var nets = { dbs: r.dbs.netValueSGD, citi: r.citi.netValueSGD, bpi: r.bpi.netValueMilesSGD, o90: r.o90.netValueSGD, oinf: r.oinf.netValueSGD, o365: r.o365.netValueSGD };
    var per = monthly ? ' a month' : '';
    var catTxt = r.o365.isBonus ? ' on ' + r.o365.categoryLabel.replace(/ \(.*\)/, '').toLowerCase() : '';
    var spendTxt = (isPHP ? php(state.amount) : sgd(state.amount)).replace('.00', '') + per + catTxt + ' in ' + state.currency;
    var w = r.winner;
    var line = '<p>For <b>' + esc(spendTxt) + '</b>, <b>' + names[w] + '</b> gives the best value after fees: about <b>' + sgd(nets[w]) + '</b>' + (monthly ? ' per month' : '') + '.</p>';
    var bits = [];
    if (w !== 'dbs') bits.push('DBS: ' + n0(r.dbs.miles) + ' miles (' + sgd(nets.dbs) + ')');
    if (w !== 'o90') bits.push('90°N: ' + n0(r.o90.miles) + ' miles (' + sgd(nets.o90) + ')');
    if (w !== 'citi') bits.push('Citi: ' + sgd(r.citi.cashbackSGD) + ' cash back (' + sgd(nets.citi) + ')');
    if (w !== 'o365') bits.push('365: ' + sgd(r.o365.cashbackSGD) + ' cash back (' + sgd(nets.o365) + ')');
    if (w !== 'oinf') bits.push('INFINITY: ' + sgd(r.oinf.cashbackSGD) + ' cash back (' + sgd(nets.oinf) + ')');
    if (w !== 'bpi') bits.push('BPI: ' + n0(r.bpi.milesProrated) + ' miles if converted (' + sgd(nets.bpi) + ')');
    var extra = bits.length ? '<small>Others: ' + bits.join(' · ') + '</small>' : '';
    if (w === 'bpi') extra += '<small>BPI\'s miles route needs a Philippine residence address, so confirm you\'re eligible first.</small>';
    el.innerHTML = line + extra;
  }

  function renderBars(r) {
    var rows = [
      { id: 'dbs', label: 'DBS Altitude', v: r.dbs.netValueSGD },
      { id: 'o90', label: 'OCBC 90°N', v: r.o90.netValueSGD },
      { id: 'citi', label: 'Citi Cash Back+', v: r.citi.netValueSGD },
      { id: 'oinf', label: 'OCBC INFINITY', v: r.oinf.netValueSGD },
      { id: 'o365', label: 'OCBC 365', v: r.o365.netValueSGD },
      { id: 'bpi', label: 'BPI → KrisFlyer', v: r.bpi.netValueMilesSGD },
      { id: 'bpi', label: 'BPI → credits', v: r.bpi.netValueCashSGD }
    ];
    var vals = rows.map(function (x) { return x.v; });
    var min = Math.min.apply(null, vals.concat(0));
    var max = Math.max.apply(null, vals.concat(0));
    var span = (max - min) || 1;
    var zero = (-min) / span * 100;
    var html = rows.map(function (x) {
      var w = Math.abs(x.v) / span * 100;
      var left = x.v >= 0 ? zero : zero - w;
      return '<div class="row"><span>' + x.label + '</span>' +
        '<div class="track" style="--c:var(--' + x.id + ')">' +
        (min < 0 ? '<span class="zero" style="left:' + zero + '%"></span>' : '') +
        '<span class="fill' + (x.v < 0 ? ' neg' : '') + '" style="left:' + left + '%;width:' + w + '%"></span></div>' +
        '<span class="val">' + sgd(x.v) + '</span></div>';
    }).join('');
    $('bars').innerHTML = html;
    $('barsSub').textContent = state.period === 'monthly' ? 'per month' : 'for this spend';
  }

  /* ---------- Quick-amount chips ---------- */
  function renderChips() {
    var amounts = state.currency === 'SGD' ? [100, 500, 1000, 3000] : [2000, 5000, 20000, 50000];
    $('chips').innerHTML = amounts.map(function (a) {
      return '<button type="button" class="chip" data-a="' + a + '">' + (state.currency === 'SGD' ? 'S$' : '₱') + n0(a) + '</button>';
    }).join('');
  }

  /* ---------- Exchange rate ---------- */
  function setRateStatus(msg) { $('rateStatus').textContent = msg; }

  function withTimeout(url, ms) {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, ms);
    return fetch(url, { signal: ctl.signal }).then(function (res) {
      clearTimeout(t);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function fetchRate() {
    setRateStatus('Looking up the live rate…');
    return withTimeout('https://api.frankfurter.dev/v1/latest?base=SGD&symbols=PHP', 6000)
      .then(function (j) { if (!j || !j.rates || !j.rates.PHP) throw new Error('bad'); return { rate: j.rates.PHP, date: j.date, src: 'ECB via Frankfurter' }; })
      .catch(function () {
        return withTimeout('https://open.er-api.com/v6/latest/SGD', 6000).then(function (j) {
          if (!j || !j.rates || !j.rates.PHP) throw new Error('bad');
          return { rate: j.rates.PHP, date: (j.time_last_update_utc || '').slice(5, 16), src: 'open.er-api.com' };
        });
      })
      .then(function (x) {
        state.rate = x.rate; state.rateSource = 'live'; state.rateDate = x.date;
        $('rate').value = x.rate.toFixed(4);
        setRateStatus('Live market rate · ' + x.date + ' · ' + x.src);
        syncConverter('sgd'); render(); renderHero();
      })
      .catch(function () {
        state.rateSource = 'fallback';
        if (!$('rate').value) $('rate').value = R.fallbackRate.toFixed(4);
        setRateStatus('Couldn\'t reach a live source, so this uses an approximate Dec 2026 rate (' + R.fallbackRate + '). You can type your own.');
        syncConverter('sgd'); render(); renderHero();
      });
  }

  /* ---------- Converter ---------- */
  function syncConverter(from) {
    var rate = state.rate;
    if (from === 'sgd') {
      var s = parseFloat($('cvSgd').value);
      $('cvPhp').value = isFinite(s) ? (s * rate).toFixed(2) : '';
    } else {
      var p = parseFloat($('cvPhp').value);
      $('cvSgd').value = isFinite(p) ? (p / rate).toFixed(2) : '';
    }
    $('cvNote').textContent = '1 SGD = ' + nf2.format(rate) + ' PHP · 1 PHP = ' + (1 / rate).toFixed(5) + ' SGD' +
      (state.rateSource === 'live' ? ' · live rate (' + state.rateDate + ')' : ' · approximate rate (editable in the calculator)');
  }

  /* ---------- Wiring ---------- */
  function seg(id, key, after) {
    $(id).addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-v]');
      if (!btn) return;
      Array.prototype.forEach.call($(id).children, function (b) { b.setAttribute('aria-checked', b === btn ? 'true' : 'false'); });
      state[key] = btn.getAttribute('data-v');
      if (after) after();
      render();
    });
  }

  function init() {
    $('rate').value = state.rate.toFixed(4);

    $('amount').addEventListener('input', function () { state.amount = parseFloat(this.value) || 0; render(); });
    $('chips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      state.amount = parseFloat(b.getAttribute('data-a'));
      $('amount').value = state.amount;
      render();
    });
    seg('curSeg', 'currency', function () {
      // keep the amount sensible when switching currency
      var def = state.currency === 'PHP' ? 50000 : 1000;
      if (state.amount === 1000 || state.amount === 50000) { state.amount = def; $('amount').value = def; }
      renderChips();
    });
    seg('perSeg', 'period');

    $('rate').addEventListener('input', function () {
      var v = parseFloat(this.value);
      if (v > 0) { state.rate = v; state.rateSource = 'manual'; setRateStatus('Using your own rate.'); syncConverter('sgd'); render(); renderHero(); }
    });
    $('rateRefresh').addEventListener('click', fetchRate);
    $('category').addEventListener('change', function () { state.category = this.value; render(); });
    $('min365').addEventListener('change', function () { state.min365 = this.value; render(); });
    $('mileValue').addEventListener('input', function () { state.mileValue = parseFloat(this.value) || 2; render(); renderHero(); });
    $('bpiRate').addEventListener('change', function () { state.bpiKf = parseInt(this.value, 10); render(); renderHero(); });

    $('cvSgd').addEventListener('input', function () { syncConverter('sgd'); });
    $('cvPhp').addEventListener('input', function () { syncConverter('php'); });

    renderChips();
    syncConverter('sgd');
    render();
    renderHero();
    fetchRate();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
