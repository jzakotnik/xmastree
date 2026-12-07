// Erzeugt 50 Platzhalter-Bilder (SVG) in ./images – zum Ausprobieren.
// Lösche sie und lege stattdessen deine eigenen Bilder in den Ordner "images".
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'images');
fs.mkdirSync(out, { recursive: true });

const palette = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#8e44ad', '#d35400', '#e84393', '#2c3e50'];
const shapes = {
  bauble: (c) => `<circle cx="100" cy="115" r="62" fill="${c}"/><rect x="88" y="38" width="24" height="18" fill="#d4af37"/><circle cx="80" cy="95" r="14" fill="#fff" opacity=".35"/>`,
  star: (c) => `<polygon points="100,25 122,80 182,84 135,122 151,180 100,148 49,180 65,122 18,84 78,80" fill="${c}"/>`,
  gift: (c) => `<rect x="40" y="80" width="120" height="90" fill="${c}"/><rect x="92" y="80" width="16" height="90" fill="#fff" opacity=".8"/><rect x="40" y="80" width="120" height="16" fill="#fff" opacity=".35"/><path d="M100 80 C70 40 40 70 100 80 C160 70 130 40 100 80Z" fill="#fff" opacity=".9"/>`,
  tree: (c) => `<polygon points="100,20 150,90 125,90 165,150 35,150 75,90 50,90" fill="${c}"/><rect x="92" y="150" width="16" height="30" fill="#6d4c41"/>`,
  heart: (c) => `<path d="M100 170 C20 110 30 40 80 50 C95 53 100 65 100 65 C100 65 105 53 120 50 C170 40 180 110 100 170Z" fill="${c}"/>`,
  bell: (c) => `<path d="M100 30 C60 30 55 80 50 120 L40 140 L160 140 L150 120 C145 80 140 30 100 30Z" fill="${c}"/><circle cx="100" cy="155" r="12" fill="#d4af37"/>`,
};
const names = Object.keys(shapes);
for (let i = 0; i < 50; i++) {
  const shape = names[i % names.length];
  const c = palette[(i * 3 + Math.floor(i / names.length)) % palette.length];
  const bg = ['#fdf2e9', '#eaf2f8', '#eafaf1', '#fef9e7', '#f4ecf7'][i % 5];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="${bg}"/>${shapes[shape](c)}</svg>`;
  fs.writeFileSync(path.join(out, `beispiel-${String(i + 1).padStart(2, '0')}-${shape}.svg`), svg);
}
console.log('50 Beispielbilder erzeugt in', out);
