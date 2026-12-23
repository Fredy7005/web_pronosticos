// Lectura de los partidos de ESPN: resultado, descanso, estadísticas y cuotas, todo en una sola petición por liga y mes.
// Son los datos abiertos de su web, no un servicio oficial para terceros: podrían cambiar o cerrarse.
import { ESPN, pide, emparejar } from './jugadores.mjs';
import { emparejar as porNombre } from './actualizar.mjs';
export { emparejar };
export const COPAS_ESPN = { CL: 'uefa.champions', EL: 'uefa.europa', ECL: 'uefa.europa.conf', LIB: 'conmebol.libertadores', AUS: 'aus.1', CHI: 'chi.1' };
export const TODAS = { ...ESPN, ...COPAS_ESPN };
export const mes = (t) => new Date(t).toISOString().slice(0, 7).replace('-', '');
export function meses(desde, hasta) { const r = [], f = new Date(new Date(desde).toISOString().slice(0, 7) + '-01T00:00Z'); while (f <= new Date(hasta)) { r.push(mes(f)); f.setUTCMonth(f.getUTCMonth() + 1); } return r; }
const memo = {};
export const eventos = (l, m) => (memo[l + m] ??= pide(`${TODAS[l]}/scoreboard?dates=${m}&limit=400`).then((r) => r.events || []));
const lado = (e, x) => e.competitions[0].competitors.find((c) => c.homeAway === x);
const decimal = (x) => { const n = parseFloat(String(x?.odds ?? x?.moneyLine ?? x ?? '').replace('EVEN', '100')); return Number.isFinite(n) && Math.abs(n) >= 100 ? Math.round((n > 0 ? 1 + n / 100 : 1 - 100 / n) * 1000) / 1000 : null; };
// Cuotas de DraftKings que ESPN enseña con cada partido. No gastan créditos.
export function cuotasDe(e) {
  const o = (e.competitions[0].odds || []).find((x) => x && (x.moneyline || x.homeTeamOdds)); if (!o) return null;
  const v = (k, alt) => decimal(o.moneyline?.[k]?.close) || decimal(o.moneyline?.[k]?.open) || decimal(alt);
  const t = [v('home', o.homeTeamOdds?.moneyLine), v('draw', o.drawOdds?.moneyLine), v('away', o.awayTeamOdds?.moneyLine)], s = t.reduce((x, c) => x + 1 / c, 0);
  if (!t.every(Boolean) || s < 0.98 || s > 1.25) return null;
  const r = { o: t }, T = (k) => o.total?.[k]?.close || o.total?.[k]?.open, n = parseFloat(String(T('over')?.line ?? o.overUnder ?? '').replace(/[^\d.]/g, '')), ou = [decimal(T('over')) || decimal(o.overOdds), decimal(T('under')) || decimal(o.underOdds)];
  if (ou.every(Boolean) && n) { r.ou = ou; r.linea = n; }
  return r;
}
export function leer(e) { // evento de ESPN → partido con los campos de la web
  const h = lado(e, 'home'), a = lado(e, 'away'), T = e.status.type, p = { id: e.id, d: new Date(e.date).toISOString().slice(0, 16) + 'Z', eh: h.team.id, ea: a.team.id, nh: h.team.displayName, na: a.team.displayName };
  if (e.competitions[0].timeValid === false) p.hc = 1;
  const q = cuotasDe(e); if (q) p.dk = q;
  p.estado = T.completed ? 'fin' : /POSTPONED|CANCELED|ABANDONED|SUSPENDED/.test(T.name) ? 'no' : T.state === 'pre' ? 'pre' : 'juego';
  if (p.estado !== 'fin') return p;
  p.g = [+h.score, +a.score]; if (T.name === 'STATUS_FINAL_PEN' || T.name === 'STATUS_FINAL_AET') p.pro = 1; // prórroga: el marcador no es el de los 90 minutos
  const st = (c, k) => { const v = c.statistics?.find((x) => x.name === k)?.displayValue; return v === undefined ? null : +v; };
  for (const [k, n] of [['s', 'totalShots'], ['st', 'shotsOnTarget'], ['c', 'wonCorners'], ['f', 'foulsCommitted']]) { const v = [st(h, n), st(a, n)]; if (v.every(Number.isFinite)) p[k] = v; }
  if (!p.s || p.s[0] + p.s[1] < 5) for (const k of ['s', 'st', 'c', 'f']) delete p[k]; // sin estadísticas de verdad
  const ds = e.competitions[0].details;
  if (ds?.length) {
    const cuenta = (f) => [p.eh, p.ea].map((id) => ds.filter((x) => f(x) && String(x.team?.id) === String(id)).length), min = (x) => parseInt(x.clock?.displayValue, 10);
    if (p.s) { p.y = cuenta((x) => x.yellowCard && !x.redCard); p.rd = cuenta((x) => x.redCard); }
    const goles = ds.filter((x) => x.scoringPlay && !x.shootout), t = [p.eh, p.ea].map((id) => goles.filter((x) => String(x.team?.id) === String(id)).length);
    if (t[0] === p.g[0] && t[1] === p.g[1]) p.ht = [p.eh, p.ea].map((id) => goles.filter((x) => String(x.team?.id) === String(id) && min(x) <= 45).length);
  } else if (p.g[0] + p.g[1] === 0) p.ht = [0, 0];
  return p;
}
// Nombre de la web de cada equipo de una copa, según la lista de escudos.
// Equipos distintos que comparten parte del nombre, y nombres que ESPN escribe de otra forma.
const APARTE = new Set(['AEK Larnaca', 'Aris Limassol', 'Apollon Limassol', 'Independiente del Valle', 'Independiente Santa Fe', 'Independiente Petrolero', 'Independiente Medellín', 'Unión Española']);
const OTRO = { 'Athletic Club': 'Ath Bilbao', '1. FC Union Berlin': 'Union Berlin', '1. FC Heidenheim 1846': 'Heidenheim', 'FC Cologne': 'FC Koln', 'Cercle Brugge KSV': 'Cercle Brugge' };
export const nombreCopa = (n, lista) => (APARTE.has(n) ? n : OTRO[n] && lista.includes(OTRO[n]) ? OTRO[n] : porNombre(n, lista) || n);
