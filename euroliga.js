// Traduce los datos abiertos de la Euroliga al formato de modelob.js. Lo usan el robot, la web y el entrenamiento.
(() => {
  const VIVO = 'https://live.euroleague.net/api/', API = 'https://api-live.euroleague.net/v2/competitions/E/seasons/';
  // Equipos: su código de tres letras pasado a número (se puede deshacer). Partidos: temporada y número. Jugadores: su código sin la P.
  const idE = (c) => parseInt(String(c).trim(), 36), codE = (id) => (+id).toString(36).toUpperCase(), idP = (t, g) => +String(t).slice(1) * 1000 + +g, deP = (id) => ({ t: 'E' + Math.floor(id / 1000), g: id % 1000 }), idC = (c) => { const s = String(c || '').trim(); return /^\d+$/.test(s) ? +s : s ? 1e9 + parseInt(s, 36) : 0; }, idJ = (c) => idC(String(c || '').trim().replace(/^P/, '')); // los veteranos llevan letras en vez de número
  const May = (s) => s.toLowerCase().replace(/(^|[\s'.-])(\p{L})/gu, (x) => x.toUpperCase()).replace(/\b([A-Z])j\b/g, '$1J').replace(/\b(Ii|Iii|Iv|Jr|Sr)\b/g, (x) => (x[0] === 'I' ? x.toUpperCase() : x));
  const nombre = (s) => { const [a, b] = String(s || '').split(',').map((x) => x.trim()); return May(b ? `${b} ${a}` : a); };
  const min = (s) => { const [a, b] = String(s).split(':').map(Number); return b >= 0 ? Math.max(1, Math.round(a + b / 60)) : 0; };
  const fila = (p, puesto) => { const id = idJ(p.Player_ID), b = [id, nombre(p.Player), puesto?.[id] || '', p.IsStarter ? 1 : 0], m = min(p.Minutes); if (!m) return [...b, 0, 'COACH']; return [...b, m, p.Points, p.FieldGoalsMade2 + p.FieldGoalsMade3, p.FieldGoalsAttempted2 + p.FieldGoalsAttempted3, p.FieldGoalsMade3, p.FieldGoalsAttempted3, p.FreeThrowsMade, p.FreeThrowsAttempted, p.TotalRebounds, p.Assistances, p.Turnovers, p.Steals, p.BlocksFavour, p.OffensiveRebounds, p.FoulsCommited, p.Plusminus]; };
  const tot = (r) => [r.FieldGoalsMade2 + r.FieldGoalsMade3, r.FieldGoalsAttempted2 + r.FieldGoalsAttempted3, r.FieldGoalsMade3, r.FieldGoalsAttempted3, r.FreeThrowsMade, r.FreeThrowsAttempted, r.OffensiveRebounds, r.TotalRebounds, r.Assistances, r.Steals, r.BlocksFavour, r.Turnovers, r.FoulsCommited];
  const cuartos = (x) => Object.entries(x || {}).filter(([k, v]) => k !== 'Team' && v !== null && v !== '').map(([, v]) => +v || 0);
  // Ficha del partido. puesto: { jugador: 'G' | 'F' | 'C' }
  function caja(o, x, puesto) { for (const [z, i] of [['L', 0], ['V', 1]]) { const s = x.Stats[i]; o[z] = { ...o[z], q: cuartos(x.ByQuarter?.[i]), s: tot(s.totr), j: s.PlayersStats.map((p) => fila(p, puesto)) }; o[z].p = s.totr.Points; } return o; }
  // Partido del calendario
  const cita = (p) => { const e = (z) => ({ id: idE(p[z].club.code) }); return { id: idP(p.season.code, p.gameCode), f: String(p.utcDate).replace(/:00Z$/, 'Z'), t: p.season.year + 1, tipo: p.phaseType.code === 'RS' ? 2 : 3, neutral: p.isNeutralVenue ? 1 : 0, L: e('local'), V: e('road') }; };
  const equipo = (c) => ({ n: c.name, s: c.abbreviatedName || c.name, a: c.tvCode || c.code, i: c.images?.crest || '' });
  // Jugada a jugada resumido, igual que en modelob.js: q = [puntos 1.º, 2.º, 3.º, 4.º, rebotes 1.º, asistencias 1.º]
  const PARTES = ['FirstQuarter', 'SecondQuarter', 'ThirdQuarter', 'ForthQuarter', 'ExtraTime'];
  function jugadas(x) {
    const o = { q: {} }, de = (id) => (o.q[id] ??= [0, 0, 0, 0, 0, 0]), casa = String(x.CodeTeamA).trim();
    PARTES.forEach((k, i) => { for (const p of x[k] || []) { const t = String(p.PLAYTYPE).trim(), id = idJ(p.PLAYER_ID || ''), n = { '2FGM': 2, '3FGM': 3, FTM: 1 }[t]; if (n) { if (id && i < 4) de(id)[i] += n; if (n > 1 && id && !o.pc) o.pc = [String(p.CODETEAM).trim() === casa ? 'L' : 'V', id]; for (const [c, m] of [['a10', 10], ['a20', 20]]) if (!o[c]) { if (p.POINTS_A >= m) o[c] = 'L'; else if (p.POINTS_B >= m) o[c] = 'V'; } } if (!i && id && (t === 'O' || t === 'D')) de(id)[4]++; if (!i && id && t === 'AS') de(id)[5]++; } });
    return o;
  }
  // Marcador en directo (Header). e: 'pre', 'in' o 'post'; falta: parte del partido que queda, de 0 a 1
  function marca(h, f) {
    const L = +h.ScoreA || 0, V = +h.ScoreB || 0, per = /^\d+$/.test(h.Quarter) ? +h.Quarter : /E|OT|X/i.test(h.Quarter || '') ? 5 : 0, [a, b] = String(h.RemainingPartialTime || '0:00').split(':').map(Number), m = (a || 0) + (b || 0) / 60, jug = String(h.GameTime || '').split(':').map(Number), hechos = (jug[0] || 0) + (jug[1] || 0) / 60;
    if (!h.Live) { const fin = L + V > 60 && hechos >= 40 && L !== V && Date.now() - Date.parse(f) > 80 * 6e4; return fin ? { e: 'post', fin: true, t: hechos > 40.01 ? 'Final, con prórroga' : 'Final', falta: 0, L, V } : { e: L + V ? 'in' : 'pre', fin: false, t: L + V ? 'En juego' : '', falta: Math.max(0.0005, 1 - Math.min(40, hechos) / 40), ot: hechos > 40, L, V }; }
    const q = per || Math.min(5, Math.floor(hechos / 10.0001) + 1), falta = q > 4 ? Math.max(0.0005, m / 40) : per ? ((4 - q) * 10 + m) / 40 : Math.max(0.0005, 1 - hechos / 40); return { e: 'in', fin: false, t: q === 2 && !m ? 'Descanso' : `${q > 4 ? 'Prórroga' : q + '.º cuarto'} · ${h.RemainingPartialTime || ''}`, falta, ot: q > 4, L, V };
  }
  globalThis.SPE = { VIVO, API, idE, codE, idP, deP, idJ, idC, nombre, caja, cita, equipo, jugadas, marca, PUESTO: { 1: 'G', 2: 'F', 3: 'C' } };
})();
