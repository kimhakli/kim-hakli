const {test} = require('node:test');
const assert = require('node:assert/strict');
const {LCP_BUDGET_MS, lcpReport, assertLcpBudget} = require('./browser-perf.cjs');
const widths = [320, 390, 768, 1440];
const matrix = (values = {}) => widths.flatMap(width =>
  (values[width] || Array(10).fill(300)).map((lcp, index) => ({
    width, theme: index < 5 ? 'light' : 'dark', attempt: index % 5 + 1, lcp, cls: 0,
  })));

test('40 healthy loads pass and retain per-width metrics', () => {
  const report = lcpReport(matrix(), widths);
  assert.equal(report.overall.count, 40);
  assert.equal(report.overall.p75, 300);
  assert.equal(report.overall.max, 300);
  assert.deepEqual(report.byWidth.map(row => row.count), [10, 10, 10, 10]);
  assert.deepEqual(report.violations, []);
  assert.doesNotThrow(() => assertLcpBudget(report));
});

test('isolated slow load is diagnosed but not mistaken for a sustained regression', () => {
  const report = lcpReport(matrix({320: [...Array(9).fill(300), 9000]}), widths);
  assert.equal(report.overall.max, 9000);
  assert.equal(report.overall.p75, 300);
  assert.equal(report.overall.over2500.length, 1);
  assert.equal(report.byWidth[0].over2500[0].width, 320);
  assert.doesNotThrow(() => assertLcpBudget(report));
});

test('mobile-only regression fails even when global p75 is green', () => {
  for (const width of [320, 390]) {
    const report = lcpReport(matrix({[width]: [...Array(7).fill(300), 2700, 3100, 3500]}), widths);
    assert.equal(report.overall.p75, 300);
    assert.deepEqual(report.violations, [{label: width + 'px', p75: 2700}]);
    assert.throws(() => assertLcpBudget(report), new RegExp(width + 'px=2700ms'));
  }
});
test('sustained overall regression fails even if mobile remains fast', () => {
  const report = lcpReport(matrix({768: Array(10).fill(2600),1440: Array(10).fill(2600)}), widths);
  assert.deepEqual(report.violations, [{label: 'overall', p75: 2600}]);
  assert.throws(() => assertLcpBudget(report), /overall=2600ms/);
});
test('budget boundary is inclusive; invalid or missing samples are rejected', () => {
  const report = lcpReport(matrix({320: Array(10).fill(LCP_BUDGET_MS)}), widths);
  assert.doesNotThrow(() => assertLcpBudget(report));
  assert.throws(() => lcpReport(matrix({320: []}), widths), /Missing LCP samples/);
  for (const invalid of [NaN, Infinity, 0, -1]) {
    assert.throws(() => lcpReport(matrix({320: [...Array(9).fill(300), invalid]}), widths), /Invalid LCP sample/);
  }
});
