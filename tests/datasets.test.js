/* Three fictional industry data sets. Each has errors planted on purpose; the checker must find exactly those. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parseFile, splitRecords, NUMERIC } = require('../parse.js');
const { check } = require('../rules.js');

const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');

const DATASETS = [
  {
    file: 'aluminium-austria.csv',
    sizes: { checked: 27, excluded: 5 },
    expected: [
      '3:11',   // primary ingot: 30,000 t x 6,000 kg/t = 180,000 t, reported 180 (1,000x too low)
      '5:8',    // Linz location-based electricity with an EU factor (not accepted in Scope 2)
      '5:13',   // silicon produced in China with an Austrian factor
      '7:20',   // dross recycling without a source
      '4:25',   // Linz commuting entered twice
      '6:3.10'  // Processing of sold products has no data and no reason
    ]
  },
  {
    file: 'steel-italy.csv',
    sizes: { checked: 25, excluded: 6 },
    expected: [
      '8:1',    // verified gas row without verification_standard
      '1:2',    // gas amount in kg with a factor per m3
      '2:9',    // market-based electricity: 161,200 t calculated, 151,200 t reported
      '5:14',   // ferroalloys from South Africa with a Global factor (low severity)
      '6:3.2'   // Capital goods has no data and no reason
    ]
  },
  {
    file: 'copper-rod-norway.csv',
    sizes: { checked: 25, excluded: 5 },
    expected: [
      '2:1',    // propane: 20,400 t calculated, 18,000 t reported
      '3:9',    // Polish cathode: 306,000 t calculated, 306,000,000 t reported (1,000x too high)
      '5:12',   // Norwegian packaging with an EU factor (Norway is not an EU member)
      '7:19',   // slag and dross without a source
      '4:22',   // Fredrikstad commuting entered twice
      '6:3.6'   // Business travel has no data and no reason
    ]
  }
];

const found = result => result.findings.map(f => `${f.rule}:${f.row}`)
  .concat(result.missing.map(f => `${f.rule}:${f.category}`)).sort();

function toGerman(text) {
  const { records } = splitRecords(text.trim(), ',');
  const header = records[0].cells;
  return records.map((record, i) => record.cells.map((value, column) => {
    if (i > 0 && value !== '' && NUMERIC.includes(header[column])) {
      const [whole, decimals] = value.split('.');
      return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (decimals ? ',' + decimals : '');
    }
    return value.includes(';') ? `"${value}"` : value;
  }).join(';')).join('\r\n');
}

for (const set of DATASETS) {
  test(`${set.file}: exactly the planted errors`, () => {
    const parsed = parseFile(read(set.file));
    assert.ok(parsed.ok, parsed.message);
    const result = check(parsed);
    assert.deepStrictEqual(result.problems, []);
    assert.strictEqual(result.rowsChecked, set.sizes.checked);
    assert.strictEqual(result.rowsExcluded, set.sizes.excluded);
    assert.deepStrictEqual(found(result), [...set.expected].sort());
  });

  test(`${set.file}: German format gives the same results`, () => {
    const german = parseFile(toGerman(read(set.file)));
    assert.ok(german.ok, german.message);
    assert.strictEqual(german.numberFormat, 'de');
    assert.deepStrictEqual(check(german), check(parseFile(read(set.file))));
  });
}

test('Norway: reported total counts market-based electricity only', () => {
  // Residual-mix electricity (31,160 t) is counted; location-based (1,640 t) is left out.
  const parsed = parseFile(read('copper-rod-norway.csv'));
  const all = parsed.rows.reduce((sum, r) => sum + (r.tco2e || 0), 0);
  assert.ok(Math.abs(check(parsed).total - (all - 1280 - 360)) < 1e-6);
});

test('severity: only high-severity rules are red, a global factor is low', () => {
  const steel = check(parseFile(read('steel-italy.csv')));
  const bySeverity = rule => steel.findings.filter(f => f.rule === rule).map(f => f.severity);
  assert.deepStrictEqual(bySeverity(5), ['low']);
  assert.deepStrictEqual(bySeverity(1), ['high']);
  assert.deepStrictEqual(bySeverity(2), ['high']);
  assert.deepStrictEqual(bySeverity(8), ['medium']);
});
