// Prepara datos/jugadores/<liga>.json: lo que hizo cada jugador en los últimos partidos de liga de su equipo.
// Cada partido se baja una única vez, y una liga sin partidos nuevos no se consulta.
// Fuente: los datos abiertos de la web de ESPN (no es un servicio oficial para terceros: podría cambiar o cerrarse).
// Uso: node robot/jugadores.mjs [ligas separadas por comas]
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const DATOS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'datos');
const API = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const PARTIDOS = 60, MAX_POR_PASADA = 1200; // últimos partidos por equipo (toda la temporada); tope de descargas por pasada
export const ESPN = { SP1: 'esp.1', SP2: 'esp.2', E0: 'eng.1', E1: 'eng.2', E2: 'eng.3', E3: 'eng.4', I1: 'ita.1', I2: 'ita.2', D1: 'ger.1', D2: 'ger.2', F1: 'fra.1', F2: 'fra.2', N1: 'ned.1', P1: 'por.1', B1: 'bel.1', T1: 'tur.1', G1: 'gre.1', SC0: 'sco.1', SC1: 'sco.2', USA: 'usa.1', BRA: 'bra.1', MEX: 'mex.1', ARG: 'arg.1', JPN: 'jpn.1' };
// Las que además tienen estadísticas de jugadores. League One y League Two escocesas, National League y Corea no las tienen.
const CON_JUGADORES = { ...ESPN, CL: 'uefa.champions', EL: 'uefa.europa', ECL: 'uefa.europa.conf', LIB: 'conmebol.libertadores', AUS: 'aus.1', CHI: 'chi.1' };
const CAMPOS = ['totalGoals', 'goalAssists', 'totalShots', 'shotsOnTarget', 'foulsCommitted', 'foulsSuffered', 'yellowCards', 'redCards', 'saves'];

const lee = (f) => JSON.parse(readFileSync(join(DATOS, f), 'utf8'));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export async function pide(u) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(API + u, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      if (i > 1 || r.status < 429) throw new Error('HTTP ' + r.status);
    } catch (e) { if (i > 1 || /HTTP 4/.test(e.message)) throw e; }
    await espera(3000 * (i + 1));
  }
}
const dias = (a, b) => Math.abs(new Date(a.slice(0, 10)) - new Date(b.slice(0, 10))) / 864e5;
// Los nombres de los equipos no coinciden con los de la web: se emparejan por fecha y marcador.
export function emparejar(ev, ps) {
  const v = {}, suma = (x, y) => { (v[x] ??= {})[y] = (v[x][y] || 0) + 1; }, M = {}, usado = new Set();
  for (const e of ev) for (const p of ps) if (p.g[0] === e.g[0] && p.g[1] === e.g[1] && dias(p.d, e.d) <= 1) { suma(e.h, p.h); suma(e.a, p.a); }
  const pares = Object.entries(v).flatMap(([x, o]) => Object.entries(o).map(([y, n]) => [x, y, n])).sort((a, b) => b[2] - a[2]);
  for (const [x, y] of pares) if (!M[x] && !usado.has(y)) { M[x] = y; usado.add(y); }
  return M;
}
const minuto = (p) => { const m = /(\d+)/.exec((p.plays || []).find((x) => x.substitution)?.clock?.displayValue || ''); return m ? Math.min(90, +m[1]) : null; };
export function leerJugadores(resumen) {
  return (resumen.rosters || []).map((r) => ({
    id: r.team.id,
    j: (r.roster || []).filter((p) => p.athlete?.id && p.stats?.length).map((p) => {
      const s = Object.fromEntries(p.stats.map((x) => [x.name, x.value])), cambio = minuto(p);
      const min = p.starter ? (p.subbedOut ? cambio ?? 70 : 90) : p.subbedIn ? 90 - (cambio ?? 70) : 0;
      return { id: p.athlete.id, n: p.athlete.displayName, p: p.position?.abbreviation || '', tit: p.starter ? 1 : 0, min: min || (p.subbedIn ? 1 : 0), s: CAMPOS.map((c) => Math.max(0, s[c] || 0)) };
    })
  }));
}

let bajados = 0;
async function una(l, EN) {
  const f = `jugadores/${l}.json`, D = lee(`liga/${l}.json`);
  const T = existsSync(join(DATOS, f)) ? lee(f) : { t: '', v: [], eq: {} };
  if (T.t !== D.temporada) Object.assign(T, { t: D.temporada, v: [], eq: {}, n: 0 });
  if (T.n === D.partidos.length) return; // nada nuevo desde la última vez
  const meses = [...new Set(D.partidos.map((p) => p.d.slice(0, 7).replace('-', '')))], ev = [];
  for (const m of meses) for (const e of (await pide(`${CON_JUGADORES[l]}/scoreboard?dates=${m}&limit=400`)).events || []) {
    if (!e.status.type.completed || dias(e.date, D.partidos[0].d) > 1 && e.date < D.partidos[0].d) continue; // ni sin acabar ni de antes de esta temporada
    const c = e.competitions[0].competitors, h = c.find((x) => x.homeAway === 'home'), a = c.find((x) => x.homeAway === 'away');
    ev.push({ id: e.id, d: e.date, h: h.team.id, a: a.team.id, g: [+h.score, +a.score] });
  }
  ev.sort((x, y) => (x.d < y.d ? -1 : 1));
  const M = { ...emparejar(ev, D.partidos), ...EN[l]?.m }, hechos = new Set(T.v), cuenta = {}, faltan = [];
  // De lo más nuevo a lo más viejo, hasta tener los últimos partidos de cada equipo.
  for (const e of [...ev].reverse()) {
    if (!M[e.h] || !M[e.a]) continue;
    const quiere = [e.h, e.a].some((x) => (cuenta[x] || 0) < PARTIDOS);
    for (const x of [e.h, e.a]) cuenta[x] = (cuenta[x] || 0) + 1;
    if (quiere && !hechos.has(e.id)) faltan.push(e);
  }
  let malos = 0; const cola = [...faltan], listos = [];
  await Promise.all([1, 2, 3, 4].map(async () => {
    while (cola.length && bajados < MAX_POR_PASADA && malos < 5) {
      const e = cola.shift(); bajados++;
      try { listos.push([e, leerJugadores(await pide(`${CON_JUGADORES[l]}/summary?event=${e.id}`))]); } catch { malos++; }
      await espera(120);
    }
  }));
  for (const [e, rs] of listos) {
    T.v.push(e.id);
    for (const r of rs) {
      const casa = r.id === e.h ? 1 : 0, eq = M[r.id], rival = M[casa ? e.a : e.h];
      if (!eq) continue;
      const E = (T.eq[eq] ??= { d: [], j: {} }); E.d.push(e.d);
      for (const p of r.j) {
        const J = (E.j[p.id] ??= { n: p.n, p: '', u: '', m: [] });
        if (e.d > J.u) { J.u = e.d; J.n = p.n; }
        if (p.p && p.p !== 'SUB') J.p = p.p;
        if (p.min) J.m.push([e.d.slice(0, 10), rival, casa, p.min, p.tit, ...p.s]);
      }
    }
  }
  for (const E of Object.values(T.eq)) {
    E.d = E.d.sort().slice(-PARTIDOS);
    for (const [id, J] of Object.entries(E.j)) { J.m.sort((x, y) => (x[0] < y[0] ? -1 : 1)); J.m = J.m.filter((x) => x[0] >= E.d[0].slice(0, 10)); if (!J.m.length) delete E.j[id]; }
  }
  T.n = cola.length || malos ? 0 : D.partidos.length;
  writeFileSync(join(DATOS, f), JSON.stringify(T));
  console.log(l, 'equipos', Object.keys(M).length, 'nuevos', listos.length, 'fallos', malos, 'pendientes', cola.length, Math.round(JSON.stringify(T).length / 1024) + ' KB');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(join(DATOS, 'jugadores'), { recursive: true });
  const ligas = process.argv[2] ? process.argv[2].split(',') : Object.keys(CON_JUGADORES), EN = existsSync(join(DATOS, 'envivo.json')) ? lee('envivo.json') : {};
  for (const l of ligas) if (CON_JUGADORES[l] && existsSync(join(DATOS, `liga/${l}.json`))) await una(l, EN).catch((e) => console.log(l, 'sin jugadores por ahora:', e.message));
  // Lista de ligas con datos, para que la web no pida archivos que no existen.
  writeFileSync(join(DATOS, 'jugadores', 'ligas.json'), JSON.stringify(readdirSync(join(DATOS, 'jugadores')).filter((f) => f !== 'ligas.json').map((f) => f.slice(0, -5))));
}
