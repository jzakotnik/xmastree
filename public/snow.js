// Dekoration: Bokeh-Lichter + Schneefall (Canvas). Die Flocken werden von Maus/Finger weggeweht.
// Rein visuell: pointer-events: none, blockiert keine Klicks.
(function () {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = document.createElement('div');
  layer.className = 'fx';

  // Bokeh (weiche Lichtflecken, per CSS animiert)
  const colors = ['#ffd27a', '#ff7a7a', '#7ac8ff', '#ffb3e6', '#fff4c9'];
  for (let i = 0; i < 16; i++) {
    const b = document.createElement('i');
    b.className = 'bokeh';
    const sz = 40 + Math.random() * 110;
    b.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${sz}px;height:${sz}px;` +
      `background:${colors[i % colors.length]};animation-delay:${(-Math.random() * 8).toFixed(1)}s;animation-duration:${(5 + Math.random() * 6).toFixed(1)}s`;
    layer.append(b);
  }
  document.body.prepend(layer);
  if (reduce) return;

  // ---- Schnee ----
  const cv = document.createElement('canvas');
  cv.className = 'snow';
  layer.append(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const N = W < 600 ? 60 : 130;
  const flakes = Array.from({ length: N }, () => {
    const r = 1.2 + Math.random() * 3.2;
    return {
      x: Math.random() * W, y: Math.random() * H, r,
      vx: 0, vy: 0,
      fall: 18 + r * 9 + Math.random() * 14,   // Fallgeschwindigkeit (px/s) – größere Flocken fallen schneller
      sway: 10 + Math.random() * 22,           // seitliches Wiegen
      phase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.55,
    };
  });

  // Zeiger (Maus oder Finger) mit Geschwindigkeit
  const ptr = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, t: 0 };
  const RADIUS = 150;
  window.addEventListener('pointermove', (e) => {
    const now = performance.now();
    const dt = Math.max(8, now - ptr.t) / 1000;
    if (ptr.active) {
      // geglättete Zeigergeschwindigkeit in px/s
      ptr.vx = ptr.vx * 0.6 + ((e.clientX - ptr.x) / dt) * 0.4;
      ptr.vy = ptr.vy * 0.6 + ((e.clientY - ptr.y) / dt) * 0.4;
    }
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = now; ptr.active = true;
  }, { passive: true });
  const leave = () => { ptr.active = false; ptr.x = ptr.y = -9999; ptr.vx = ptr.vy = 0; };
  document.addEventListener('pointerleave', leave);
  window.addEventListener('blur', leave);
  document.documentElement.addEventListener('mouseleave', leave);
  window.addEventListener('pointercancel', leave);
  window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Zeigergeschwindigkeit klingt ab, wenn die Maus stillsteht
    ptr.vx *= Math.pow(0.02, dt); ptr.vy *= Math.pow(0.02, dt);

    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      if (ptr.active) {
        const dx = f.x - ptr.x, dy = f.y - ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < RADIUS * RADIUS) {
          const d = Math.sqrt(d2) || 1;
          const k = 1 - d / RADIUS;            // 1 direkt an der Maus, 0 am Rand
          const push = k * k * 900;            // Abstoßung weg von der Maus
          f.vx += (dx / d) * push * dt + ptr.vx * k * 2.2 * dt; // zusätzlich mit der Mausbewegung mitgerissen
          f.vy += (dy / d) * push * dt + ptr.vy * k * 2.2 * dt;
        }
      }
      // Luftwiderstand: Wind-Geschwindigkeit klingt ab
      const damp = Math.pow(0.18, dt);
      f.vx *= damp; f.vy *= damp;
      f.phase += dt * (0.6 + f.r * 0.15);
      f.x += (Math.sin(f.phase) * f.sway + f.vx) * dt;
      f.y += (f.fall + f.vy) * dt;
      // Rand: wieder oben bzw. seitlich hereinkommen
      if (f.y - f.r > H) { f.y = -f.r; f.x = Math.random() * W; f.vx = f.vy = 0; }
      else if (f.y + f.r < -200) f.y = H + f.r;
      if (f.x < -20) f.x = W + 20; else if (f.x > W + 20) f.x = -20;

      ctx.globalAlpha = f.alpha * 0.28;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.1, 0, 6.2832); ctx.fillStyle = '#cfe6ff'; ctx.fill();  // Glühen
      ctx.globalAlpha = f.alpha;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.2832); ctx.fillStyle = '#fff'; ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
