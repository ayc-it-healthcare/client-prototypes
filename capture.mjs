/* ============================================================
   Captures the mockup screenshots and prints the PDFs.

     node capture.mjs            everything
     node capture.mjs dental     one project: dental | rxapp | meridian

   No dependencies: it starts headless Chrome, talks to it over the
   DevTools protocol, and serves this folder on a local port only
   while it runs. It clicks through each prototype, so it is also a
   smoke test: any page error fails the run.

   Writes
     dental-practice/export/  wireframes.pdf  mockups.pdf  mockups/*.png
     pharmacy-app/export/       wireframes.pdf  mockups.pdf  mockups/*.png
     meridian-export/             screens.pdf     screens/*.png
   ============================================================ */
import { spawn } from 'node:child_process';
import http from 'node:http';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ONLY = process.argv[2] || 'all';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- static server (same rules as serve.mjs) ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };
const isFile = async (p) => (await stat(p).catch(() => null))?.isFile();
const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/prototypes/')) path = path.slice('/prototypes'.length);
    let file = resolve(join(ROOT, path));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) { res.writeHead(404); return res.end(); }
    if (path.endsWith('/')) file = join(file, 'index.html');
    else if (!(await isFile(file)) && (await isFile(file + '.html'))) file += '.html';
    if (!(await isFile(file))) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

/* ---------- Chrome + DevTools protocol ---------- */
const profile = await mkdtemp(join(tmpdir(), 'proto-capture-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, fail) => {
  let buf = '';
  const t = setTimeout(() => fail(new Error('Chrome did not start')), 20000);
  chrome.stderr.on('data', (d) => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(t); ok(m[1]); }
  });
});
const port = new URL(wsUrl).port;
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('DevTools socket failed')); });
let seq = 0;
const pending = new Map();
const waiters = [];
const problems = [];
let where = '';
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id) {
    const p = pending.get(msg.id); pending.delete(msg.id);
    if (msg.error) p.fail(new Error(`${p.method}: ${msg.error.message}`)); else p.ok(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') problems.push(`${where}: ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`);
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error' && !/favicon/.test(msg.params.entry.url || '')) problems.push(`${where}: ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
  for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].method === msg.method) waiters.splice(i, 1)[0].ok(msg.params);
};
const deadline = (promise, label, ms = 90000) => Promise.race([promise, new Promise((_, fail) => setTimeout(() => fail(new Error(`timed out after ${ms / 1000}s: ${label} (${where})`)), ms).unref())]);
const send = (method, params = {}) => deadline(new Promise((ok, fail) => { const id = ++seq; pending.set(id, { ok, fail, method }); ws.send(JSON.stringify({ id, method, params })); }), method);
const waitFor = (method) => deadline(new Promise((ok) => waiters.push({ method, ok })), `waiting for ${method}`);

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.$text = (text, sel) => [...document.querySelectorAll(sel || 'button, a, [role], label, span, div')]
    .filter((e) => e.getClientRects().length && e.textContent.replace(/[-]/g, '').trim() === text).pop();   /* icon-font glyphs are ignored */
  window.$label = (label) => [...document.querySelectorAll('[aria-label]')].filter((e) => e.getClientRects().length && e.getAttribute('aria-label') === label).pop();
` });

async function js(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${where}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
  return r.result.value;
}
async function open(url, { width, height, dsf = 1, mobile = false }) {
  where = url;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dsf, mobile });
  const loaded = waitFor('Page.loadEventFired');
  await send('Page.navigate', { url: BASE + url });
  await loaded;
  await js('document.fonts.ready.then(() => true)');
  await sleep(350);
}
/** Real mouse click on the element a JS expression finds. */
async function tap(finder, settle = 250) {
  const p = await js(`(() => { const el = ${finder}; if (!el) return null; el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!p) throw new Error(`${where}: nothing to tap for ${finder}`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(settle);
}
async function type(selector, text) {
  await js(`document.querySelector(${JSON.stringify(selector)}).focus()`);
  await send('Input.insertText', { text });
}
/** PNG of the whole page, the top of it (maxHeight), one element (selector), or the viewport. */
async function shot(file, { selector, fullPage, maxHeight } = {}) {
  let clip;
  if (selector) {
    clip = await js(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; })()`);
  } else if (fullPage || maxHeight) {
    await js('window.scrollTo(0, 0)');
    const m = await send('Page.getLayoutMetrics');
    clip = { x: 0, y: 0, width: m.cssContentSize.width, height: maxHeight ? Math.min(maxHeight, m.cssContentSize.height) : m.cssContentSize.height };
  }
  const params = { format: 'png', captureBeyondViewport: !!clip };
  if (clip) params.clip = { ...clip, scale: 1 };
  const { data } = await send('Page.captureScreenshot', params);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(data, 'base64'));
  return file;
}
async function pdf(url, file) {
  /* print with no device emulation: an active phone override makes printToPDF stall */
  where = url;
  await send('Emulation.clearDeviceMetricsOverride');
  const loaded = waitFor('Page.loadEventFired');
  await send('Page.navigate', { url: BASE + url });
  await loaded;
  await js('document.fonts.ready.then(() => true)');
  await js('Promise.all([...document.images].map((i) => i.decode().catch(() => null))).then(() => true)');
  const { data } = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(data, 'base64'));
  console.log('  pdf ', file.slice(ROOT.length + 1));
}

/** A board document: one PDF page per group of images. Returns the path it was written to. */
async function board(dir, name, { title, footer, page, groups }) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>${title}</title><style>
    @page{size:${page.w}px ${page.h}px;margin:0}
    *{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    body{margin:0;font:400 20px/1.4 'Segoe UI',system-ui,sans-serif;color:#16211F;background:#fff}
    .pg{width:${page.w}px;height:${page.h}px;padding:44px 48px 36px;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:26px;page-break-after:always;overflow:hidden;background:#F3F2EE}
    header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #16211F;padding-bottom:12px}
    header small{display:block;font-size:14px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#6A7573}
    header h1{margin:2px 0 0;font-size:34px;line-height:1.1}
    header p{margin:0;font-size:17px;color:#6A7573;max-width:55%;text-align:right}
    .imgs{display:flex;gap:36px;justify-content:center;align-items:flex-start;min-height:0}
    figure{margin:0;display:grid;grid-template-rows:minmax(0,1fr) auto;gap:10px;height:100%;min-width:0;justify-items:center}
    figure img{max-width:100%;max-height:100%;min-height:0;object-fit:contain;object-position:top;border:1px solid #CFCAC0}
    figcaption{font-size:15px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6A7573}
    footer{font-size:13px;color:#8A9391;display:flex;justify-content:space-between}
  </style></head><body>${groups.map((g, i) => `<section class="pg"><header><div><small>${g.kicker}</small><h1>${g.title}</h1></div>${g.note ? `<p>${g.note}</p>` : ''}</header>
    <div class="imgs">${g.images.map((im) => `<figure><img src="${im.src}" alt="${im.caption}"><figcaption>${im.caption}</figcaption></figure>`).join('')}</div>
    <footer><span>${title}</span><span>${footer} · ${i + 1} / ${groups.length}</span></footer></section>`).join('')}</body></html>`;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, name), html);
}

const FOOT = 'Prepared by AYC IT Healthcare · prototype, sample data';

/* ============================================================
   Sample Street Dental
   ============================================================ */
async function dental() {
  console.log('Sample Street Dental');
  const out = join(ROOT, 'dental-practice', 'export');
  const site = '/dental-practice/site/';
  const pages = [['home', 'Home'], ['services', 'Services'], ['about', 'About'], ['new-patients', 'New patients'], ['appointment', 'Request an appointment'], ['contact', 'Contact']];
  const groups = [];
  let n = 0;
  for (const [id, title] of pages) {
    await open(`${site}?capture=1&notes=0&n=${++n}#${id}`, { width: 1280, height: 900 });
    await shot(join(out, 'mockups', `${id}-desktop.png`), { fullPage: true });
    await open(`${site}?capture=1&notes=0&n=${++n}#${id}`, { width: 390, height: 844, dsf: 2, mobile: true });
    await shot(join(out, 'mockups', `${id}-phone.png`), { maxHeight: 1688 });
    groups.push({ kicker: 'Website mockup', title, images: [{ src: `mockups/${id}-desktop.png`, caption: 'Desktop · 1280' }, { src: `mockups/${id}-phone.png`, caption: 'Phone · 390, top of page' }] });
    console.log('  page', id);
  }

  /* the appointment flow, on a phone */
  await open(`${site}?notes=0&n=${++n}#appointment`, { width: 390, height: 844, dsf: 2, mobile: true });
  const flow = [];
  const step = async (name, caption) => { await js(`document.querySelector('#apptForm').scrollIntoView({ block: 'start', behavior: 'instant' })`); await sleep(150); flow.push({ src: `mockups/${name}.png`, caption }); await shot(join(out, 'mockups', `${name}.png`)); };
  const next = async (want) => {
    await tap(`document.querySelector('.step.on [data-next]')`);
    const at = await js(`document.querySelector('.step.on').dataset.step + ' | ' + [...document.querySelectorAll('#apptForm .err:not([hidden])')].map((e) => e.textContent).join('; ')`);
    if (!at.startsWith(String(want))) throw new Error(`dental: expected appointment step ${want}, at ${at}`);
  };
  await tap(`document.querySelector('input[value="Check-up and cleaning"]')`);
  await step('flow-1-visit', '1 · Visit');
  await next(2);
  await tap(`document.querySelector('input[name="days"][value="Tue"]')`);
  await tap(`document.querySelector('input[name="days"][value="Sat"]')`);
  await step('flow-2-timing', '2 · Timing');
  await next(3);
  await type('#a-name', 'Sample Patient'); await type('#a-phone', '(555) 555-0100'); await type('#a-email', 'sample@example.com');
  await step('flow-3-details', '3 · Your details');
  await next(4);
  await step('flow-4-review', '4 · Review');
  await tap(`document.querySelector('.step.on button[type="submit"]')`);
  if (!(await js(`!document.querySelector('#apptDone').hidden && document.querySelector('#apptProgress').hidden`))) throw new Error('dental: appointment request did not reach the confirmation');
  await step('flow-5-received', 'Request received');
  groups.push({ kicker: 'Website mockup · phone', title: 'Appointment request, step by step', note: 'Nothing is sent or stored in the prototype.', images: flow });
  console.log('  appointment flow ok');

  await board(out, 'mockups.html', { title: 'Sample Street Dental · website mockups', footer: FOOT, page: { w: 1500, h: 1900 }, groups });
  await pdf('/dental-practice/export/mockups.html', join(out, 'mockups.pdf'));
  await pdf('/dental-practice/wireframes.html', join(out, 'wireframes.pdf'));
}

/* ============================================================
   Sample Pharmacy app
   ============================================================ */
async function rxapp() {
  console.log("Sample Pharmacy");
  const out = join(ROOT, 'pharmacy-app', 'export');
  const app = '/pharmacy-app/app/?capture=1';
  /* wide enough for the desktop layout, so the phone is captured in its frame */
  const view = { width: 900, height: 960, dsf: 2 };
  let n = 0;
  const snap = async (name) => { await sleep(200); await shot(join(out, 'mockups', `${name}.png`), { selector: '#phone' }); return `mockups/${name}.png`; };
  const act = (sel) => tap(`document.querySelector(${JSON.stringify(sel)})`);
  const g = { adherence: [], refills: [], barriers: [], more: [] };

  await open(`${app}&n=${++n}`, view);
  g.adherence.push({ src: await snap('01-today'), caption: 'Today' });
  await act('[data-act="miss"][data-id="d3"]');
  await act('[data-act="reason"][data-v="form"]');
  g.adherence.push({ src: await snap('02-missed-dose'), caption: 'Report a missed dose' });
  await act('[data-act="save-miss"]');
  if ((await js(`document.querySelector('#sheetTitle').textContent`)) !== 'Missed dose recorded') throw new Error('rxapp: missed dose was not recorded');
  g.adherence.push({ src: await snap('03-missed-next-step'), caption: 'Next step by reason' });
  await act('[data-act="close-sheet"]');
  await act('[data-tab="insights"]');
  g.adherence.push({ src: await snap('04-insights'), caption: 'Insights' });

  await open(`${app}&n=${++n}`, view);
  await act('[data-tab="meds"]');
  g.refills.push({ src: await snap('05-medications'), caption: 'Medications' });
  await act('[data-act="med"][data-id="prog"]');
  g.refills.push({ src: await snap('06-refill-information'), caption: 'Refill information' });
  await act('.screen [data-act="refill-open"]');
  g.refills.push({ src: await snap('07-request-refill'), caption: 'Request a refill' });
  await act('[data-act="refill-send"]');
  if ((await js(`document.querySelectorAll('.track').length`)) < 2) throw new Error('rxapp: refill request did not create an order');
  await sleep(3400);
  g.refills.push({ src: await snap('08-refills-and-orders'), caption: 'Refills and orders' });

  await open(`${app}&n=${++n}`, view);
  await act('[data-act="nav"][data-to="checkin"]');
  for (const id of ['form', 'cost', 'access']) await act(`[data-act="ck-toggle"][data-id="${id}"]`);
  g.barriers.push({ src: await snap('09-check-in-barriers'), caption: 'Check-in · barriers' });
  await act('[data-act="ck-next"]');
  g.barriers.push({ src: await snap('10-check-in-steps'), caption: 'Check-in · next steps' });
  await act('[data-act="ck-send"]');
  if (!/Shared with your pharmacy/.test(await js(`document.querySelector('.hd h2').textContent`))) throw new Error('rxapp: check-in was not sent');
  g.barriers.push({ src: await snap('11-check-in-shared'), caption: 'Check-in · shared' });
  await act('[data-tab="messages"]');
  g.barriers.push({ src: await snap('12-messages'), caption: 'Messages' });

  /* pharmacy view, after a missed dose and a check-in so the live rows show */
  await open(`${app}&n=${++n}`, { width: 900, height: 1000, dsf: 2 });
  await act('[data-act="miss"][data-id="d3"]'); await act('[data-act="reason"][data-v="ranout"]'); await act('[data-act="save-miss"]'); await act('[data-act="close-sheet"]');
  await act('[data-act="nav"][data-to="checkin"]'); await act('[data-act="ck-toggle"][data-id="cost"]'); await act('[data-act="ck-next"]'); await act('[data-act="ck-send"]');
  await js(`document.querySelector('.side [data-view-btn="staff"]').click()`);
  await sleep(250);
  if ((await js(`document.querySelectorAll('#staff tr.live').length`)) < 2) throw new Error('rxapp: pharmacy view shows no live rows');
  await shot(join(out, 'mockups', '13-pharmacy-view.png'), { selector: '#staff' });
  console.log('  flows ok');

  await board(out, 'mockups.html', { title: "Sample Compounding Pharmacy · app mockups", footer: FOOT, page: { w: 1800, h: 1160 }, groups: [
    { kicker: 'Requirement 1', title: 'Missed-dose reporting', note: 'Mark a dose missed, say why, choose whether to share it.', images: g.adherence },
    { kicker: 'Requirement 2', title: 'Refill reminders and refill information', note: 'Supply, refills left, expiry and beyond-use dates, then the request.', images: g.refills },
    { kicker: 'Requirement 3', title: 'Patient-reported barriers', note: 'A short check-in that turns each barrier into a next step.', images: g.barriers },
    { kicker: 'Pharmacy view', title: 'What the team sees', note: 'Highlighted rows come from the patient actions above.', images: [{ src: 'mockups/13-pharmacy-view.png', caption: 'Outreach list and refill activity' }] },
  ] });
  await pdf('/pharmacy-app/export/mockups.html', join(out, 'mockups.pdf'));
  await pdf('/pharmacy-app/wireframes.html', join(out, 'wireframes.pdf'));
}

/* ============================================================
   Meridian web preview (the Expo web export, copied to ./meridian)
   ============================================================ */
async function meridian() {
  console.log('Meridian');
  if (!(await isFile(join(ROOT, 'meridian', 'index.html')))) { console.log('  skipped: ./meridian is missing. Run build.ps1 to copy the web export.'); return; }
  const out = join(ROOT, 'meridian-export');
  const view = { width: 390, height: 844, dsf: 2, mobile: true };
  const base = '/prototypes/meridian/';
  const snap = async (name) => { await sleep(350); await shot(join(out, 'screens', `${name}.png`)); return `screens/${name}.png`; };
  const text = () => js('document.body.innerText');
  const groups = [];
  let n = 0;

  const fresh = async () => { await open(`${base}?n=${++n}`, view); await js('localStorage.clear()'); await open(`${base}?n=${++n}`, view); await sleep(500); };
  const choose = async (name) => { await tap(`[...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label').startsWith(${JSON.stringify(name)}))`, 900); };
  const tab = async (label) => { await tap(`$text(${JSON.stringify(label)})`, 700); };

  await fresh();
  if (!/Choose your provider/.test(await text())) throw new Error('meridian: provider picker did not render');
  const picker = await snap('00-choose-provider');

  /* pharmacy */
  await choose('Demo Pharmacy');
  let t = await text();
  for (const want of ['Demo Pharmacy', 'doses taken today', 'Refill reminder', 'Delivery']) if (!t.includes(want)) throw new Error(`meridian pharmacy home: missing "${want}"`);
  const ph = [{ src: picker, caption: 'Choose your provider' }, { src: await snap('10-pharmacy-home'), caption: 'Pharmacy · Home' }];
  await tab('Medications');
  await tap(`$label('Mark Omeprazole 20 mg at 7:30 AM as taken')`);
  if (!/3 of 6 doses taken today/.test(await text())) throw new Error('meridian: taking a dose did not update adherence');
  await tap(`$label('Report Metformin 500 mg at 8:00 AM as missed')`, 700);
  await tap(`$text('I ran out')`);
  ph.push({ src: await snap('11-pharmacy-missed-dose'), caption: 'Report a missed dose' });
  await tap(`$text('Save report')`, 700);
  if (!/Missed · I ran out/.test(await text())) throw new Error('meridian: missed dose was not saved');
  ph.push({ src: await snap('12-pharmacy-medications'), caption: 'Medications' });
  groups.push({ kicker: 'Facility type: pharmacy', title: 'Doses, missed-dose reports', images: ph });

  const ph2 = [];
  await tap(`$text('Cost is a problem')`); await tap(`$text('Hard to take')`);
  await js('window.scrollTo(0, document.body.scrollHeight)');
  ph2.push({ src: await snap('13-pharmacy-check-in'), caption: 'Barriers check-in' });
  await tap(`$text('Send to my care team')`, 600);
  if (!/Shared with your care team/.test(await text())) throw new Error('meridian: check-in was not sent');
  await tab('Refills');
  ph2.push({ src: await snap('14-pharmacy-refills'), caption: 'Refills' });
  await tap(`$label('Ask for a renewal of Atorvastatin 20 mg')`, 600);
  if (!/Requests/i.test(await text())) throw new Error('meridian: refill request did not appear');
  ph2.push({ src: await snap('15-pharmacy-refill-requested'), caption: 'Refill requested' });
  await tab('Delivery');
  ph2.push({ src: await snap('16-pharmacy-delivery'), caption: 'Delivery' });
  groups.push({ kicker: 'Facility type: pharmacy', title: 'Barriers, refills, delivery', images: ph2 });

  /* a page reload on an inner route must work on plain static hosting (the folder copies build.ps1 makes) */
  if (await isFile(join(ROOT, 'meridian', 'refills', 'index.html'))) {
    await open(`${base}refills/?n=${++n}`, view);
    await sleep(600);
    if (!/Your prescriptions/i.test(await text())) throw new Error('meridian: reloading /refills/ did not render the Refills screen');
    console.log('  reload on /refills/ ok');
  }

  /* the other three facility types */
  const others = [];
  for (const [name, key, tabLabel, wants] of [
    ['Demo Dental', 'dental', 'Appointments', ['Next appointment', 'Check-up and cleaning']],
    ['Demo Family Clinic', 'clinic', 'Appointments', ['Next appointment', 'doses taken today']],
    ['Demo Urgent Care', 'urgent', 'Visits', ['Need to be seen today', 'Save my spot']],
  ]) {
    await tab('Account');
    await tap(`$text('Switch provider')`, 900);
    await choose(name);
    t = await text();
    for (const want of wants) if (!t.includes(want)) throw new Error(`meridian ${key} home: missing "${want}"`);
    if (t.includes('Delivery')) throw new Error(`meridian ${key}: delivery module should be hidden`);
    others.push({ src: await snap(`20-${key}-home`), caption: `${name.replace('Demo ', '')} · Home` });
    if (key === 'urgent') {
      await tab(tabLabel);
      await tap(`$text('Cough, cold or flu')`); await tap(`$text('In 1 hour')`);
      await tap(`[...document.querySelectorAll('[role="button"]')].filter((e) => e.textContent.trim() === 'Save my spot').pop()`, 600);
      if (!/Spot saved/.test(await text())) throw new Error('meridian: urgent care spot was not saved');
      others.push({ src: await snap('21-urgent-visit-saved'), caption: 'Urgent care · Spot saved' });
    }
    if (key === 'dental') {
      await tab(tabLabel);
      others.push({ src: await snap('21-dental-appointments'), caption: 'Dental · Appointments' });
    }
    console.log('  facility', key, 'ok');
  }
  groups.push({ kicker: 'Other facility types', title: 'Dental, clinic, urgent care', note: 'Same app. The facility type decides the tabs, labels and colour.', images: others });

  /* the fields added for all of healthcare: results, care plans and forms */
  const more = [];
  const switchTo = async (name) => { await tab('Account'); await tap(`$text('Switch provider')`, 900); await choose(name); };
  const expect = async (key, wants) => {
    const now = await text();
    /* section labels are upper-cased by CSS, and innerText follows that */
    for (const want of wants) if (!now.toLowerCase().includes(want.toLowerCase())) throw new Error(`meridian ${key}: missing "${want}"`);
    if (now.includes('Delivery')) throw new Error(`meridian ${key}: delivery module should be hidden`);
  };
  for (const [name, key, tabLabel, wants, act] of [
    ['Demo General Hospital', 'hospital', 'Results', ['Next follow-up', '2 new results', 'Discharge plan: 2 of 4 done today'], async () => {
      await tap(`$label('View Basic metabolic panel')`, 500);
      await expect('hospital results', ['Your care team will follow up', 'Potassium is slightly low']);
    }],
    ['Demo Heart & Vascular', 'specialist', 'Forms', ['Next appointment', '1 new result', '2 forms before your visit'], async () => {
      await tap(`$label('Fill in Health history')`, 500);
      await expect('specialist forms', ['Forms · 1 to do']);
    }],
    ['Demo Behavioral Health', 'behavioral', 'Between sessions', ['Next session', 'Between sessions: 1 of 3 done today', '1 form before your visit'], async () => {
      await tap(`$label('Sleep log')`, 400);
      await expect('behavioral plan', ['2 of 3 done today']);
      await tap(`$text('Good')`, 400);
      await expect('behavioral check-in', ['Shared with your care team']);
    }],
    ['Demo Physical Therapy', 'pt', 'Exercises', ['Next session', 'Exercises: 2 of 4 done today'], async () => {
      await tap(`$label('Straight-leg raises')`, 400);
      await expect('pt exercises', ['3 of 4 done today']);
    }],
    ['Demo Eye Care', 'vision', 'Exam results', ['Next appointment', '1 new result', '1 form before your visit'], null],
    ['Demo Lab & Imaging', 'lab', 'Prep & forms', ['Prep: fast for 8 hours', '3 new results', '1 form before your visit'], async () => {
      await tap(`$label('Got it: Fast for 8 hours')`, 400);
      if (await js("!!$label('Got it: Fast for 8 hours')")) throw new Error('meridian lab: prep was not acknowledged');
    }],
    ['Demo Home Health', 'home', 'Care plan', ['Next visit', '3 of 5 doses taken today', 'Care plan: 1 of 3 done today'], null],
  ]) {
    await switchTo(name);
    await expect(`${key} home`, wants);
    more.push({ src: await snap(`30-${key}-home`), caption: `${name.replace('Demo ', '')} · Home` });
    await tab(tabLabel);
    if (act) await act();
    more.push({ src: await snap(`31-${key}-module`), caption: `${name.replace('Demo ', '')} · ${tabLabel}` });
    console.log('  facility', key, 'ok');
  }
  const note = 'Results, care plans and forms: each field turns on the modules its patients need.';
  groups.push({ kicker: 'All of healthcare · medical care', title: 'Hospital and specialty clinic', note, images: more.slice(0, 4) });
  groups.push({ kicker: 'All of healthcare · therapy and wellbeing', title: 'Behavioral health and physical therapy', note, images: more.slice(4, 8) });
  groups.push({ kicker: 'All of healthcare · eye care, labs, home health', title: 'Eye care, lab & imaging, home health', note, images: [more[8], more[10], more[11], more[12]] });

  await board(out, 'screens.html', { title: 'Meridian · app screens (web preview of the iOS and Android app)', footer: FOOT, page: { w: 1900, h: 1160 }, groups });
  await pdf('/meridian-export/screens.html', join(out, 'screens.pdf'));
}

/* ---------- run ---------- */
let failed = false;
try {
  if (ONLY === 'pdf') {
    await pdf('/dental-practice/export/mockups.html', join(ROOT, 'dental-practice', 'export', 'mockups.pdf'));
    await pdf('/dental-practice/wireframes.html', join(ROOT, 'dental-practice', 'export', 'wireframes.pdf'));
  }
  if (ONLY === 'all' || ONLY === 'dental') await dental();
  if (ONLY === 'all' || ONLY === 'rxapp') await rxapp();
  if (ONLY === 'all' || ONLY === 'meridian') await meridian();
} catch (e) {
  failed = true;
  console.error('\nFAILED:', e.message);
} finally {
  ws.close(); chrome.kill(); server.close();
  await sleep(600);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
if (problems.length) { failed = true; console.error('\nPage errors:\n  ' + [...new Set(problems)].join('\n  ')); }
console.log(failed ? '\nCapture finished with problems.' : '\nCapture finished. No page errors.');
process.exit(failed ? 1 : 0);
