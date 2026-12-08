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

## Betrieb auf Ubuntu (PM2 + nginx + Let's Encrypt)
Siehe `ecosystem.config.js` (PM2, Port 3400, nur Loopback) und `deploy-nginx.conf` (nginx-Site für `xmas.youhadonejob.de`).
Kurz: `pm2 start ecosystem.config.js && pm2 save`, nginx-Site aktivieren, `sudo certbot --nginx -d xmas.youhadonejob.de`.
Umgebungsvariablen: `HOST` (Standard `0.0.0.0`, hinter nginx `127.0.0.1`).

## Logging
Ein Ereignis pro Zeile, z. B. mit `pm2 logs xmastree`:

| Ereignis | Bedeutung |
|---|---|
| `tree_created` | neuer Baum (Code, Titel, Plätze, Gerät) |
| `page_view` | Seitenaufruf (Start- oder Baumseite, Gerät, Herkunft) |
| `link_preview` | Vorschau-Abruf durch WhatsApp, Slack, iMessage & Co. (zählt nicht als Besucher) |
| `tree_open` | Baum geöffnet (`new=yes` = erstes Mal für diesen Browser, `visitors` = Zähler) |
| `slot_placed` | Schmuck aufgehängt (`mode=new/edit/redirected`, belegte Plätze) |
| `slot_removed` | Schmuck entfernt (`by=owner/host`) |
| `tree_complete` / `tree_full` | alle Plätze belegt / Versuch bei vollem Baum |
| `tree_missing` | unbekannter Code eingegeben (max. 1×/Minute je Code) |
| `sse_open` / `sse_close` | Live-Verbindungen |
| `tree_expired` | Baum nach `TREE_TTL_HOURS` gelöscht |
| `stats` | Zusammenfassung, stündlich (`STATS_INTERVAL_MIN`) und beim Beenden |

Datenschutz: Es werden **keine IP-Adressen, Namen oder Kommentare** geloggt. Personen erscheinen nur als kurzer Hash der Browser-ID (`u=ab12cd`).

Optionen: `LOG_FORMAT=json` für JSON-Zeilen, `STATS_INTERVAL_MIN`.
Live-Statistik (nur wenn `STATS_TOKEN` gesetzt ist, sonst 404):

```bash
curl -H "X-Stats-Token: DEIN_TOKEN" https://xmas.youhadonejob.de/api/stats
```

## SEO
- Startseite: `title`, `description`, `keywords`, `canonical`, Open Graph/Twitter-Cards und JSON-LD (`WebApplication`).
- Baumseiten (`/t/CODE`) sind privat: `noindex, nofollow, noarchive` (Meta-Tag und `X-Robots-Tag`-Header).
- `/robots.txt` (sperrt `/api/`) und `/sitemap.xml` werden dynamisch mit der öffentlichen Adresse erzeugt (`BASE_URL`).

## Export der aktuellen Bäume
Nur mit gesetztem `STATS_TOKEN` (sonst 404). Enthält Titel, Bilder, **Namen und Kommentare** – aber keine Host-Tokens und keine Browser-IDs.

```bash
# JSON (alle Bäume)
curl -H "X-Stats-Token: DEIN_TOKEN" https://xmas.youhadonejob.de/api/export -o export.json
# CSV (Semikolon, UTF-8 mit BOM, öffnet direkt in Excel)
curl -H "X-Stats-Token: DEIN_TOKEN" "https://xmas.youhadonejob.de/api/export?format=csv" -o export.csv
# nur ein Baum
curl -H "X-Stats-Token: DEIN_TOKEN" "https://xmas.youhadonejob.de/api/export?code=ABC234" -o baum.json
```
Die Daten liegen nur im Arbeitsspeicher: Nach einem Neustart sind sie weg – exportiere vorher.
