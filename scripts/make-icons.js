// Erzeugt alle Icons + Vorschaubild für Link-Shares aus einer SVG-Vorlage.
// Aufruf (einmalig, nur zum Neuerzeugen nötig):  node scripts/make-icons.js
// Benötigt Playwright (nicht Teil der App-Abhängigkeiten): npm i --no-save playwright
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'public');

// Weihnachtsbaum auf 512x512-Fläche. scale<1 lässt Rand frei (maskable / Safe-Zone).
function tree(scale = 1) {
  const t = (256 * (1 - scale)).toFixed(1);
  return `<g transform="translate(${t} ${t}) scale(${scale})">
    <circle cx="256" cy="104" r="92" fill="url(#glow)"/>
    <rect x="236" y="396" width="40" height="52" rx="6" fill="#7b5238"/>
    <polygon points="256,196 400,404 112,404" fill="url(#g3)" stroke="#0a3d1d" stroke-width="6" stroke-linejoin="round"/>
    <polygon points="256,140 380,326 132,326" fill="url(#g2)" stroke="#0a3d1d" stroke-width="6" stroke-linejoin="round"/>
    <polygon points="256,84 356,250 156,250" fill="url(#g1)" stroke="#0a3d1d" stroke-width="6" stroke-linejoin="round"/>
    <path d="M168 228Q256 262 344 228" stroke="#ffd45a" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M146 304Q256 346 366 304" stroke="#f2f6fb" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M124 384Q256 430 388 384" stroke="#ffd45a" stroke-width="9" fill="none" stroke-linecap="round"/>
    <circle cx="256" cy="186" r="15" fill="#e53935"/><circle cx="251" cy="181" r="5" fill="#fff" opacity=".8"/>
    <circle cx="214" cy="284" r="16" fill="#1e88e5"/><circle cx="209" cy="279" r="5" fill="#fff" opacity=".8"/>
    <circle cx="300" cy="290" r="16" fill="#ec407a"/><circle cx="295" cy="285" r="5" fill="#fff" opacity=".8"/>
    <circle cx="176" cy="372" r="17" fill="#ffca28"/><circle cx="171" cy="367" r="5" fill="#fff" opacity=".8"/>
    <circle cx="258" cy="376" r="17" fill="#e53935"/><circle cx="253" cy="371" r="5" fill="#fff" opacity=".8"/>
    <circle cx="340" cy="370" r="17" fill="#1e88e5"/><circle cx="335" cy="365" r="5" fill="#fff" opacity=".8"/>
    <polygon points="256,38 270,76 310,78 279,103 290,142 256,120 222,142 233,103 202,78 242,76" fill="url(#gold)" stroke="#fff3b0" stroke-width="4" stroke-linejoin="round"/>
  </g>`;
}
const DEFS = `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#235d8f"/><stop offset="1" stop-color="#08121f"/></linearGradient>
  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#47b36a"/><stop offset="1" stop-color="#1b7a3a"/></linearGradient>
  <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3da45d"/><stop offset="1" stop-color="#156a31"/></linearGradient>
  <linearGradient id="g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#339650"/><stop offset="1" stop-color="#0f5a29"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd54f"/><stop offset="1" stop-color="#e59a00"/></linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="#ffe98a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd54f" stop-opacity="0"/></radialGradient>
</defs>`;
const SNOW = `<g fill="#fff"><circle cx="70" cy="96" r="6" opacity=".9"/><circle cx="450" cy="150" r="5" opacity=".8"/><circle cx="96" cy="260" r="4" opacity=".7"/><circle cx="430" cy="300" r="6" opacity=".9"/><circle cx="60" cy="420" r="5" opacity=".8"/><circle cx="455" cy="440" r="4" opacity=".7"/><circle cx="380" cy="70" r="4" opacity=".7"/></g>`;

// rounded: abgerundetes Quadrat (Favicon/Manifest). false: randlos (iOS rundet selbst ab).
function iconSvg({ rounded = true, scale = 1, snow = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${DEFS}
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#bg)"/>${snow ? SNOW : ''}${tree(scale)}</svg>`;
}
// Kleine Größen: ohne Schnee, Baum größer für Erkennbarkeit
const tinySvg = iconSvg({ snow: false, scale: 1.08 });

function ico(pngs) { // PNG-in-ICO
  const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map(({ size, buf }) => {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size; e[1] = size >= 256 ? 0 : size;
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(buf.length, 8); e.writeUInt32LE(offset, 12);
    offset += buf.length; return e;
  });
  return Buffer.concat([head, ...entries, ...pngs.map((p) => p.buf)]);
}

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  async function render(html, w, h, transparent = true) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
    const buf = await page.screenshot({ omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
    await page.close(); return buf;
  }
  const sq = (svg, n) => render(svg.replace('<svg ', `<svg width="${n}" height="${n}" style="display:block" `), n, n);
  const w = (f, d) => { fs.writeFileSync(path.join(out, f), d); console.log('✔', f); };

  w('favicon.svg', iconSvg());
  const p16 = await sq(tinySvg, 16), p32 = await sq(tinySvg, 32), p48 = await sq(tinySvg, 48);
  w('favicon.ico', ico([{ size: 16, buf: p16 }, { size: 32, buf: p32 }, { size: 48, buf: p48 }]));
  w('favicon-32.png', p32);
  w('apple-touch-icon.png', await sq(iconSvg({ rounded: false }), 180));
  w('icon-192.png', await sq(iconSvg(), 192));
  w('icon-512.png', await sq(iconSvg(), 512));
  w('icon-maskable-512.png', await sq(iconSvg({ rounded: false, scale: 0.78 }), 512));

  // Vorschaubild für Link-Shares (iMessage, WhatsApp, Slack, Teams, AirDrop …)
  const og = `<div style="width:1200px;height:630px;position:relative;overflow:hidden;font-family:Inter,system-ui,-apple-system,'Segoe UI',sans-serif;
      background:radial-gradient(ellipse at 28% 40%,#245f93 0%,#0e2a45 55%,#060d17 100%)">
    ${Array.from({ length: 46 }, (_, i) => { const r = (i * 9301 + 49297) % 233280 / 233280, r2 = (i * 7919 + 1237) % 10007 / 10007; return `<i style="position:absolute;left:${(r * 1200).toFixed(0)}px;top:${(r2 * 630).toFixed(0)}px;width:${2 + (i % 4)}px;height:${2 + (i % 4)}px;border-radius:50%;background:#fff;opacity:${(0.35 + (i % 5) * 0.13).toFixed(2)};box-shadow:0 0 8px #fff"></i>`; }).join('')}
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="560" height="560" style="position:absolute;left:40px;top:35px">${DEFS}${tree(1)}</svg>
    <div style="position:absolute;left:590px;top:165px;width:600px;color:#fff">
      <div style="font-size:30px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#ffd45a">Team Check-in</div>
      <div style="font-size:64px;font-weight:800;line-height:1.05;margin-top:14px;white-space:nowrap;text-shadow:0 0 30px rgba(255,214,102,.55)">Unser<br>Weihnachtsbaum</div>
      <div style="font-size:34px;margin-top:26px;opacity:.88;line-height:1.3">Bild aussuchen, an den Baum hängen und etwas dazu erzählen.</div>
    </div></div>`;
  w('og-image.png', await render(og, 1200, 630, false));
  await browser.close();
})();
