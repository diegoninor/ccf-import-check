/* Interface only. Text from the CSV is always inserted as text, never as HTML. */
(function () {
  'use strict';

  var Parse = window.CCFParse, Rules = window.CCFRules;
  var MAX_BYTES = 5 * 1024 * 1024;
  var $ = function (id) { return document.getElementById(id); };
  var pending = null;   // file waiting for a number-format choice
  var current = null;   // result on screen
  var filter = 'All';
  var latest = 0;       // ignores a slow file read that was overtaken

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function tonnes(value) {
    if (value === null) return 'unknown';
    return value.toLocaleString('en-US', { maximumFractionDigits: Math.abs(value) >= 100 ? 1 : 3 });
  }

  function showError(message, askFormat) {
    $('error-text').textContent = message;
    $('format-choice').hidden = !askFormat;
    $('error').hidden = false;
    $('empty').hidden = true;
    $('results').hidden = true;
  }

  function analyse(text, name, isSample, numberFormat) {
    var parsed = Parse.parseFile(text, { numberFormat: numberFormat });
    if (!parsed.ok) {
      pending = { text: text, name: name, isSample: isSample };
      showError(parsed.message, parsed.type === 'ambiguous');
      return;
    }
    pending = null;
    $('error').hidden = true;
    current = Rules.check(parsed);
    filter = 'All';
    var format = parsed.numberFormat === 'de' ? 'German' : 'English';
    $('source').textContent = isSample
      ? 'Sample results. The company "Nordhalde Maschinenbau" and all its data are fictional, and the emission factors are illustrative.'
      : 'File: ' + name + ' (read with ' + format + ' number format).';
    render();
    $('results').hidden = false;
    $('empty').hidden = true;
    $('summary-title').scrollIntoView({ block: 'start' });
  }

  function render() {
    renderSummary();
    renderFilters();
    renderFindings();
    renderList('problems', 'problems-block', current.problems, function (p) {
      return el('li', 'Row ' + p.row + ': ' + p.message);
    });
    renderList('missing', 'missing-block', current.missing, function (m) {
      var item = el('li');
      item.append(el('span', m.severity, 'severity ' + m.severity), el('strong', m.category + ' ' + m.name),
        el('span', 'tCO2e: unknown', 'unknown'), el('span', m.fix, 'fix'));
      return item;
    });

    var nothing = !current.findings.length && !current.missing.length;
    $('verdict').hidden = !nothing;
    $('verdict').textContent = current.problems.length
      ? 'No findings in the cells that could be read. See "Could not be checked".'
      : 'No errors found by these 8 rules';
    $('findings-block').hidden = !current.findings.length && !current.missing.length;
  }

  function renderSummary() {
    var list = $('summary');
    list.textContent = '';
    function tile(label, value) {
      var box = el('div');
      box.append(el('dt', label), el('dd', value));
      list.append(box);
    }
    tile('Rows checked' + (current.rowsExcluded ? ' (' + current.rowsExcluded + ' more excluded)' : ''), String(current.rowsChecked));
    Rules.GROUPS.forEach(function (group) { tile(group + ' findings', String(current.counts[group])); });
    tile('Reported total tCO2e', tonnes(current.total));
  }

  function renderFilters() {
    var box = $('filters');
    box.textContent = '';
    var all = current.findings.length;
    ['All'].concat(Rules.GROUPS).forEach(function (group) {
      // Completeness findings live in their own block below the table.
      if (group === 'Completeness') return;
      var count = group === 'All' ? all : current.counts[group];
      var button = el('button', group + ' (' + count + ')');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(filter === group));
      button.addEventListener('click', function () {
        filter = group;
        Array.prototype.forEach.call(box.children, function (b) { b.setAttribute('aria-pressed', String(b === button)); });
        renderFindings();
      });
      box.append(button);
    });
  }

  function renderFindings() {
    var body = $('findings');
    body.textContent = '';
    var shown = current.findings.filter(function (f) { return filter === 'All' || f.group === filter; });
    shown.forEach(function (f) {
      var row = el('tr');
      function cell(label, content, className) {
        var td = el('td', undefined, className);
        td.setAttribute('data-label', label);
        td.append(content);
        row.append(td);
      }
      cell('Severity', el('span', f.severity, 'severity ' + f.severity));
      cell('Row', el('span', f.row));
      cell('Rule', el('span', f.rule + '. ' + Rules.RULES[f.rule].name));
      cell('What is wrong', el('span', f.message));
      cell('Suggested fix', el('span', f.fix));
      cell('tCO2e affected', el('span', tonnes(f.tco2e)), 'right');
      body.append(row);
    });
    body.parentNode.hidden = !shown.length;
    $('no-findings').hidden = !!shown.length;
    $('no-findings').textContent = filter === 'All' ? 'No findings in individual rows.' : 'No ' + filter + ' findings.';
  }

  function renderList(listId, blockId, items, build) {
    var list = $(listId);
    list.textContent = '';
    items.forEach(function (item) { list.append(build(item)); });
    $(blockId).hidden = !items.length;
  }

  /* Excel often saves CSV as Windows-1252; fall back to it if the bytes are not UTF-8. */
  function decode(buffer) {
    var bytes = new Uint8Array(buffer);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  }

  function loadFile(file) {
    var ticket = ++latest;
    if (file.size > MAX_BYTES) { showError('The file is larger than 5 MB. Split it, for example by site.'); return; }
    file.arrayBuffer().then(function (buffer) {
      if (ticket !== latest) return;
      var text = decode(buffer);
      if (text.indexOf('\u0000') !== -1) { showError('This is not a text CSV file. In Excel, use "Save as" and choose CSV.'); return; }
      analyse(text, file.name, false);
    }).catch(function () {
      if (ticket === latest) showError('The file could not be read.');
    });
  }

  function loadSample() {
    latest++;
    analyse(window.CCF_SAMPLE_CSV, 'sample', true);
  }

  $('file').addEventListener('change', function (event) {
    if (event.target.files[0]) loadFile(event.target.files[0]);
    event.target.value = '';  // so the same file can be chosen again after a fix
  });

  // A file dropped beside the box must not make the browser navigate away.
  ['dragover', 'drop'].forEach(function (type) {
    window.addEventListener(type, function (event) { event.preventDefault(); });
  });
  var drop = $('drop');
  drop.addEventListener('dragover', function () { drop.classList.add('over'); });
  drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
  drop.addEventListener('drop', function (event) {
    drop.classList.remove('over');
    var file = event.dataTransfer.files[0];
    if (file) loadFile(file);
  });

  $('load-sample').addEventListener('click', loadSample);

  $('template').addEventListener('click', function () {
    var blob = new Blob(['\ufeff' + Parse.COLUMNS.join(',') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    var link = el('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'ccf-template.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  });

  $('format-choice').addEventListener('click', function (event) {
    var format = event.target.getAttribute('data-format');
    if (format && pending) analyse(pending.text, pending.name, pending.isSample, format);
  });

})();
