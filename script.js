/* UAE Gratuity Calculator - Federal Decree-Law No. 33 of 2021, Article 51.
   Pure calculation functions are at the top (testable); page/DOM code is at the bottom. */
'use strict';

var DAY_MS = 86400000;

/* ---------- Date helpers (all UTC, so time zones never shift a date) ---------- */
function parseDate(str) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  var t = Date.UTC(y, mo - 1, d);
  var chk = new Date(t);
  if (y < 1950 || chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
  return t;
}
function addYears(t, n) { // clamps 29 Feb to 28 Feb in non-leap years
  var d = new Date(t), y = d.getUTCFullYear() + n, m = d.getUTCMonth();
  var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), last));
}
/* Service from start to end, BOTH days counted. Returns whole years + fraction of the current year. */
function serviceYearsBetween(start, end) {
  var endEx = end + DAY_MS, full = 0;
  while (addYears(start, full + 1) <= endEx) full++;
  var from = addYears(start, full), to = addYears(start, full + 1);
  return {
    years: full + (endEx - from) / (to - from),
    totalDays: Math.round((endEx - start) / DAY_MS)
  };
}

/* ---------- Core gratuity maths ---------- */
function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

function computeGratuity(basicSalary, years, totalWage) {
  var EPS = 1e-9;
  var dailyWage = basicSalary / 30;               // 30-day month convention
  var capBase = totalWage > 0 ? totalWage : basicSalary;
  var cap = capBase * 24;                          // two years' wage
  if (years < 1 - EPS) {
    return { eligible: false, dailyWage: dailyWage, cap: cap, final: 0, first: 0, extra: 0, before: 0,
      firstYears: 0, extraYears: 0, capApplied: false, capBase: capBase };
  }
  var firstYears = Math.min(years, 5), extraYears = Math.max(years - 5, 0);
  var first = dailyWage * 21 * firstYears;
  var extra = dailyWage * 30 * extraYears;
  var before = first + extra;
  var capApplied = before > cap + EPS;
  return { eligible: true, dailyWage: dailyWage, cap: cap, capBase: capBase, firstYears: firstYears, extraYears: extraYears,
    first: round2(first), extra: round2(extra), before: round2(before),
    capApplied: capApplied, final: round2(capApplied ? cap : before) };
}

function validateAndCalculate(inp) {
  var errors = [];
  var salary = parseFloat(inp.salary);
  if (!(salary > 0)) errors.push({ field: 'salary', msg: 'Enter a monthly basic salary greater than zero.' });
  else if (salary > 10000000) errors.push({ field: 'salary', msg: 'Salary looks too large. Please check the amount.' });
  var totalWage = 0;
  if (inp.totalWage !== '' && inp.totalWage != null) {
    totalWage = parseFloat(inp.totalWage);
    if (!(totalWage > 0)) errors.push({ field: 'totalWage', msg: 'Total monthly wage must be a number greater than zero, or leave it empty.' });
    else if (salary > 0 && totalWage < salary) errors.push({ field: 'totalWage', msg: 'Total wage cannot be lower than basic salary.' });
  }
  var years, totalDays = null, unpaid = 0;
  if (inp.mode === 'dates') {
    var s = parseDate(inp.start), e = parseDate(inp.end);
    if (s === null) errors.push({ field: 'start', msg: 'Enter a valid employment start date.' });
    if (e === null) errors.push({ field: 'end', msg: 'Enter a valid last working date.' });
    if (s !== null && e !== null && e < s) errors.push({ field: 'end', msg: 'Last working date cannot be before the start date.' });
    unpaid = inp.unpaid === '' || inp.unpaid == null ? 0 : Number(inp.unpaid);
    if (!Number.isInteger(unpaid) || unpaid < 0) errors.push({ field: 'unpaid', msg: 'Unpaid leave must be a whole number of days (0 or more).' });
    if (!errors.length) {
      var r = serviceYearsBetween(s, e);
      if (unpaid >= r.totalDays) errors.push({ field: 'unpaid', msg: 'Unpaid leave days cannot be as long as the whole employment period.' });
      else { years = r.years - unpaid / 365; totalDays = r.totalDays; }
    }
  } else {
    var y = inp.years === '' ? 0 : Number(inp.years), m = inp.months === '' ? 0 : Number(inp.months);
    if (!Number.isInteger(y) || y < 0 || y > 60) errors.push({ field: 'years', msg: 'Years must be a whole number between 0 and 60.' });
    if (!Number.isInteger(m) || m < 0 || m > 11) errors.push({ field: 'months', msg: 'Months must be a whole number between 0 and 11.' });
    if (!errors.length) {
      years = y + m / 12;
      if (years <= 0) errors.push({ field: 'years', msg: 'Enter your length of service.' });
    }
  }
  if (errors.length) return { errors: errors };
  var res = computeGratuity(salary, years, totalWage);
  res.salary = salary; res.years = years; res.totalDays = totalDays; res.unpaid = unpaid; res.errors = [];
  return res;
}

function formatAED(n) { return 'AED ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function formatYears(y) {
  var whole = Math.floor(y + 1e-9), months = Math.floor((y - whole) * 12 + 1e-9);
  return y.toFixed(2) + ' years (about ' + whole + ' yr ' + months + ' mo)';
}

if (typeof module !== 'undefined') module.exports = { round2: round2, formatAED: formatAED, parseDate: parseDate, serviceYearsBetween: serviceYearsBetween, computeGratuity: computeGratuity, validateAndCalculate: validateAndCalculate };

/* ---------- Page behaviour ---------- */
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', function () {
    var cfg = window.SITE_CONFIG || {};
    document.querySelectorAll('.js-email').forEach(function (a) {
      if (cfg.contactEmail) { a.href = 'mailto:' + cfg.contactEmail; a.textContent = cfg.contactEmail; } else { a.textContent = '[email not configured yet]'; }
    });
    var mb = document.getElementById('menuBtn');
    if (mb) mb.addEventListener('click', function () { var o = document.getElementById('navLinks').classList.toggle('open'); mb.setAttribute('aria-expanded', o); });
  });
  var $ = function (id) { return document.getElementById(id); };
  var mode = 'dates', lastText = '';
  var BLOCKED = {
    difc: 'DIFC employers use the DIFC Employment Law and usually the DEWS savings scheme instead of a lump-sum gratuity, so the federal formula would give a wrong answer. Check with your employer or the DIFC Authority.',
    adgm: 'ADGM has its own employment regulations, so the federal formula may not apply. Check with your employer or ADGM.',
    government: 'Government employees (federal and emirate-level) are covered by separate laws and pension or benefit systems. This calculator does not cover them.',
    domestic: 'Domestic workers are covered by a separate law, so this calculator does not apply to them.',
    other: 'If your employer uses an alternative savings scheme or a special arrangement, the federal formula may not apply. Please check your contract or ask your employer or MOHRE.'
  };

  function setMode(m) {
    mode = m;
    $('modeDates').classList.toggle('active', m === 'dates');
    $('modeYears').classList.toggle('active', m === 'years');
    $('modeDates').setAttribute('aria-selected', m === 'dates');
    $('modeYears').setAttribute('aria-selected', m === 'years');
    $('datesFields').hidden = m !== 'dates';
    $('yearsFields').hidden = m !== 'years';
  }
  function clearErrors() {
    document.querySelectorAll('.err').forEach(function (el) { el.textContent = ''; });
    document.querySelectorAll('.invalid').forEach(function (el) { el.classList.remove('invalid'); });
    $('formError').textContent = '';
  }
  function showErrors(list) {
    list.forEach(function (er) {
      var box = $('err-' + er.field), inp = $(er.field);
      if (box) box.textContent = er.msg;
      if (inp) inp.classList.add('invalid');
    });
    var first = $(list[0].field); if (first) first.focus();
  }
  function row(label, value, cls) { return '<div class="row ' + (cls || '') + '"><span>' + label + '</span><strong>' + value + '</strong></div>'; }

  function calculate() {
    clearErrors(); $('resultNote').hidden = true;
    var cat = $('category').value, contract = $('contract').value;
    if (BLOCKED[cat] || contract !== 'fulltime') {
      $('results').hidden = true;
      $('formError').textContent = BLOCKED[cat] || 'Part-time, temporary and flexible work arrangements follow separate rules, so this calculator only covers full-time contracts.';
      return;
    }
    var res = validateAndCalculate({ mode: mode, salary: $('salary').value, totalWage: $('totalWage').value,
      start: $('start').value, end: $('end').value, unpaid: $('unpaid').value, years: $('years').value, months: $('months').value });
    if (res.errors.length) { $('results').hidden = true; showErrors(res.errors); return; }

    var h = '';
    h += row('Monthly basic salary', formatAED(res.salary));
    h += row('Daily basic wage (salary ÷ 30)', formatAED(res.dailyWage));
    h += row('Eligible service period', formatYears(res.years));
    if (!res.eligible) {
      h += row('Result', 'No statutory gratuity', 'total');
      $('breakdown').innerHTML = h;
      $('finalAmount').textContent = formatAED(0);
      $('explain').textContent = 'Gratuity requires at least one year of continuous service. Your eligible service is shorter than that, so no statutory end-of-service gratuity is due under Article 51.';
      lastText = 'UAE gratuity estimate: AED 0.00 (less than one year of eligible service).';
    } else {
      h += row('First 5 years: ' + res.firstYears.toFixed(2) + ' yrs × 21 days', formatAED(res.first));
      h += row('Years beyond 5: ' + res.extraYears.toFixed(2) + ' yrs × 30 days', formatAED(res.extra));
      h += row('Total before the cap', formatAED(res.before));
      h += row('Two-year cap (24 × ' + formatAED(res.capBase) + ')', formatAED(res.cap));
      h += row('Cap applies?', res.capApplied ? 'Yes, capped' : 'No', '');
      h += row('Final estimated gratuity', formatAED(res.final), 'total');
      $('breakdown').innerHTML = h;
      $('finalAmount').textContent = formatAED(res.final);
      $('explain').textContent = 'Daily wage = ' + formatAED(res.salary) + ' ÷ 30 = ' + formatAED(res.dailyWage) + '. First five years: daily wage × 21 days × ' + res.firstYears.toFixed(2) + ' years. Years beyond five: daily wage × 30 days × ' + res.extraYears.toFixed(2) + ' years. ' + (res.capApplied ? 'The total exceeded two years of wage, so it is limited to ' + formatAED(res.cap) + '.' : 'The total is below the two-year cap, so no reduction applies.');
      lastText = 'UAE gratuity estimate: ' + formatAED(res.final) + ' (basic salary ' + formatAED(res.salary) + ', service ' + res.years.toFixed(2) + ' years). Estimate only, not legal advice.';
    }
    if (!$('totalWage').value) { $('resultNote').hidden = false; }
    $('results').hidden = false;
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function flash(btn, msg) { var old = btn.textContent; btn.textContent = msg; setTimeout(function () { btn.textContent = old; }, 1800); }
  function copyText(txt, btn) {
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(txt).then(function () { flash(btn, 'Copied!'); }, function () { flash(btn, 'Copy failed'); }); }
    else { var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); flash(btn, 'Copied!'); } catch (e) { flash(btn, 'Copy failed'); } document.body.removeChild(ta); }
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('calcForm')) return;
    $('modeDates').addEventListener('click', function () { setMode('dates'); });
    $('modeYears').addEventListener('click', function () { setMode('years'); });
    $('calcForm').addEventListener('submit', function (e) { e.preventDefault(); calculate(); });
    $('resetBtn').addEventListener('click', function () { $('calcForm').reset(); clearErrors(); $('results').hidden = true; setMode('dates'); });
    $('printBtn').addEventListener('click', function () { window.print(); });
    $('copyBtn').addEventListener('click', function () { copyText(lastText, $('copyBtn')); });
    $('shareBtn').addEventListener('click', function () {
      var data = { title: 'UAE Gratuity Calculator', text: lastText, url: location.href.split('#')[0] };
      if (navigator.share) navigator.share(data).catch(function () {}); else copyText(lastText + ' ' + data.url, $('shareBtn'));
    });
    $('category').addEventListener('change', function () { if (BLOCKED[$('category').value]) calculate(); });
    setMode('dates');
  });
}
