/* The 8 checks and the reported total. Pure functions: same input, same result. */
(function (root) {
  'use strict';

  var RULES = {
    1: { name: 'Unit mismatch', group: 'Accuracy' },
    2: { name: 'Wrong calculation', group: 'Accuracy' },
    3: { name: '1,000x error', group: 'Accuracy' },
    4: { name: 'Possible duplicate', group: 'Accuracy' },
    5: { name: 'Wrong region', group: 'Representativeness' },
    6: { name: 'Missing category', group: 'Completeness' },
    7: { name: 'No source', group: 'Reliability' },
    8: { name: 'Verified without proof', group: 'Reliability' }
  };
  var GROUPS = ['Accuracy', 'Representativeness', 'Completeness', 'Reliability'];

  var CATEGORIES = ['Purchased goods and services', 'Capital goods',
    'Fuel- and energy-related activities', 'Upstream transportation and distribution',
    'Waste generated in operations', 'Business travel', 'Employee commuting',
    'Upstream leased assets', 'Downstream transportation and distribution',
    'Processing of sold products', 'Use of sold products',
    'End-of-life treatment of sold products', 'Downstream leased assets', 'Franchises',
    'Investments'];

  // Activity units: [dimension, size in the dimension's base unit]
  var UNITS = {
    g: ['mass', 0.001], kg: ['mass', 1], t: ['mass', 1000], tonne: ['mass', 1000], tonnes: ['mass', 1000],
    mj: ['energy', 1 / 3.6], gj: ['energy', 1000 / 3.6], kwh: ['energy', 1], mwh: ['energy', 1000], gwh: ['energy', 1000000],
    l: ['volume', 1], litre: ['volume', 1], litres: ['volume', 1], liter: ['volume', 1], liters: ['volume', 1],
    m3: ['volume', 1000], 'm³': ['volume', 1000],
    km: ['distance', 1],
    tkm: ['freight', 1], 't.km': ['freight', 1], 'tonne-km': ['freight', 1],
    pkm: ['passenger', 1], 'passenger-km': ['passenger', 1],
    eur: ['money', 1], '€': ['money', 1], keur: ['money', 1000], meur: ['money', 1000000]
  };
  var TONNES_PER = { g: 0.000001, kg: 0.001, t: 1 };

  var EU = ['at', 'be', 'bg', 'hr', 'cy', 'cz', 'dk', 'ee', 'fi', 'fr', 'de', 'gr', 'hu', 'ie',
    'it', 'lv', 'lt', 'lu', 'mt', 'nl', 'pl', 'pt', 'ro', 'sk', 'si', 'es', 'se'];
  var COUNTRY_NAMES = {
    at: ['austria'], be: ['belgium'], bg: ['bulgaria'], hr: ['croatia'], cy: ['cyprus'],
    cz: ['czechia', 'czech republic'], dk: ['denmark'], ee: ['estonia'], fi: ['finland'],
    fr: ['france'], de: ['germany', 'deutschland'], gr: ['greece'], hu: ['hungary'],
    ie: ['ireland'], it: ['italy'], lv: ['latvia'], lt: ['lithuania'], lu: ['luxembourg'],
    mt: ['malta'], nl: ['netherlands'], pl: ['poland'], pt: ['portugal'], ro: ['romania'],
    sk: ['slovakia'], si: ['slovenia'], es: ['spain'], se: ['sweden'],
    ch: ['switzerland'], gb: ['united kingdom', 'uk', 'great britain'], no: ['norway'],
    us: ['united states', 'usa', 'united states of america'], cn: ['china'], tw: ['taiwan'],
    in: ['india'], jp: ['japan'], kr: ['south korea', 'korea'], tr: ['turkey', 'türkiye'],
    vn: ['vietnam', 'viet nam'], mx: ['mexico'], br: ['brazil'], ca: ['canada'],
    eu: ['european union', 'eu27', 'eu-27'], global: ['glo', 'world']
  };
  var ALIASES = {};
  Object.keys(COUNTRY_NAMES).forEach(function (code) {
    ALIASES[code] = code;
    COUNTRY_NAMES[code].forEach(function (name) { ALIASES[name] = code; });
  });

  function clean(text) { return String(text).trim().replace(/\s+/g, ' ').toLowerCase(); }
  function region(text) { var k = clean(text); return ALIASES[k] || k; }

  function num(value) {
    var digits = Math.abs(value) >= 100 ? 1 : 3;
    return value.toLocaleString('en-US', { maximumFractionDigits: digits });
  }

  /* "kg CO2e/kWh" -> {tonnes: 0.001, per: 'kWh'} */
  function factorUnit(text) {
    var m = String(text).replace('₂', '2').match(/^\s*(kg|g|t)\s*co2(?:e|eq|-eq)?\s*\/\s*(.+?)\s*$/i);
    return m ? { tonnes: TONNES_PER[m[1].toLowerCase()], mass: m[1], per: m[2] } : null;
  }

  /* How many factor units make one activity unit, or null if they can't be converted. */
  function conversion(from, to) {
    var a = clean(from), b = clean(to);
    if (a === b) return 1;
    var x = Object.prototype.hasOwnProperty.call(UNITS, a) ? UNITS[a] : null;
    var y = Object.prototype.hasOwnProperty.call(UNITS, b) ? UNITS[b] : null;
    return x && y && x[0] === y[0] ? x[1] / y[1] : null;
  }

  function finding(rule, row, severity, message, fix, tco2e) {
    return { rule: rule, group: RULES[rule].group, row: row.id, severity: severity, message: message, fix: fix, tco2e: tco2e };
  }

  function checkCalculation(row, findings, problems) {
    if (row.ef_unit === '' || row.unit === '') return;
    var factor = factorUnit(row.ef_unit);
    if (!factor) {
      problems.push({ row: row.id, message: 'ef_unit "' + row.ef_unit + '" is not readable (expected something like kg CO2e/kWh).' });
      return;
    }
    var perUnit = conversion(row.unit, factor.per);
    if (perUnit === null) {
      findings.push(finding(1, row, 'high',
        'The amount is in ' + row.unit + ' but the factor is per ' + factor.per + ' (' + row.ef_unit + '). These units cannot be converted into each other.',
        'Use a factor per ' + row.unit + ', or give the amount in ' + factor.per + ' with a documented conversion (for example density).',
        row.tco2e));
      return;
    }
    if (row.amount === null || row.ef_value === null || row.tco2e === null) return;

    var calculated = row.amount * perUnit * row.ef_value * factor.tonnes;
    var reported = row.tco2e;
    var gap = Math.abs(calculated - reported);
    var sum = num(row.amount) + ' ' + row.unit + ' x ' + num(row.ef_value) + ' ' + row.ef_unit + ' = ' + num(calculated) + ' tCO2e';
    var ratio = reported === 0 ? 0 : reported / calculated;

    if ((ratio >= 900 && ratio <= 1100) || (ratio >= 1 / 1100 && ratio <= 1 / 900)) {
      findings.push(finding(3, row, 'high',
        sum + ', but ' + num(reported) + ' is reported: about 1,000 times too ' + (ratio > 1 ? 'high' : 'low') + '.',
        'Check for a kg/t or kWh/MWh mix-up. Expected ' + num(calculated) + ' tCO2e.',
        gap));
    } else if (gap > Math.abs(calculated) * 0.01 + 1e-9) {
      findings.push(finding(2, row, 'high',
        sum + ', but ' + num(reported) + ' is reported (difference ' + num(gap) + ' tCO2e).',
        'Recalculate, or ask which amount or factor was really used. Expected ' + num(calculated) + ' tCO2e.',
        gap));
    }
  }

  function checkDuplicate(row, seen, findings) {
    if (row.amount === null || row.scope === null || row.category === null || row.site === '' || row.unit === '') return;
    var key = JSON.stringify([clean(row.site), row.scope, clean(row.category), row.amount, clean(row.unit)]);
    if (seen.has(key)) {
      findings.push(finding(4, row, 'medium',
        'Same site, scope, category, amount and unit as row ' + seen.get(key) + ': ' + row.site + ', ' + num(row.amount) + ' ' + row.unit + '.',
        'Ask whether this is one activity entered twice. Keep both only if they are separate records.',
        row.tco2e));
    } else {
      seen.set(key, row.id);
    }
  }

  function checkRegion(row, findings) {
    if (row.activity_country === '' || row.ef_region === '') return;
    var country = region(row.activity_country), factor = region(row.ef_region);
    if (country === factor) return;
    var text = 'The activity is in ' + row.activity_country + ' but the factor is for ' + row.ef_region + '.';
    var fix = 'Use a factor for ' + row.activity_country + '.';
    if (factor === 'global') {
      findings.push(finding(5, row, 'low', text + ' A global average is a weak match.',
        fix + ' Keep the global factor only if no better one exists, and document why.', row.tco2e));
    } else if (factor === 'eu' && EU.indexOf(country) !== -1) {
      if (row.scope === 2) {
        findings.push(finding(5, row, 'medium', text + ' An EU average is not accepted for Scope 2, because grids differ strongly between countries.', fix, row.tco2e));
      }
    } else {
      findings.push(finding(5, row, 'medium', text, fix, row.tco2e));
    }
  }

  function checkSource(row, findings) {
    if (row.ef_source !== '') return;
    findings.push(finding(7, row, 'medium',
      'ef_source is empty, so the factor' + (row.ef_value === null ? '' : ' ' + num(row.ef_value) + ' ' + row.ef_unit) + ' cannot be traced.',
      'Add the database or document, its version and year.',
      row.tco2e));
  }

  function checkVerification(row, findings) {
    if (!row.verified) return;
    var missing = ['verifier', 'verification_standard', 'verification_date'].filter(function (k) { return row[k] === ''; });
    if (!missing.length) return;
    findings.push(finding(8, row, 'medium',
      'Marked as verified, but ' + missing.join(', ') + (missing.length > 1 ? ' are' : ' is') + ' empty.',
      'Request the verification statement and fill in the missing fields, or set verified to "no".',
      row.tco2e));
  }

  function missingCategories(rows) {
    var covered = {};
    rows.forEach(function (row) {
      if (row.scope === 3 && row.category && (row.hasAmount || row.excluded)) covered[row.category] = true;
    });
    return CATEGORIES.map(function (name, i) { return { code: '3.' + (i + 1), name: name }; })
      .filter(function (c) { return !covered[c.code]; })
      .map(function (c) {
        return {
          rule: 6, group: RULES[6].group, severity: 'high', category: c.code, name: c.name, tco2e: null,
          message: 'Category ' + c.code + ' ' + c.name + ' has no data and no exclusion reason.',
          fix: 'Add the activity data, or add a row without an amount and give the reason in "note".'
        };
      });
  }

  function reportedTotal(rows) {
    var counted = rows.filter(function (r) { return !r.excluded && r.tco2e !== null; });
    var marketSites = {};
    counted.forEach(function (r) {
      if (r.scope === 2 && r.category === 'market-based') marketSites[clean(r.site)] = true;
    });
    return counted.reduce(function (sum, r) {
      var skip = r.scope === 2 && r.category === 'location-based' && marketSites[clean(r.site)];
      return skip ? sum : sum + r.tco2e;
    }, 0);
  }

  /* parsed: a successful result of CCFParse.parseFile */
  function check(parsed) {
    var findings = [], problems = parsed.problems.slice(), seen = new Map();
    parsed.rows.forEach(function (row) {
      if (row.excluded) return;
      checkCalculation(row, findings, problems);
      checkDuplicate(row, seen, findings);
      checkRegion(row, findings);
      checkSource(row, findings);
      checkVerification(row, findings);
    });
    // Largest tCO2e first; unknown last. Array sort is stable, so ties keep file order.
    findings.sort(function (a, b) {
      return (b.tco2e === null ? -Infinity : Math.abs(b.tco2e)) - (a.tco2e === null ? -Infinity : Math.abs(a.tco2e)) || 0;
    });
    var missing = missingCategories(parsed.rows);
    var counts = {};
    GROUPS.forEach(function (g) { counts[g] = 0; });
    findings.concat(missing).forEach(function (f) { counts[f.group]++; });
    return {
      findings: findings,
      missing: missing,
      problems: problems,
      counts: counts,
      rowsChecked: parsed.rows.filter(function (r) { return !r.excluded; }).length,
      rowsExcluded: parsed.rows.filter(function (r) { return r.excluded; }).length,
      total: reportedTotal(parsed.rows)
    };
  }

  var api = { RULES: RULES, GROUPS: GROUPS, check: check };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CCFRules = api;
})(this);
