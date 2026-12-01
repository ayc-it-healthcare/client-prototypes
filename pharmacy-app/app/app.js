/* ============================================================
   Sample Compounding Pharmacy — patient app prototype
   Everything runs in memory on sample data. Nothing is sent or
   stored; reloading the page resets the demo.
   ============================================================ */
(function () {
  'use strict';

  var $  = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var icon = function (id, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true"><use href="#' + id + '"/></svg>'; };

  var NOW = new Date();
  var addDays = function (n) { var d = new Date(NOW); d.setDate(d.getDate() + n); return d; };
  var fmtDate = function (d, year) {
    var o = { month: 'short', day: 'numeric' };
    if (year) o.year = 'numeric';
    return d.toLocaleDateString('en-US', o);
  };
  var fmtTime = function (d) { return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  var PARAMS = new URLSearchParams(location.search);
  if (PARAMS.get('capture') === '1') document.body.classList.add('capture');

  /* ---------- reference data ---------- */
  var REASONS = [
    { id: 'forgot',  label: 'I forgot' },
    { id: 'ranout',  label: 'I ran out' },
    { id: 'sidefx',  label: 'Side effects' },
    { id: 'cost',    label: 'Cost' },
    { id: 'away',    label: "Didn't have it with me" },
    { id: 'form',    label: 'Hard to take' },
    { id: 'noneed',  label: "Felt I didn't need it" },
    { id: 'other',   label: 'Something else' }
  ];
  var BARRIERS = [
    { id: 'forget', label: 'I forget doses',
      act: 'Turn on dose reminders', det: 'A notification at each scheduled time.',
      fx: function (s) { s.doseRemind = true; } },
    { id: 'cost', label: 'Cost is a problem',
      act: 'Ask the pharmacy about cost options', det: 'A pharmacist reviews your prescriptions and contacts you.' },
    { id: 'sidefx', label: 'Side effects bother me',
      act: 'Ask a pharmacist to call me', det: 'Talk through what you are noticing.' },
    { id: 'form', label: 'Hard to take (taste, swallowing, form)',
      act: 'Ask about a different dosage form', det: 'Compounded medications can often be made in another form or flavor.' },
    { id: 'how', label: "I'm not sure how or when to take it",
      act: 'Request a medication review', det: 'Go over each medication with a pharmacist.' },
    { id: 'access', label: 'Getting to the pharmacy is hard',
      act: 'Switch my refills to FedEx shipping', det: 'Refills ship to the address on file.',
      fx: function (s) { s.meds.forEach(function (m) { m.method = 'ship'; }); } },
    { id: 'ranout', label: 'I run out before my refill',
      act: 'Remind me earlier', det: 'Refill reminders move to 7 days before you run out.',
      fx: function (s) { s.remind.on = true; s.remind.lead = 7; } },
    { id: 'many', label: 'Too many medications to track',
      act: 'Ask about simplifying my schedule', det: 'A pharmacist looks at timing with your prescriber.' }
  ];
  var STEPS = {
    ship:   ['Received', 'Compounding', 'Quality check', 'Shipped'],
    pickup: ['Received', 'Compounding', 'Quality check', 'Ready']
  };
  var METHOD = { ship: 'FedEx shipping', pickup: 'Pickup in Anytown' };

  /* ---------- demo state ---------- */
  function seed() {
    return {
      view: 'patient',
      screen: 'today',
      medId: null,
      remind: { on: true, lead: 5 },
      doseRemind: false,
      meds: [
        { id: 'levo', name: 'Levothyroxine', strength: '50 mcg', form: 'Tablet', compounded: false, color: '#5B8DEF',
          sched: 'Once a day, morning', rx: '7204101', supply: 22, qty: '22 tablets', refills: 3, filled: -8,
          expires: 'May 2027', storage: 'Room temperature', method: 'pickup' },
        { id: 'estr', name: 'Estradiol', strength: '0.5 mg/g', form: 'Topical cream', compounded: true, color: '#DE5F98',
          sched: 'Once a day, morning', rx: '7204418', supply: 9, qty: 'About 9 days', refills: 2, filled: -21, bud: 24,
          expires: 'Feb 2027', storage: 'Room temperature, away from light', method: 'ship' },
        { id: 'prog', name: 'Progesterone', strength: '100 mg', form: 'Capsule', compounded: true, color: '#9B7EDE',
          sched: 'Once a day, bedtime', rx: '7204419', supply: 5, qty: '5 capsules', refills: 1, filled: -25, bud: 40,
          expires: 'Feb 2027', storage: 'Room temperature', method: 'ship' },
        { id: 'ldn', name: 'Naltrexone, low dose', strength: '4.5 mg', form: 'Capsule', compounded: true, color: '#2D9C8A',
          sched: 'Once a day, bedtime', rx: '7203987', supply: 16, qty: '16 capsules', refills: 0, filled: -14, bud: 76,
          expires: 'Dec 2026', storage: 'Room temperature', method: 'ship' },
        { id: 'vitd', name: 'Vitamin D3', strength: '5,000 IU', form: 'Softgel', compounded: false, color: '#E2954A',
          sched: 'Once a day, with breakfast', rx: null, supply: 40, qty: '40 softgels', refills: null, filled: -20,
          expires: null, storage: 'Room temperature', method: 'pickup' }
      ],
      doses: [
        { id: 'd1', medId: 'levo', time: '7:00 AM',  part: 'Morning', status: 'taken', at: '7:04 AM' },
        { id: 'd2', medId: 'estr', time: '8:00 AM',  part: 'Morning', status: 'taken', at: '8:10 AM' },
        { id: 'd3', medId: 'vitd', time: '8:00 AM',  part: 'Morning', status: 'due', late: true },
        { id: 'd4', medId: 'prog', time: '9:30 PM',  part: 'Evening', status: 'due' },
        { id: 'd5', medId: 'ldn',  time: '9:30 PM',  part: 'Evening', status: 'due' }
      ],
      orders: [
        { id: 'o1', medId: 'estr', step: 1, method: 'ship', placed: -1 }
      ],
      messages: [
        { from: 'them', text: 'Hi Jordan, your estradiol cream refill is being compounded today. We will ship it by FedEx once it passes quality check.', when: 'Yesterday, 2:15 PM' }
      ],
      draft: '',
      history: [100, 80, 100, 60, 100, 80],
      missedLog: [
        { med: 'Progesterone 100 mg', when: fmtDate(addDays(-3)), reason: 'I forgot', shared: true, prior: true }
      ],
      barrierLog: [],
      checkin: { step: 1, picked: [], accept: {}, note: '', none: false, err: false },
      contacted: {},
      seq: 2
    };
  }
  var S = seed();
  var sheet = null;      /* { type:'miss'|'refill', ... } */
  var opener = null;     /* element to return focus to when a sheet closes */
  var toastTimer = null;

  var med = function (id) { return S.meds.filter(function (m) { return m.id === id; })[0]; };
  var medLabel = function (m) { return m.name + ' ' + m.strength; };
  var openOrder = function (id) {
    return S.orders.filter(function (o) { return o.medId === id && o.step < 3; })[0];
  };
  var supplyClass = function (m) { return m.supply <= 5 ? 'bad' : (m.supply <= 10 ? 'warn' : ''); };
  var dueSoon = function () {
    return S.meds.filter(function (m) { return m.rx && m.supply <= 14 && !openOrder(m.id); })
                 .sort(function (a, b) { return a.supply - b.supply; });
  };

  /* ============================================================
     PATIENT SCREENS
     ============================================================ */
  var views = {};

  views.today = function () {
    var taken = S.doses.filter(function (d) { return d.status === 'taken'; }).length;
    var total = S.doses.length, pct = Math.round(taken / total * 100);
    var C = 2 * Math.PI * 34;
    var hour = NOW.getHours();
    var hello = hour < 12 ? 'Good morning' : (hour < 18 ? 'Good afternoon' : 'Good evening');

    var remind = S.remind.on ? S.meds.filter(function (m) {
      return m.rx && m.supply <= S.remind.lead && !openOrder(m.id);
    }) : [];

    var html = '<div class="hd"><div><p>' + DOW[NOW.getDay()] + ', ' + fmtDate(NOW) + '</p><h2>' + hello + ', Jordan</h2></div>' +
               '<span class="avatar" aria-hidden="true">JA</span></div>';

    html += '<div class="card summary"><div class="ring" role="img" aria-label="' + pct + ' percent of today\'s doses taken">' +
            '<svg viewBox="0 0 86 86"><circle class="trk" cx="43" cy="43" r="34"/>' +
            '<circle class="val" cx="43" cy="43" r="34" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct / 100)).toFixed(1) + '"/></svg>' +
            '<b>' + pct + '%</b></div>' +
            '<div><h3>' + taken + ' of ' + total + ' doses taken</h3><p>' + (taken === total ? 'All done for today.' : 'Mark each dose as you take it.') + '</p></div></div>';

    remind.forEach(function (m) {
      html += '<div class="banner">' + icon('k-bell') + '<div><b>Refill reminder: ' + esc(m.name) + '</b>' +
              '<p>' + m.supply + ' days of supply left. It runs out on ' + fmtDate(addDays(m.supply)) + '.</p>' +
              '<button class="btn btn-gold btn-sm" data-act="refill-open" data-id="' + m.id + '">' +
              (m.refills === 0 ? 'Ask for a renewal' : 'Request refill') + '</button></div></div>';
    });

    ['Morning', 'Evening'].forEach(function (part) {
      var list = S.doses.filter(function (d) { return d.part === part; });
      html += '<h3 class="sec">' + part + '</h3><div class="card">';
      list.forEach(function (d) {
        var m = med(d.medId), label = medLabel(m);
        html += '<div class="dose ' + d.status + '"><span class="dot" style="background:' + m.color + '"></span>' +
                '<span class="dose-main"><span class="dose-name">' + esc(label) + '</span>' +
                '<span class="dose-sub">' + d.time + ' · ' + esc(m.form) + (m.compounded ? ', compounded' : '') + '</span>';
        if (d.status === 'due' && d.late) html += '<span class="pill warn">Overdue</span>';
        html += '</span>';
        if (d.status === 'due') {
          html += '<span class="dose-acts">' +
                  '<button class="icon-btn miss" data-act="miss" data-id="' + d.id + '" aria-label="Report ' + esc(label) + ' as missed">' + icon('k-x') + '</button>' +
                  '<button class="icon-btn take" data-act="take" data-id="' + d.id + '" aria-label="Mark ' + esc(label) + ' as taken">' + icon('k-check') + '</button></span>';
        } else if (d.status === 'taken') {
          html += '<span class="dose-state"><span class="pill ok">' + icon('k-check') + 'Taken ' + d.at + '</span>' +
                  '<button class="undo" data-act="undo" data-id="' + d.id + '" aria-label="Undo ' + esc(label) + '">Undo</button></span>';
        } else {
          html += '<span class="dose-state"><span class="pill bad">Missed</span>' +
                  '<button class="undo" data-act="miss" data-id="' + d.id + '" aria-label="Edit missed dose report for ' + esc(label) + '">' + esc(d.reasonLabel) + ' · Edit</button></span>';
        }
        html += '</div>';
      });
      html += '</div>';
    });

    html += '<h3 class="sec">For you</h3>';
    html += '<div class="card prompt"><span class="prompt-ic">' + icon('k-heart') + '</span>' +
            '<div><b>Weekly check-in</b><p class="small muted">Is anything making it hard to take your medications?</p></div>' +
            '<button class="btn btn-ghost" data-act="nav" data-to="checkin">Start check-in</button></div>';

    S.orders.filter(function (o) { return o.step < 3; }).forEach(function (o) {
      var m = med(o.medId);
      html += '<button class="row-link" data-act="nav" data-to="refills" style="margin-top:10px"><span class="row-ic">' + icon('k-box') + '</span>' +
              '<span><b>' + esc(m.name) + ' refill</b><span class="dose-sub">' + orderStatus(o) + '</span></span>' + icon('k-next', 'chev') + '</button>';
    });
    return html;
  };

  function orderStatus(o) {
    if (o.renewal && o.step === 0) return 'Waiting for your prescriber to approve';
    return STEPS[o.method][o.step] + ' · ' + METHOD[o.method];
  }

  views.meds = function () {
    var html = '<div class="hd"><div><h2>Medications</h2><p>' + S.meds.length + ' active · from King\'s Pharmacy</p></div></div>';
    S.meds.forEach(function (m) {
      var cls = supplyClass(m), o = openOrder(m.id);
      html += '<button class="med" data-act="med" data-id="' + m.id + '"><span class="med-top"><span class="dot" style="background:' + m.color + '"></span>' +
              '<span><b>' + esc(medLabel(m)) + '</b><span class="dose-sub">' + esc(m.form) + ' · ' + esc(m.sched) + '</span></span>' +
              (m.compounded ? '<span class="pill gold">Compounded</span>' : '') + '</span>' +
              '<span class="bar ' + cls + '"><span style="width:' + Math.min(100, Math.round(m.supply / 30 * 100)) + '%"></span></span>' +
              '<span class="med-foot"><span>' + m.supply + ' days of supply left</span><span>' +
              (o ? 'Refill in progress' : (m.refills == null ? 'No prescription needed' : (m.refills + (m.refills === 1 ? ' refill left' : ' refills left')))) +
              '</span></span></button>';
    });
    return html;
  };

  views.med = function () {
    var m = med(S.medId) || S.meds[0], o = openOrder(m.id), cls = supplyClass(m);
    var html = '<button class="back" data-act="nav" data-to="meds">' + icon('k-back') + 'Medications</button>' +
               '<div class="hd"><div><h2>' + esc(medLabel(m)) + '</h2><p>' + esc(m.form) + ' · ' + esc(m.sched) + '</p></div>' +
               (m.compounded ? '<span class="pill gold">Compounded</span>' : '') + '</div>';

    html += '<div class="card"><div class="med-foot" style="margin-bottom:8px"><b style="color:var(--ink)">' + m.supply + ' days of supply left</b><span>Runs out ' + fmtDate(addDays(m.supply)) + '</span></div>' +
            '<span class="bar ' + cls + '"><span style="width:' + Math.min(100, Math.round(m.supply / 30 * 100)) + '%"></span></span></div>';

    html += '<h3 class="sec">Refill information</h3><div class="card"><dl class="info">';
    if (m.rx) html += '<dt>Prescription number</dt><dd>Rx ' + m.rx + '</dd>';
    html += '<dt>On hand</dt><dd>' + esc(m.qty) + '</dd>';
    if (m.refills != null) html += '<dt>Refills remaining</dt><dd>' + m.refills + (m.refills === 0 ? '<small>A renewal is needed</small>' : '') + '</dd>';
    html += '<dt>Last filled</dt><dd>' + fmtDate(addDays(m.filled)) + '</dd>';
    if (m.rx) html += '<dt>Prescriber</dt><dd>Dr. A. Sample</dd>';
    if (m.expires) html += '<dt>Prescription expires</dt><dd>' + m.expires + '</dd>';
    if (m.bud) html += '<dt>Beyond-use date</dt><dd>' + fmtDate(addDays(m.bud), true) + '<small>Use this batch by this date</small></dd>';
    html += '<dt>Storage</dt><dd>' + esc(m.storage) + '</dd>';
    html += '<dt>How you get it</dt><dd>' + METHOD[m.method] + '</dd></dl></div>';

    if (m.rx) {
      html += '<h3 class="sec">Refill reminder</h3>' + reminderCard();
      if (o) {
        html += '<button class="row-link" data-act="nav" data-to="refills" style="margin-top:14px"><span class="row-ic">' + icon('k-box') + '</span>' +
                '<span><b>Refill in progress</b><span class="dose-sub">' + orderStatus(o) + '</span></span>' + icon('k-next', 'chev') + '</button>';
      } else {
        html += '<button class="btn" style="margin-top:14px" data-act="refill-open" data-id="' + m.id + '">' + icon('k-refill') +
                (m.refills === 0 ? 'Ask for a renewal' : 'Request refill') + '</button>';
      }
    }
    html += '<button class="btn btn-ghost" style="margin-top:8px" data-act="ask" data-text="I have a question about my ' + esc(medLabel(m)) + '.">' + icon('k-chat') + 'Ask the pharmacist</button>';
    return html;
  };

  function reminderCard() {
    var html = '<div class="card"><div class="toggle-row"><div><b>Remind me before I run out</b>' +
               '<p class="small muted">' + (S.remind.on ? S.remind.lead + ' days before, for every prescription' : 'Reminders are off') + '</p></div>' +
               '<button class="tog" role="switch" aria-checked="' + S.remind.on + '" aria-label="Refill reminders" data-act="remind-toggle"></button></div>';
    if (S.remind.on) {
      html += '<div class="seg" role="group" aria-label="How many days before">';
      [3, 5, 7].forEach(function (n) {
        html += '<button aria-pressed="' + (S.remind.lead === n) + '" data-act="lead" data-v="' + n + '">' + n + ' days</button>';
      });
      html += '</div>';
    }
    return html + '</div>';
  }

  views.refills = function () {
    var html = '<div class="hd"><div><h2>Refills and orders</h2><p>Reminders, requests and order status</p></div></div>';
    var due = dueSoon(), open = S.orders.filter(function (o) { return o.step < 3; }), done = S.orders.filter(function (o) { return o.step >= 3; });

    html += '<h3 class="sec">Due soon</h3>';
    if (!due.length) html += '<div class="card"><p class="empty">Nothing is due in the next two weeks.</p></div>';
    due.forEach(function (m) {
      var cls = supplyClass(m);
      html += '<div class="card"><div class="med-top"><span class="dot" style="background:' + m.color + '"></span>' +
              '<span><b>' + esc(medLabel(m)) + '</b><span class="dose-sub">Runs out ' + fmtDate(addDays(m.supply)) + ' · ' +
              (m.refills === 0 ? 'no refills left' : m.refills + (m.refills === 1 ? ' refill left' : ' refills left')) + '</span></span>' +
              '<span class="pill ' + (cls || 'ok') + '">' + m.supply + ' days</span></div>' +
              '<div class="btn-row"><button class="btn btn-ghost btn-sm" style="width:100%" data-act="med" data-id="' + m.id + '">Details</button>' +
              '<button class="btn btn-sm" style="width:100%" data-act="refill-open" data-id="' + m.id + '">' + (m.refills === 0 ? 'Ask for renewal' : 'Refill') + '</button></div></div>';
    });

    html += '<h3 class="sec">In progress</h3>';
    if (!open.length) html += '<div class="card"><p class="empty">No open orders.</p></div>';
    open.forEach(function (o) { html += orderCard(o); });

    if (done.length) {
      html += '<h3 class="sec">Completed</h3>';
      done.forEach(function (o) { html += orderCard(o); });
    }

    html += '<h3 class="sec">Reminders</h3>' + reminderCard();
    return html;
  };

  function orderCard(o) {
    var m = med(o.medId), steps = STEPS[o.method];
    var html = '<div class="card"><div class="med-top"><span class="dot" style="background:' + m.color + '"></span>' +
               '<span><b>' + esc(medLabel(m)) + '</b><span class="dose-sub">' + METHOD[o.method] + ' · requested ' + fmtDate(addDays(o.placed)) + '</span></span>' +
               '<span class="pill ' + (o.step >= 3 ? 'ok' : 'gold') + '">' + (o.renewal && o.step === 0 ? 'Renewal' : steps[o.step]) + '</span></div>';
    if (o.renewal && o.step === 0) html += '<p class="small muted" style="margin-top:10px">The pharmacy has asked your prescriber for a new prescription.</p>';
    html += '<ol class="track">';
    steps.forEach(function (s, i) {
      html += '<li class="' + (i < o.step ? 'done' : (i === o.step ? (o.step >= 3 ? 'done' : 'now') : '')) + '">' + s + '</li>';
    });
    html += '</ol>';
    if (o.step >= 3) {
      html += '<p class="small muted">' + (o.method === 'ship' ? 'FedEx tracking number appears here.' : 'Ready at 200 Example Ave, Ste 250, Anytown.') + '</p>';
    } else {
      html += '<button class="undo" data-act="order-advance" data-id="' + o.id + '">Demo: move to next step</button>';
    }
    return html + '</div>';
  }

  views.checkin = function () {
    var c = S.checkin, html = '<button class="back" data-act="nav" data-to="today">' + icon('k-back') + 'Today</button>';
    html += '<div class="steps-ind" aria-hidden="true"><i class="on"></i><i class="' + (c.step > 1 ? 'on' : '') + '"></i><i class="' + (c.step > 2 ? 'on' : '') + '"></i></div>';

    if (c.step === 1) {
      html += '<div class="hd"><div><h2>What gets in the way?</h2><p>Pick anything that makes it hard to take your medications. Your pharmacist uses this to help.</p></div></div><div class="opts">';
      BARRIERS.forEach(function (b) {
        html += '<button class="opt" aria-pressed="' + (c.picked.indexOf(b.id) !== -1) + '" data-act="ck-toggle" data-id="' + b.id + '"><span>' + esc(b.label) + '</span><span class="box">' + icon('k-check') + '</span></button>';
      });
      html += '<button class="opt" aria-pressed="' + c.none + '" data-act="ck-none"><span>Nothing right now</span><span class="box">' + icon('k-check') + '</span></button></div>';
      if (c.err) html += '<p class="pill bad" style="margin-top:12px" role="alert">Choose at least one option.</p>';
      html += '<button class="btn" style="margin-top:16px" data-act="ck-next">Continue</button>';
    } else if (c.step === 2) {
      html += '<div class="hd"><div><h2>Here is what can help</h2><p>Keep the steps you want. Your pharmacist sees your answers either way.</p></div></div>';
      c.picked.forEach(function (id) {
        var b = BARRIERS.filter(function (x) { return x.id === id; })[0];
        html += '<div class="card action"><span class="pill">' + esc(b.label) + '</span><div class="toggle-row"><div><b>' + esc(b.act) + '</b><p class="small muted">' + esc(b.det) + '</p></div>' +
                '<button class="tog" role="switch" aria-checked="' + (c.accept[id] !== false) + '" aria-label="' + esc(b.act) + '" data-act="ck-accept" data-id="' + id + '"></button></div></div>';
      });
      html += '<label class="lbl" for="ckNote">Anything else your pharmacist should know? <span class="muted" style="font-weight:500">Optional</span></label>' +
              '<textarea id="ckNote" rows="3" data-bind="checkin.note">' + esc(c.note) + '</textarea>' +
              '<div class="btn-row"><button class="btn btn-ghost" data-act="ck-back">Back</button><button class="btn" data-act="ck-send">Send to pharmacist</button></div>';
    } else {
      var last = S.barrierLog[S.barrierLog.length - 1];
      html += '<div class="done-ic">' + icon('k-check') + '</div><div class="hd"><div><h2>' + (last && last.items.length ? 'Shared with your pharmacy' : 'Thanks for checking in') + '</h2>' +
              '<p>' + (last && last.items.length ? 'A pharmacist will review your answers and follow up.' : 'Glad things are going well. You can check in again any time.') + '</p></div></div>';
      if (last && last.items.length) {
        html += '<div class="card"><ul class="log">';
        last.items.forEach(function (it) {
          html += '<li><b>' + esc(it.label) + '</b><span class="pill ' + (it.accepted ? 'ok' : '') + '">' + (it.accepted ? 'Step added' : 'Shared') + '</span>' +
                  (it.accepted ? '<small>' + esc(it.act) + '</small>' : '') + '</li>';
        });
        html += '</ul></div>';
      }
      html += '<p class="small muted" style="margin-top:12px">Prototype: nothing was sent.</p><button class="btn" style="margin-top:14px" data-act="ck-done">Back to Today</button>';
    }
    return html;
  };

  views.messages = function () {
    var html = '<div class="hd"><div><h2>Messages</h2><p>King\'s Pharmacy team · replies during pharmacy hours</p></div></div><div class="thread" id="thread">';
    S.messages.forEach(function (m) {
      html += '<div class="msg ' + m.from + '">' + esc(m.text) + '<small>' + (m.from === 'them' ? 'Pharmacy · ' : 'You · ') + esc(m.when) + '</small></div>';
    });
    html += '</div><div class="quick">';
    ['Is my refill ready?', 'Can this be made in a different form?', 'I have a question about cost'].forEach(function (q) {
      html += '<button class="chip" data-act="quick" data-text="' + esc(q) + '">' + esc(q) + '</button>';
    });
    html += '</div><div class="compose"><textarea id="draft" rows="2" aria-label="Message to the pharmacy" placeholder="Write a message" data-bind="draft">' + esc(S.draft) + '</textarea>' +
            '<button class="icon-btn" data-act="send" aria-label="Send message">' + icon('k-send') + '</button></div>' +
            '<div class="safety">' + icon('k-alert') + '<span>Messages are not for emergencies. For severe symptoms, call 911.</span></div>';
    return html;
  };

  views.insights = function () {
    var taken = S.doses.filter(function (d) { return d.status === 'taken'; }).length;
    var todayPct = Math.round(taken / S.doses.length * 100);
    var week = S.history.concat([todayPct]);
    var avg = Math.round(week.reduce(function (a, b) { return a + b; }, 0) / week.length);
    var html = '<div class="hd"><div><h2>Insights</h2><p>Your last 7 days</p></div><span class="pill ' + (avg >= 80 ? 'ok' : 'warn') + '">' + avg + '% average</span></div>';

    html += '<div class="card"><b>Doses taken</b><div class="bars" role="img" aria-label="Doses taken per day for the last seven days, average ' + avg + ' percent">';
    week.forEach(function (p, i) {
      var d = addDays(i - 6);
      html += '<div class="' + (i === 6 ? 'today-col' : '') + '"><i class="' + (p < 80 ? 'low' : '') + '" style="height:' + Math.max(4, p) + '%"></i>' + DOW[d.getDay()].charAt(0) + '</div>';
    });
    html += '</div></div>';

    var missed = S.doses.filter(function (d) { return d.status === 'missed'; }).map(function (d) {
      return { med: medLabel(med(d.medId)), when: 'Today, ' + d.time, reason: d.reasonLabel, shared: d.shared, note: d.note };
    }).concat(S.missedLog);
    html += '<h3 class="sec">Missed doses</h3><div class="card">';
    if (!missed.length) html += '<p class="empty">No missed doses reported.</p>';
    else {
      html += '<ul class="log">';
      missed.forEach(function (x) {
        html += '<li><b>' + esc(x.med) + '</b><span class="pill ' + (x.shared ? '' : 'warn') + '">' + (x.shared ? 'Shared' : 'Private') + '</span>' +
                '<small>' + esc(x.when) + ' · ' + esc(x.reason) + (x.note ? ' · “' + esc(x.note) + '”' : '') + '</small></li>';
      });
      html += '</ul>';
    }
    html += '</div>';

    html += '<h3 class="sec">Barriers you reported</h3><div class="card">';
    var items = [];
    S.barrierLog.forEach(function (r) { r.items.forEach(function (it) { items.push(it); }); });
    if (!items.length) html += '<p class="empty">None yet. The weekly check-in takes about a minute.</p><button class="btn btn-ghost btn-sm" style="margin-top:8px" data-act="nav" data-to="checkin">Start check-in</button>';
    else {
      html += '<ul class="log">';
      items.forEach(function (it) {
        html += '<li><b>' + esc(it.label) + '</b><span class="pill">Today</span><small>' + (it.accepted ? esc(it.act) : 'Shared with pharmacist') + '</small></li>';
      });
      html += '</ul>';
    }
    return html + '</div>';
  };

  /* ============================================================
     SHEETS
     ============================================================ */
  function sheetHTML() {
    var x = '<button class="sheet-x" data-act="close-sheet" aria-label="Close">' + icon('k-x') + '</button>';
    if (sheet.type === 'miss') {
      var d = S.doses.filter(function (q) { return q.id === sheet.doseId; })[0], m = med(d.medId);
      if (sheet.step === 1) {
        var h = x + '<h3 id="sheetTitle" tabindex="-1">Report a missed dose</h3><p class="sub">' + esc(medLabel(m)) + ' · ' + d.time + '</p>' +
                '<label class="lbl" id="whyLbl" style="margin-top:0">What happened?</label><div class="chips" role="radiogroup" aria-labelledby="whyLbl">';
        REASONS.forEach(function (r) {
          h += '<button class="chip" role="radio" aria-checked="' + (sheet.reason === r.id) + '" data-act="reason" data-v="' + r.id + '">' + esc(r.label) + '</button>';
        });
        h += '</div>';
        if (sheet.err) h += '<p class="pill bad" style="margin-top:10px" role="alert">Choose what happened.</p>';
        h += '<label class="lbl" for="missNote">Add a note <span class="muted" style="font-weight:500">Optional</span></label>' +
             '<textarea id="missNote" rows="2" data-bind="sheet.note">' + esc(sheet.note) + '</textarea>' +
             '<div class="toggle-row" style="margin:14px 0"><div><b>Share with my pharmacist</b><p class="small muted">They can follow up if you need help.</p></div>' +
             '<button class="tog" role="switch" aria-checked="' + sheet.share + '" aria-label="Share with my pharmacist" data-act="share-toggle"></button></div>' +
             '<button class="btn" data-act="save-miss">Save report</button>';
        return h;
      }
      var h2 = x + '<div class="done-ic" style="margin-top:4px">' + icon('k-check') + '</div><h3 id="sheetTitle" tabindex="-1">Missed dose recorded</h3>' +
               '<p class="sub">' + (sheet.share ? 'Shared with your pharmacist.' : 'Saved to your history only.') + ' Not sure what to do about the missed dose? Ask your pharmacist before taking extra.</p>';
      if (sheet.reason === 'ranout' && m.rx) h2 += '<button class="btn" data-act="refill-open" data-id="' + m.id + '">' + icon('k-refill') + 'Request a refill</button>';
      if (sheet.reason === 'forgot') h2 += '<button class="btn" data-act="dose-remind">' + icon('k-bell') + 'Turn on dose reminders</button>';
      if (sheet.reason === 'form') h2 += '<button class="btn" data-act="ask" data-text="' + esc(medLabel(m)) + ' is hard for me to take. Can it be made in a different form?">' + icon('k-chat') + 'Ask about a different form</button>';
      if (sheet.reason === 'cost') h2 += '<button class="btn" data-act="ask" data-text="Cost is making it hard to stay on ' + esc(medLabel(m)) + '. What are my options?">' + icon('k-chat') + 'Ask about cost options</button>';
      if (sheet.reason === 'sidefx') {
        h2 += '<button class="btn" data-act="ask" data-text="I think I am having side effects from ' + esc(medLabel(m)) + '.">' + icon('k-chat') + 'Message the pharmacist</button>' +
              '<div class="safety">' + icon('k-alert') + '<span>For severe symptoms or trouble breathing, call 911.</span></div>';
      }
      return h2 + '<button class="btn btn-ghost" data-act="close-sheet">Done</button>';
    }

    /* refill */
    var rm = med(sheet.medId);
    var renewal = rm.refills === 0;
    var r = x + '<h3 id="sheetTitle" tabindex="-1">' + (renewal ? 'Ask for a renewal' : 'Request a refill') + '</h3><p class="sub">' + esc(medLabel(rm)) + ' · Rx ' + rm.rx + '</p>';
    r += renewal
      ? '<div class="banner" style="margin:0 0 14px">' + icon('k-alert') + '<div><b>No refills left</b><p>The pharmacy will ask your prescriber for a new prescription. This can take a few days.</p></div></div>'
      : '<p class="small muted" style="margin-bottom:12px">' + rm.refills + (rm.refills === 1 ? ' refill' : ' refills') + ' remaining · ' + rm.supply + ' days of supply left</p>';
    r += '<label class="lbl" id="howLbl" style="margin-top:0">How would you like to get it?</label><div class="opts" role="radiogroup" aria-labelledby="howLbl">' +
         '<button class="opt radio" role="radio" aria-checked="' + (sheet.method === 'ship') + '" data-act="method" data-v="ship"><span>Ship by FedEx<span class="dose-sub">To the address on file</span></span><span class="box">' + icon('k-check') + '</span></button>' +
         '<button class="opt radio" role="radio" aria-checked="' + (sheet.method === 'pickup') + '" data-act="method" data-v="pickup"><span>Pick up in Anytown<span class="dose-sub">200 Example Ave, Ste 250</span></span><span class="box">' + icon('k-check') + '</span></button></div>' +
         '<button class="btn" style="margin-top:16px" data-act="refill-send">' + (renewal ? 'Send renewal request' : 'Send refill request') + '</button>';
    return r;
  }

  function openSheet(next, from) {
    if (!sheet) opener = from || document.activeElement;
    sheet = next;
    drawSheet(true);
  }
  function drawSheet(focus) {
    var wrap = $('#sheetWrap'), el = $('#sheet');
    if (!sheet) { wrap.hidden = true; el.innerHTML = ''; return; }
    var keep = document.activeElement && document.activeElement.id;
    el.innerHTML = sheetHTML();
    wrap.hidden = false;
    if (focus) { var t = $('#sheetTitle'); if (t) t.focus(); }
    else if (keep) { var k = document.getElementById(keep); if (k) k.focus(); }
  }
  function closeSheet() {
    sheet = null;
    drawSheet();
    if (opener && document.contains(opener)) opener.focus();
    else $('#screen').focus({ preventScroll: true });
    opener = null;
  }

  function toast(text) {
    var t = $('#toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3200);
  }

  /* ============================================================
     PHARMACY VIEW
     ============================================================ */
  var SAMPLE_ROWS = [
    { id: 's1', who: 'Sample patient B', issue: 'Missed 3 doses this week', det: 'Reason given: ran out', act: 'Offer an early refill', when: 'Today' },
    { id: 's2', who: 'Sample patient C', issue: 'Barrier: hard to take', det: 'Compounded suspension, taste', act: 'Discuss another form or flavor', when: 'Yesterday' },
    { id: 's3', who: 'Sample patient D', issue: 'Barrier: cost', det: 'Two compounded prescriptions', act: 'Review cost options', when: '2 days ago' }
  ];
  var ACT_FOR = { forgot: 'Suggest dose reminders', ranout: 'Offer an early refill', sidefx: 'Pharmacist call', cost: 'Review cost options',
                  away: 'No action needed', form: 'Discuss another form or flavor', noneed: 'Counsel on why it matters', other: 'Read the note and follow up' };

  /* the pharmacy-side wording for each barrier the patient can report */
  var STAFF_STEP = { forget: 'Confirm dose reminders are working', cost: 'Review cost options', sidefx: 'Pharmacist call about side effects',
                     form: 'Discuss another form or flavor', how: 'Schedule a medication review', access: 'Set up FedEx shipping',
                     ranout: 'Check refill timing', many: 'Review the schedule with the prescriber' };

  function staffHTML() {
    var live = [];
    S.doses.filter(function (d) { return d.status === 'missed' && d.shared; }).forEach(function (d) {
      live.push({ id: 'm-' + d.id, who: 'Jordan A. (demo patient)', issue: 'Missed dose: ' + medLabel(med(d.medId)),
                  det: 'Reason given: ' + d.reasonLabel.toLowerCase() + (d.note ? ' · “' + d.note + '”' : ''), act: ACT_FOR[d.reason], when: 'Just now', live: true });
    });
    S.barrierLog.forEach(function (r, i) {
      r.items.forEach(function (it) {
        live.push({ id: 'b-' + i + '-' + it.id, who: 'Jordan A. (demo patient)', issue: 'Barrier: ' + it.label.toLowerCase(),
                    det: (it.accepted ? 'Patient chose: “' + it.act + '”' : 'Patient did not choose a step') + (r.note ? ' · Note: “' + r.note + '”' : ''),
                    act: STAFF_STEP[it.id], when: 'Just now', live: true });
      });
    });
    var rows = live.concat(SAMPLE_ROWS);
    var openCount = rows.filter(function (r) { return !S.contacted[r.id]; }).length;
    var missedWeek = 7 + S.doses.filter(function (d) { return d.status === 'missed' && d.shared; }).length;
    var barrierCount = 4 + S.barrierLog.reduce(function (n, r) { return n + r.items.length; }, 0);
    var due = dueSoon().filter(function (m) { return m.supply <= 7; });

    var h = '<div class="staff-hd"><div><h2>Pharmacy view</h2><p>What the team sees when patients use the app</p></div><span class="pill gold">Sample patients · fictional</span></div>' +
            '<div class="tiles"><div class="tile"><b>' + openCount + '</b><span>patients need outreach</span></div>' +
            '<div class="tile"><b>' + missedWeek + '</b><span>missed doses reported this week</span></div>' +
            '<div class="tile"><b>' + barrierCount + '</b><span>barriers reported this week</span></div>' +
            '<div class="tile"><b>' + (3 + due.length) + '</b><span>refills due within 7 days</span></div></div>';

    h += '<h3>Needs outreach</h3><div class="table-wrap"><table><thead><tr><th>Patient</th><th>What they reported</th><th>Suggested step</th><th><span class="sr">Status</span></th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var done = !!S.contacted[r.id];
      h += '<tr class="' + (r.live ? 'live' : '') + '"><td><b>' + esc(r.who) + '</b><small>' + esc(r.when) + '</small></td>' +
           '<td>' + esc(r.issue) + '<small>' + esc(r.det) + '</small></td><td>' + esc(r.act) + '</td>' +
           '<td><button class="btn btn-sm ' + (done ? 'btn-ghost' : '') + '" aria-pressed="' + done + '" data-act="contact" data-id="' + r.id + '">' + (done ? 'Contacted' : 'Mark contacted') + '</button></td></tr>';
    });
    h += '</tbody></table></div>';

    h += '<h3>Refill activity</h3><div class="table-wrap"><table><thead><tr><th>Patient</th><th>Medication</th><th>Status</th></tr></thead><tbody>';
    S.orders.forEach(function (o) {
      h += '<tr class="live"><td><b>Jordan A. (demo patient)</b></td><td>' + esc(medLabel(med(o.medId))) + '</td><td><span class="pill ' + (o.step >= 3 ? 'ok' : 'gold') + '">' + esc(orderStatus(o)) + '</span></td></tr>';
    });
    due.forEach(function (m) {
      h += '<tr class="live"><td><b>Jordan A. (demo patient)</b></td><td>' + esc(medLabel(m)) + '</td><td><span class="pill warn">' + m.supply + ' days left, no request yet</span></td></tr>';
    });
    h += '<tr><td><b>Sample patient E</b></td><td>Compounded capsule</td><td><span class="pill warn">4 days left, reminder sent</span></td></tr>' +
         '<tr><td><b>Sample patient F</b></td><td>Compounded cream</td><td><span class="pill gold">Quality check · Pickup in Anytown</span></td></tr></tbody></table></div>';
    h += '<p class="staff-note">Highlighted rows update live from what you do in the patient app. Switch back to the patient app, report a missed dose or finish a check-in, then return here.</p>';
    return h;
  }

  /* ============================================================
     RENDER + NAVIGATION
     ============================================================ */
  var lastScreen = null;
  function render() {
    var stage = $('#stage');
    stage.dataset.view = S.view;
    $$('[data-view-btn]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.viewBtn === S.view)); });
    $('#phone').hidden = S.view !== 'patient';
    $('#staff').hidden = S.view !== 'staff';
    if (S.view === 'staff') { $('#staff').innerHTML = staffHTML(); return; }

    var scr = $('#screen'), y = scr.scrollTop, active = document.activeElement && document.activeElement.id;
    scr.innerHTML = views[S.screen]();
    var tab = S.screen === 'med' ? 'meds' : (S.screen === 'checkin' ? 'today' : S.screen);
    $$('[data-tab]').forEach(function (b) {
      if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if (lastScreen !== S.screen + ':' + S.medId + ':' + S.checkin.step) { scr.scrollTop = 0; lastScreen = S.screen + ':' + S.medId + ':' + S.checkin.step; }
    else { scr.scrollTop = y; if (active) { var a = document.getElementById(active); if (a) a.focus({ preventScroll: true }); } }
    if (S.screen === 'messages') { scr.scrollTop = scr.scrollHeight; }
  }
  function go(screen, focus) {
    S.screen = screen;
    render();
    if (focus !== false) $('#screen').focus({ preventScroll: true });
  }

  function demo(kind) {
    if (kind === 'reset') { S = seed(); sheet = null; drawSheet(); lastScreen = null; render(); toast('Demo reset.'); return; }
    S.view = 'patient';
    sheet = null; drawSheet();
    if (kind === 'missed') {
      go('today');
      var d = S.doses.filter(function (q) { return q.status === 'due'; })[0] || S.doses[0];
      openSheet({ type: 'miss', doseId: d.id, reason: d.reason || null, note: d.note || '', share: d.shared !== false, step: 1 });
    } else if (kind === 'refill') {
      S.medId = 'prog'; go('med');
    } else if (kind === 'barriers') {
      S.checkin = { step: 1, picked: [], accept: {}, note: '', none: false, err: false }; go('checkin');
    }
  }

  /* ============================================================
     EVENTS
     ============================================================ */
  document.addEventListener('input', function (e) {
    var path = e.target.getAttribute && e.target.getAttribute('data-bind');
    if (!path) return;
    if (path === 'draft') S.draft = e.target.value;
    else if (path === 'checkin.note') S.checkin.note = e.target.value;
    else if (path === 'sheet.note' && sheet) sheet.note = e.target.value;
  });

  document.addEventListener('keydown', function (e) {
    if (!sheet) return;
    if (e.key === 'Escape') { closeSheet(); return; }
    if (e.key !== 'Tab') return;
    var f = $$('button, textarea, [tabindex="-1"]', $('#sheet')).filter(function (el) { return !el.disabled; });
    var first = f[1] || f[0], last = f[f.length - 1];   /* f[0] is the close button, placed last visually */
    if (!$('#sheet').contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); f[0].focus(); }
  });

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-view-btn],[data-demo],[data-tab],[data-act]');
    if (!t) return;

    if (t.dataset.viewBtn) { S.view = t.dataset.viewBtn; sheet = null; drawSheet(); render(); return; }
    if (t.dataset.demo) { demo(t.dataset.demo); return; }
    if (t.dataset.tab) { go(t.dataset.tab); return; }

    var act = t.dataset.act, id = t.dataset.id;
    var dose = function () { return S.doses.filter(function (q) { return q.id === id; })[0]; };

    switch (act) {
      case 'nav':
        if (t.dataset.to === 'checkin') S.checkin = { step: 1, picked: [], accept: {}, note: '', none: false, err: false };
        go(t.dataset.to); break;
      case 'med': S.medId = id; go('med'); break;

      case 'take': {
        var d = dose(); d.status = 'taken'; d.at = fmtTime(new Date()); d.late = false;
        render(); toast(medLabel(med(d.medId)) + ' marked as taken.'); break;
      }
      case 'undo': { var u = dose(); u.status = 'due'; delete u.at; render(); break; }
      case 'miss': {
        var md = dose();
        openSheet({ type: 'miss', doseId: md.id, reason: md.reason || null, note: md.note || '', share: md.shared !== false, step: 1 }, t);
        break;
      }
      case 'reason': sheet.reason = t.dataset.v; sheet.err = false; drawSheet(); $('[data-act="reason"][data-v="' + sheet.reason + '"]').focus(); break;
      case 'share-toggle': sheet.share = !sheet.share; drawSheet(); $('[data-act="share-toggle"]').focus(); break;
      case 'save-miss': {
        if (!sheet.reason) { sheet.err = true; drawSheet(); $('[data-act="reason"]').focus(); break; }
        var sd = S.doses.filter(function (q) { return q.id === sheet.doseId; })[0];
        sd.status = 'missed'; sd.reason = sheet.reason; sd.note = sheet.note.trim(); sd.shared = sheet.share;
        sd.reasonLabel = REASONS.filter(function (r) { return r.id === sheet.reason; })[0].label;
        sheet.step = 2; render(); drawSheet(true); break;
      }
      case 'dose-remind': S.doseRemind = true; closeSheet(); toast('Dose reminders are on.'); break;
      case 'close-sheet': closeSheet(); break;

      case 'refill-open': {
        var rm = med(id);
        openSheet({ type: 'refill', medId: id, method: rm.method }, t);
        break;
      }
      case 'method': sheet.method = t.dataset.v; drawSheet(); $('[data-act="method"][data-v="' + sheet.method + '"]').focus(); break;
      case 'refill-send': {
        var m = med(sheet.medId);
        m.method = sheet.method;
        S.orders.unshift({ id: 'o' + (S.seq++), medId: m.id, step: 0, method: sheet.method, placed: 0, renewal: m.refills === 0 });
        if (m.refills > 0) m.refills -= 1;
        sheet = null; drawSheet(); opener = null;
        go('refills');
        toast(m.refills === 0 && S.orders[0].renewal ? 'Renewal request sent to the pharmacy.' : 'Refill request sent to the pharmacy.');
        break;
      }
      case 'remind-toggle': S.remind.on = !S.remind.on; render(); $('[data-act="remind-toggle"]').focus({ preventScroll: true }); break;
      case 'lead': S.remind.lead = Number(t.dataset.v); render(); $('[data-act="lead"][data-v="' + S.remind.lead + '"]').focus({ preventScroll: true }); break;
      case 'order-advance': {
        var o = S.orders.filter(function (q) { return q.id === id; })[0];
        o.step = Math.min(3, o.step + 1); o.renewal = false;
        if (o.step === 3) { var om = med(o.medId); om.supply += 30; om.filled = 0; }
        render(); break;
      }

      case 'ck-toggle': {
        var c = S.checkin, i = c.picked.indexOf(id);
        if (i === -1) c.picked.push(id); else c.picked.splice(i, 1);
        c.none = false; c.err = false; render();
        $('[data-act="ck-toggle"][data-id="' + id + '"]').focus({ preventScroll: true }); break;
      }
      case 'ck-none': S.checkin.none = !S.checkin.none; S.checkin.picked = []; S.checkin.err = false; render(); $('[data-act="ck-none"]').focus({ preventScroll: true }); break;
      case 'ck-next': {
        var ck = S.checkin;
        if (ck.none) { S.barrierLog.push({ items: [], note: '' }); ck.step = 3; go('checkin'); break; }
        if (!ck.picked.length) { ck.err = true; render(); break; }
        ck.step = 2; go('checkin'); break;
      }
      case 'ck-back': S.checkin.step = 1; go('checkin'); break;
      case 'ck-accept': S.checkin.accept[id] = S.checkin.accept[id] === false; render(); $('[data-act="ck-accept"][data-id="' + id + '"]').focus({ preventScroll: true }); break;
      case 'ck-send': {
        var k = S.checkin, items = k.picked.map(function (bid) {
          var b = BARRIERS.filter(function (x) { return x.id === bid; })[0], ok = k.accept[bid] !== false;
          if (ok && b.fx) b.fx(S);
          return { id: b.id, label: b.label, act: b.act, accepted: ok };
        });
        S.barrierLog.push({ items: items, note: k.note.trim() });
        k.step = 3; go('checkin'); break;
      }
      case 'ck-done': go('today'); break;

      case 'ask': S.draft = t.dataset.text; sheet = null; drawSheet(); opener = null; go('messages', false); $('#draft').focus(); break;
      case 'quick': S.draft = t.dataset.text; render(); $('#draft').focus(); break;
      case 'send': {
        var text = S.draft.trim();
        if (!text) { $('#draft').focus(); break; }
        S.messages.push({ from: 'me', text: text, when: 'Just now' });
        S.draft = ''; render(); $('#draft').focus();
        setTimeout(function () {
          S.messages.push({ from: 'them', text: 'Thanks, Jordan. A pharmacist will reply here during pharmacy hours. (Sample reply)', when: 'Just now' });
          if (S.view === 'patient' && S.screen === 'messages') render();
        }, 900);
        break;
      }

      case 'contact': S.contacted[id] = !S.contacted[id]; render(); $('[data-act="contact"][data-id="' + id + '"]').focus(); break;
    }
  });

  /* ---------- start ---------- */
  $('#clock').textContent = NOW.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '');
  if (PARAMS.get('view') === 'staff') S.view = 'staff';
  if (views[PARAMS.get('screen')]) S.screen = PARAMS.get('screen');
  if (PARAMS.get('med')) { S.medId = PARAMS.get('med'); S.screen = 'med'; }
  render();
  if (PARAMS.get('demo')) demo(PARAMS.get('demo'));

  /* small hook so the export script can drive states without clicking */
  window.__proto = { state: function () { return S; }, render: render, demo: demo };
})();
