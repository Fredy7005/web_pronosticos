// Robot de baloncesto. Uso: node robot/nba.mjs [euroliga] [calcular]. Sin «euroliga», la NBA: guarda los partidos acabados, mira calendario, bajas y línea de la casa, y deja listos los pronósticos.
// Todo sale de ESPN (sin clave y sin gastar créditos). Una petición cada vez.
// La Euroliga sale de su servicio de datos abierto, muy despacio porque limita las peticiones, y se guarda igual en datos/euroliga/.
// datos/nba/inicio.json: lo aprendido antes de esta temporada. <año>.json: partidos de la temporada. registro.json: lo que se dijo antes de cada partido.
import fs from 'node:fs';
const EUR = process.argv.includes('euroliga'), LIGA = EUR ? 'Euroliga' : 'NBA';
await import(EUR ? '../coefe.js' : '../coefb.js'); await import('../modelob.js'); if (EUR) { await import('../euroliga.js'); globalThis.SPB.usa(globalThis.SPBCE); }
const B = globalThis.SPB, D = new URL(EUR ? '../datos/euroliga/' : '../datos/nba/', import.meta.url), API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/', soloCalcular = process.argv.includes('calcular');
const lee = (f, x) => { try { return JSON.parse(fs.readFileSync(new URL(f, D))); } catch { return x; } }, guarda = (f, o) => fs.writeFileSync(new URL(f, D), JSON.stringify(o));
const espera = (ms) => new Promise((r) => setTimeout(r, ms)), pide = async (u) => { for (let i = 0; ; i++) { await espera(250); try { const r = await fetch(API + u, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status === 403 || r.status === 429) throw Object.assign(new Error('ESPN no deja seguir'), { fin: 1 }); } catch (e) { if (e.fin || i >= 2) throw e; } if (i >= 2) throw new Error('ESPN no responde'); await espera(3000 * (i + 1)); } };
const ahora = Date.now(), diaUS = (ms) => new Date(ms - 5 * 36e5).toISOString().slice(0, 10), esNBA = (id) => id >= 1 && id <= 30;
fs.mkdirSync(D, { recursive: true });
const ini = lee('inicio.json', null), S = ini ? structuredClone(ini.S) : B.nuevo();
const T = Object.fromEntries(fs.readdirSync(D).filter((f) => /^\d{4}\.json$/.test(f)).sort().map((f) => [f.slice(0, 4), lee(f, [])])), ids = new Set(Object.values(T).flat().map((p) => p.id));
const web = lee('web.json', {}), reg = lee('registro.json', {}); let prox = web.prox || [], bajas = web.bajas || {}, nuevos = 0; const eq = web.eq || {}, fotos = web.fot || {}; // fotos: solo en la Euroliga; las de la NBA salen del número de jugador

// Euroliga: calendario entero en una petición, y dos por cada partido acabado que falte (ficha y jugada a jugada)
async function euroliga() {
  const E = globalThis.SPE, pideE = async (u) => { await espera(4000); const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Object.assign(new Error('la Euroliga responde ' + r.status), { fin: r.status === 429 || r.status === 403 }); return r.json(); };
  const h = new Date(ahora), t = 'E' + (h.getUTCMonth() >= 7 ? h.getUTCFullYear() : h.getUTCFullYear() - 1), J = (await pideE(E.API + t + '/games')).data, lista = [], puesto = {}, faltan = [];
  for (const g of J) { const m = E.cita(g); for (const z of ['local', 'road']) { const id = E.idE(g[z].club.code); eq[id] = { ...eq[id], ...E.equipo(g[z].club) }; } if (g.played) { if (!ids.has(m.id)) faltan.push([g, m]); } else { const f = Date.parse(m.f); if (f > ahora - 6 * 36e5 && f < ahora + 9 * 864e5) lista.push({ id: m.id, f: m.f, L: m.L.id, V: m.V.id, neutral: m.neutral, tipo: m.tipo, j: g.round }); } }
  prox = lista.sort((x, y) => x.f.localeCompare(y.f) || x.id - y.id);
  if (faltan.length || !Object.keys(fotos).length) for (const x of (await pideE(E.API + t + '/people?personType=J&limit=1000')).data) { if (E.PUESTO[x.position]) puesto[E.idC(x.person.code)] = E.PUESTO[x.position]; if (x.images?.headshot) fotos[E.idC(x.person.code)] = x.images.headshot; }
  for (const [g, m] of faltan.sort((a, b) => a[1].f.localeCompare(b[1].f)).slice(0, 25)) {
    const q = `?gamecode=${g.gameCode}&seasoncode=${t}`, x = await pideE(E.VIVO + 'Boxscore' + q); if (!x.Stats?.length) continue;
    const p = E.caja(m, x, puesto); if (p.L.q.length < 4 || p.L.p !== g.local.score || p.V.p !== g.road.score) { console.log('Euroliga: no cuadra', p.id); continue; }
    try { p.x = E.jugadas(await pideE(E.VIVO + 'PlaybyPlay' + q)); } catch (e) { if (e.fin) throw e; } (T[p.t] ??= []).push(p); ids.add(p.id); nuevos++;
  }
}
if (EUR && !soloCalcular) await euroliga().catch((e) => console.log('Euroliga: sigo con lo que hay.', e.message));
if (!EUR && !soloCalcular) try {
  // 1. Partidos acabados desde el último día guardado (con dos de repaso) y calendario de los próximos 7 días
  const ult = Math.max(ahora - 20 * 864e5, ...Object.values(T).flat().map((p) => Date.parse(p.f))), cal = new Map(), lista = [];
  for (let d = Math.min(ult, ahora) - 2 * 864e5; d <= ahora + 7 * 864e5; d += 864e5) for (const e of (await pide('scoreboard?dates=' + diaUS(d).replaceAll('-', ''))).events || []) cal.set(e.id, e);
  for (const e of cal.values()) {
    const c = e.competitions[0], L = c.competitors.find((x) => x.homeAway === 'home'), V = c.competitors.find((x) => x.homeAway === 'away'); if (e.season.type === 1 || !esNBA(+L?.team.id) || !esNBA(+V?.team.id)) continue;
    for (const x of [L, V]) eq[x.team.id] = { ...eq[x.team.id], n: x.team.displayName, s: x.team.shortDisplayName || x.team.name, a: x.team.abbreviation };
    if (e.status.type.completed) { if (ids.has(+e.id)) continue; const p = B.lee(await pide('summary?event=' + e.id)); if (p.L.q.length < 4 || !p.L.j?.length || p.L.p + p.V.p < 100) continue; (T[p.t] ??= []).push(p); ids.add(p.id); nuevos++; }
    else if (e.status.type.state !== 'post' && Date.parse(e.date) > ahora - 6 * 36e5) lista.push({ id: +e.id, f: e.date, L: +L.team.id, V: +V.team.id, neutral: c.neutralSite ? 1 : 0, tipo: e.season.type });
  }
  // 2. Bajas, y línea de la casa en los partidos de las próximas 36 horas
  bajas = B.leeBajas(await pide('injuries'));
  const antes = new Map(prox.map((m) => [m.id, m])); for (const m of lista) { m.c = antes.get(m.id)?.c; const falta = Date.parse(m.f) - ahora; if (falta > 0 && falta < 36 * 36e5) try { m.c = B.lee(await pide('summary?event=' + m.id)).c || m.c; } catch (e) { if (e.fin) throw e; } }
  prox = lista.sort((x, y) => x.f.localeCompare(y.f) || x.id - y.id);
} catch (e) { console.log('NBA: sigo con lo que hay.', e.message); }
prox = prox.filter((m) => !ids.has(m.id));
for (const a in T) { T[a].sort((x, y) => x.f.localeCompare(y.f) || x.id - y.id); if (nuevos) guarda(a + '.json', T[a]); }

// 3. Repaso en orden: qué se esperaba de cada partido con lo que se sabía antes, y qué pasó
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, ultT = Math.max(...Object.keys(T).map(Number)), H = {}, LOG = {}, TAB = {}; let corte = ini?.t === ultT;
for (const p of Object.values(T).flat()) {
  if (ini && p.t < ini.t) continue;
  if (p.t === ultT) {
    if (!corte) { corte = true; guarda('inicio.json', { t: ultT, S }); }
    B.verano(S, p.t); const fue = new Map([...(p.L.j || []), ...(p.V.j || [])].map((a) => [a[0], a])), g = reg[p.id], mm = { L: p.L.id, V: p.V.id, f: p.f, neutral: p.neutral, tipo: p.tipo }, x = g || (EUR ? B.previa(S, mm, {}) : B.pre(S, mm, (id) => fue.has(id) && B.libre(fue.get(id))));
    const con = (l) => l.filter((j) => j[3] >= B.LG().ver).map((j) => { const a = fue.get(j[0]); return [...j, ...(a && a[4] > 0 ? [a[4], ...B.ES.map((k) => a[B.POS[k]]), ...(p.x ? [p.x.q[j[0]] || [0, 0, 0, 0, 0, 0]] : [])] : [0])]; }), tot = (s) => s && Object.fromEntries(Object.entries(B.TE).map(([k, i]) => [k, s[i]]));
    (H[p.f.slice(0, 7)] ??= []).push({ id: p.id, f: p.f, L: p.L.id, V: p.V.id, pL: p.L.p, pV: p.V.p, qL: p.L.q, qV: p.V.q, m: x.m, jL: con(x.jL), jV: con(x.jV), c: p.c, r: g ? 1 : 0, tipo: p.tipo, te: x.te, tit: x.tit, ex: { ...(p.L.s && p.V.s ? { s: { L: tot(p.L.s), V: tot(p.V.s) } } : {}), ...(p.x ? { pc: p.x.pc, a10: p.x.a10, a20: p.x.a20 } : {}) } });
    for (const [a, b, casa] of [[p.L, p.V, 1], [p.V, p.L, 0]]) {
      const t = (TAB[a.id] ??= { g: 0, p: 0, gc: 0, pc: 0, f: 0, c: 0, u: [] }); if (p.tipo === 2) { const w = a.p > b.p; t[w ? 'g' : 'p']++; if (casa) t[w ? 'gc' : 'pc']++; t.f += a.p; t.c += b.p; } t.u.push([p.id, p.f, b.id, casa, a.p, b.p]);
      for (const y of a.j || []) if (y[4] > 0) { const j = (LOG[y[0]] ??= { g: 0, s: Array(1 + B.ES.length).fill(0), u: [] }), v = [y[4], ...B.ES.map((k) => y[B.POS[k]])]; j.n = y[1]; j.p = y[2]; j.e = a.id; j.g++; j.s = j.s.map((z, i) => z + v[i]); j.u.push([p.f, b.id, casa, ...v]); }
    }
  }
  B.mete(S, p);
}
// 4. Próximos partidos. Lo que se dice antes de empezar queda guardado en registro.json y ya no se cambia después.
for (const m of prox) {
  const x = B.previa(S, m, bajas);
  if (Date.parse(m.f) > ahora || !reg[m.id]) { Object.assign(m, x); if (Date.parse(m.f) > ahora) reg[m.id] = { ...x, en: new Date(ahora).toISOString() }; } else Object.assign(m, { m: reg[m.id].m, b: reg[m.id].b, jL: reg[m.id].jL, jV: reg[m.id].jV, te: reg[m.id].te, tit: reg[m.id].tit });
}
const vivos = new Set([...prox.map((m) => m.id), ...(T[ultT] || []).map((p) => p.id)]); for (const id in reg) if (!vivos.has(+id)) delete reg[id];
for (const id in eq) { const t = TAB[id], e = S.E[id]; Object.assign(eq[id], t ? { g: t.g, p: t.p, gc: t.gc, pc: t.pc, f: t.f, r: t.c, u: t.u.slice(-10) } : {}, e ? { o: r2(e.o), d: r2(e.d) } : {}); }
// 5. Fiabilidad: de lo que se dijo, cuánto se cumplió. Por mercado y por tramo (50-60 %, 60-70 %...): [veces, suma de lo que se decía, cumplidas]
const FIA = {}, apunta = (k, p, ok) => { if (ok === null) return; if (p < 0.5) { p = 1 - p; ok = !ok; } const c = ((FIA[k] ??= Array.from({ length: 5 }, () => [0, 0, 0]))[Math.min(4, Math.floor(p * 10 - 5))]); c[0]++; c[1] += p; c[2] += ok ? 1 : 0; };
const ESP = {}, suelto = (k, p, ok, min = 0.1) => { if (ok === null || ok === undefined || p < min) return; const c = (ESP[k] ??= [0, 0, 0]); c[0]++; c[1] += p; c[2] += +ok; };
for (const p of Object.values(H).flat()) {
  for (const g of B.mercados(p.m, p.c, { L: p.qL, V: p.qV }, p.te, p.ex)) { for (const f of g.f || []) if (!f.e) apunta(g.k + g.T + (g.s || ''), f.a[0], f.a[1]); for (const o of g.o || []) if (g.k !== 'pro' || o[0] === 'si') suelto(g.k, o[1], o[2], g.k === 'pro' ? 0 : g.k[0] === 'a' ? 0.5 : 0.1); }
  const js = [...p.jL, ...p.jV].map(B.deFila).filter((j) => j.real?.min), tit = [...p.tit.L, ...p.tit.V], diez = [...p.jL, ...p.jV].map(B.deFila).filter((j) => tit.includes(j.id));
  for (const j of js) { const n = B.cuantos10(j.real); suelto('dd', B.doble(j), n >= 2); suelto('td', B.triple(j), n >= 3, 0.03); if (j.real.q) for (const w in B.LQ) for (const l of B.LQ[w]) apunta(w, B.jugQ(j, w, l, tit.includes(j.id)), B.hizoQ(j.real, w) >= l); }
  for (const k of ['pts', 'reb', 'asi']) { const mx = Math.max(...js.map((j) => j.real[k])); for (const [j, q] of B.maximo(js, k)) suelto('max' + k, q, j.real[k] === mx ? 1 / js.filter((x) => x.real[k] === mx).length : 0); }
  if (p.ex.pc && diez.length === 10) for (const [j, q] of B.primera(diez)) suelto('pc', q, j.id === p.ex.pc[1], 0);
  for (const a of [...p.jL, ...p.jV]) { const j = B.deFila(a); if (j.real?.min) for (const k in B.LJ) for (const n of B.LJ[k]) apunta(k, B.jugMas(j, k, n), B.hizo(j.real, k) >= n); }
}
for (const k in FIA) for (const c of FIA[k]) c[1] = r1(c[1]); for (const k in ESP) for (const i of [1, 2]) ESP[k][i] = r1(ESP[k][i]);
for (const k in H) guarda('hist-' + k + '.json', H[k]);
guarda('web.json', { act: new Date(ahora).toISOString(), t: ultT, meses: Object.keys(H).sort(), lp: r2(S.lp), fia: FIA, esp: ESP, eq, bajas, ...(EUR ? { fot: fotos } : {}), prox }); guarda('registro.json', reg);
// Lo aprendido, solo de los jugadores en plantilla: la web lo usa para recalcular un partido si cambia una baja a última hora
const enPlantilla = new Set(Object.values(S.E).flatMap((e) => Object.keys(e.ro))); fs.writeFileSync(new URL('estado.json', D), JSON.stringify({ ...S, J: Object.fromEntries(Object.entries(S.J).filter(([id]) => enPlantilla.has(id))) }, (k, v) => (typeof v === 'number' ? +v.toPrecision(6) : v)));
guarda('jugadores.json', Object.fromEntries(Object.entries(LOG).filter(([, j]) => j.s[0] / j.g >= 8).map(([id, j]) => [id, { ...j, u: j.u.slice(-15) }])));
console.log(LIGA + ':', nuevos, 'nuevos,', T[ultT].length, 'de la temporada,', prox.length, 'próximos,', Object.keys(bajas).length, 'bajas o dudas');
