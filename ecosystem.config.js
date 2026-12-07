// PM2-Konfiguration:  pm2 start ecosystem.config.js
module.exports = {
  apps: [
    {
      name: 'xmastree',
      script: 'server.js',
      // WICHTIG: genau EINE Instanz – die Bäume liegen im Arbeitsspeicher des Prozesses.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3400,
        HOST: '127.0.0.1', // nur über nginx erreichbar
        BASE_URL: 'https://xmas.youhadonejob.de', // für QR-Code, Links und Link-Vorschau
        TREE_TTL_HOURS: 168,
      },
    },
  ],
};
