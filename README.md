# 🎄 Weihnachtsbaum – Team Check-in

```bash
npm install
npm start            # http://localhost:3000
```

- **Bilder:** Lege deine ~50 Bilder (jpg, png, gif, webp, svg, avif) in den Ordner `images/`.
  Die mitgelieferten `beispiel-*.svg` sind nur Platzhalter – einfach löschen.
- **Umgebungsvariablen:** `PORT` (3000), `BASE_URL` (z. B. `https://baum.firma.de`, wichtig für QR-Code/Link hinter einem Proxy), `TREE_TTL_HOURS` (168).
- Alle Daten liegen nur im Arbeitsspeicher – ein Neustart löscht alle Bäume.

## Icons & Link-Vorschau
Favicons (`favicon.ico/.svg`), iOS-Icon (`apple-touch-icon.png`), Web-App-Manifest und das Vorschaubild für geteilte Links (`og-image.png`, 1200×630) liegen in `public/`. Neu erzeugen: `npm i --no-save playwright && node scripts/make-icons.js`.
Die absolute URL im Vorschaubild kommt aus `BASE_URL` bzw. dem Host der Anfrage – hinter einem Proxy `BASE_URL` setzen.
