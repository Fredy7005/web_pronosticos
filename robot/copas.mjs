// Goles esperados en Champions, Europa, Conference y Libertadores.
// Junta la fuerza de cada equipo en su liga, el nivel de esa liga y lo que ha hecho en las copas. Lo usan actualizar.mjs y pronosticos.mjs.
// datos/copas.json: coeficientes (b), ligas (ls) y fuerza en copas antes de la temporada en curso (EU y LIB). Avanza sola al cambiar de temporada.
const S = globalThis.SPM, AMERICA = ['ARG', 'BRA', 'MEX', 'USA', 'JPN'], SOLO_COPA = ['CL', 'EL', 'ECL', 'LIB', 'AUS', 'KOR', 'CHI', 'EC'];
export const CK = ['st', 's', 'c', 'f', 'y'];
export const GRUPO = { CL: 'EU', EL: 'EU', ECL: 'EU', LIB: 'LIB' };
const DIA = 864e5, dia = (d) => +new Date(d) / DIA, temp = (d) => { const f = new Date(d), a = f.getUTCFullYear(); return f.getUTCMonth() > 5 ? a : a - 1; }, lim = (x) => Math.max(-1.3, Math.min(2, x));
const por = (xs) => [...(xs || [])].sort((x, y) => (x.d < y.d ? -1 : 1));
// Fuerza de cada equipo en su liga después de cada partido.
function enLiga(D) {
  const R = {}, E = D.base ? JSON.parse(JSON.stringify(D.base)) : S.nuevoEstado(), pasa = (p) => { S.suma(E, p); for (const e of [p.h, p.a]) (R[e] ??= []).push([dia(p.d), D.id, [...E.T[e].m], Object.fromEntries(CK.map((k) => [k, E.T[e][k].slice(0, 4)]))]); };
  if (D.base) S.descanso(E); por(D.previa).forEach(pasa); S.descanso(E); por(D.partidos).forEach(pasa); return R;
}
export function uno(G, l, p, eta, corte) { // corrige la fuerza en copas con un resultado
  const t = temp(p.d), eq = (e) => { const o = (G.T[e] ??= [0, 0, 0, t]); if (o[3] !== t) { o[0] *= corte; o[1] *= corte; o[3] = t; } return o; }, h = eq(p.h), a = eq(p.a), L = G.L[l] || [1.55, 1.2];
  const antes = [[...h], [...a]], lh = L[0] * Math.exp(h[0] + a[1]), la = L[1] * Math.exp(a[0] + h[1]);
  if (p.g) { const r0 = lim((p.g[0] - lh) / L[0]), r1 = lim((p.g[1] - la) / L[1]), q = (o) => Math.max(eta, 1 / (o[2] + 12)), u = q(h), w = q(a); h[0] += u * r0; a[1] += w * r0; a[0] += w * r1; h[1] += u * r1; h[2]++; a[2]++; }
  return antes;
}
// Lo mismo con tiros, córners, faltas y tarjetas: G.on (equipos) y G.lm (media de cada copa).
export function unoK(G, l, p) {
  const r = {}; for (const k of CK) {
    const v = S.dato(p, k), L = (G.lm[l + k] ??= [0, 0, 0]), o = (e) => (G.on[e + '|' + k] ??= [0, 0, 0]), h = o(p.h), a = o(p.a); r[k] = [...h, ...a, L[2] > 30 ? Math.log(L[0]) : null, L[2] > 30 ? Math.log(L[1]) : null]; if (!v) continue;
    if (L[2] > 30) { const e0 = Math.max(-1, Math.min(1.5, v[0] / (L[0] * Math.exp(h[0] + a[1])) - 1)), e1 = Math.max(-1, Math.min(1.5, v[1] / (L[1] * Math.exp(a[0] + h[1])) - 1)), q = (z) => 1 / (Math.min(z[2], 20) + 10), i = q(h), j = q(a); h[0] += i * e0; a[1] += j * e0; a[0] += j * e1; h[1] += i * e1; h[2]++; a[2]++; }
    const w = 1 / (Math.min(L[2], 250) + 1); L[0] += w * (v[0] - L[0]); L[1] += w * (v[1] - L[1]); L[2]++;
  } return r;
}
export function variablesK(l, o, lam, eh, ea, k, z) {
  const a = Math.log(lam[z]), b = Math.log(lam[1 - z]), e = (z ? ea : eh)?.[3][k], d = (z ? eh : ea)?.[3][k];
  return [1, z ? 0 : 1, +(l === 'LIB'), a, b, Math.abs(a - b), z ? o[3] : o[0], z ? o[1] : o[4], e ? e[0] : 0, e ? e[2] : 0, d ? d[1] : 0, d ? d[3] : 0, e ? 0 : 1, d ? 0 : 1];
}
export function variables(C, l, antes, eh, ea, z) {
  const o = z ? ea : eh, d = z ? eh : ea, oo = antes[z], od = antes[1 - z], x = [1, z ? 0 : 1, +(l === 'EL'), +(l === 'ECL'), +(l === 'LIB'), z ? 0 : +(l === 'LIB'), oo[0], od[1], o ? 0 : oo[0], d ? 0 : od[1], o ? o[2][0] : 0, o ? o[2][2] : 0, d ? d[2][1] : 0, d ? d[2][3] : 0];
  for (const k of C.ls) x.push((o?.[1] === k) - (d?.[1] === k)); x.push(+!o - +!d); return x;
}
// ligas: { SP1: datos/liga/SP1.json, ... } · copas: { CL: [partidos], ... }. Devuelve f(copa, partido) → [goles local, goles visitante].
export function prepara(C, ligas, copas) {
  const T = { EU: {}, LIB: {} }; for (const l in ligas) { if (SOLO_COPA.includes(l)) continue; const g = AMERICA.includes(l) ? (['ARG', 'BRA'].includes(l) ? 'LIB' : null) : 'EU'; if (!g) continue; const R = enLiga(ligas[l]); for (const e in R) (T[g][e] ??= []).push(...R[e]); }
  for (const g in T) for (const e in T[g]) T[g][e].sort((a, b) => a[0] - b[0]);
  const esta = (g, e, d) => { let r = null; for (const x of T[g][e] || []) { if (x[0] >= d) break; r = x; } return r && d - r[0] < 200 ? r : null; };
  const G = JSON.parse(JSON.stringify({ EU: C.EU, LIB: C.LIB })), M = new Map(), todos = por(Object.entries(copas).flatMap(([l, ps]) => ps.filter((p) => p.d >= C[GRUPO[l]].t).map((p) => ({ l, ...p }))));
  const goles = (l, p, antes) => { const g = GRUPO[l], d = dia(p.d), eh = esta(g, p.h, d), ea = esta(g, p.a, d); return [0, 1].map((z) => { const m = Math.exp(variables(C, l, antes, eh, ea, z).reduce((s, x, i) => s + x * C.b[i], 0)); return Math.round(Math.max(0.15, Math.min(5, m)) * 1e3) / 1e3; }); };
  const cuentas = (l, p, lam, on) => { const g = GRUPO[l], d = dia(p.d), eh = esta(g, p.h, d), ea = esta(g, p.a, d), r = {}; if (C.bk) for (const k of CK) if (on[k][6] !== null) r[k] = [0, 1].map((z) => Math.round(Math.exp(on[k][6 + z] + variablesK(l, on[k], lam, eh, ea, k, z).reduce((s, x, i) => s + x * C.bk[k][i], 0)) * 1e2) / 1e2); return r; };
  const NK = new Map(); for (const p of todos) { const g = G[GRUPO[p.l]], lam = goles(p.l, p, uno(g, p.l, p, C.eta, C.corte)); M.set(p.i, lam); NK.set(p.i, cuentas(p.l, p, lam, unoK(g, p.l, p))); }
  const F = (l, p) => { if (M.has(p.i)) return M.get(p.i); const g = JSON.parse(JSON.stringify({ T: Object.fromEntries([p.h, p.a].filter((e) => G[GRUPO[l]].T[e]).map((e) => [e, G[GRUPO[l]].T[e]])), L: G[GRUPO[l]].L })); return goles(l, p, uno(g, l, { ...p, g: null }, C.eta, C.corte)); };
  // Lo que se espera de cada equipo en córners, tarjetas, faltas y tiros.
  F.cuentas = (l, p, lam) => NK.get(p.i) || cuentas(l, p, lam, unoK(G[GRUPO[l]], l, { h: p.h, a: p.a }));
  return F;
}
// Al empezar otra temporada, lo de la anterior pasa a la fuerza de partida.
export function avanza(C, inicio, viejas) {
  for (const g of ['EU', 'LIB']) { const t = inicio(g === 'EU' ? 'CL' : 'LIB'); if (C[g].t >= t) continue; for (const p of por(Object.entries(viejas).filter(([l]) => GRUPO[l] === g).flatMap(([l, ps]) => ps.filter((p) => p.d >= C[g].t && p.d < t).map((p) => ({ l, ...p }))))) { uno(C[g], p.l, p, C.eta, C.corte); unoK(C[g], p.l, p); } C[g].t = t; }
  return C;
}
