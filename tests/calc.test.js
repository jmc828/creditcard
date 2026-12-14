// Run with: node tests/calc.test.js
const assert = require('assert');
const { compute, toAmounts } = require('../assets/calc.js');

let n = 0;
function t(name, fn) { fn(); n++; console.log('ok -', name); }
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

const base = { rate: 50, mileValueCents: 2, bpiKfPer25k: 5000 };

t('currency conversion both ways', () => {
  const a = toAmounts(1000, 'SGD', 50);
  near(a.sgd, 1000); near(a.php, 50000);
  const b = toAmounts(50000, 'PHP', 50);
  near(b.sgd, 1000); near(b.php, 50000);
});

t('DBS local S$1,000 = 650 pts = 1,300 miles (1.3 mpd)', () => {
  const r = compute({ ...base, amount: 1000, currency: 'SGD' });
  assert.strictEqual(r.dbs.points, 650);
  assert.strictEqual(r.dbs.miles, 1300);
  near(r.dbs.effectiveMpd, 1.3);
  assert.strictEqual(r.dbs.fxFeeSGD, 0);
});

t('DBS rounds down once: S$57.99 local = 37 pts (matches MainlyMiles example)', () => {
  const r = compute({ ...base, amount: 57.99, currency: 'SGD' });
  assert.strictEqual(r.dbs.points, 37);
});

t('DBS S$37 local = 24 pts (matches SingSaver example)', () => {
  const r = compute({ ...base, amount: 37, currency: 'SGD' });
  assert.strictEqual(r.dbs.points, 24);
});

t('DBS foreign: PHP 50,000 at 50 = S$1,000 = 1,100 pts = 2,200 miles, 3.25% fee', () => {
  const r = compute({ ...base, amount: 50000, currency: 'PHP' });
  assert.strictEqual(r.dbs.points, 1100);
  assert.strictEqual(r.dbs.miles, 2200);
  near(r.dbs.fxFeeSGD, 32.5);
});

t('DBS first transfer needs 5,000 pts: S$7,692.31 local, S$4,545.45 foreign', () => {
  near(compute({ ...base, amount: 100, currency: 'SGD' }).dbs.spendForFirstBlockSGD, 7692.31);
  near(compute({ ...base, amount: 100, currency: 'PHP' }).dbs.spendForFirstBlockSGD, 4545.45);
});

t('DBS transferable blocks', () => {
  const r = compute({ ...base, amount: 8000, currency: 'SGD' }); // 5,200 pts
  assert.strictEqual(r.dbs.points, 5200);
  assert.strictEqual(r.dbs.transferableBlocks, 1);
  assert.strictEqual(r.dbs.transferableMiles, 10000);
});

t('Citi 1.6%: S$1,000 = S$16 cashback; no FX fee locally', () => {
  const r = compute({ ...base, amount: 1000, currency: 'SGD' });
  near(r.citi.cashbackSGD, 16);
  assert.strictEqual(r.citi.fxFeeSGD, 0);
  near(r.citi.equivMiles, 800); // at 2 cents per mile
});

t('Citi foreign spend has FX fee', () => {
  const r = compute({ ...base, amount: 50000, currency: 'PHP' });
  near(r.citi.fxFeeSGD, 32.5);
  near(r.citi.netValueSGD, 16 - 32.5);
});

t('BPI local PHP 50,000 = 5,000 pts; 1,000 miles (5,000 per 25k); PHP 250 cashback (0.5%)', () => {
  const r = compute({ ...base, amount: 50000, currency: 'PHP' });
  assert.strictEqual(r.bpi.points, 5000);
  near(r.bpi.milesProrated, 1000);
  near(r.bpi.cashbackPHP, 250);
  near(r.bpi.cashbackPct, 0.005, 1e-9);
  assert.strictEqual(r.bpi.fxFeePHP, 0);
});

t('BPI uses ₱20 blocks: PHP 39 = 2 pts, PHP 19 = 0 pts', () => {
  assert.strictEqual(compute({ ...base, amount: 39, currency: 'PHP' }).bpi.points, 2);
  assert.strictEqual(compute({ ...base, amount: 19, currency: 'PHP' }).bpi.points, 0);
});

t('BPI abroad (SGD spend) charges 1.85% fee', () => {
  const r = compute({ ...base, amount: 1000, currency: 'SGD' }); // = PHP 50,000
  near(r.bpi.fxFeePHP, 925);
  near(r.bpi.fxFeeSGD, 18.5);
});

t('BPI KrisFlyer 25,000 pts: 5,000 vs 3,500 miles option', () => {
  const hi = compute({ ...base, amount: 250000, currency: 'PHP' }); // 25,000 pts
  assert.strictEqual(hi.bpi.points, 25000);
  assert.strictEqual(hi.bpi.kfMilesRedeemable, 5000);
  const lo = compute({ ...base, amount: 250000, currency: 'PHP', bpiKfPer25k: 3500 });
  assert.strictEqual(lo.bpi.kfMilesRedeemable, 3500);
});

t('zero / bad input never produces NaN', () => {
  for (const amount of [0, -5, NaN, undefined, '']) {
    const r = compute({ ...base, amount, currency: 'SGD' });
    assert.strictEqual(r.dbs.miles, 0);
    assert.strictEqual(r.winner, null);
    assert.ok(Object.values(r.dbs).every(v => typeof v !== 'number' || isFinite(v)));
    assert.ok(Object.values(r.bpi).every(v => typeof v !== 'number' || isFinite(v)));
  }
});

t('OCBC 90°N local S$1,000 = 200 blocks x 6.5 = 1,300 miles (1.3 mpd), no FX fee', () => {
  const r = compute({ ...base, amount: 1000, currency: 'SGD' });
  assert.strictEqual(r.o90.miles, 1300);
  near(r.o90.effectiveMpd, 1.3);
  assert.strictEqual(r.o90.fxFeeSGD, 0);
});

t('OCBC 90°N overseas S$1,000 (PHP 50,000) = 200 blocks x 10.5 = 2,100 miles, 3.25% fee', () => {
  const r = compute({ ...base, amount: 50000, currency: 'PHP' });
  assert.strictEqual(r.o90.miles, 2100);
  near(r.o90.fxFeeSGD, 32.5);
});

t('OCBC 90°N: S$4.99 = 0; S$5 = 6.5 -> 7 miles (half rounds up); S$5 overseas = 10.5 -> 11', () => {
  assert.strictEqual(compute({ ...base, amount: 4.99, currency: 'SGD' }).o90.miles, 0);
  assert.strictEqual(compute({ ...base, amount: 5, currency: 'SGD' }).o90.miles, 7);
  assert.strictEqual(compute({ ...base, amount: 9.99, currency: 'SGD' }).o90.miles, 7);
  assert.strictEqual(compute({ ...base, rate: 50, amount: 250, currency: 'PHP' }).o90.miles, 11); // PHP 250 = S$5
});

t('OCBC 90°N minimum transfer of 1,000 miles', () => {
  assert.strictEqual(compute({ ...base, amount: 700, currency: 'SGD' }).o90.readyToTransfer, false); // 910 miles
  near(compute({ ...base, amount: 700, currency: 'SGD' }).o90.milesToMinimum, 90);
  assert.strictEqual(compute({ ...base, amount: 800, currency: 'SGD' }).o90.readyToTransfer, true);  // 1,040 miles
});

t('OCBC Infinity 1.6%: S$1,000 = S$16; overseas adds 3.25% fee', () => {
  const l = compute({ ...base, amount: 1000, currency: 'SGD' });
  near(l.oinf.cashbackSGD, 16);
  assert.strictEqual(l.oinf.fxFeeSGD, 0);
  const f = compute({ ...base, amount: 50000, currency: 'PHP' });
  near(f.oinf.fxFeeSGD, 32.5);
  near(f.oinf.netValueSGD, 16 - 32.5);
});

t('S$1,000 in SGD: 90°N and DBS lead, BPI-abroad is last', () => {
  const r = compute({ ...base, amount: 1000, currency: 'SGD' });
  const ids = r.ranking.map(x => x.id);
  assert.deepStrictEqual(ids.slice(0, 2), ['o90', 'dbs']);
  assert.strictEqual(ids[5], 'bpi');
  assert.strictEqual(r.winner, 'o90');
});

t('OCBC 365 dining S$1,000, minimum met: 6% = S$60', () => {
  const r = compute({ ...base, amount: 1000, currency: 'SGD', category: 'dining' });
  near(r.o365.cashbackSGD, 60);
  assert.strictEqual(r.o365.bonusApplied, true);
  assert.strictEqual(r.o365.capped, false);
  assert.strictEqual(r.winner, 'o365');
});

t('OCBC 365 caps bonus cashback at S$160/month: S$3,000 dining = 160 (not 180)', () => {
  const r = compute({ ...base, amount: 3000, currency: 'SGD', category: 'dining' });
  near(r.o365.cashbackSGD, 160);
  assert.strictEqual(r.o365.capped, true);
  near(r.o365.spendToHitCap, 2666.67);
});

t('OCBC 365 "anything else" earns 0.25% base: S$1,000 = S$2.50', () => {
  near(compute({ ...base, amount: 1000, currency: 'SGD', category: 'other' }).o365.cashbackSGD, 2.5);
  near(compute({ ...base, amount: 1000, currency: 'SGD' }).o365.cashbackSGD, 2.5); // category defaults to other
});

t('OCBC 365 minimum spend: below S$800 and not otherwise met = base 0.25% only; S$800 alone meets it', () => {
  const no = compute({ ...base, amount: 500, currency: 'SGD', category: 'dining', ocbc365Min: 'no' });
  near(no.o365.cashbackSGD, 1.25);
  assert.strictEqual(no.o365.bonusApplied, false);
  const yes = compute({ ...base, amount: 500, currency: 'SGD', category: 'dining', ocbc365Min: 'yes' });
  near(yes.o365.cashbackSGD, 30);
  const own = compute({ ...base, amount: 800, currency: 'SGD', category: 'dining', ocbc365Min: 'no' });
  near(own.o365.cashbackSGD, 48);
});

t('OCBC 365 Watsons 3%; overseas spend earns same rate but pays 3.25% fee', () => {
  near(compute({ ...base, amount: 1000, currency: 'SGD', category: 'watsons' }).o365.cashbackSGD, 30);
  const f = compute({ ...base, amount: 50000, currency: 'PHP', category: 'dining' }); // S$1,000
  near(f.o365.cashbackSGD, 60);
  near(f.o365.fxFeeSGD, 32.5);
  near(f.o365.netValueSGD, 27.5);
});

console.log(`\n${n} tests passed`);
