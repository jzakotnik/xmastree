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
    version: 1,
  };
  trees.set(t.code, t);
  res.status(201).json({ code: t.code, hostToken: t.hostToken });
});

app.get('/api/trees/:code', (req, res) => {
  const t = getTree(req, res);
  if (!t) return;
  // Polling: Client schickt seine Version; unverändert -> winzige Antwort
  if (req.query.since !== undefined && Number(req.query.since) === t.version) {
    return res.json({ unchanged: true, version: t.version });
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
    if (target < 0) return res.status(409).json({ error: 'Der Baum ist leider voll – alle Plätze sind vergeben.' });
  }
  t.slots[target] = { image, text, name, clientId: cid };
  broadcast(t);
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
  broadcast(t);
  res.json(view(t, req));
});

app.get('/api/trees/:code/events', (req, res) => {
  const t = getTree(req, res);
  if (!t) return;
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\nevent: hello\ndata: {}\n\n');
  t.listeners.add(res);
  // benannte Pings: der Client erkennt daran, ob der Stream wirklich durchkommt
  const ping = setInterval(() => res.write('event: ping\ndata: {}\n\n'), 15000);
  req.on('close', () => { clearInterval(ping); t.listeners.delete(res); });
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
  const url = baseUrl(req) + req.originalUrl.split('?')[0]; // ohne ?host=… (Host-Token!)
  res.type('html').send(PAGES[name].replaceAll('{{BASE}}', esc(baseUrl(req))).replaceAll('{{URL}}', esc(url)));
}
app.get(['/', '/index.html'], (req, res) => sendPage('index.html', req, res));
app.get('/t/:code', (req, res) => sendPage('tree.html', req, res));

app.use('/images', express.static(IMAGE_DIR, { maxAge: '1h' }));
app.use(express.static(path.join(__dirname, 'public')));

// Aufräumen: Bäume ohne Aktivität werden entfernt
setInterval(() => {
  const now = Date.now();
  for (const [code, t] of trees) {
    if (now - t.lastActivity > TTL_MS && t.listeners.size === 0) trees.delete(code);
  }
}, 3600 * 1000).unref();

app.listen(PORT, HOST, () => {
  console.log(`Weihnachtsbaum läuft auf http://${HOST}:${PORT}  (${listImages().length} Bilder in ${IMAGE_DIR})`);
});
