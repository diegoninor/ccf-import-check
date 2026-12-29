/* CSV reading: separator, number format, column checks. No DOM access. */
(function (root) {
  'use strict';

  var COLUMNS = ['row_id', 'site', 'activity_country', 'description', 'scope', 'category',
    'amount', 'unit', 'ef_value', 'ef_unit', 'ef_source', 'ef_region', 'tco2e', 'verified',
    'verifier', 'verification_standard', 'verification_date', 'note'];
  var NUMERIC = ['amount', 'ef_value', 'tco2e'];

  function detectDelimiter(text) {
    var commas = 0, semicolons = 0, quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === '"') quoted = !quoted;
      else if (!quoted && (c === '\n' || c === '\r')) break;
      else if (!quoted && c === ',') commas++;
      else if (!quoted && c === ';') semicolons++;
    }
    return semicolons > commas ? ';' : ',';
  }

  /* Returns {records: [{line, cells}], unclosedQuote} */
  function splitRecords(text, delimiter) {
    var records = [], cells = [], cell = '', quoted = false, line = 1, start = 1;
    function endCell() { cells.push(cell); cell = ''; }
    function endRecord() {
      endCell();
      if (cells.some(function (v) { return v.trim() !== ''; })) records.push({ line: start, cells: cells });
      cells = [];
    }
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === '\r' && text[i + 1] === '\n') continue;
      var newline = c === '\n' || c === '\r';
      if (newline) line++;
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
      else if (c === delimiter) endCell();
      else if (newline) { endRecord(); start = line; }
      else cell += c;
    }
    endRecord();
    return { records: records, unclosedQuote: quoted };
  }

  function compact(value) { return value.replace(/[\s\u00a0\u202f]/g, ''); }

  /* What one number says about the file's format: 'de', 'en', 'ambiguous' or null. */
  function formatEvidence(value) {
    var v = compact(value).replace(/^-/, '');
    if (!/^\d[\d.,]*$/.test(v)) return null;
    var dots = v.split('.').length - 1, commas = v.split(',').length - 1;
    if (dots && commas) return v.lastIndexOf(',') > v.lastIndexOf('.') ? 'de' : 'en';
    if (dots > 1) return 'de';
    if (commas > 1) return 'en';
    if (!dots && !commas) return null;
    var sep = dots ? '.' : ',';
    var parts = v.split(sep);
    // "1,234" can be read both ways; "0,233", "12,5" and "1234,567" cannot.
    if (parts[1].length === 3 && /^[1-9]\d{0,2}$/.test(parts[0])) return 'ambiguous';
    return sep === ',' ? 'de' : 'en';
  }

  /* Strict reading in a known format. Returns null if the text is not such a number. */
  function parseNumber(value, format) {
    var v = compact(value);
    var pattern = format === 'de'
      ? /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/
      : /^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/;
    if (!pattern.test(v)) return null;
    v = format === 'de' ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
    return Number(v);
  }

  function fail(type, message) { return { ok: false, type: type, message: message }; }

  /*
   * options.numberFormat ('de' or 'en') is used only when the file itself cannot settle it.
   * Returns {ok, rows, problems, numberFormat, delimiter} or {ok:false, type, message}.
   */
  function parseFile(text, options) {
    options = options || {};
    text = String(text).replace(/^\ufeff/, '').replace(/^sep=.\r?\n/i, '');
    if (!text.trim()) return fail('empty', 'The file is empty.');

    var delimiter = detectDelimiter(text);
    var split = splitRecords(text, delimiter);
    if (split.unclosedQuote) return fail('quote', 'The file has a quotation mark that is never closed, so the rows cannot be separated reliably.');

    var header = split.records[0].cells.map(function (h) { return h.trim().toLowerCase(); });
    var missing = COLUMNS.filter(function (c) { return header.indexOf(c) === -1; });
    if (missing.length) return fail('columns', 'Missing column' + (missing.length > 1 ? 's' : '') + ': ' + missing.join(', ') + '. Use "Download CSV template" to see the expected columns.');
    var repeated = COLUMNS.filter(function (c) { return header.indexOf(c) !== header.lastIndexOf(c); });
    if (repeated.length) return fail('columns', 'Column appears more than once: ' + repeated.join(', ') + '.');

    var records = split.records.slice(1);
    if (!records.length) return fail('empty', 'The file has column headers but no data rows.');

    var problems = [];
    var raw = [];
    records.forEach(function (record) {
      var values = {};
      COLUMNS.forEach(function (column) {
        values[column] = (record.cells[header.indexOf(column)] || '').trim();
      });
      var label = values.row_id || 'line ' + record.line;
      var extra = record.cells.slice(header.length).some(function (v) { return v.trim() !== ''; });
      if (extra) {
        problems.push({ row: label, message: 'Line ' + record.line + ' has more cells than there are columns, so the whole row was skipped. A number or text containing "' + delimiter + '" probably needs quotation marks.' });
        return;
      }
      raw.push({ label: label, values: values });
    });

    var seen = {};
    raw.forEach(function (r) {
      NUMERIC.forEach(function (column) {
        var evidence = formatEvidence(r.values[column]);
        if (evidence && !seen[evidence]) seen[evidence] = '"' + r.values[column] + '" (row ' + r.label + ', ' + column + ')';
      });
    });
    if (seen.de && seen.en) return fail('mixed', 'The file mixes German and English number formats: ' + seen.de + ' is German, ' + seen.en + ' is English. Fix the file so it uses one format.');
    var format = seen.de ? 'de' : seen.en ? 'en' : null;
    if (!format && seen.ambiguous) {
      format = options.numberFormat || null;
      if (!format) return fail('ambiguous', 'The number format is unclear. ' + seen.ambiguous + ' could be read as a thousands number or as a decimal, and nothing else in the file settles it. Choose the format:');
    }
    format = format || 'en';

    var rows = raw.map(function (r) { return buildRow(r, format, problems); });
    return { ok: true, rows: rows, problems: problems, numberFormat: format, delimiter: delimiter };
  }

  function buildRow(r, format, problems) {
    var v = r.values;
    var row = {};
    Object.keys(v).forEach(function (k) { row[k] = v[k]; });
    row.id = r.label;
    row.excluded = v.amount === '' && v.note !== '';
    row.hasAmount = v.amount !== '';

    var scope = v.scope.match(/^(?:scope\s*)?([123])$/i);
    row.scope = scope ? Number(scope[1]) : null;

    var category = v.category.toLowerCase().replace(/\s+/g, '');
    if (row.scope === 3) {
      var m = category.replace(',', '.').match(/^3\.([1-9]|1[0-5])$/);
      row.category = m ? m[0] : null;
    } else if (row.scope === 2) {
      row.category = /^(market|location)-?based$/.test(category) ? category.replace(/-?based/, '-based') : null;
    } else {
      row.category = v.category;
    }

    NUMERIC.forEach(function (column) {
      row[column] = v[column] === '' ? null : parseNumber(v[column], format);
    });

    var verified = v.verified.toLowerCase();
    row.verified = verified === 'yes';

    function problem(message) { problems.push({ row: row.id, message: message }); }

    if (row.scope === null) problem(v.scope === '' ? 'scope is empty.' : 'scope "' + v.scope + '" is not 1, 2 or 3.');
    else if (row.category === null) problem('category "' + v.category + '" is not valid for Scope ' + row.scope + (row.scope === 3 ? ' (use 3.1 to 3.15).' : ' (use market-based or location-based).'));

    if (row.excluded) return row;

    if (!row.hasAmount) problem('amount is empty and there is no note. To exclude a category, give the reason in "note".');
    NUMERIC.forEach(function (column) {
      if (column === 'amount' && !row.hasAmount) return;
      if (v[column] === '') { if (row.hasAmount) problem(column + ' is empty.'); }
      else if (row[column] === null) problem(column + ' "' + v[column] + '" is not a readable number.');
    });
    if (row.hasAmount) {
      ['site', 'activity_country', 'unit', 'ef_unit', 'ef_region'].forEach(function (column) {
        if (v[column] === '') problem(column + ' is empty.');
      });
    }
    if (verified !== '' && verified !== 'yes' && verified !== 'no') problem('verified "' + v.verified + '" is not yes or no.');
    return row;
  }

  var api = { COLUMNS: COLUMNS, NUMERIC: NUMERIC, parseFile: parseFile, parseNumber: parseNumber, splitRecords: splitRecords };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CCFParse = api;
})(this);
