const $ = (id) => document.getElementById(id);

$('code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

$('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('createErr').textContent = '';
  $('createBtn').disabled = true;
  try {
    const r = await fetch('/api/trees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: $('title').value,
        slots: $('slots').value,
        imageCount: $('pool').value,
      }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Fehler');
    localStorage.setItem('xmas-host-' + d.code, d.hostToken);
    location.href = '/t/' + d.code + '?neu=1';
  } catch (err) {
    $('createErr').textContent = err.message;
    $('createBtn').disabled = false;
  }
});

$('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('code').value.trim();
  $('joinErr').textContent = '';
  if (code.length !== 6) { $('joinErr').textContent = 'Bitte gib den 6-stelligen Code ein.'; return; }
  const r = await fetch('/api/trees/' + code);
  if (r.ok) location.href = '/t/' + code;
  else $('joinErr').textContent = (await r.json()).error || 'Fehler';
});
