// Va el primero. Guarda en datos/espn.json:
//   jug   partidos terminados que football-data aún no trae (tarda uno o dos días), las copas enteras y las estadísticas de las ligas que solo traen goles
//   prox  partidos de las próximas semanas, con cuotas de DraftKings si ya las hay (no gastan créditos)
// Y en datos/envivo.json, qué equipo es cada uno en ESPN, para que la web lea el marcador en directo.
// Uso: node robot/resultados.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mismo } from './actualizar.mjs';
import { TODAS, COPAS_ESPN, eventos, leer, meses, emparejar, nombreCopa } from './espn.mjs';
const DATOS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'datos'), DIAS = 21, DIA = 864e5, ahora = Date.now();
const lee = (f, d) => (existsSync(join(DATOS, f)) ? JSON.parse(readFileSync(join(DATOS, f), 'utf8')) : d);
const X = lee('espn.json', { nombres: {}, jug: {}, prox: [] }), SOLO_GOLES = ['USA', 'BRA', 'MEX', 'ARG', 'JPN'], hoy = new Date(ahora);
const limite = new Date(ahora + DIAS * DIA).toISOString(), iso = new Date(ahora).toISOString(), empezados = new Date(ahora - 4 * 36e5).toISOString();
// Nombres de los equipos de las copas: los mismos que en su liga, para que salga su escudo.
const ESC = JSON.parse(/window\.ESCUDOS = ([\s\S]*?);?\s*$/m.exec(readFileSync(join(DATOS, '..', 'escudos.js'), 'utf8'))[1]).ligas;
const AMERICA = ['ARG', 'BRA', 'MEX', 'USA', 'JPN'], variantes = (l) => Object.entries(ESC).filter(([k]) => k === 'OTR' || (['CL', 'EL', 'ECL'].includes(l) ? !AMERICA.includes(k) : l === 'LIB' ? ['ARG', 'BRA'].includes(k) : false)).flatMap(([, v]) => v);
export const nombresCopa = (l) => { const V = variantes(l), todos = V.flat(); return (n) => { const x = nombreCopa(n, todos), v = V.find((q) => q.includes(x)); return v ? v[0] : n; }; };
export const inicio = (l) => { const a = hoy.getUTCFullYear(), m = hoy.getUTCMonth(); return ['LIB', 'CHI'].includes(l) ? `${a}-02-01` : l === 'AUS' ? `${m >= 7 ? a : a - 1}-10-01` : `${m >= 6 ? a : a - 1}-07-01`; };

// Temporada pasada de las ligas que solo están en ESPN. Se lee una vez al año.
async function anterior(l) {
  const ini = inicio(l), V = (X.previa ??= {}); if (V[l]?.t === ini) return;
  const antes = `${+ini.slice(0, 4) - 1}${ini.slice(4)}`, f = nombresCopa(l), ps = [];
  for (const m of meses(antes, new Date(+new Date(ini) - DIA).toISOString())) for (const p of (await eventos(l, m)).map(leer)) if (p.g && !p.pro && p.d >= antes && p.d < ini) { const { id, eh, ea, nh, na, estado, hc, dk, ...r } = p; ps.push({ ...r, h: f(nh), a: f(na) }); }
  if (ps.length) { V[l] = { t: ini, ps: ps.sort((x, y) => (x.d < y.d ? -1 : 1)) }; console.log(l, ps.length, 'partidos de la temporada pasada'); }
}
// Estadísticas de la temporada pasada de las ligas que en football-data solo traen goles. También una vez al año.
async function anteriorBasica(l) {
  const V = (X.previa ??= {}), D = lee(`liga/${l}.json`, null); if (!D?.previa?.length || V[l]?.t === D.tp) return;
  const ev = []; for (const m of meses(D.previa[0].d, D.previa.at(-1).d)) ev.push(...(await eventos(l, m)).map(leer));
  const xs = ev.filter((p) => p.g && p.s), N = emparejar(xs.map((p) => ({ d: p.d, h: p.eh, a: p.ea, g: p.g })), D.previa), ps = [];
  for (const { d, eh, ea, s, st, c, f, y, rd } of xs) if (N[eh] && N[ea]) { const x = { d, h: N[eh], a: N[ea], s, st, c, f, y, rd }; if (D.previa.some((q) => mismo(q, x))) ps.push(x); }
  if (ps.length) { V[l] = { t: D.tp, ps }; console.log(l, ps.length, 'partidos con estadísticas de', D.previa.length, 'de la temporada pasada'); }
}
const EN = lee('envivo.json', {});
async function una(l) {
  const copa = l in COPAS_ESPN, D = copa ? null : lee(`liga/${l}.json`, null); if (!copa && !D) return [];
  const antes = X.jug[l] || [], completa = copa || SOLO_GOLES.includes(l), desde = copa ? inicio(l) : D.partidos[0]?.d || iso;
  // La primera vez se lee la temporada entera; después, solo los últimos días.
  const ms = meses(completa && !(antes.length && X.listo?.[l] === desde.slice(0, 7)) ? desde : new Date(ahora - 6 * DIA), limite), ev = [];
  for (const m of ms) ev.push(...(await eventos(l, m)).map(leer));
  let nom;
  if (copa) { const f = nombresCopa(l), c = {}; nom = (p, z) => (c[p[z ? 'na' : 'nh']] ??= f(p[z ? 'na' : 'nh'])); }
  else {
    let N = X.nombres[l]?.t === D.temporada ? X.nombres[l].m : null; const ult = D.partidos.at(-1)?.d;
    if (ult && (!N || ev.some((p) => p.d < limite && p.estado !== 'no' && (!N[p.eh] || !N[p.ea])))) {
      const viejos = []; for (const m of meses(Math.max(+new Date(D.partidos[0].d), +new Date(ult) - 95 * DIA), ult)) viejos.push(...(await eventos(l, m)).map(leer));
      N = emparejar(viejos.filter((p) => p.g).map((p) => ({ d: p.d, h: p.eh, a: p.ea, g: p.g })), D.partidos.filter((p) => !p.prov)); X.nombres[l] = { t: D.temporada, m: N };
    }
    nom = (p, z) => N?.[p[z ? 'ea' : 'eh']];
  }
  // Para el marcador en directo: qué equipo nuestro es cada equipo de ESPN.
  EN[l] = { s: TODAS[l], m: Object.assign(copa || X.nombres[l]?.t === D.temporada ? EN[l]?.m || {} : {}, Object.fromEntries(ev.flatMap((p) => [[p.eh, nom(p, 0)], [p.ea, nom(p, 1)]]).filter(([, n]) => n))) };
  const sin = new Set(), jug = new Map(antes.map((p) => [`${p.h}|${p.a}|${p.d.slice(0, 7)}`, p])), prox = [];
  for (const p of ev) {
    if (p.estado === 'no') continue;
    const h = nom(p, 0), a = nom(p, 1); if (!h || !a) { sin.add(`${p.nh}-${p.na}`); continue; }
    // Si ya ha empezado se conserva como estaba, con sus cuotas de antes del partido: la web enseña su marcador en directo.
    if (p.estado === 'juego' || (p.estado === 'pre' && p.d <= iso)) { if (p.d > empezados) prox.push(X.prox.find((q) => q.l === l && q.h === h && q.a === a && q.d.slice(0, 10) === p.d.slice(0, 10)) || { l, d: p.d, h, a }); continue; }
    if (p.estado === 'pre') { if (p.d > iso && p.d < limite) prox.push({ l, d: p.d, h, a, ...(p.hc && { hc: 1 }), ...(p.dk && { dk: p.dk }) }); continue; }
    if (p.pro) continue; // con prórroga no se sabe el marcador de los 90 minutos
    const { id, eh, ea, nh, na, estado, hc, dk, ...r } = p; if (dk) { r.o = dk.o; if (dk.linea === 2.5) r.ou = dk.ou; } jug.set(`${h}|${a}|${p.d.slice(0, 7)}`, { ...r, h, a });
  }
  // De las ligas completas solo hace falta lo que football-data aún no tiene.
  X.jug[l] = [...jug.values()].filter((p) => p.d >= desde && (completa || !D.partidos.some((q) => !q.prov && mismo(q, p)))).sort((x, y) => (x.d < y.d ? -1 : 1));
  (X.listo ??= {})[l] = desde.slice(0, 7);
  console.log(l, X.jug[l].length, 'jugados aquí,', prox.length, 'próximos,', prox.filter((p) => p.dk).length, 'con cuotas', sin.size ? `(sin emparejar: ${[...sin].slice(0, 3).join(', ')})` : '');
  return prox;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const l of ['AUS', 'CHI']) try { await anterior(l); } catch (e) { console.log(l, 'temporada pasada, otro día:', e.message); }
  await Promise.all(SOLO_GOLES.map((l) => anteriorBasica(l).catch((e) => console.log(l, 'temporada pasada, otro día:', e.message))));
  const cola = Object.keys(TODAS), prox = [];
  await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) { const l = cola.shift(); try { prox.push(...await una(l)); } catch (e) { console.log(l, 'sin datos por ahora:', e.message); prox.push(...X.prox.filter((p) => p.l === l && p.d > empezados)); } } }));
  X.prox = prox.sort((a, b) => (a.d < b.d ? -1 : 1)); writeFileSync(join(DATOS, 'espn.json'), JSON.stringify(X)); writeFileSync(join(DATOS, 'envivo.json'), JSON.stringify(EN));
}
