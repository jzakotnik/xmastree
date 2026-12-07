// Dekoration: Bokeh-Lichter + Schneefall (rein visuell, ohne Klick-Abfang)
(function () {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = document.createElement('div');
  layer.className = 'fx';
  const colors = ['#ffd27a', '#ff7a7a', '#7ac8ff', '#ffb3e6', '#fff4c9'];
  for (let i = 0; i < 16; i++) {
    const b = document.createElement('i');
    b.className = 'bokeh';
    const sz = 40 + Math.random() * 110;
    b.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${sz}px;height:${sz}px;` +
      `background:${colors[i % colors.length]};animation-delay:${(-Math.random() * 8).toFixed(1)}s;animation-duration:${(5 + Math.random() * 6).toFixed(1)}s`;
    layer.append(b);
  }
  if (!reduce) {
    const n = innerWidth < 600 ? 45 : 90;
    for (let i = 0; i < n; i++) {
      const f = document.createElement('i');
      f.className = 'flake';
      const sz = 2 + Math.random() * 5;
      f.style.cssText = `left:${Math.random() * 100}%;width:${sz}px;height:${sz}px;opacity:${(0.4 + Math.random() * 0.6).toFixed(2)};` +
        `animation-duration:${(7 + Math.random() * 10).toFixed(1)}s;animation-delay:${(-Math.random() * 15).toFixed(1)}s;--dx:${(Math.random() * 80 - 40).toFixed(0)}px`;
      layer.append(f);
    }
  }
  document.body.prepend(layer);
})();
