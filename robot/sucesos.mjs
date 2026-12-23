// Prepara datos/sucesos/<liga>.json: goles, asistencias y tarjetas de cada partido terminado, con el jugador y el minuto.
// La primera vez lee la temporada entera; después, solo los partidos nuevos. Cada partido se baja una única vez.
// Uso: node robot/sucesos.mjs [ligas separadas por comas]. Va después de actualizar.mjs.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../modelo.js';
import { pide, emparejar } from './jugadores.mjs';
import { TODAS, COPAS_ESPN, mes } from './espn.mjs';
import { nombresCopa } from './resultados.mjs';
const S = globalThis.SPM, DATOS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'datos'), DIA = 864e5; let quedan = 500, corte = false; // resúmenes por pasada. ESPN corta (403) si se le pide deprisa: se va despacio y, si corta, se deja para la siguiente
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const lee = (f, d) => (existsSync(join(DATOS, f)) ? JSON.parse(readFileSync(join(DATOS, f), 'utf8')) : d), EN = lee('envivo.json', {});
const SLUG = { ...TODAS, EC: 'eng.5' }, SIN_ASISTENCIAS = ['EC'];

async function una(l) {
  const D = lee(`liga/${l}.json`, null), f = `sucesos/${l}.json`; if (!D?.partidos.length) return;
  let F = lee(f, null); const nueva = F?.t !== D.temporada; if (nueva) F = { t: D.temporada, p: {}, f: {} };
  const hay = new Set(D.partidos.map((p) => p.i)); for (const k of ['p', 'f']) for (const i in F[k]) if (!hay.has(i)) delete F[k][i];
  const faltan = D.partidos.filter((p) => !F.p[p.i] && (nueva || Date.now() - new Date(p.d) < 10 * DIA)), ev = [];
  for (const m of new Set(faltan.flatMap((p) => [mes(p.d), mes(+new Date(p.d) - DIA)]))) ev.push(...((await pide(`${SLUG[l]}/scoreboard?dates=${m}&limit=400`)).events || []).filter((e) => e.status.type.completed));
  const eq = (e, x) => e.competitions[0].competitors.find((c) => c.homeAway === x), nc = l in COPAS_ESPN ? nombresCopa(l) : null, memo = {};
  const N = nc ? null : { ...emparejar(ev.map((e) => ({ d: e.date, h: eq(e, 'home').team.id, a: eq(e, 'away').team.id, g: [+eq(e, 'home').score, +eq(e, 'away').score] })), D.partidos), ...EN[l]?.m };
  const nom = (e, x) => { const t = eq(e, x).team; return nc ? (memo[t.displayName] ??= nc(t.displayName)) : N[t.id]; };
  let sin = 0;
  for (const p of faltan) {
    const e = ev.find((x) => nom(x, 'home') === p.h && nom(x, 'away') === p.a && Math.abs(new Date(x.date) - new Date(p.d)) < 3 * DIA), xs = e && S.sucesos(e);
    if (!xs || xs.filter(S.esGol).length !== p.g[0] + p.g[1]) { sin++; continue; } // sin detalle, o no cuadra con el marcador
    F.p[p.i] = xs; if (p.g[0] + p.g[1] && !SIN_ASISTENCIAS.includes(l)) F.f[p.i] = e.id;
  }
  const cola = Object.entries(F.f).reverse(); let n = 0, malos = 0;
  await Promise.all([1, 2].map(async () => {
    while (cola.length && malos < 5 && !corte && quedan-- > 0) {
      const [i, id] = cola.shift(); await espera(250);
      try { F.p[i] = S.conAsistencias(F.p[i], S.leeAsistencias(await pide(`${SLUG[l]}/summary?event=${id}`))); delete F.f[i]; n++; } catch (e) { malos++; if (/403|429/.test(e.message)) corte = true; }
    }
  }));
  writeFileSync(join(DATOS, f), JSON.stringify(F));
  const T = Object.values(F.p).flat(), go = T.filter(S.esGol);
  console.log(l, Object.keys(F.p).length, 'de', D.partidos.length, 'partidos,', go.length, 'goles,', go.filter((x) => x[4]).length + T.filter((x) => x[2] === 's').reduce((s, x) => s + x[4], 0), 'asistencias, sin detalle', sin, 'resúmenes', n, 'fallos', malos, 'pendientes', Object.keys(F.f).length);
}
mkdirSync(join(DATOS, 'sucesos'), { recursive: true });
const cola = process.argv[2] ? process.argv[2].split(',') : readdirSync(join(DATOS, 'liga')).map((x) => x.replace('.json', '')).filter((l) => SLUG[l]);
for (const l of cola) { if (corte) { console.log('ESPN ha cortado: se sigue en la próxima pasada'); break; } await una(l).catch((e) => { console.log(l, 'sin sucesos por ahora:', e.message); if (/403|429/.test(e.message)) corte = true; }); }
