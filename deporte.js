// Selector de deporte de la cabecera. Se entra siempre en fútbol y desde aquí se cambia a baloncesto.
document.addEventListener('DOMContentLoaded', () => {
  const der = document.querySelector('header > div:last-child'); if (!der) return;
  const bal = /baloncesto/.test(location.pathname), D = [['⚽', 'Fútbol', 'index.html', !bal], ['🏀', 'Baloncesto', 'baloncesto.html', bal]], c = document.createElement('div');
  c.className = 'dep'; c.innerHTML = `<button type="button" class="dep-b" aria-haspopup="true" aria-expanded="false" aria-label="Elige deporte: ahora ${bal ? 'baloncesto' : 'fútbol'}"><span>${bal ? '🏀' : '⚽'}</span><i aria-hidden="true">▾</i></button><div class="dep-m" hidden><small>Elige deporte</small>${D.map(([i, n, u, on]) => `<a href="${u}"${on ? ' aria-current="true"' : ''}><span>${i}</span><b>${n}</b>${on ? '<em>✓</em>' : ''}</a>`).join('')}</div>`;
  der.prepend(c); const b = c.firstChild, m = c.lastChild, pon = (v) => { m.hidden = !v; b.setAttribute('aria-expanded', v); };
  b.onclick = () => pon(m.hidden); document.addEventListener('click', (e) => { if (!c.contains(e.target)) pon(false); }); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !m.hidden) { pon(false); b.focus(); } });
});
