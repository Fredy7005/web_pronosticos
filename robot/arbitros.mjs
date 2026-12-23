// Árbitro de cada partido en las ligas donde football-data.co.uk no lo da. Se guarda en datos/arbitros.json:
//   { liga: { temporada: { 'local|visitante': árbitro } } }
// La temporada 2025/26 sale de transfermarkt-datasets y el principio de la 2026/27 (LaLiga y Serie A), de StatsHub.
// Con una clave gratuita de football-data.org (variable FOOTBALL_DATA_KEY) se actualiza solo, con una petición por liga.
// Sin clave no hace nada: el modelo sigue funcionando, sin contar el árbitro en los partidos en los que no se sabe.
// Uso: node robot/arbitros.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const DATOS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'datos');
const lee = (f, d) => { try { return JSON.parse(readFileSync(join(DATOS, f), 'utf8')); } catch { return d; } };
const COMP = { SP1: 'PD', I1: 'SA', D1: 'BL1', F1: 'FL1', N1: 'DED', P1: 'PPL' };

const trozos = (s) => [...new Set(s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').split(' ').filter((z) => z.length > 1 && !['de', 'da', 'di', 'la', 'del', 'van', 'der', 'dr'].includes(z)))];
// El mismo árbitro sale con nombres distintos según la fuente («Isidro Diaz de Mera Escuderos», «Isidro Díaz de Mera»): se usa el que ya teníamos.
export function mismoArbitro(nombre, conocidos) {
  if (conocidos.includes(nombre)) return nombre;
  const a = trozos(nombre), c = conocidos.filter((v) => { const b = trozos(v), [k, g] = a.length <= b.length ? [a, b] : [b, a]; return k.length > 1 && k.every((z) => g.includes(z)); });
  const igual = c.filter((v) => trozos(v).length === a.length); return (igual.length === 1 ? igual[0] : c.length === 1 ? c[0] : null) || nombre;
}
export function ponArbitros(A, liga, temporada, ps) { const x = A[liga]?.[temporada]; if (x) for (const p of ps) { const a = x[`${p.h}|${p.a}`]; if (a && !p.ar) p.ar = a; } return ps; }

// Qué equipo es cada uno: se aprende de los partidos jugados el mismo día con el mismo marcador, sin depender de cómo se escriba.
export function equiposPorResultado(suyos, nuestros) {
  const V = {}, dia = (d) => Math.floor(new Date(d) / 864e5);
  for (const m of suyos) { const g = m.score?.fullTime; if (m.status !== 'FINISHED' || g?.home == null) continue; for (const p of nuestros) if (Math.abs(dia(p.d) - dia(m.utcDate)) < 2 && p.g[0] === g.home && p.g[1] === g.away) for (const [k, e] of [[m.homeTeam.id, p.h], [m.awayTeam.id, p.a]]) (V[k] ??= {})[e] = (V[k][e] || 0) + 1; }
  const R = {}; for (const k in V) { const x = Object.entries(V[k]).sort((a, b) => b[1] - a[1]); if (x[0][1] >= 3 && x[0][1] > (x[1]?.[1] || 0)) R[k] = x[0][0]; }
  const n = Object.values(R); for (const k in R) if (n.filter((e) => e === R[k]).length > 1) delete R[k]; return R;
}
export function leeArbitros(suyos, nuestros, conocidos) {
  const E = equiposPorResultado(suyos, nuestros), R = {}, saben = [...conocidos];
  for (const m of suyos) { const h = E[m.homeTeam?.id], a = E[m.awayTeam?.id], r = (m.referees || []).find((x) => x.type === 'REFEREE')?.name; if (!h || !a || !r) continue; const n = mismoArbitro(r, saben); if (!saben.includes(n)) saben.push(n); R[`${h}|${a}`] = n; }
  return R;
}

async function principal() {
  const clave = process.env.FOOTBALL_DATA_KEY; if (!clave) { console.log('Sin clave de football-data.org: no se piden árbitros'); return; }
  const A = lee('arbitros.json', {}), F = lee('fuerzas.json', {}), base = process.env.FOOTBALL_DATA_URL || 'https://api.football-data.org/v4';
  for (const [l, c] of Object.entries(COMP)) {
    const D = lee(`liga/${l}.json`, null); if (!D?.partidos.length) continue; const anio = +D.temporada.slice(0, 4), t = D.temporada.slice(2, 4) + D.temporada.slice(5, 7);
    try {
      const r = await fetch(`${base}/competitions/${c}/matches?season=${anio}`, { headers: { 'X-Auth-Token': clave }, signal: AbortSignal.timeout(30000) }); if (!r.ok) { console.warn(l, 'football-data.org contesta', r.status); if ([401, 403, 429].includes(r.status)) break; continue; }
      const conocidos = [...new Set([...Object.keys(F[l]?.A || {}), ...Object.values(A[l] || {}).flatMap(Object.values)])], x = leeArbitros((await r.json()).matches || [], D.partidos, conocidos);
      Object.assign(((A[l] ??= {})[t] ??= {}), x); console.log(l, Object.keys(x).length, 'partidos con árbitro');
    } catch (e) { console.warn(l, e.message); }
    await new Promise((s) => setTimeout(s, 7000)); // el plan gratuito deja 10 peticiones por minuto
  }
  for (const l in A) for (const t of Object.keys(A[l]).sort().slice(0, -2)) delete A[l][t]; // solo hacen falta dos temporadas
  writeFileSync(join(DATOS, 'arbitros.json'), JSON.stringify(A));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await principal();
