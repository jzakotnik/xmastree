'use strict';
const express = require('express');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // hinter nginx: 127.0.0.1
const IMAGE_DIR = path.join(__dirname, 'images');
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|svg|avif)$/i;
const TTL_MS = (Number(process.env.TREE_TTL_HOURS) || 168) * 3600 * 1000; // Standard: 7 Tage
const MAX_TREES = 500;
const MAX_SLOTS = 30;
const MIN_SLOTS = 4;
const MIN_POOL = 20;
const MAX_POOL = 30;
// ohne 0/O/1/I/L, damit Codes gut vorlesbar sind
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** @type {Map<string, any>} */
const trees = new Map();

// ---------- Logging ----------
// Eine Zeile pro Ereignis:  2026-12-08T10:15:00.000Z  slot_placed  code=ABC234 slot=3 ...
// LOG_FORMAT=json für JSON-Zeilen. Es werden KEINE IP-Adressen, Namen oder Kommentartexte geloggt;
// Personen erscheinen nur als kurzer Hash ihrer Browser-ID (u=ab12cd).
const LOG_JSON = process.env.LOG_FORMAT === 'json';
function log(event, fields = {}) {
  const ts = new Date().toISOString();
  if (LOG_JSON) return console.log(JSON.stringify({ ts, event, ...fields }));
  const kv = Object.entries(fields)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${/[\s"]/.test(String(v)) ? JSON.stringify(String(v)) : v}`)
    .join(' ');
  console.log(`${ts} ${event.padEnd(14)} ${kv}`.trimEnd());
}
const who = (cid) => (cid ? crypto.createHash('sha256').update(cid).digest('hex').slice(0, 6) : '-');
const BOT_RE = /bot|crawl|spider|preview|whatsapp|facebookexternalhit|facebot|slack|telegram|discord|linkedin|skype|teams|applebot|curl|wget|python|go-http|monitor|uptime/i;
function deviceOf(ua = '') {
  if (/iPad/i.test(ua)) return 'ipad';
  if (/iPhone|iPod/i.test(ua)) return 'iphone';
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'android-phone' : 'android-tablet';
  if (/Macintosh/i.test(ua)) return 'mac';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Linux|X11/i.test(ua)) return 'linux';
  return 'other';
}
const filledOf = (t) => t.slots.reduce((n, p) => n + (p ? 1 : 0), 0);
const stats = {
  startedAt: Date.now(), treesCreated: 0, treesExpired: 0, placed: 0, removed: 0,
  pageViews: 0, treeOpens: 0, linkPreviews: 0, treesMissing: 0, errors: 0,
};
const allVisitors = new Set(); // eindeutige Browser seit Serverstart
const missingSeen = new Map(); // Drosselung: unbekannte Codes nur 1x/Minute loggen

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '10kb' }));

// ---------- Helpers ----------
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const clampInt = (v, min, max, def) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += ALPHABET[crypto.randomInt(ALPHABET.length)];
    if (!trees.has(c)) return c;
  }
}

function listImages() {
  try {
    return fs.readdirSync(IMAGE_DIR).filter((f) => IMAGE_EXT.test(f)).sort();
  } catch {
    return [];
  }
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const baseUrl = (req) => (process.env.BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
const clientIdOf = (req) => str(req.get('x-client-id'), 64);
const hostTokenOf = (req) => str(req.get('x-host-token'), 64);

function getTree(req, res) {
  const t = trees.get(str(req.params.code, 10).toUpperCase());
  if (!t) {
    const code = str(req.params.code, 10).toUpperCase();
    if (Date.now() - (missingSeen.get(code) || 0) > 60000) {
      missingSeen.set(code, Date.now());
      stats.treesMissing++;
      log('tree_missing', { code, u: who(clientIdOf(req)) });
    }
    res.status(404).json({ error: 'Diesen Baum gibt es nicht (mehr). Bitte Code prüfen.' });
    return null;
  }
  t.lastActivity = Date.now();
  return t;
}

const isHost = (t, req) => {
  const h = hostTokenOf(req);
  return !!h && h.length === t.hostToken.length &&
    crypto.timingSafeEqual(Buffer.from(h), Buffer.from(t.hostToken));
};

function view(t, req) {
  const cid = clientIdOf(req);
  return {
    code: t.code,
    version: t.version,
    title: t.title,
    slotCount: t.slotCount,
    images: t.images,
    isHost: isHost(t, req),
    joinUrl: `${baseUrl(req)}/t/${t.code}`,
    placements: t.slots
      .map((p, i) => (p ? { slot: i, image: p.image, text: p.text, name: p.name, mine: !!cid && p.clientId === cid } : null))
      .filter(Boolean),
  };
}

function broadcast(t) {
  t.version++;
  for (const res of t.listeners) res.write('event: update\ndata: {}\n\n');
}

// ---------- API ----------
app.post('/api/trees', (req, res) => {
  if (trees.size >= MAX_TREES) return res.status(503).json({ error: 'Zu viele Bäume. Bitte später erneut versuchen.' });
  const all = listImages();
  const slotCount = clampInt(req.body.slots, MIN_SLOTS, MAX_SLOTS, 12);
  const poolSize = clampInt(req.body.imageCount, MIN_POOL, MAX_POOL, 24);
  if (all.length === 0) {
    return res.status(400).json({ error: 'Im Bilderordner liegen keine Bilder.' });
  }
  const t = {
    code: newCode(),
    title: str(req.body.title, 60) || 'Unser Weihnachtsbaum',
    slotCount,
    images: shuffle(all).slice(0, Math.min(poolSize, all.length)),
    slots: new Array(slotCount).fill(null),
    hostToken: crypto.randomBytes(16).toString('hex'),
    listeners: new Set(),
    lastActivity: Date.now(),
    createdAt: Date.now(),
    visitors: new Set(),
    placed: 0,
    version: 1,
  };
  trees.set(t.code, t);
  stats.treesCreated++;
  log('tree_created', { code: t.code, title: t.title, slots: slotCount, pool: t.images.length, device: deviceOf(req.get('user-agent')), active: trees.size });
  res.status(201).json({ code: t.code, hostToken: t.hostToken });
});

app.get('/api/trees/:code', (req, res) => {
  const t = getTree(req, res);
  if (!t) return;
  // Polling: Client schickt seine Version; unverändert -> winzige Antwort
  if (req.query.since !== undefined && Number(req.query.since) === t.version) {
    return res.json({ unchanged: true, version: t.version });
  }
  if (req.query.since === undefined) {
    const cid = clientIdOf(req);
    const isNew = !!cid && !t.visitors.has(cid);
    if (cid) { t.visitors.add(cid); allVisitors.add(cid); }
    stats.treeOpens++;
    log('tree_open', { code: t.code, u: who(cid), new: isNew ? 'yes' : 'no', visitors: t.visitors.size, filled: `${filledOf(t)}/${t.slotCount}`, device: deviceOf(req.get('user-agent')) });
  }
  res.set('Cache-Control', 'no-store');
  res.json(view(t, req));
});

app.put('/api/trees/:code/slots/:n', (req, res) => {
  const t = getTree(req, res);
  if (!t) return;
  const cid = clientIdOf(req);
  if (cid.length < 8) return res.status(400).json({ error: 'Ungültige Browser-ID.' });
  const n = parseInt(req.params.n, 10);
  if (!Number.isInteger(n) || n < 0 || n >= t.slotCount) return res.status(400).json({ error: 'Ungültiger Platz.' });

  const image = str(req.body.image, 200);
  const text = str(req.body.text, 280);
  const name = str(req.body.name, 30);
  if (!t.images.includes(image)) return res.status(400).json({ error: 'Dieses Bild steht an diesem Baum nicht zur Auswahl.' });
  if (!name) return res.status(400).json({ error: 'Bitte gib deinen Namen an.' });
  if (!text) return res.status(400).json({ error: 'Bitte schreibe ein paar Worte zum Bild.' });

  // Platz schon von jemand anderem belegt (z. B. gleichzeitig angeklickt)?
  // Dann automatisch der nächste freie Platz (egal welcher).
  let target = n;
  const existing = t.slots[n];
  if (existing && existing.clientId !== cid) {
    target = -1;
    for (let i = 1; i < t.slotCount; i++) {
      const k = (n + i) % t.slotCount;
      if (!t.slots[k]) { target = k; break; }
    }
    if (target < 0) {
      log('tree_full', { code: t.code, u: who(cid), slot: n });
      return res.status(409).json({ error: 'Der Baum ist leider voll – alle Plätze sind vergeben.' });
    }
  }
  const mode = target !== n ? 'redirected' : (existing ? 'edit' : 'new');
  t.slots[target] = { image, text, name, clientId: cid, at: Date.now() };
  if (mode !== 'edit') { t.placed++; stats.placed++; }
  t.visitors.add(cid); allVisitors.add(cid);
  broadcast(t);
  const filled = filledOf(t);
  log('slot_placed', { code: t.code, slot: target, wanted: mode === 'redirected' ? n : undefined, mode, u: who(cid), image, text_len: text.length, filled: `${filled}/${t.slotCount}` });
  if (filled === t.slotCount && mode !== 'edit') log('tree_complete', { code: t.code, visitors: t.visitors.size, age_min: Math.round((Date.now() - t.createdAt) / 60000) });
  res.json({ ...view(t, req), assignedSlot: target, requestedSlot: n });
});

app.delete('/api/trees/:code/slots/:n', (req, res) => {
  const t = getTree(req, res);
  if (!t) return;
  const n = parseInt(req.params.n, 10);
  const p = t.slots[n];
  if (!p) return res.status(404).json({ error: 'Platz ist leer.' });
  if (p.clientId !== clientIdOf(req) && !isHost(t, req)) return res.status(403).json({ error: 'Das darfst du nicht entfernen.' });
  t.slots[n] = null;
  stats.removed++;
  broadcast(t);
  log('slot_removed', { code: t.code, slot: n, by: p.clientId === clientIdOf(req) ? 'owner' : 'host', filled: `${filledOf(t)}/${t.slotCount}` });
  res.json(view(t, req));
});

app.get('/api/trees/:code/events', (req, res) => {
  const t = getTree(req, res);
  if (!t) return;
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\nevent: hello\ndata: {}\n\n');
  t.listeners.add(res);
  log('sse_open', { code: t.code, listeners: t.listeners.size, device: deviceOf(req.get('user-agent')) });
  // benannte Pings: der Client erkennt daran, ob der Stream wirklich durchkommt
  const ping = setInterval(() => res.write('event: ping\ndata: {}\n\n'), 15000);
  req.on('close', () => { clearInterval(ping); t.listeners.delete(res); log('sse_close', { code: t.code, listeners: t.listeners.size }); });
});

app.get('/api/trees/:code/qr.svg', async (req, res) => {
  const t = getTree(req, res);
  if (!t) return;
  const svg = await QRCode.toString(`${baseUrl(req)}/t/${t.code}`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.type('image/svg+xml').send(svg);
});

// ---------- Seiten & statische Dateien ----------
// HTML-Seiten mit absoluten URLs für Link-Vorschau (og:image muss absolut sein)
const PAGES = {};
for (const f of ['index.html', 'tree.html']) PAGES[f] = fs.readFileSync(path.join(__dirname, 'public', f), 'utf8');
const esc = (x) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function sendPage(name, req, res) {
  const ua = req.get('user-agent') || '';
  const page = name === 'index.html' ? 'home' : 'tree';
  const code = page === 'tree' ? str(req.params.code, 10).toUpperCase() : undefined;
  if (BOT_RE.test(ua)) { stats.linkPreviews++; log('link_preview', { page, code, ua: ua.slice(0, 60) }); }
  else { stats.pageViews++; log('page_view', { page, code, device: deviceOf(ua), ref: (req.get('referer') || '').replace(/^https?:\/\//, '').split('/')[0] || undefined }); }
  const url = baseUrl(req) + req.originalUrl.split('?')[0]; // ohne ?host=… (Host-Token!)
  if (page === 'tree') res.set('X-Robots-Tag', 'noindex, nofollow, noarchive'); // Bäume sind privat
  res.type('html').send(PAGES[name].replaceAll('{{BASE}}', esc(baseUrl(req))).replaceAll('{{URL}}', esc(url)));
}
app.get(['/', '/index.html'], (req, res) => sendPage('index.html', req, res));
app.get('/t/:code', (req, res) => sendPage('tree.html', req, res));

// SEO: robots.txt und Sitemap (mit der richtigen öffentlichen Adresse)
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(['User-agent: *', 'Allow: /', 'Disallow: /api/', '', `Sitemap: ${baseUrl(req)}/sitemap.xml`, ''].join('\n'));
});
app.get('/sitemap.xml', (req, res) => {
  const lastmod = fs.statSync(path.join(__dirname, 'public', 'index.html')).mtime.toISOString().slice(0, 10);
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${esc(baseUrl(req))}/</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`);
});

app.use('/images', express.static(IMAGE_DIR, { maxAge: '1h' }));
app.use(express.static(path.join(__dirname, 'public')));

// Aufräumen: Bäume ohne Aktivität werden entfernt
setInterval(() => {
  const now = Date.now();
  for (const [code, t] of trees) {
    if (now - t.lastActivity > TTL_MS && t.listeners.size === 0) {
      trees.delete(code);
      stats.treesExpired++;
      log('tree_expired', { code, age_h: Math.round((now - t.createdAt) / 3600000), visitors: t.visitors.size, placed: t.placed });
    }
  }
}, 3600 * 1000).unref();

// Admin-Statistik (nur wenn STATS_TOKEN gesetzt ist):  curl -H "X-Stats-Token: …" https://…/api/stats
function summary() {
  let sse = 0;
  for (const t of trees.values()) sse += t.listeners.size;
  return {
    up_h: +((Date.now() - stats.startedAt) / 3600000).toFixed(2),
    trees_active: trees.size, trees_created: stats.treesCreated, trees_expired: stats.treesExpired,
    visitors: allVisitors.size, placed: stats.placed, removed: stats.removed,
    page_views: stats.pageViews, tree_opens: stats.treeOpens, link_previews: stats.linkPreviews,
    codes_not_found: stats.treesMissing, errors: stats.errors, sse_now: sse,
  };
}
const adminOk = (req) => {
  const tok = process.env.STATS_TOKEN || '';
  const got = str(req.get('x-stats-token'), 200);
  return !!tok && got.length === tok.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(tok));
};

// Export aller aktuellen Bäume inkl. Namen und Kommentare (nur mit STATS_TOKEN, sonst 404).
//   JSON:  curl -H "X-Stats-Token: …" https://…/api/export -o export.json
//   CSV:   curl -H "X-Stats-Token: …" "https://…/api/export?format=csv" -o export.csv
//   Einzelner Baum: …/api/export?code=ABC234
// Enthält bewusst KEINE Host-Tokens und keine Browser-IDs.
app.get('/api/export', (req, res) => {
  if (!adminOk(req)) return res.status(404).end();
  const only = str(req.query.code, 10).toUpperCase();
  const list = [...trees.values()].filter((t) => !only || t.code === only);
  const iso = (ms) => new Date(ms).toISOString();
  const rows = list.map((t) => ({
    code: t.code, title: t.title, slots: t.slotCount, filled: filledOf(t), visitors: t.visitors.size,
    created: iso(t.createdAt), last_activity: iso(t.lastActivity),
    image_pool: t.images,
    placements: t.slots.map((p, i) => (p ? { slot: i + 1, image: p.image, name: p.name, comment: p.text, at: p.at ? iso(p.at) : null } : null)).filter(Boolean),
  }));
  const day = new Date().toISOString().slice(0, 10);
  log('export', { trees: rows.length, format: req.query.format === 'csv' ? 'csv' : 'json', only: only || undefined });
  if (req.query.format === 'csv') {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`; // Semikolon-getrennt, für deutsches Excel
    const lines = [['Baum', 'Titel', 'Platz', 'Bild', 'Name', 'Kommentar', 'Zeitpunkt'].map(q).join(';')];
    for (const r of rows) for (const p of r.placements) lines.push([r.code, r.title, p.slot, p.image, p.name, p.comment, p.at].map(q).join(';'));
    res.set('Content-Disposition', `attachment; filename="weihnachtsbaum-export-${day}.csv"`);
    return res.type('text/csv; charset=utf-8').send('\ufeff' + lines.join('\r\n') + '\r\n');
  }
  res.set('Content-Disposition', `attachment; filename="weihnachtsbaum-export-${day}.json"`);
  res.json({ exported_at: new Date().toISOString(), count: rows.length, trees: rows });
});

app.get('/api/stats', (req, res) => {
  if (!adminOk(req)) return res.status(404).end();
  res.json({
    ...summary(),
    trees: [...trees.values()].map((t) => ({
      code: t.code, title: t.title, slots: t.slotCount, filled: filledOf(t), visitors: t.visitors.size, placed: t.placed,
      sse: t.listeners.size, created: new Date(t.createdAt).toISOString(), last_activity: new Date(t.lastActivity).toISOString(),
    })),
  });
});

// Fehler nicht verschlucken
app.use((err, req, res, _next) => {
  stats.errors++;
  log('error', { path: req.path, msg: err.message });
  res.status(err.status || 500).json({ error: 'Interner Fehler.' });
});
process.on('uncaughtException', (e) => { stats.errors++; log('uncaught', { msg: e.stack || e.message }); });
process.on('unhandledRejection', (e) => { stats.errors++; log('unhandled', { msg: (e && e.stack) || String(e) }); });

// Regelmäßige Zusammenfassung ins Log (Standard: stündlich)
const STATS_MIN = Number(process.env.STATS_INTERVAL_MIN) || 60;
setInterval(() => log('stats', summary()), STATS_MIN * 60 * 1000).unref();

const server = app.listen(PORT, HOST, () => {
  log('server_start', { url: `http://${HOST}:${PORT}`, images: listImages().length, ttl_h: TTL_MS / 3600000, base_url: process.env.BASE_URL || '(auto)', stats_endpoint: process.env.STATS_TOKEN ? 'on' : 'off' });
});
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    log('server_stop', { signal: sig, ...summary() });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  });
}
