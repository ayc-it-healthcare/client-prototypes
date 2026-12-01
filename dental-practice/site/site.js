/* ============================================================
   Sample Street Dental — website prototype
   Hash router, office hours, appointment request flow.
   Nothing here sends or stores data.
   ============================================================ */
(function () {
  'use strict';

  var $  = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var PAGES = ['home', 'services', 'about', 'new-patients', 'appointment', 'contact'];
  var TITLES = {
    'home': 'Sample Street Dental · Anytown, CA',
    'services': 'Services · Sample Street Dental',
    'about': 'About · Sample Street Dental',
    'new-patients': 'New patients · Sample Street Dental',
    'appointment': 'Request an appointment · Sample Street Dental',
    'contact': 'Contact · Sample Street Dental'
  };

  /* Office hours as listed in public directories (to confirm with the practice).
     Index 0 = Sunday. Times are minutes from midnight, Pacific time. */
  var HOURS = [
    { day: 'Sunday',    open: null },
    { day: 'Monday',    open: 540, close: 1020 },
    { day: 'Tuesday',   open: 540, close: 1020 },
    { day: 'Wednesday', open: 540, close: 1020 },
    { day: 'Thursday',  open: 540, close: 1020 },
    { day: 'Friday',    open: 540, close: 1020 },
    { day: 'Saturday',  open: 540, close: 720 }
  ];

  if (/(?:^|[?&])capture=1(?:&|$)/.test(location.search)) document.body.classList.add('capture');
  $('#yr').textContent = new Date().getFullYear();

  /* ---------- review notes toggle ---------- */
  var notesToggle = $('#notesToggle');
  if (/(?:^|[?&])notes=0(?:&|$)/.test(location.search)) notesToggle.checked = false;
  function applyNotes() { document.body.classList.toggle('notes-off', !notesToggle.checked); }
  notesToggle.addEventListener('change', applyNotes);
  applyNotes();

  /* ---------- hours ---------- */
  function fmt(mins) {
    var h = Math.floor(mins / 60), m = mins % 60;
    var ap = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return h + ':' + (m < 10 ? '0' + m : m) + ' ' + ap;
  }
  /* current weekday and minutes in the office's time zone */
  function pacificNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Los_Angeles', weekday: 'long', hour: 'numeric', minute: 'numeric', hour12: false
      }).formatToParts(new Date());
      var get = function (t) { return parts.filter(function (p) { return p.type === t; })[0].value; };
      var idx = HOURS.map(function (h) { return h.day; }).indexOf(get('weekday'));
      return { idx: idx, mins: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
    } catch (e) {
      var d = new Date();
      return { idx: d.getDay(), mins: d.getHours() * 60 + d.getMinutes() };
    }
  }
  var now = pacificNow();

  function renderHours(tbody, full) {
    if (!tbody) return;
    var rows = full
      ? HOURS.slice(1).concat(HOURS[0]).map(function (h) { return [h.day, h, [HOURS.indexOf(h)]]; })
      : [['Monday to Friday', HOURS[1], [1, 2, 3, 4, 5]], ['Saturday', HOURS[6], [6]], ['Sunday', HOURS[0], [0]]];
    rows.forEach(function (r) {
      var tr = document.createElement('tr');
      if (r[2].indexOf(now.idx) !== -1) tr.className = 'today';
      var a = document.createElement('td'), b = document.createElement('td');
      a.textContent = r[0];
      b.textContent = r[1].open == null ? 'Closed' : fmt(r[1].open) + ' to ' + fmt(r[1].close);
      tr.appendChild(a); tr.appendChild(b); tbody.appendChild(tr);
    });
  }
  renderHours($('#hoursHome'), false);
  renderHours($('#hoursAppt'), false);
  renderHours($('#hoursContact'), true);

  (function openNow() {
    var el = $('#openNow'), t = HOURS[now.idx];
    if (t.open != null && now.mins >= t.open && now.mins < t.close) {
      el.textContent = 'Open now until ' + fmt(t.close);
      el.classList.add('is-open');
      return;
    }
    /* find the next opening */
    for (var i = 0; i < 8; i++) {
      var idx = (now.idx + i) % 7, h = HOURS[idx];
      if (h.open == null) continue;
      if (i === 0 && now.mins >= h.close) continue;
      var when = i === 0 ? 'today' : (i === 1 ? 'tomorrow' : h.day);
      el.textContent = 'Closed now · opens ' + when + ' at ' + fmt(h.open);
      el.classList.add('is-closed');
      return;
    }
  })();

  /* ---------- router ---------- */
  var navEl = $('#nav'), menuBtn = $('#menuBtn');
  var pendingAnchor = null;

  function closeMenu() {
    navEl.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
  }
  menuBtn.addEventListener('click', function () {
    var open = navEl.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });

  function show(name, viaLink) {
    if (PAGES.indexOf(name) === -1) name = 'home';
    $$('.page').forEach(function (p) { p.hidden = p.dataset.page !== name; });
    $$('[data-nav]').forEach(function (a) {
      if (a.dataset.nav === name) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    document.body.className = document.body.className.replace(/\bon-[a-z-]+\b/g, '').trim();
    document.body.classList.add('on-' + name);
    document.title = TITLES[name];
    closeMenu();

    var target = pendingAnchor && document.getElementById(pendingAnchor);
    pendingAnchor = null;
    if (target) {
      target.scrollIntoView({ block: 'start' });
      target.classList.remove('flash');
      void target.offsetWidth;
      target.classList.add('flash');
    } else {
      window.scrollTo(0, 0);
    }
    if (viaLink) {
      var h = $('#page-' + name + ' h1');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var name = a.getAttribute('href').slice(1);
    if (PAGES.indexOf(name) === -1) return;
    pendingAnchor = a.getAttribute('data-at');
    if (location.hash.slice(1) === name) { e.preventDefault(); show(name, true); }
  });
  var linked = false;
  document.addEventListener('click', function () { linked = true; }, true);
  window.addEventListener('hashchange', function () { show(location.hash.slice(1), linked); });
  show(location.hash.slice(1) || 'home', false);

  /* ---------- appointment request ---------- */
  var form = $('#apptForm'), done = $('#apptDone'), progress = $('#apptProgress');
  var step = 1;

  function val(name) {
    var checked = $$('[name="' + name + '"]:checked', form).map(function (i) { return i.value; });
    if (checked.length) return checked.join(', ');
    var el = form.elements[name];
    return el && typeof el.value === 'string' ? el.value.trim() : '';
  }
  function setErr(key, bad) {
    var msg = $('[data-err="' + key + '"]', form);
    if (msg) msg.hidden = !bad;
    var input = form.elements[key];
    if (input && input.classList) {
      input.classList.toggle('bad', bad);
      if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
    return bad;
  }
  function validate(n) {
    var bad = [];
    if (n === 1 && setErr('reason', !val('reason'))) bad.push($('[name="reason"]', form));
    if (n === 2 && setErr('days', !val('days'))) bad.push($('[name="days"]', form));
    if (n === 3) {
      if (setErr('name', val('name').length < 2)) bad.push(form.elements.name);
      if (setErr('phone', val('phone').replace(/\D/g, '').length < 10)) bad.push(form.elements.phone);
      var em = val('email');
      if (setErr('email', em !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em))) bad.push(form.elements.email);
    }
    if (bad.length) { bad[0].focus(); return false; }
    return true;
  }
  function summary() {
    var rows = [
      ['Visit', val('reason')],
      ['Patient', val('patient')],
      ['Days', val('days')],
      ['Time of day', val('time')],
      ['Name', val('name')],
      ['Phone', val('phone')]
    ];
    if (val('email')) rows.push(['Email', val('email')]);
    rows.push(['Contact by', val('contact')]);
    if (val('notes')) rows.push(['Notes', val('notes')]);
    return rows;
  }
  function fill(dl, rows) {
    dl.textContent = '';
    rows.forEach(function (r) {
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = r[0]; dd.textContent = r[1];
      dl.appendChild(dt); dl.appendChild(dd);
    });
  }
  function go(n, focus) {
    step = n;
    $$('.step', form).forEach(function (s) {
      var on = Number(s.dataset.step) === n;
      s.hidden = !on;
      s.classList.toggle('on', on);
    });
    $$('[data-step-ind]', progress).forEach(function (li) {
      var i = Number(li.dataset.stepInd);
      li.classList.toggle('on', i === n);
      li.classList.toggle('done', i < n);
      if (i === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    if (n === 4) fill($('#apptReview'), summary());
    if (focus) {
      var legend = $('.step.on legend', form);
      if (legend) { legend.setAttribute('tabindex', '-1'); legend.focus({ preventScroll: true }); }
      form.scrollIntoView({ block: 'start' });
    }
  }
  form.addEventListener('click', function (e) {
    if (e.target.closest('[data-next]')) { if (validate(step)) go(step + 1, true); }
    else if (e.target.closest('[data-back]')) go(step - 1, true);
  });
  form.addEventListener('change', function (e) {
    if (e.target.name === 'days' || e.target.name === 'time') {
      $('#satHint').hidden = !$('[name="days"][value="Sat"]', form).checked;
      if (e.target.name === 'days') setErr('days', false);
    }
    if (e.target.name === 'reason') setErr('reason', false);
  });
  form.addEventListener('input', function (e) {
    if (e.target.classList && e.target.classList.contains('bad')) setErr(e.target.name, false);
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (step !== 4) { if (validate(step)) go(step + 1, true); return; }
    /* prototype: nothing is sent */
    fill($('#doneReview'), summary());
    $('#doneName').textContent = val('name').split(/\s+/)[0];
    $('#doneContact').textContent = val('contact').toLowerCase();
    $$('.step', form).forEach(function (s) { s.hidden = true; });
    progress.hidden = true;
    done.hidden = false;
    done.focus({ preventScroll: true });
    form.scrollIntoView({ block: 'start' });
  });
  $('#apptAgain').addEventListener('click', function () {
    form.reset();
    $$('.err', form).forEach(function (m) { m.hidden = true; });
    $$('.bad', form).forEach(function (i) { i.classList.remove('bad'); });
    $('#satHint').hidden = true;
    done.hidden = true;
    progress.hidden = false;
    go(1, true);
  });

  /* ---------- contact message ---------- */
  var msg = $('#msgForm'), msgOk = $('#msgOk');
  msg.addEventListener('submit', function (e) {
    e.preventDefault();
    var first = null;
    ['m-name', 'm-contact', 'm-body'].forEach(function (id) {
      var el = document.getElementById(id), bad = el.value.trim().length < 2;
      $('[data-err="' + id + '"]', msg).hidden = !bad;
      el.classList.toggle('bad', bad);
      if (bad && !first) first = el;
    });
    if (first) { msgOk.hidden = true; first.focus(); return; }
    msg.reset();
    msgOk.hidden = false;
    msgOk.focus();
  });
})();
