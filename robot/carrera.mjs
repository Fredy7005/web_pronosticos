// Mantiene datos/carrera/<liga>.json: lo que hizo cada jugador en las temporadas anteriores (ver «carrera» en modelo.js).
// No pide nada a internet: todo sale de datos/jugadores. Lo llama robot/jugadores.mjs al terminar.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import '../coeficientes.js';
import '../modelo.js';
const S = globalThis.SPM, COPAS = ['CL', 'EL', 'ECL', 'LIB'], DIA = 864e5;
const lee = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null), cuantos = (a, b) => (new Date(b) - new Date(a)) / DIA, r2 = (x) => Math.round(x * 100) / 100;

// Al cambiar de temporada, lo de la que acaba se suma a la carrera, que pierde peso con el tiempo.
export function rueda(DATOS, l, T, temporada, dia) {
  const f = join(DATOS, 'carrera', l + '.json'), K = lee(f); if (!K || !T?.eq || K.t === temporada) return;
  T.car = K; const j = {}, pen = {};
  for (const id in K.j) j[id] = S.resumeCarrera({ ...T, car: K }, id, { p: '', m: [] }, dia);
  for (const [e, E] of Object.entries(T.eq)) {
    pen[e] = r2(((K.pen[e] || 0) + Object.values(E.j).reduce((s, J) => s + J.m.reduce((z, x) => z + (x[15] || 0), 0), 0)) * 0.5 ** (cuantos(K.d, dia) / 400));
    for (const [id, J] of Object.entries(E.j)) j[id] = S.resumeCarrera(T, id, J, dia);
  }
  for (const id in j) { j[id][1] = r2(j[id][1] * 0.5 ** (cuantos(K.d, dia) / 400)); if (j[id][4] < 0.02 && !j[id].slice(5).some((x) => x > 0.05)) delete j[id]; }
  delete T.car; writeFileSync(f, JSON.stringify({ t: temporada, d: dia, m: K.m, pen, j }));
}

// Fichajes que llegan de otra liga que tenemos: se traen su carrera.
export function completa(DATOS) {
  const C = join(DATOS, 'carrera'); if (!existsSync(C)) return; mkdirSync(C, { recursive: true });
  const ls = readdirSync(C).map((f) => f.slice(0, -5)), T = {}, K = {}, donde = {};
  for (const l of ls) { T[l] = lee(join(DATOS, 'jugadores', l + '.json')); K[l] = lee(join(C, l + '.json')); }
  for (const l of ls) if (T[l]) for (const [e, E] of Object.entries(T[l].eq)) for (const id in E.j) (donde[id] ??= []).push([l, e]);
  for (const l of ls) {
    if (!T[l]) continue; const antes = JSON.stringify(K[l]), ids = Object.values(T[l].eq).flatMap((E) => Object.keys(E.j));
    for (const id of ids) if (!K[l].j[id]) for (const [q, e] of donde[id] || []) {
      if (q === l || COPAS.includes(q) || K[q].d >= K[l].d) continue; const J = T[q].eq[e].j[id], b = S.resumeCarrera({ ...T[q], car: K[q] }, id, J, K[l].d); if (b[0]) { K[l].j[id] = b; break; }
    }
    const s = JSON.stringify(K[l]); if (s !== antes) writeFileSync(join(C, l + '.json'), s);
  }
}
