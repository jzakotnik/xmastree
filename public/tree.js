const $ = (id) => document.getElementById(id);
const code = location.pathname.split('/').pop().toUpperCase();

// Browser-ID (anonym) – damit man den eigenen Schmuck wieder ändern kann
let clientId = localStorage.getItem('xmas-client-id');
if (!clientId) {
  clientId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '');
  localStorage.setItem('xmas-client-id', clientId);
}
// Host-Link: /t/CODE?host=TOKEN übernimmt die Host-Rechte auf einem anderen Gerät
const params = new URLSearchParams(location.search);
if (params.get('host')) {
  localStorage.setItem('xmas-host-' + code, params.get('host'));
}
const justCreated = params.get('neu') === '1';
if (params.has('host') || params.has('neu')) history.replaceState(null, '', '/t/' + code);
const hostToken = () => localStorage.getItem('xmas-host-' + code) || '';

let data = null;

async function api(method, url, body) {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId, 'X-Host-Token': hostToken() },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Etwas ist schiefgelaufen.');
  return d;
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids) e.append(k);
  return e;
}

function toast(msg) {
  const t = el('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 4500);
}

// ---------- Layout ----------
function rowCounts(n) {
  const R = Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2);
  const T = (R * (R + 1)) / 2;
  const c = [], rem = [];
  let sum = 0;
  for (let i = 1; i <= R; i++) {
    const x = (n * i) / T;
    c.push(Math.floor(x));
    sum += Math.floor(x);
    rem.push([x - Math.floor(x), i - 1]);
  }
  rem.sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < n - sum; k++) c[rem[k][1]]++;
  return c.filter((x) => x > 0);
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SPARK = 'M0,-1 L.22,-.22 L1,0 L.22,.22 L0,1 L-.22,.22 L-1,0 L-.22,-.22Z';
const LIGHTS = ['#ff4d4d', '#ffd84d', '#4dc3ff', '#ff7ad9', '#fff6d6', '#7dff9a'];

function renderTree() {
  const box = $('tree');
  box.replaceChildren();
  const W = $('treeBox').clientWidth;
  const rnd = mulberry32([...code].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) + data.slotCount);
  const counts = rowCounts(data.slotCount);
  const m = Math.max(...counts);

  // Geometrie in Abhängigkeit vom Kugel-Durchmesser s (alles ist ein Vielfaches von s)
  const layout = (s) => {
    const g = Math.round(s * 0.14);
    const rowH = s * 1.2;
    const rows = counts.map((c, i) => ({ c, y: i * rowH + s / 2, hw: (c * (s + g)) / 2 + s * 0.3 }));
    const first = rows[0], last = rows[rows.length - 1];
    let a = rows.length > 1 ? (last.hw - first.hw) / (last.y - first.y) : 0.6;
    a = Math.max(a, 0.35);
    const apex0 = Math.min(...rows.map((r) => r.y - r.hw / a));
    const offset = s * 1.5 - apex0;
    rows.forEach((r) => (r.y += offset));
    const apexY = apex0 + offset;
    const bottomY = last.y + s * 0.95;
    const trunkH = s * 0.8;
    const groundY = bottomY + trunkH;
    return { s, g, rows, a, apexY, bottomY, trunkH, groundY, H: Math.round(groundY + s * 0.5) };
  };

  // Größe: durch Breite UND verfügbare Höhe begrenzt, damit man nicht scrollen muss
  let s = Math.min(96, Math.floor(W / (1.14 * m + 1.9)));
  const top = $('treeBox').getBoundingClientRect().top + window.scrollY;
  const avail = Math.max(240, window.innerHeight - top - 22);
  let L = layout(s);
  if (L.H > avail) { s = Math.max(14, Math.floor((s * avail) / L.H)); L = layout(s); }
  const { g, rows, a, apexY, bottomY, trunkH, groundY, H } = L;
  const starR = s * 0.6;
  const cx = W / 2;
  const half = (y) => a * (y - apexY);
  box.style.height = H + 'px';

  const f = (n) => n.toFixed(1);
  let defs = `
    <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3da45d"/><stop offset=".55" stop-color="#1b6b37"/><stop offset="1" stop-color="#072f17"/></linearGradient>
    <linearGradient id="tl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff7c2" stop-opacity=".28"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>
    <linearGradient id="tr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4e342e"/><stop offset=".5" stop-color="#8d6e63"/><stop offset="1" stop-color="#3e2723"/></linearGradient>
    <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd54f"/><stop offset="1" stop-color="#e09b00"/></linearGradient>
    <radialGradient id="gl"><stop offset="0" stop-color="#fff3a8" stop-opacity=".95"/><stop offset=".35" stop-color="#ffc83d" stop-opacity=".45"/><stop offset="1" stop-color="#ffb300" stop-opacity="0"/></radialGradient>
    <radialGradient id="gd"><stop offset="0" stop-color="#e8f3ff" stop-opacity=".95"/><stop offset="1" stop-color="#9fc4e8" stop-opacity="0"/></radialGradient>
    <radialGradient id="sh"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`;
  LIGHTS.forEach((c, i) => { defs += `<radialGradient id="lg${i}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset=".4" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`; });

  let body = '';
  // Boden + Schatten + Stamm
  body += `<ellipse cx="${cx}" cy="${f(groundY)}" rx="${f(W * 0.49)}" ry="${f(s * 0.42)}" fill="url(#gd)"/>`;
  body += `<ellipse cx="${cx}" cy="${f(bottomY)}" rx="${f(half(bottomY) + s * 0.3)}" ry="${f(s * 0.4)}" fill="url(#sh)"/>`;
  body += `<rect x="${f(cx - s * 0.3)}" y="${f(bottomY - s * 0.3)}" width="${f(s * 0.6)}" height="${f(trunkH + s * 0.3)}" fill="url(#tr)" rx="3"/>`;

  // Etagen (unterste zuerst)
  const tiers = [];
  for (let k = rows.length - 1; k >= 0; k--) {
    const yb = rows[k].y + s * 0.72;
    const hb = half(yb) + s * 0.3;
    const pts = [];
    const n = Math.max(6, Math.round((yb - apexY) / (s * 0.3)));
    for (let i = 0; i <= n; i++) {            // linke Kante, zackig
      const t = i / n, sp = (i % 2 ? s * (0.1 + rnd() * 0.16) : 0);
      pts.push([cx - hb * t - sp, apexY + (yb - apexY) * t + sp * 0.5]);
    }
    const nb = Math.max(8, Math.round((2 * hb) / (s * 0.24)));
    for (let i = 1; i < nb; i++) {            // Unterkante: Bogen mit Zacken
      const u = i / nb;
      pts.push([cx - hb + 2 * hb * u, yb + s * 0.22 * Math.sin(Math.PI * u) + (i % 2 ? s * (0.06 + rnd() * 0.14) : -s * 0.04)]);
    }
    for (let i = n; i >= 0; i--) {            // rechte Kante
      const t = i / n, sp = (i % 2 ? s * (0.1 + rnd() * 0.16) : 0);
      pts.push([cx + hb * t + sp, apexY + (yb - apexY) * t + sp * 0.5]);
    }
    const P = pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ');
    body += `<polygon points="${P}" fill="url(#tg)" stroke="#0b3d1e" stroke-width="2" stroke-linejoin="round"/>`;
    body += `<polygon points="${P}" fill="url(#tl)"/>`;

    // Nadeln im unteren Band der Etage
    const bandH = Math.min(yb - apexY, s * 1.9);
    const area = (hb * 1.4) * bandH;
    const cnt = Math.min(1100, Math.round(area / (s * s * 0.012)));
    const d = ['', '', '', ''];
    for (let i = 0; i < cnt; i++) {
      const y = yb - bandH + rnd() * (bandH + s * 0.15);
      const mx = half(y) + s * 0.2;
      const x = cx + (rnd() * 2 - 1) * mx;
      const dir = x < cx ? -1 : 1;
      const len = s * (0.14 + rnd() * 0.2);
      const x2 = x + dir * len * 0.55, y2 = y + len * 0.8;
      const shade = Math.min(3, Math.floor(rnd() * rnd() * 4.4) + (y > yb - bandH * 0.35 ? 0 : 1));
      d[Math.min(3, shade)] += `M${f(x)} ${f(y)}L${f(x2)} ${f(y2)}`;
    }
    const sw = Math.max(1.1, s * 0.035).toFixed(2);
    ['#06311a', '#0f5a2c', '#2f9a52', '#9be39a'].forEach((c, i) => {
      body += `<path d="${d[i]}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" fill="none" opacity="${i === 3 ? 0.7 : 0.9}"/>`;
    });
    tiers.push({ k, yb, hb });
  }

  // Lametta + Lichterketten
  let glitter = '', lights = '', sparks = '';
  rows.forEach((r, k) => {
    const y0 = r.y + s * 0.6;
    const hw = half(y0) - s * 0.05;
    const xl = cx - hw, xr = cx + hw, sag = s * (0.3 + rnd() * 0.15);
    const q = `M${f(xl)} ${f(y0)}Q${f(cx)} ${f(y0 + 2 * sag)} ${f(xr)} ${f(y0)}`;
    const gold = k % 2 === 0;
    glitter += `<path d="${q}" stroke="${gold ? '#ffcf4a' : '#e8eef5'}" stroke-opacity=".28" stroke-width="${f(s * 0.22)}" fill="none" stroke-linecap="round"/>`;
    glitter += `<path d="${q}" stroke="${gold ? '#f5b82e' : '#cfd8e3'}" stroke-width="${f(s * 0.1)}" fill="none" stroke-linecap="round"/>`;
    glitter += `<path d="${q}" stroke="#fff" stroke-width="${f(s * 0.06)}" stroke-dasharray="1 ${f(s * 0.09)}" fill="none" stroke-linecap="round" class="tin"/>`;
    const nl = Math.max(3, Math.floor((2 * hw) / (s * 0.5)));
    for (let i = 1; i < nl; i++) {
      const t = i / nl;
      const x = (1 - t) * (1 - t) * xl + 2 * t * (1 - t) * cx + t * t * xr;
      const y = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * (y0 + 2 * sag) + t * t * y0;
      const ci = Math.floor(rnd() * LIGHTS.length), rr = s * 0.065 + 1.5;
      lights += `<g class="lt lt${1 + (i % 4)}" style="animation-delay:${(-rnd() * 3).toFixed(2)}s"><circle cx="${f(x)}" cy="${f(y)}" r="${f(rr * 3.6)}" fill="url(#lg${ci})"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="${LIGHTS[ci]}"/><circle cx="${f(x - rr * 0.3)}" cy="${f(y - rr * 0.3)}" r="${f(rr * 0.35)}" fill="#fff"/></g>`;
    }
  });
  const ns = Math.round(26 + data.slotCount * 1.4);
  for (let i = 0; i < ns; i++) {
    const y = apexY + s * 0.3 + rnd() * (bottomY - apexY - s * 0.5);
    const x = cx + (rnd() * 2 - 1) * half(y) * 0.95;
    const sz = s * (0.1 + rnd() * 0.22);
    sparks += `<g transform="translate(${f(x)} ${f(y)}) scale(${f(sz)})"><path class="sp" d="${SPARK}" fill="${rnd() > 0.5 ? '#fff' : '#ffe58a'}" style="animation-delay:${(-rnd() * 3).toFixed(2)}s;animation-duration:${(1.6 + rnd() * 2).toFixed(1)}s"/></g>`;
  }

  // Stern
  const sy = apexY + s * 0.02;
  let star = `<circle cx="${cx}" cy="${f(sy)}" r="${f(s * 1.5)}" fill="url(#gl)" class="pulse"/>`;
  star += `<g class="spin" style="transform-origin:${f(cx)}px ${f(sy)}px">`;
  [0, 45, 90, 135].forEach((ang) => {
    star += `<path d="M${f(cx)} ${f(sy - s * 1.3)}L${f(cx + s * 0.05)} ${f(sy)}L${f(cx)} ${f(sy + s * 1.3)}L${f(cx - s * 0.05)} ${f(sy)}Z" fill="#fff6c0" opacity=".7" transform="rotate(${ang} ${f(cx)} ${f(sy)})"/>`;
  });
  star += `</g>`;
  const sp5 = [];
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? starR * 0.45 : starR, ang = -Math.PI / 2 + (i * Math.PI) / 5;
    sp5.push(f(cx + rr * Math.cos(ang)) + ',' + f(sy + rr * Math.sin(ang)));
  }
  star += `<polygon points="${sp5.join(' ')}" fill="url(#sg)" stroke="#fff2a6" stroke-width="1.5" stroke-linejoin="round"/>`;

  // Geschenke am Boden
  const gift = (x, w, h, c1, c2) =>
    `<rect x="${f(x)}" y="${f(groundY - h + s * 0.1)}" width="${f(w)}" height="${f(h)}" rx="3" fill="${c1}"/>` +
    `<rect x="${f(x + w / 2 - w * 0.08)}" y="${f(groundY - h + s * 0.1)}" width="${f(w * 0.16)}" height="${f(h)}" fill="${c2}"/>` +
    `<rect x="${f(x)}" y="${f(groundY - h * 0.55 + s * 0.1)}" width="${f(w)}" height="${f(h * 0.14)}" fill="${c2}"/>` +
    `<path d="M${f(x + w / 2)} ${f(groundY - h + s * 0.1)}c-${f(w * 0.3)}-${f(h * 0.45)}-${f(w * 0.5)} ${f(h * 0.05)} 0 0c${f(w * 0.5)} ${f(h * 0.05)} ${f(w * 0.3)}-${f(h * 0.45)} 0 0z" fill="${c2}"/>`;
  body += gift(cx - s * 1.7, s * 0.95, s * 0.75, '#c62828', '#ffd54f');
  body += gift(cx + s * 0.8, s * 0.8, s * 0.6, '#1565c0', '#e8eef5');
  body += gift(cx + s * 1.75, s * 0.6, s * 0.5, '#2e7d32', '#ffcdd2');

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'bg');
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.innerHTML = `<defs>${defs}</defs>${body}${glitter}${lights}${sparks}${star}`;
  box.append(svg);

  const bySlot = new Map(data.placements.map((p) => [p.slot, p]));
  let n = 0;
  rows.forEach((r) => {
    for (let j = 0; j < r.c; j++, n++) {
      const p = bySlot.get(n);
      const x = cx + (j - (r.c - 1) / 2) * (s + g);
      const slotNo = n;
      const face = el('span', { class: 'face' });
      if (p) face.append(el('img', { src: '/images/' + encodeURIComponent(p.image), alt: '', draggable: 'false' }));
      else face.textContent = n + 1;
      const b = el('button', {
        class: 'slot' + (p ? (p.mine ? ' mine' : '') : ' empty'),
        style: `left:${f(x)}px;top:${f(r.y)}px;width:${s}px;height:${s}px;font-size:${Math.round(s * 0.32)}px;--d:${(-rnd() * 4).toFixed(1)}s`,
        'aria-label': p ? `Platz ${n + 1}: ${p.name}` : `Platz ${n + 1} frei`,
        onclick: () => (p ? openView(p) : openForm(slotNo)),
      }, el('span', { class: 'cap' }), face);
      box.append(b);
    }
  });
}

function renderHeader() {
  document.title = '🎄 ' + data.title;
  $('title').textContent = '🎄 ' + data.title;
  const used = data.placements.length;
  $('meta').textContent = `${used} von ${data.slotCount} Plätzen belegt · Code ${data.code}` + (offline ? ' · ⚠️ Verbindung unterbrochen – versuche es weiter…' : '');
}

function render() {
  renderHeader();
  renderTree();
}

// ---------- Modals ----------
function closeModal() { $('modalRoot').replaceChildren(); }

function openModal(...content) {
  const root = $('modalRoot');
  root.replaceChildren();
  const modal = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
    el('button', { class: 'close', 'aria-label': 'Schließen', onclick: closeModal }, '×'), ...content);
  const ov = el('div', { class: 'overlay', onclick: (e) => { if (e.target === ov) closeModal(); } }, modal);
  root.append(ov);
  return modal;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

function openView(p) {
  const btns = el('div', { class: 'btns' });
  if (p.mine) btns.append(el('button', { class: 'btn', onclick: () => openForm(p.slot, p) }, '✏️ Bearbeiten'));
  if (p.mine || data.isHost) {
    btns.append(el('button', {
      class: 'btn red',
      onclick: async () => {
        if (!confirm('Diesen Schmuck wirklich vom Baum nehmen?')) return;
        try { data = await api('DELETE', `/api/trees/${code}/slots/${p.slot}`); closeModal(); render(); }
        catch (e) { toast(e.message); }
      },
    }, '🗑️ Entfernen'));
  }
  btns.append(el('button', { class: 'btn ghost', onclick: closeModal }, 'Schließen'));
  openModal(
    el('h2', {}, `Platz ${p.slot + 1}`),
    el('img', { class: 'big', src: '/images/' + encodeURIComponent(p.image), alt: '' }),
    el('div', { class: 'quote' }, p.text),
    el('div', { class: 'by' }, '– ' + p.name),
    btns,
  );
}

function openForm(slot, existing) {
  let selected = existing ? existing.image : null;

  const err = el('div', { class: 'error' });

  // Karussell: mittleres Bild groß, links/rechts je eins sichtbar. Wischen, Pfeile oder Tastatur.
  const track = el('div', { class: 'carousel', tabindex: '0', role: 'listbox', 'aria-label': 'Bilder zur Auswahl' });
  const slides = data.images.map((img, i) => {
    const b = el('button', {
      type: 'button', role: 'option', class: 'cslide' + (img === selected ? ' sel' : ''),
      'aria-label': `Bild ${i + 1} von ${data.images.length}`,
      onclick: () => goTo(i),
    }, el('img', { src: '/images/' + encodeURIComponent(img), alt: '', loading: i < 5 ? 'eager' : 'lazy', draggable: 'false' }));
    track.append(b);
    return b;
  });
  const count = el('div', { class: 'ccount' });
  const nearest = () => {
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = 0, bd = Infinity;
    slides.forEach((sl, i) => { const d = Math.abs(sl.offsetLeft + sl.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const goTo = (i, smooth = true) => {
    i = Math.max(0, Math.min(slides.length - 1, i));
    const sl = slides[i];
    track.scrollTo({ left: sl.offsetLeft - (track.clientWidth - sl.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  let raf = 0;
  const update = () => {
    raf = 0;
    const mid = track.scrollLeft + track.clientWidth / 2;
    slides.forEach((sl) => {
      const d = Math.min(1, Math.abs(sl.offsetLeft + sl.offsetWidth / 2 - mid) / (sl.offsetWidth + 12));
      sl.style.transform = `scale(${(1 - 0.2 * d).toFixed(3)})`;
      sl.style.opacity = (1 - 0.4 * d).toFixed(2);
    });
    const c = nearest();
    selected = data.images[c]; // WYSIWYG: das große Bild in der Mitte ist das gewählte
    slides.forEach((x, k) => x.classList.toggle('sel', k === c));
    count.textContent = `Bild ${c + 1} von ${slides.length}`;
  };
  track.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(nearest() + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(nearest() - 1); }
  });
  const nav = (cls, label, d) => el('button', { type: 'button', class: 'cnav ' + cls, 'aria-label': label, onclick: () => goTo(nearest() + d) }, d < 0 ? '‹' : '›');
  const pool = el('div', { class: 'carwrap' }, nav('prev', 'Vorheriges Bild', -1), track, nav('next', 'Nächstes Bild', 1));

  const text = el('textarea', { maxlength: '280', placeholder: 'Warum hast du dieses Bild gewählt? Was verbindest du damit?' });
  text.value = existing ? existing.text : '';
  const name = el('input', { type: 'text', maxlength: '30', placeholder: 'Dein Name', autocomplete: 'given-name' });
  name.value = existing ? existing.name : (localStorage.getItem('xmas-name') || '');

  const save = el('button', {
    class: 'btn', type: 'button',
    onclick: async () => {
      err.textContent = '';
      selected = data.images[nearest()]; // exakt das Bild, das gerade groß in der Mitte steht
      if (!selected) { err.textContent = 'Bitte wähle zuerst ein Bild aus.'; return; }
      save.disabled = true;
      try {
        localStorage.setItem('xmas-name', name.value.trim());
        const d = await api('PUT', `/api/trees/${code}/slots/${slot}`, { image: selected, text: text.value, name: name.value });
        data = d;
        closeModal(); render();
        if (d.assignedSlot !== undefined && d.assignedSlot !== slot) {
          toast(`Platz ${slot + 1} war schon vergeben – dein Schmuck hängt jetzt auf Platz ${d.assignedSlot + 1} 🎄`);
        }
      } catch (e) { err.textContent = e.message; save.disabled = false; refresh(); }
    },
  }, '🎄 Aufhängen');

  openModal(
    el('h2', {}, `Platz ${slot + 1} – wähle ein Bild`),
    pool,
    count,
    el('div', { class: 'hint center' }, 'Wische oder nutze die Pfeile – das große Bild in der Mitte wird aufgehängt.'),
    el('label', {}, 'Dein Kommentar'), text,
    el('label', {}, 'Dein Name'), name,
    err,
    el('div', { class: 'btns' }, save, el('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Abbrechen')),
  );
  // erst nach dem Einfügen ins DOM positionieren (Maße bekannt)
  requestAnimationFrame(() => {
    const start = selected ? data.images.indexOf(selected) : 0;
    goTo(Math.max(0, start), false);
    update();
  });
}

function openInvite() {
  const btns = el('div', { class: 'btns' },
    el('button', {
      class: 'btn',
      onclick: async () => {
        try { await navigator.clipboard.writeText(data.joinUrl); toast('Link kopiert ✔'); }
        catch { prompt('Link kopieren:', data.joinUrl); }
      },
    }, '🔗 Link kopieren'));
  if (data.isHost) {
    btns.append(el('button', {
      class: 'btn ghost',
      onclick: async () => {
        const u = `${data.joinUrl}?host=${hostToken()}`;
        try { await navigator.clipboard.writeText(u); toast('Host-Link kopiert ✔'); }
        catch { prompt('Host-Link kopieren:', u); }
      },
    }, '🔑 Host-Link kopieren'));
  }
  openModal(
    el('h2', {}, 'Zum Baum einladen'),
    el('div', { class: 'bigcode' }, data.code),
    el('img', { class: 'qr', src: `/api/trees/${code}/qr.svg`, alt: 'QR-Code zum Beitreten' }),
    el('div', { class: 'joinlink' }, data.joinUrl),
    btns,
    data.isHost ? el('p', { class: 'hint' }, 'Der Host-Link erlaubt es, auf einem anderen Gerät fremde Einträge zu entfernen. Bitte nicht weitergeben.') : '',
  );
}
$('inviteBtn').addEventListener('click', openInvite);

// ---------- Laden & Live-Updates ----------
// Zwei Wege, damit alle denselben Stand sehen – auch hinter Firewalls/Proxys:
//  1) SSE (sofort), 2) Polling mit Versionsnummer (immer aktiv als Sicherheitsnetz).
// Kommt über SSE nichts durch, wird alle 3 s gepollt; sonst alle 20 s.
let offline = false;
let lastSse = 0;
const sseAlive = () => Date.now() - lastSse < 45000;

function setOffline(v) {
  if (v === offline) return;
  offline = v;
  if (data) renderHeader();
}

let refreshing = null;
function refresh() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const d = await api('GET', `/api/trees/${code}` + (data ? `?since=${data.version}` : ''));
      setOffline(false);
      if (d.unchanged) return;
      data = d;
      render();
    } catch (e) {
      if (!data) {
        document.querySelector('.wrap').replaceChildren(
          el('div', { class: 'card center' }, el('h2', {}, 'Baum nicht gefunden 😕'), el('p', {}, e.message),
            el('a', { class: 'btn', href: '/' }, 'Zur Startseite')));
      } else if (e instanceof TypeError) {
        setOffline(true); // Netzwerkfehler
      }
    } finally { refreshing = null; }
  })();
  return refreshing;
}

function startPolling() {
  const tick = async () => {
    if (!document.hidden) await refresh();
    setTimeout(tick, sseAlive() ? 20000 : 3000);
  };
  setTimeout(tick, 3000);
}

function startSse() {
  if (!window.EventSource) return;
  const es = new EventSource(`/api/trees/${code}/events`);
  const alive = () => { lastSse = Date.now(); };
  es.addEventListener('hello', alive);
  es.addEventListener('ping', alive);
  es.addEventListener('update', () => { alive(); refresh(); });
}

(async function init() {
  await refresh();
  if (!data) return;
  if (justCreated) openInvite();
  startSse();
  startPolling();
  // Handy aus dem Standby / Tab wieder aktiv: sofort aktualisieren
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('online', refresh);
  new ResizeObserver(() => data && render()).observe($('treeBox'));
  let rt = 0;
  const onResize = () => { clearTimeout(rt); rt = setTimeout(() => data && render(), 120); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
})();
