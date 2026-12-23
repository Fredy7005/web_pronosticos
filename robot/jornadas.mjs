// Prepara datos/jornadas/<liga>.json: en qué jornada va cada partido ("local|visitante": [[jornada, fecha], ...]).
// El calendario no cambia durante la temporada, así que cada liga se baja una sola vez por temporada.
// Uso: node robot/jornadas.mjs [cuántas ligas lentas como mucho en esta pasada]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const RAIZ = join(dirname(dirname(fileURLToPath(import.meta.url))), 'datos'), MAX = +(process.argv[2] ?? 1);
const lee = (f) => JSON.parse(readFileSync(join(RAIZ, f), 'utf8'));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// fixturedownload.com y openfootball: temporada entera de una vez. thesportsdb.com: jornada a jornada y despacio (corta a las 10 peticiones seguidas).
const RAPIDAS = { SP1: 'la-liga', E0: 'epl', E1: 'championship', I1: 'serie-a', D1: 'bundesliga', F1: 'ligue-1', F2: 'ligue-2', N1: 'eredivisie', P1: 'primeira-liga', T1: 'super-lig', SC0: 'scottish-premiership', USA: 'mls', BRA: 'openfootball' };
const LENTAS = { E2: 4396, ARG: 4406, MEX: 4350, E3: 4397, EC: 4590, SC1: 4395, SP2: 4400, B1: 4338, G1: 4336, I2: 4394, D2: 4399, SC2: 4669, SC3: 4670, JPN: 4633 };

async function rapida(n, t) {
  if (n === 'openfootball') {
    const r = await fetch(`https://raw.githubusercontent.com/openfootball/football.json/master/${t.slice(0, 4)}/br.1.json`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return (await r.json()).matches.map((x) => ({ j: +x.round.replace(/\D/g, ''), d: x.date, h: x.team1, a: x.team2, g: x.score?.ft || null }));
  }
  const r = await fetch(`https://fixturedownload.com/feed/json/${n}-${t.slice(0, 4)}`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.json()).map((x) => ({ j: x.RoundNumber, d: x.DateUtc.slice(0, 10), h: x.HomeTeam, a: x.AwayTeam, g: x.HomeTeamScore == null ? null : [x.HomeTeamScore, x.AwayTeamScore] }));
}
async function lenta(id, t) {
  const temp = t.length > 4 ? `${t.slice(0, 4)}-${+t.slice(0, 4) + 1}` : t, ev = [];
  let vacias = 0;
  for (let j = 1; j <= 50 && vacias < 2; j++) {
    await espera(9500);
    const u = `https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${id}&r=${j}&s=${temp}`;
    let r = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (r.status === 429) { await espera(120000); r = await fetch(u, { signal: AbortSignal.timeout(20000) }); }
    if (!r.ok) throw new Error('HTTP ' + r.status + ' en la jornada ' + j);
    const xs = (await r.json()).events || [];
    vacias = xs.length ? 0 : vacias + 1;
    for (const x of xs) ev.push({ j, d: x.dateEvent, h: x.strHomeTeam, a: x.strAwayTeam, g: x.intHomeScore == null || x.intHomeScore === '' ? null : [+x.intHomeScore, +x.intAwayScore] });
  }
  return ev;
}
const dias = (a, b) => Math.abs(new Date(a.slice(0, 10)) - new Date(b.slice(0, 10))) / 864e5;
// Los nombres de los equipos cambian de una fuente a otra: se emparejan por fecha y marcador.
function emparejar(ev, ps) {
  const v = {}, suma = (x, y) => { (v[x] ??= {})[y] = (v[x][y] || 0) + 1; };
  for (const e of ev) if (e.g) for (const p of ps) if (p.g[0] === e.g[0] && p.g[1] === e.g[1] && dias(p.d, e.d) <= 1) { suma(e.h, p.h); suma(e.a, p.a); }
  const M = {}, usado = new Set();
  const pares = Object.entries(v).flatMap(([x, o]) => Object.entries(o).map(([y, n]) => [x, y, n])).sort((a, b) => b[2] - a[2]);
  for (const [x, y] of pares) if (!M[x] && !usado.has(y)) { M[x] = y; usado.add(y); }
  return M;
}
mkdirSync(join(RAIZ, 'jornadas'), { recursive: true });
let lentas = 0;
async function una(l) {
  const D = lee(`liga/${l}.json`), f = `jornadas/${l}.json`, eq = new Set(D.partidos.flatMap((p) => [p.h, p.a])).size;
  if (existsSync(join(RAIZ, f)) && lee(f).t === D.temporada) return;
  if (D.partidos.length < eq * 1.5) return; // hacen falta unas jornadas jugadas para reconocer a los equipos
  if (LENTAS[l] && ++lentas > MAX) return;
  try {
    const ev = await (LENTAS[l] ? lenta(LENTAS[l], D.temporada) : rapida(RAPIDAS[l], D.temporada)), M = emparejar(ev, D.partidos), p = {};
    // En Argentina la fuente mete los octavos en la jornada 16: si un equipo ya jugó esa jornada en ese torneo, el partido no es de liga regular.
    if (l === 'ARG') { const ya = new Set(), k = (e, x) => [e.j, +e.d.slice(5, 7) > 6, x].join(); ev.sort((x, y) => x.d.localeCompare(y.d)); for (const e of ev.splice(0)) if (!ya.has(k(e, e.h)) && !ya.has(k(e, e.a))) { ya.add(k(e, e.h)).add(k(e, e.a)); ev.push(e); } }
    for (const e of ev) if (M[e.h] && M[e.a]) (p[`${M[e.h]}|${M[e.a]}`] ??= []).push([e.j, e.d]);
    const bien = D.partidos.filter((x) => (p[`${x.h}|${x.a}`] || []).some((y) => dias(y[1], x.d) <= 3)).length / D.partidos.length;
    console.log(l, ev.length, 'partidos,', Object.keys(M).length, 'de', eq, 'equipos,', Math.round(bien * 100) + ' % encontrados');
    if (bien < 0.7) return;
    writeFileSync(join(RAIZ, f), JSON.stringify({ t: D.temporada, p }));
  } catch (e) { console.log(l, 'sin jornadas por ahora:', e.message); }
}
const ligas = readdirSync(join(RAIZ, 'liga')).map((x) => x.slice(0, -5));
await Promise.all([RAPIDAS, LENTAS].map(async (grupo) => { for (const l of Object.keys(grupo)) if (ligas.includes(l)) await una(l); }));
