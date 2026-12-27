// Guarda cada pronóstico antes de que empiece el partido y no lo vuelve a tocar. Al acabar, apunta si se cumplió.
//   datos/elegidos.json  jugadores elegidos de cada partido, para la pestaña «Elegidos»
//   datos/registro.json  las opciones de equipo que se enseñaban
// Lo llama robot/pronosticos.mjs. No pide nada a internet.
const DIA = 864e5, ANTES = 3, GUARDA = 14, r3 = (n) => Math.round(n * 1e3) / 1e3;
export const BANDAS = [[0.67, 0.8], [0.5, 0.67], [0.33, 0.5], [0.2, 0.33]]; // cuota justa 1,25-1,50 · 1,50-2 · 2-3 · 3-5
export const PT_MIN = 0.8; // se elige solo a quien sale de titular 8 de cada 10 veces o más

// Los tres mejores de cada franja: jugadores distintos y como mucho dos del mismo mercado. [id, nombre, 0 local 1 visitante, mercado, línea, probabilidad si es titular, probabilidad de serlo, puesto]
export function elige(S, eqs, p) {
  const xs = eqs.flatMap(({ e, js }) => js.filter((j) => j.pt >= PT_MIN).flatMap((j) => Object.entries(j.P).filter(([k]) => k !== 'par').flatMap(([k, q]) => q.x.map((x, i) => [j.id, j.n, e === p.h ? 0 : 1, k, S.MJ[k].l[i], r3(x), r3(j.pt), j.l]))));
  return BANDAS.flatMap(([a, b]) => {
    const r = [], mer = {}; for (const o of xs.filter((o) => o[5] >= a && o[5] < b).sort((u, v) => v[5] * v[6] - u[5] * u[6])) { if (r.length === 3) break; if (r.some((q) => q[0] === o[0]) || (mer[o[3]] || 0) > 1) continue; mer[o[3]] = (mer[o[3]] || 0) + 1; r.push(o); } return r;
  });
}
const nuevoT = () => ({ n: 0, x: 0, ok: 0 }), suma = (T, k, x, ok) => { const q = (T[k] ??= nuevoT()); q.n++; q.x = r3(q.x + x); q.ok += ok; };

export function registro({ S, lee, guarda, LIGA, jugs, ps, prox, ahora }) {
  const E = lee('elegidos.json', { p: {}, tot: {}, sup: nuevoT() }), G = lee('registro.json', { p: {}, tot: {} }), T = new Date(ahora).toISOString(), empezado = (d) => +new Date(d) <= ahora;
  // 1. Lo que aún no ha empezado: se pone al día
  for (const X of [E, G]) for (const i in X.p) if (!empezado(X.p[i].d)) delete X.p[i];
  for (const p of prox) {
    if (empezado(p.d) || new Date(p.d) - ahora > ANTES * DIA || E.p[p.i]) continue; const base = { l: p.l, d: p.d, h: p.h, a: p.a, t: T, ...(p.hc && { hc: 1 }) };
    if (LIGA[p.l] && jugs(p.l).v) { const o = elige(S, S.calcJugadores(jugs(p.l), p, S.partido(LIGA[p.l], p)), p); if (o.length) E.p[p.i] = { ...base, o }; }
    const q = ps.find((x) => x.i === p.i), o = q?.o.filter((x) => S.FAM[x[0]] !== 'Jugadores'); if (o?.length) G.p[p.i] = { ...base, o };
  }
  // 2. Lo terminado: qué pasó
  for (const l in LIGA) for (const p of LIGA[l].partidos) {
    const g = G.p[p.i], e = E.p[p.i];
    if (g && !g.r) { const f = new Map(S.opciones(S.partido(LIGA[l], p), p).map((o) => [o.f + '|' + o.t, o.ok])); g.r = g.o.map((o) => { const ok = f.get(S.FAM[o[0]] + '|' + o[1]); if (ok === undefined) return null; suma(G.tot, S.FAM[o[0]], o[2], +ok); return +ok; }); }
    if (e && !e.r) { const r = hizo(S, jugs(l), p, e.o); if (r) { e.r = r; if (!e.re) e.o.forEach((o, i) => { if (!r[i] || r[i][0] === null) return; const ok = +(r[i][0] >= o[4]); if (r[i][1]) suma(E.tot, o[3], o[5], ok); else { E.sup.n++; E.sup.x = r3(E.sup.x + o[5]); E.sup.ok += ok; } }); } }
  }
  // 3. La primera vez se calculan los últimos días con lo que se sabía antes de cada partido. Van marcados (re) y no cuentan en el total
  if (!E.ini) { E.ini = T; for (const l in LIGA) if (jugs(l).v) for (const p of LIGA[l].partidos) if (ahora - new Date(p.d) < 5 * DIA && !E.p[p.i]) { const o = elige(S, S.calcJugadores(jugs(l), p, S.partido(LIGA[l], p)), p), r = o.length && hizo(S, jugs(l), p, o); if (r) E.p[p.i] = { l, d: p.d, h: p.h, a: p.a, re: 1, o, r }; } }
  for (const X of [E, G]) for (const i in X.p) if (ahora - new Date(X.p[i].d) > GUARDA * DIA) delete X.p[i];
  guarda('elegidos.json', E); guarda('registro.json', G);
  console.log('Elegidos:', Object.values(E.p).filter((x) => !x.r).length, 'partidos por jugar,', Object.values(E.p).filter((x) => x.r).length, 'terminados. Registro:', Object.keys(G.p).length);
  return { jug: E.tot, sup: E.sup, eq: G.tot, desde: E.ini };
}
// Lo que hizo cada elegido: [cantidad o null si no jugó o no hay dato, titular]. null si aún no hay datos de jugadores de ese partido.
function hizo(S, T, p, o) {
  const dia = p.d.slice(0, 10), eq = [p.h, p.a], fila = (id, s) => T.eq?.[eq[s]]?.j[id]?.m.find((x) => x[1] === eq[1 - s] && Math.abs(new Date(x[0]) - new Date(dia)) <= DIA);
  const dePartido = [0, 1].map((s) => Object.values(T.eq?.[eq[s]]?.j || {}).map((J) => J.m.find((x) => x[1] === eq[1 - s] && Math.abs(new Date(x[0]) - new Date(dia)) <= DIA)).filter(Boolean)); if (dePartido.some((x) => x.length < 11)) return null;
  const vac = dePartido.map((xs) => !xs.some((x) => x[7] + x[9] + x[10]));
  return o.map(([id, , s, k]) => { const x = fila(id, s), Q = S.MJ[k]; if (!x) return [null, 0]; return [vac[s] && k !== 'gol' && k !== 'amar' ? null : x[Q.c] + (Q.c2 ? x[Q.c2] : 0), x[4]]; });
}
