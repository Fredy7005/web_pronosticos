// Se ejecuta después de los demás robots. Prepara:
//   datos/proximos.json     partidos de las próximas semanas que aún no tienen cuotas, con los goles que espera el modelo
//   datos/pronosticos.json  las opciones más probables de cada próximo partido y cuánto ha acertado el modelo esta temporada
// El calendario sale de datos/espn.json (resultados.mjs). No se conecta a nada.
// Uso: node robot/pronosticos.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../coeficientes.js';
import '../modelo.js';
import { slug } from './actualizar.mjs';
import { prepara, GRUPO } from './copas.mjs';
import { ponArbitros } from './arbitros.mjs';
import { registro, PT_MIN } from './registro.mjs';
const S = globalThis.SPM, DATOS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'datos');
const lee = (f, d) => { try { return JSON.parse(readFileSync(join(DATOS, f), 'utf8')); } catch (e) { if (d === undefined) throw e; return d; } };
const guarda = (f, x) => writeFileSync(join(DATOS, f), JSON.stringify(x));
const ahora = Date.now();
const r3 = (n) => Math.round(n * 1e3) / 1e3;
const LIGA = {}; for (const f of readdirSync(join(DATOS, 'liga'))) LIGA[f.slice(0, -5)] = lee(`liga/${f}`);
const I = lee('indice.json');

// ---------- calendario ----------
const CO = lee('copas.json', null), copa = CO && prepara(CO, LIGA, Object.fromEntries(Object.keys(GRUPO).filter((l) => LIGA[l]).map((l) => [l, LIGA[l].partidos])));
let cal = lee('espn.json', { prox: [] }).prox.map(({ dk, ...p }) => ({ i: `${p.l}-${p.d.slice(0, 10).replace(/-/g, '')}-${slug(p.h)}-${slug(p.a)}`, ...p }));
const ARB = lee('arbitros.json', {}); for (const p of cal) { const T = LIGA[p.l]?.temporada; if (/^\d{4}\/\d\d$/.test(T || '')) ponArbitros(ARB, p.l, T.slice(2, 4) + T.slice(5), [p]); }
const conCuotas = new Set(I.proximos.map((p) => `${p.l}|${p.h}|${p.a}`));
cal = cal.filter((p) => p.d > new Date(ahora - 4 * 36e5).toISOString() && !conCuotas.has(`${p.l}|${p.h}|${p.a}`)).map((p) => { const g = LIGA[p.l] && (copa && GRUPO[p.l] ? copa(p.l, p) : S.golesPropios(LIGA[p.l], p)); return g && { ...p, lam: g.map(r3), ...(copa && GRUPO[p.l] && { ce: copa.cuentas(p.l, p, g) }) }; }).filter(Boolean).sort((a, b) => (a.d < b.d ? -1 : 1));

// ---------- opciones de cada próximo partido ----------
const FRANJAS = [[0.715, 0.87], [0.6, 0.715], [0.5, 0.6]]; // la más probable de cada franja, para poder elegir por cuota
const NOMBRE_J = { gol: ['marca', 'marca 2 o más'], asis: ['da una asistencia'], part: ['marca o asiste', '2 o más entre goles y asistencias'], tiro: ['1 o más tiros', '2 o más tiros', '3 o más tiros'], puerta: ['1 o más tiros a puerta', '2 o más tiros a puerta'], falta: ['1 o más faltas', '2 o más faltas', '3 o más faltas'], recibe: ['recibe 1 o más faltas', 'recibe 2 o más faltas', 'recibe 3 o más faltas'], amar: ['ve amarilla'], par: ['2 o más paradas', '3 o más paradas', '4 o más paradas'] };
const JUG = {}, jugs = (l) => (JUG[l] ??= existsSync(join(DATOS, `jugadores/${l}.json`)) ? { ...lee(`jugadores/${l}.json`), car: lee(`carrera/${l}.json`, null) } : { eq: {} });
// Ajuste por jugadores: el de los partidos terminados no se toca; el de los que vienen se rehace en cada pasada
mkdirSync(join(DATOS, 'ajuste'), { recursive: true });
for (const l in LIGA) if (jugs(l).car && !GRUPO[l]) { // en las copas no mejora: hay pocos partidos de cada equipo
  const F = lee(`ajuste/${l}.json`, null), J = F?.t === LIGA[l].temporada ? F : { t: LIGA[l].temporada, p: {} }, fin = new Set(LIGA[l].partidos.map((p) => p.i)), prox = [...I.proximos, ...cal].filter((p) => p.l === l && !fin.has(p.i)), hay = new Set([...fin, ...prox.map((p) => p.i)]);
  for (const i in J.p) if (!hay.has(i)) delete J.p[i];
  for (const p of [...LIGA[l].partidos.filter((p) => !(p.i in J.p)), ...prox.filter((p) => +new Date(p.d) > ahora || !(p.i in J.p))]) { const a = S.ajusteEquipos(jugs(l), p); J.p[p.i] = a || 0; }
  guarda(`ajuste/${l}.json`, J); LIGA[l].aj = J.p;
}
const c85 = {}, gm = {}, ps = []; // gm: goles que espera nuestro modelo en los partidos con cuotas, para juntarlos con ellas en las listas
for (const p of [...I.proximos, ...cal]) {
  const M = S.partido(LIGA[p.l] || null, p); if (!M) continue;
  if (!M.propio && M.n) gm[p.i] = [r3(M.n.lh), r3(M.n.la)];
  if (M.c.c) c85[p.i] = r3(S.total(M.c.c, 8.5));
  const ops = S.opciones(M, p);
  if (LIGA[p.l]) for (const { e, js } of S.calcJugadores(jugs(p.l), p, M)) for (const j of js) if (j.pt >= PT_MIN) for (const k in j.P) j.P[k].x.forEach((x, n) => ops.push({ f: 'Jugadores', t: `${j.n} (${e === p.h ? '{H}' : '{A}'}): ${NOMBRE_J[k][n]}`, x }));
  const o = [];
  S.FAM.forEach((f, fi) => { const xs = ops.filter((y) => y.f === f).sort((a, b) => b.x - a.x); for (const [a, b] of FRANJAS) { const y = xs.find((z) => z.x >= a && z.x < b); if (y) o.push([fi, y.t, r3(y.x)]); } });
  const q = { i: p.i, l: p.l, d: p.d, h: p.h, a: p.a, pr: M.pr.map(r3), o }; if (M.propio) q.e = 1; if (p.hc) q.hc = 1; ps.push(q);
}
ps.sort((a, b) => (a.d < b.d ? -1 : 1));

// ---------- cuánto acierta ----------
// Cada partido terminado se calcula solo con lo que se sabía antes de jugarlo.
const fia = {}, duelo = { n: 0, m: [0, 0, 0, 0], c: [0, 0, 0, 0] }; let n = 0; // duelo: nuestro modelo contra las cuotas, en los mismos partidos
for (const D of Object.values(LIGA)) for (const p of D.partidos) {
  const M = S.partido(D, p); if (!M) continue; n++;
  if (M.n && M.casas?.over != null) { // acierto y fallo (logaritmo) en 1X2 y en más/menos de 2,5
    const i = '1X2'.indexOf(S.signo(p.g)), mas = p.g[0] + p.g[1] > 2; duelo.n++;
    for (const [k, pr, o] of [['m', [M.n.h, M.n.x, 1 - M.n.h - M.n.x], M.n.mas(2.5)], ['c', M.casas.pr, M.casas.over]]) { const z = duelo[k]; z[0] += pr.indexOf(Math.max(...pr)) === i; z[1] -= Math.log(pr[i]); z[2] += (o > 0.5) === mas; z[3] -= Math.log(mas ? o : 1 - o); }
  }
  for (const o of S.opciones(M, p)) {
    if (o.ok === undefined || o.x < 0.5) continue;
    const q = (fia[o.f] ??= { n: 0, x: 0, ok: 0, b: [0, 0, 0, 0, 0].map(() => [0, 0, 0]) }), b = q.b[Math.min(4, Math.floor(o.x * 10) - 5)];
    q.n++; q.x += o.x; q.ok += +o.ok; b[0]++; b[1] += o.x; b[2] += +o.ok;
  }
}
// Jugadores: los que salieron de titulares, con lo que se sabía antes de cada partido. Uno de cada tres partidos, para no tardar
const fiaJ = {}; for (const l in LIGA) if (jugs(l).v) for (const p of LIGA[l].partidos.filter((_, i) => i % 3 === 0)) for (const { js } of S.calcJugadores(jugs(l), p, S.partido(LIGA[l], p), true)) for (const j of js) if (j.titular) for (const [k, P] of Object.entries(j.P)) if (P.real !== null) P.x.forEach((x, i) => {
  if (x < 0.2) return; const ok = +(P.real >= S.MJ[k].l[i]), q = (fiaJ[k] ??= { n: 0, x: 0, ok: 0, b: [0, 0, 0, 0].map(() => [0, 0, 0]) }), b = q.b[Math.min(3, Math.floor(x * 5) - 1)]; q.n++; q.x += x; q.ok += ok; b[0]++; b[1] += x; b[2] += ok;
});
for (const q of [...Object.values(fia), ...Object.values(fiaJ)]) { q.x = r3(q.x); for (const b of q.b) b[1] = r3(b[1]); }
guarda('proximos.json', { cal, c85, gm });
let reg = null; try { reg = registro({ S, lee, guarda, LIGA, jugs, ps, prox: [...I.proximos, ...cal], ahora }); } catch (e) { console.log('registro:', e.message); }
guarda('pronosticos.json', { reg, actualizado: new Date(ahora).toISOString(), ps, partidos: n, fia, fiaJ, duelo: { n: duelo.n, m: duelo.m.map((x) => r3(x / duelo.n)), c: duelo.c.map((x) => r3(x / duelo.n)) } });
console.log(cal.length, 'partidos sin cuotas todavía,', ps.length, 'con pronóstico,', n, 'partidos comprobados');
