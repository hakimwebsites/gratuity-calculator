/* Leave salary and notice period calculators. Needs script.js loaded first (date helpers). */
'use strict';
var G = (typeof module !== 'undefined') ? require('./script.js') : window;
var DAYMS = 86400000;

function addMonths(t, n) {
  var d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth() + n;
  var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), last));
}
function completedMonths(start, end) {
  var endEx = end + DAYMS, m = 0;
  while (addMonths(start, m + 1) <= endEx) m++;
  return m;
}
function fmtDate(t) { return new Date(t).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }

/* Leave being taken: Art. 29(6) says the employee gets "the wage" for annual leave; "wage" = basic + allowances (Art. 1). */
function leaveTaking(basic, totalWage, days) {
  var errors = [];
  basic = parseFloat(basic); days = Number(days);
  var tw = (totalWage === '' || totalWage == null) ? 0 : parseFloat(totalWage);
  if (!(basic > 0)) errors.push({ field: 'lsBasic', msg: 'Enter a monthly basic salary greater than zero.' });
  if (totalWage !== '' && totalWage != null && (!(tw > 0) || (basic > 0 && tw < basic))) errors.push({ field: 'lsTotal', msg: 'Total wage must be a number not lower than basic salary, or leave it empty.' });
  if (!(days > 0) || days > 365) errors.push({ field: 'lsDays', msg: 'Enter leave days between 1 and 365.' });
  if (errors.length) return { errors: errors };
  var wage = tw > 0 ? tw : basic, daily = wage / 30;
  return { errors: [], wage: wage, usedTotal: tw > 0, daily: G.round2(daily), days: days, pay: G.round2(daily * days), basicOnlyPay: G.round2(basic / 30 * days) };
}

/* Unused leave paid at end of service: basic wage (Cabinet Resolution 1/2022 Art. 19; Art. 29). */
function leaveEos(basic, startStr, endStr, taken) {
  var errors = [];
  basic = parseFloat(basic);
  var s = G.parseDate(startStr), e = G.parseDate(endStr);
  var tk = (taken === '' || taken == null) ? 0 : Number(taken);
  if (!(basic > 0)) errors.push({ field: 'lsBasic', msg: 'Enter a monthly basic salary greater than zero.' });
  if (s === null) errors.push({ field: 'lsStart', msg: 'Enter a valid start date.' });
  if (e === null) errors.push({ field: 'lsEnd', msg: 'Enter a valid last working date.' });
  if (s !== null && e !== null && e < s) errors.push({ field: 'lsEnd', msg: 'Last working date cannot be before the start date.' });
  if (!(tk >= 0) || tk > 1000) errors.push({ field: 'lsTaken', msg: 'Leave days taken must be 0 or more.' });
  if (errors.length) return { errors: errors };
  var r = G.serviceYearsBetween(s, e), months = completedMonths(s, e), accrued, rule;
  if (months < 6) return { errors: [], unsupported: true, months: months };
  if (r.years < 1 - 1e-9) { accrued = 2 * months; rule = '2 days for each of your ' + months + ' completed months (service of 6 to 12 months)'; }
  else { accrued = 30 * r.years; rule = '30 days per year of service, pro rata for the part year (' + r.years.toFixed(4) + ' years)'; }
  var balance = accrued - tk, daily = basic / 30;
  return { errors: [], unsupported: false, years: r.years, months: months, rule: rule, accrued: G.round2(accrued), taken: tk,
    balance: G.round2(balance), overdrawn: balance < 0, daily: G.round2(daily), payout: G.round2(Math.max(balance, 0) * daily) };
}

/* Notice period. Art. 43: 30-90 calendar days. Art. 9 (probation): employer 14 days; employee 30 days to join another UAE employer, 14 days to leave the UAE. */
function noticeCalc(o) {
  var errors = [], warnings = [];
  var d = G.parseDate(o.date);
  if (d === null) errors.push({ field: 'nDate', msg: 'Enter a valid notice date.' });
  var days, basis;
  if (o.phase === 'probation') {
    if (o.who === 'employer') { days = 14; basis = 'Article 9: an employer ending a contract during probation gives 14 days\' written notice.'; }
    else if (o.dest === 'uae') { days = 30; basis = 'Article 9: during probation, an employee moving to another UAE employer gives 30 days\' notice.'; }
    else { days = 14; basis = 'Article 9: during probation, an employee leaving the UAE gives 14 days\' written notice.'; }
  } else {
    var c = Number(o.contractDays);
    if (!Number.isInteger(c) || c <= 0 || c > 1000) errors.push({ field: 'nContract', msg: 'Enter the notice period in your contract as a whole number of days.' });
    else {
      days = c; basis = 'Article 43: notice agreed in the contract, within the legal range of 30 to 90 calendar days.';
      if (c < 30) { days = 30; warnings.push('Your contract says ' + c + ' days, but Article 43 sets a minimum of 30 days, so 30 is used.'); }
      if (c > 90) { days = 90; warnings.push('Your contract says ' + c + ' days, but Article 43 sets a maximum of 90 days, so 90 is used.'); }
    }
  }
  var tw = (o.totalWage === '' || o.totalWage == null) ? 0 : parseFloat(o.totalWage);
  if (o.totalWage !== '' && o.totalWage != null && !(tw > 0)) errors.push({ field: 'nWage', msg: 'Monthly wage must be greater than zero, or leave it empty.' });
  if (errors.length) return { errors: errors };
  var last = d + days * DAYMS;
  return { errors: [], days: days, basis: basis, warnings: warnings, noticeDate: fmtDate(d), lastDay: fmtDate(last),
    inLieu: tw > 0 ? G.round2(tw / 30 * days) : null, inLieuDaily: tw > 0 ? G.round2(tw / 30) : null };
}

if (typeof module !== 'undefined') module.exports = { leaveTaking: leaveTaking, leaveEos: leaveEos, noticeCalc: noticeCalc, completedMonths: completedMonths };

/* ---------- Page behaviour ---------- */
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', function () {
    var $ = function (id) { return document.getElementById(id); };
    function clear() { document.querySelectorAll('.err').forEach(function (x) { x.textContent = ''; }); document.querySelectorAll('.invalid').forEach(function (x) { x.classList.remove('invalid'); }); $('formError').textContent = ''; }
    function show(errs) { errs.forEach(function (er) { var b = $('err-' + er.field), i = $(er.field); if (b) b.textContent = er.msg; if (i) i.classList.add('invalid'); }); var f = $(errs[0].field); if (f) f.focus(); }
    function row(l, v, c) { return '<div class="row ' + (c || '') + '"><span>' + l + '</span><strong>' + v + '</strong></div>'; }
    function done(big, html, expl) { $('finalAmount').textContent = big; $('breakdown').innerHTML = html; $('explain').textContent = expl; $('results').hidden = false; $('results').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    function wire(calcFn, extra) {
      $('toolForm').addEventListener('submit', function (e) { e.preventDefault(); clear(); calcFn(); });
      $('resetBtn').addEventListener('click', function () { $('toolForm').reset(); clear(); $('results').hidden = true; if (extra) extra(); });
      $('printBtn').addEventListener('click', function () { window.print(); });
    }
    var A = G.formatAED;
    if ($('leaveForm')) { // ---- leave salary page
      var mode = 'taking';
      var setMode = function (m) { mode = m; $('modeTaking').classList.toggle('active', m === 'taking'); $('modeEos').classList.toggle('active', m === 'eos');
        $('modeTaking').setAttribute('aria-selected', m === 'taking'); $('modeEos').setAttribute('aria-selected', m === 'eos');
        $('takingFields').hidden = m !== 'taking'; $('eosFields').hidden = m !== 'eos'; $('totalField').hidden = m !== 'taking'; $('results').hidden = true; };
      $('modeTaking').addEventListener('click', function () { setMode('taking'); });
      $('modeEos').addEventListener('click', function () { setMode('eos'); });
      wire(function () {
        if ($('category').value !== 'private') { $('results').hidden = true; $('formError').textContent = 'This calculator covers private-sector employees under the federal labour law. DIFC, ADGM, government and domestic-worker rules differ, so no figure is shown.'; return; }
        if (mode === 'taking') {
          var r = leaveTaking($('lsBasic').value, $('lsTotal').value, $('lsDays').value);
          if (r.errors.length) { $('results').hidden = true; return show(r.errors); }
          var h = row('Wage used for leave', A(r.wage) + (r.usedTotal ? ' (total wage)' : ' (basic only)')) + row('Daily rate (÷ 30)', A(r.daily)) + row('Leave days', r.days) + row('Estimated leave pay', A(r.pay), 'total');
          if (r.usedTotal) h += row('For comparison: basic salary only', A(r.basicOnlyPay));
          done(A(r.pay), h, 'Article 29 gives you "the wage" for your leave period, and the law defines wage as basic salary plus allowances. Daily rate = monthly wage ÷ 30, multiplied by leave days. Some employers pay basic only for leave taken, so check your contract and payslip.');
        } else {
          var q = leaveEos($('lsBasic').value, $('lsStart').value, $('lsEnd').value, $('lsTaken').value);
          if (q.errors.length) { $('results').hidden = true; return show(q.errors); }
          if (q.unsupported) { $('results').hidden = true; $('formError').textContent = 'Service of under six months (' + q.months + ' completed months) is outside this calculator. Check Article 29 or ask MOHRE about leave due.'; return; }
          var h2 = row('Eligible rule', q.rule) + row('Leave accrued', q.accrued.toFixed(2) + ' days') + row('Leave already taken', q.taken + ' days') + row('Unused balance', q.balance.toFixed(2) + ' days') + row('Daily basic rate (÷ 30)', A(q.daily)) + row('Estimated cash payout', A(q.payout), 'total');
          done(A(q.payout), h2, 'On leaving, unused annual leave is paid in cash at the basic wage (Cabinet Resolution No. 1 of 2022, Article 19). Payout = unused days × basic salary ÷ 30.' + (q.overdrawn ? ' You have taken more than you accrued, so no payout is shown.' : ''));
        }
      }, function () { setMode('taking'); });
      setMode('taking');
    }
    if ($('noticeForm')) { // ---- notice period page
      var sync = function () { var prob = $('nPhase').value === 'probation'; $('probFields').hidden = !prob; $('contractField').hidden = prob; $('destField').hidden = !(prob && $('nWho').value === 'employee'); };
      $('nPhase').addEventListener('change', sync); $('nWho').addEventListener('change', sync);
      wire(function () {
        if ($('category').value !== 'private') { $('results').hidden = true; $('formError').textContent = 'This calculator covers private-sector employees under the federal labour law. Other categories follow different rules, so no result is shown.'; return; }
        var r = noticeCalc({ phase: $('nPhase').value, who: $('nWho').value, dest: $('nDest').value, contractDays: $('nContract').value, date: $('nDate').value, totalWage: $('nWage').value });
        if (r.errors.length) { $('results').hidden = true; return show(r.errors); }
        var h = row('Notice given on', r.noticeDate) + row('Notice period', r.days + ' calendar days') + row('Last day of notice', r.lastDay, 'total');
        if (r.inLieu !== null) h += row('Pay in lieu if notice is not served (estimate)', A(r.inLieu));
        done(r.lastDay, h, r.basis + ' The last day is the notice date plus ' + r.days + ' calendar days (the day after you give notice counts as day 1). ' + r.warnings.join(' ') + (r.inLieu !== null ? ' The pay-in-lieu estimate is monthly wage ÷ 30 × notice days.' : ''));
      }, sync);
      sync();
    }
  });
}
