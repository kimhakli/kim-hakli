const assert = require('node:assert/strict');
const LCP_BUDGET_MS = 2500;

// Nearest-rank p75, preserving individual outliers for diagnosis.
// This is a lab release gate, not a claim about real-user Core Web Vitals.
function metrics(samples) {
  assert.ok(samples.length > 0, 'Missing LCP samples');
  const sorted = samples.map(sample => {
    assert.ok(Number.isFinite(sample.lcp) && sample.lcp > 0, 'Invalid LCP sample');
    return sample.lcp;
  }).sort((a, b) => a - b);
  return {
    count: sorted.length,
    p75: sorted[Math.ceil(sorted.length * 0.75) - 1],
    max: sorted.at(-1),
    over2500: samples.filter(sample => sample.lcp > LCP_BUDGET_MS),
  };
}

function lcpReport(samples, widths) {
  const overall = metrics(samples);
  const byWidth = widths.map(width => ({
    width,
    ...metrics(samples.filter(sample => sample.width === width)),
  }));
  // Keep the overall p75 budget; also prevent fast desktops from hiding a
  // sustained regression on either of the two mobile viewport widths.
  const gates = [{label: 'overall', ...overall}, ...byWidth.filter(row => row.width < 500)
    .map(row => ({label: row.width + 'px', ...row}))];
  const violations = gates.filter(row => row.p75 > LCP_BUDGET_MS)
    .map(({label, p75}) => ({label, p75}));
  return {overall, byWidth, violations};
}

function assertLcpBudget(report) {
  assert.equal(report.violations.length, 0,
    'Lab LCP p75 budget ' + LCP_BUDGET_MS + 'ms exceeded: ' +
      report.violations.map(row => row.label + '=' + row.p75 + 'ms').join(', '));
}
module.exports = {LCP_BUDGET_MS, lcpReport, assertLcpBudget};
