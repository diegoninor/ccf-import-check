const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parseFile, splitRecords, COLUMNS, NUMERIC } = require('../parse.js');
const { check } = require('../rules.js');
const SAMPLE = require('../sample-data.js');
const CLEAN = fs.readFileSync(path.join(__dirname, 'clean.csv'), 'utf8');

function run(text, options) {
  const parsed = parseFile(text, options);
  assert.ok(parsed.ok, parsed.message);
  return check(parsed);
}

const found = result => result.findings.map(f => `${f.rule}:${f.row}`)
  .concat(result.missing.map(f => `${f.rule}:${f.category}`)).sort();

/* Builds a one-file CSV from partial rows; defaults describe a correct row. */
function csv(...rows) {
  const base = {
    row_id: '1', site: 'Ulm', activity_country: 'Germany', description: 'x', scope: '1', category: '',
    amount: '10', unit: 't', ef_value: '2', ef_unit: 't CO2e/t', ef_source: 's', ef_region: 'DE',
    tco2e: '20', verified: 'no', verifier: '', verification_standard: '', verification_date: '', note: ''
  };
  const quote = v => `"${String(v).replace(/"/g, '""')}"`;
  return [COLUMNS.join(';')]
    .concat(rows.map(r => COLUMNS.map(c => quote({ ...base, ...r }[c])).join(';')))
    .join('\n');
}
/* Row findings only: these small files naturally lack Scope 3 categories. */
const rowFindings = (...rows) => run(csv(...rows)).findings.map(f => f.rule);

/* Rewrites an English comma file as a German semicolon file, with thousands separators. */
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

test('sample: exactly the 12 planted errors', () => {
  assert.deepStrictEqual(found(run(SAMPLE)), [
    '1:5', '2:1', '3:11', '3:22', '4:25', '5:12', '5:14', '5:9', '6:3.11', '6:3.9', '7:27', '8:8'
  ]);
});

test('sample: size, severities, groups and total', () => {
  const result = run(SAMPLE);
  assert.strictEqual(result.rowsChecked + result.rowsExcluded, 35);
  assert.deepStrictEqual(result.problems, []);
  assert.deepStrictEqual(result.counts, { Accuracy: 5, Representativeness: 3, Completeness: 2, Reliability: 2 });
  assert.strictEqual(result.findings.find(f => f.row === '14').severity, 'low');
  // Ulm location-based (1,216 t) is left out because Ulm also has market-based.
  const all = parseFile(SAMPLE).rows.reduce((sum, r) => sum + (r.tco2e || 0), 0);
  assert.ok(Math.abs(result.total - (all - 1216)) < 1e-6);
});

test('findings are sorted by tCO2e, calculation errors by the gap', () => {
  const { findings } = run(SAMPLE);
  assert.strictEqual(findings[0].row, '11');
  assert.ok(Math.abs(findings[0].tco2e - 3511.485) < 1e-6);
  const values = findings.map(f => f.tco2e);
  assert.deepStrictEqual(values, [...values].sort((a, b) => b - a));
});

test('clean file: zero findings', () => {
  const result = run(CLEAN);
  assert.deepStrictEqual(found(result), []);
  assert.deepStrictEqual(result.problems, []);
});

test('German and English number formats give the same results', () => {
  for (const text of [SAMPLE, CLEAN]) {
    const german = parseFile(toGerman(text));
    assert.ok(german.ok, german.message);
    assert.strictEqual(german.numberFormat, 'de');
    assert.strictEqual(german.delimiter, ';');
    assert.deepStrictEqual(check(german), run(text));
  }
});

test('ambiguous numbers are reported, not guessed', () => {
  const text = csv({ amount: '1,500', ef_value: '2', tco2e: '3,000' });
  const parsed = parseFile(text);
  assert.strictEqual(parsed.ok, false);
  assert.strictEqual(parsed.type, 'ambiguous');
  assert.strictEqual(parseFile(text, { numberFormat: 'en' }).rows[0].amount, 1500);
  assert.strictEqual(parseFile(text, { numberFormat: 'de' }).rows[0].amount, 1.5);
});

test('a file mixing both formats is rejected', () => {
  assert.strictEqual(parseFile(csv({ amount: '1.234,5', ef_value: '0.5' })).type, 'mixed');
});

test('missing columns are named', () => {
  const parsed = parseFile('row_id,site\n1,Ulm');
  assert.strictEqual(parsed.type, 'columns');
  assert.match(parsed.message, /activity_country/);
  assert.match(parsed.message, /tco2e/);
});

test('unreadable values are listed with their row', () => {
  const result = run(csv({ row_id: '7', amount: 'about 10' }, { row_id: '8', amount: '', note: '' }, { row_id: '9', ef_unit: 'per tonne', amount: '11' }));
  assert.deepStrictEqual(result.problems.map(p => p.row), ['7', '8', '9']);
  assert.match(result.problems[0].message, /about 10/);
  assert.deepStrictEqual(result.findings, []);
});

test('unit conversion: MWh/kWh and kg/t are fine, litres/kg is not', () => {
  assert.deepStrictEqual(rowFindings({ unit: 'MWh', amount: '10', ef_unit: 'kg CO2e/kWh', ef_value: '2' }), []);
  assert.deepStrictEqual(rowFindings({ unit: 'kg', amount: '10000', ef_unit: 't CO2e/t' }), []);
  assert.deepStrictEqual(rowFindings({ unit: 'L', ef_unit: 'kg CO2e/kg' }), [1]);
});

test('1% tolerance and the 1,000x window', () => {
  assert.deepStrictEqual(rowFindings({ tco2e: '20.2' }), []);
  assert.deepStrictEqual(rowFindings({ tco2e: '20.3' }), [2]);
  assert.deepStrictEqual(rowFindings({ tco2e: '19000' }), [3]);
  assert.deepStrictEqual(rowFindings({ tco2e: '0.021' }), [3]);
  assert.deepStrictEqual(rowFindings({ tco2e: '10000' }), [2]);
  assert.deepStrictEqual(rowFindings({ tco2e: '0' }), [2]);
});

test('regions: EU accepted except for Scope 2', () => {
  assert.deepStrictEqual(rowFindings({ ef_region: 'EU' }), []);
  assert.deepStrictEqual(rowFindings({ scope: '2', category: 'location-based', ef_region: 'EU' }), [5]);
  assert.deepStrictEqual(rowFindings({ activity_country: 'China', ef_region: 'EU' }), [5]);
  assert.deepStrictEqual(rowFindings({ activity_country: 'Czech Republic', ef_region: 'CZ' }), []);
});

test('excluded rows are skipped by every rule except 6', () => {
  const result = run(csv({ scope: '3', category: '3.8', amount: '', ef_source: '', verified: 'yes', note: 'none leased', tco2e: '' }));
  assert.deepStrictEqual(result.findings, []);
  assert.strictEqual(result.missing.length, 14);
  assert.ok(!result.missing.some(m => m.category === '3.8'));
});
