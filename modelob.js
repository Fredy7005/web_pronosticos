// Modelo de baloncesto de SportPredicts. Lo usan la web y el robot, así que los dos calculan exactamente lo mismo.
// Se leen los partidos en orden. Cada equipo tiene ataque y defensa (puntos sobre la media), que se corrigen después de cada partido.
// Cada jugador tiene sus minutos y lo que hace por minuto en cada estadística; lo reciente pesa más. Quien falta reparte sus minutos y sus tiros entre los demás.
// Los números de ajuste están en coefb.js. Las cuotas de las casas no entran en el modelo.
(() => {
  const ES = ['pts', 'reb', 'asi', 't3', 'rob', 'tap', 'per', 'tl', 'tc'], POS = { pts: 5, reb: 12, asi: 13, t3: 8, rob: 15, tap: 16, per: 14, tl: 10, tc: 6 };
  const COMB = { pra: ['pts', 'reb', 'asi'], pr: ['pts', 'reb'], pa: ['pts', 'asi'], ra: ['reb', 'asi'], rt: ['rob', 'tap'] };
  // Estadísticas de equipo: posición en los totales del partido
  const TE = { reb: 7, asi: 8, t3: 2, rob: 9, tap: 10, per: 11 };
  // K: velocidades de aprendizaje, elegidas probando con partidos no vistos.
  const K = { eq: 0.025, m: 0.17, mf: 0.35, r: { pts: 0.967, reb: 0.975, asi: 0.958, t3: 0.97, rob: 0.99, tap: 0.988, per: 0.985, tl: 0.975, tc: 0.967 }, pr: { pts: 75, reb: 90, asi: 75, t3: 150, rob: 450, tap: 220, per: 250, tl: 90, tc: 90 }, riv: 0.05, aus: 0.15, cd: 0.4, verano: 0.3, vr: 0.3, pm: 500, pmv: 0.99, fk: 0.004, s3: 0.6, sl: 0.5, rk: 0.05, t3a: 0.6, pt: 0.6, p3: 250, pd: 0.995, te: 0.06 }; // s3 y sl: parte de los triples y tiros libres que se toma como suerte
  // Lo propio de cada liga. Sin «liga» en los números de ajuste, es la NBA. min: minutos del partido, b2b: días entre partidos que cuentan como seguidos.
  const NBA = { min: 48, lp: 113, pc: 100, p3: 0.36, pl: 0.785, te: { reb: 44, asi: 26, t3: 13, rob: 8, tap: 5, per: 14 }, tope: 41, hora: 6, b2b: 1, fijo: 26, ver: 12, op: 15, vivo: [1.16, -0.15], rit: { pts: 0.47, reb: 0.18, asi: 0.11, t3: 0.055, rob: 0.034, tap: 0.02, per: 0.055, tl: 0.07, tc: 0.17 }, ta: { G: [0.2, 0.17, 0.09], F: [0.2, 0.15, 0.09], C: [0.27, 0.06, 0.12] }, PC: { G: [0.525, 0.365, 0.81], F: [0.545, 0.355, 0.76], C: [0.6, 0.33, 0.7] } };
  const LG = () => globalThis.SPBC?.liga || NBA;
  const tipo = (p) => (p[0] === 'C' ? 'C' : p.includes('F') ? 'F' : 'G');
  const nuevo = () => ({ E: {}, J: {}, lp: LG().lp, lm: { G: {}, F: {}, C: {} }, t: 0 });
  const eqDe = (S, id) => (S.E[id] ??= { o: 0, d: 0, n: 0, u: 0, riv: Object.fromEntries(ES.map((k) => [k, 1])), ro: {}, cd: {} });
  const dia = (f) => Math.floor((Date.parse(f) - LG().hora * 36e5) / 864e5); // día de la NBA (hora de la costa este, más o menos)
  const media = (S, p, k) => { const x = S.lm[tipo(p)][k]; return x ? x[0] / x[1] : LG().rit[k]; };
  const acierto = (j, i, n) => { const h = j.h; return (h[2 * i] + n * LG().PC[tipo(j.p)][i]) / (h[2 * i + 1] + n); };
  const ritmo0 = (S, j, k) => { const r = j.r[k] || [0, 0]; return (S.fk?.[k] ?? 1) * (r[0] + K.pr[k] * media(S, j.p, k)) / (r[1] + K.pr[k]); }; // fk: nivel de la liga ahora frente a lo que hacían antes estos jugadores
  const ritmo = (S, j, k) => { const v = ritmo0(S, j, k), w = k === 't3' ? K.t3a : k === 'pts' ? K.pt : 0; if (!w || !j.h || !j.c?.[3]) return v; const T = tipo(j.p), n = k === 't3' ? 90 : 60, m = j.c[3] + n, ta = S.ta?.[T] || LG().ta.F, a = (i) => (j.c[i] + n * ta[i]) / m, f = S.fk?.[k] ?? 1; return w * f * (k === 't3' ? a(1) * acierto(j, 1, K.p3) : 2 * a(0) * acierto(j, 0, 150) + 3 * a(1) * acierto(j, 1, K.p3) + a(2) * acierto(j, 2, 50)) + (1 - w) * v; };
  // Valor por minuto (puntuación de juego de Hollinger): sirve para saber cuánto se pierde con una baja.
  const juego = (a) => a[5] + 0.4 * a[6] - 0.7 * a[7] - 0.4 * (a[11] - a[10]) + 0.7 * a[17] + 0.3 * (a[12] - a[17]) + a[15] + 0.7 * a[13] + 0.7 * a[16] - 0.4 * a[18] - a[14];
  const valor = (j) => (j.v[0] + 150 * 0.38) / (j.v[1] + 150);
  const verano = (S, t) => { if (S.t && S.t !== t) for (const e of Object.values(S.E)) { e.o *= K.verano; e.d *= K.verano; e.ro = {}; e.cd = {}; e.u = 0; if (e.pc) e.pc *= 0.5; for (const k in e.te) e.te[k] = e.te[k].map((x) => x * 0.5); for (const k of ES) e.riv[k] = 1 + (e.riv[k] - 1) * K.vr; } S.t = t; };
  // Bajas de hoy frente a lo habitual: si alguien lleva semanas fuera, su falta ya está en los números del equipo y no se cuenta otra vez.
  function bajas(S, e, juega) { let m = 0, v = 0; const f = { pts: 0, reb: 0, asi: 0 }; for (const id in e.ro) { const j = S.J[id], a = e.ro[id]; if (!j || a > 0.97) continue; const x = ((juega(+id) ? 0 : 1) - a) * (1 - (e.cd[id] || 0)); if (!x) continue; m += x * j.m; v += x * j.m * (valor(j) - 0.25); for (const k in f) f[k] += x * j.m * ritmo(S, j, k); } return { m, v, ...f }; }
  // Calidad de los que pueden jugar hoy, según sus minutos: q (lo que hacen) y pm (puntos del equipo con ellos en la pista).
  function plantilla(S, e, juega, lista) { let m = 0, q = 0, pm = 0; for (const id of new Set([...Object.keys(e.ro), ...lista].map(Number))) { const j = S.J[id], a = e.ro[id] ?? 0; if (!j || !juega(id) || (a > 0.9 && j.m < 15)) continue; const w = j.m * (1 - (e.cd[id] || 0)); m += w; q += w * (valor(j) - 0.4); pm += w * (j.pm?.[0] || 0) / ((j.pm?.[1] || 0) + K.pm); } const tm = 5 * LG().min; return m > tm / 2 ? { q: tm * q / m, pm: tm * pm / m, h: (tm - m) / tm } : { q: 0, pm: 0, h: 0 }; }
  // Datos de un equipo antes del partido
  function lado(S, id, riv, f, casa, juega, lista = []) { const e = eqDe(S, id), r = eqDe(S, riv), d = dia(f), b = bajas(S, e, juega); return { ...plantilla(S, e, juega, lista), pc: e.pc || 0, po: 0, o: e.o, d: e.d, n: e.n, casa, b2b: e.u && d - e.u <= LG().b2b ? 1 : 0, b, riv: r.riv }; }
  const C = () => globalThis.SPBC;
  const eqX = (yo, el) => [1, yo.o, el.d, yo.casa, yo.b2b, el.b2b, yo.b.v, el.b.v, yo.q, el.q, yo.pm, el.pm, yo.pc + el.pc, yo.po];
  const punto = (c, x) => c.reduce((s, y, i) => s + y * x[i], 0);
  const minX = (S, j, l) => [1, j.m, j.mf, j.u1, j.ti, l.b.m / 10 * (j.m / 25), l.b2b * j.m / 30, l.h * j.m, l.h * 10, l.po * (j.m - 20) / 10, l.po];
  const jugX = (S, j, k, min, l, pt) => { const w = ['pts', 'reb', 'asi'].includes(k) ? k : k === 't3' || k === 'tl' || k === 'tc' ? 'pts' : k === 'per' ? 'asi' : null, tot = { pts: S.lp, reb: LG().te.reb, asi: LG().te.asi }; return [1, Math.log(Math.max(0.02, ritmo(S, j, k) * min)), Math.log(l.riv[k]), Math.log(pt / S.lp), w ? l.b[w] / tot[w] : 0, l.casa, l.b2b, Math.log(min / Math.max(8, j.m))]; };

  // Previsión de un partido. juegaL / juegaV: función que dice si un jugador está disponible.
  function predice(S, m, juega = () => true) {
    const c = C(), L = lado(S, m.L, m.V, m.f, m.neutral ? 0 : 1, juega), V = lado(S, m.V, m.L, m.f, m.neutral ? 0 : -1, juega); L.po = V.po = m.tipo === 3 ? 1 : 0;
    const pL = S.lp + punto(c.eq, eqX(L, V)), pV = S.lp + punto(c.eq, eqX(V, L)), jug = (id, l, pt) => {
      const out = []; for (const pid in eqDe(S, id).ro) { const j = S.J[pid]; if (!j || !juega(+pid) || dia(m.f) - j.u > 45) continue; const min = Math.min(LG().tope, Math.max(3, punto(c.min, minX(S, j, l)))); const mu = {}; for (const k of ES) mu[k] = Math.exp(punto(c.jug[k], jugX(S, j, k, min, l, pt))); out.push({ id: +pid, n: j.n, p: j.p, min, mu }); }
      return out.sort((a, b) => b.min - a.min); };
    const jL = jug(m.L, L, pL), jV = jug(m.V, V, pV), tit = (l) => [...l].sort((a, b) => S.J[b.id].ti - S.J[a.id].ti || b.min - a.min).slice(0, 5).map((j) => j.id), teX = {}, te = {};
    for (const [z, yo, el, a, b, js, mg] of [['L', m.L, m.V, L, V, jL, pL - pV], ['V', m.V, m.L, V, L, jV, pV - pL]]) { const e = eqDe(S, yo).te || {}, r = eqDe(S, el).te || {}, mi = js.reduce((s, j) => s + j.min, 0) || 5 * LG().min; teX[z] = {}; te[z] = {}; for (const k in TE) { const x = teX[z][k] = [1, e[k]?.[0] || 0, r[k]?.[1] || 0, a.casa, a.pc + b.pc, mg, js.reduce((s, j) => s + j.mu[k], 0) * 5 * LG().min / mi - (S.tl?.[k] ?? 0)]; if (c.te) te[z][k] = (S.tl?.[k] ?? 0) + punto(c.te[k], x); } }
    return { L: pL, V: pV, jL, jV, b2b: [L.b2b, V.b2b], tit: { L: tit(jL), V: tit(jV) }, te, teX };
  }

  const libre = (a) => a[4] > 0 || /COACH/i.test(a[5] || '');
  // Aprende de un partido jugado. ver(datos) recibe lo que se sabía antes, para ajustar y comprobar.
  function mete(S, p, ver) {
    verano(S, p.t); const act = (x) => new Map((x.j || []).filter((a) => a[4] > 0).map((a) => [a[0], a])), aL = act(p.L), aV = act(p.V), cd = new Set([...(p.L.j || []), ...(p.V.j || [])].filter((a) => !a[4] && libre(a)).map((a) => a[0])), ya = (id) => aL.has(id) || aV.has(id) || cd.has(id); // cd: estaba disponible y el entrenador no lo sacó
    const L = lado(S, p.L.id, p.V.id, p.f, p.neutral ? 0 : 1, ya, aL.keys()), V = lado(S, p.V.id, p.L.id, p.f, p.neutral ? 0 : -1, ya, aV.keys()), c = C(), M0 = LG().min, mp = M0 + 5 * Math.max(0, p.L.q.length - 4), reg = (x) => (x.q.length > 4 ? x.p * M0 / mp : x.p);
    L.po = V.po = p.tipo === 3 ? 1 : 0; const xL = eqX(L, V), xV = eqX(V, L), eL = S.lp + punto(c.eq, xL), eV = S.lp + punto(c.eq, xV), d = dia(p.f);
    ver?.({ p, xL, xV, eL, eV, lp: S.lp, rL: reg(p.L), rV: reg(p.V), S, L, V, aL, aV, d });
    const s1 = p.L.s, s2 = p.V.s, hay = s1?.[1] > 40 && s2?.[1] > 40; if (hay) { const po = (z) => z[1] + 0.44 * z[5] - z[6] + z[11], P = (po(s1) + po(s2)) / 2 * M0 / mp, q1 = eqDe(S, p.L.id), q2 = eqDe(S, p.V.id); S.pc ??= LG().pc; const er = Math.max(-12, Math.min(12, P - S.pc - (q1.pc || 0) - (q2.pc || 0))); S.pc += 0.01 * er; q1.pc = (q1.pc || 0) + K.rk * er; q2.pc = (q2.pc || 0) + K.rk * er; S.p3 = (S.p3 ?? LG().p3) + 0.002 * ((s1[2] + s2[2]) / Math.max(1, s1[3] + s2[3]) - (S.p3 ?? LG().p3)); S.pl = (S.pl ?? LG().pl) + 0.002 * ((s1[4] + s2[4]) / Math.max(1, s1[5] + s2[5]) - (S.pl ?? LG().pl)); }
    if (hay) { S.tl ??= { ...LG().te }; const q1 = eqDe(S, p.L.id), q2 = eqDe(S, p.V.id); q1.te ??= {}; q2.te ??= {}; for (const k in TE) for (const [yo, el, s] of [[q1, q2, s1], [q2, q1, s2]]) { const a = (yo.te[k] ??= [0, 0]), b = (el.te[k] ??= [0, 0]), v = s[TE[k]] * M0 / mp, e = v - S.tl[k] - a[0] - b[1]; a[0] += K.te * e; b[1] += K.te * e; S.tl[k] += 0.004 * e; } }
    const suerte = (z) => (hay ? K.s3 * 3 * (z[2] - S.p3 * z[3]) + K.sl * (z[4] - S.pl * z[5]) : 0);
    for (const [x, id, rid, mio, e, r] of [[p.L, p.L.id, p.V.id, aL, eL, reg(p.L)], [p.V, p.V.id, p.L.id, aV, eV, reg(p.V)]]) {
      const q = eqDe(S, id), z = eqDe(S, rid), err = Math.max(-30, Math.min(30, r - e - suerte(x.s))), k = K.eq * (q.n < 15 ? 1.5 : 1); q.o += k * err; z.d += k * err; S.lp += 0.004 * (r - e);
      // lo que deja hacer el rival en cada estadística, comparado con lo que suelen hacer estos jugadores
      const esp = Object.fromEntries(ES.map((k2) => [k2, 0])), hec = { ...esp };
      for (const a of mio.values()) { const j = S.J[a[0]]; if (j) for (const k2 of ES) { esp[k2] += ritmo(S, j, k2) * a[4]; hec[k2] += a[POS[k2]]; } }
      for (const k2 of ES) if (esp[k2] > 1) { S.fk ??= {}; S.fk[k2] = (S.fk[k2] ?? 1) * (1 + K.fk * (Math.max(0.5, Math.min(1.6, hec[k2] / esp[k2])) - 1)); z.riv[k2] += K.riv * (Math.max(0.4, Math.min(1.8, hec[k2] / esp[k2])) - z.riv[k2]); }
      for (const pid in q.ro) { if (S.J[pid]?.e !== id) { delete q.ro[pid]; continue; } if (mio.has(+pid)) continue; if (cd.has(+pid)) { q.ro[pid] *= 1 - K.aus; q.cd[pid] = (q.cd[pid] || 0) + K.cd * (1 - (q.cd[pid] || 0)); } else q.ro[pid] += K.aus * (1 - q.ro[pid]); }
      q.n++; q.u = d;
      for (const a of mio.values()) {
        let j = S.J[a[0]]; if (!j) j = S.J[a[0]] = { n: a[1], p: a[2] || 'G', e: id, m: Math.max(5, a[4] * 0.8), mf: a[4], u1: a[4], ti: a[3], r: {}, v: [0, 0], u: d, k: 0 };
        if (j.e !== id && S.E[j.e]) { delete S.E[j.e].ro[a[0]]; delete S.E[j.e].cd[a[0]]; } j.e = id; j.n = a[1]; if (a[2]) j.p = a[2]; q.ro[a[0]] = (q.ro[a[0]] ?? 0) * (1 - K.aus); if (q.cd[a[0]]) q.cd[a[0]] *= 1 - K.cd;
        const mi = a[4], T = S.lm[tipo(j.p)], g = 0.985 ** (mi / 30); j.m += K.m * (mi - j.m); j.mf += K.mf * (mi - j.mf); j.u1 = mi; j.ti += 0.25 * (a[3] - j.ti); j.u = d; j.k++;
        for (const k2 of ES) { const r2 = (j.r[k2] ??= [0, 0]), b = K.r[k2] ** (mi / 30); r2[0] = r2[0] * b + a[POS[k2]]; r2[1] = r2[1] * b + mi; const t2 = (T[k2] ??= [0, 0]); t2[0] = t2[0] * 0.99995 + a[POS[k2]]; t2[1] = t2[1] * 0.99995 + mi; }
        const X = [a[7] - a[9], a[9], a[11]], Y = [a[6] - a[8], a[8], a[10]], bc = K.r.pts ** (mi / 30), bh = K.pd ** (mi / 30), T2 = tipo(j.p); j.c ??= [0, 0, 0, 0]; j.h ??= [0, 0, 0, 0, 0, 0]; S.ta ??= structuredClone(LG().ta); for (let i = 0; i < 3; i++) { j.c[i] = j.c[i] * bc + X[i]; j.h[2 * i] = j.h[2 * i] * bh + Y[i]; j.h[2 * i + 1] = j.h[2 * i + 1] * bh + X[i]; S.ta[T2][i] += 0.0003 * mi / 25 * (X[i] / mi - S.ta[T2][i]); } j.c[3] = j.c[3] * bc + mi;
        const gp = K.pmv ** (mi / 30); j.pm ??= [0, 0]; j.pm[0] = j.pm[0] * gp + a[19]; j.pm[1] = j.pm[1] * gp + mi; j.v[0] = j.v[0] * g + juego(a); j.v[1] = j.v[1] * g + mi;
      }
    }
  }

  // ---------- probabilidades ----------
  const fi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), q = 0.3989422804 * Math.exp(-z * z / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - q : q; };
  const suma = (a, n) => a.slice(0, n).reduce((x, y) => x + y, 0);
  const mas = (mu, sd, lin) => 1 - fi((lin - mu) / sd); // más de una línea acabada en ,5
  const lg = (p) => Math.log(p / (1 - p)), si = (x) => 1 / (1 + Math.exp(-x));
  const partes = { F: 'todo', H: 'mitad', Q: 'cuarto' };
  // P(local gana / supera el hándicap h) y P(total > línea) para todo el partido (F), primera mitad (H) y primer cuarto (Q)
  const margen = (m, t = 'F') => { const c = C().sd[t]; return [(m.L - m.V) * c.m, c.sm]; }, total = (m, t = 'F') => { const c = C().sd[t]; return [(m.L + m.V) * c.t, c.st]; };
  const trozo = { F: [0, 99], H: [0, 2], S: [2, 4], Q: [0, 1], Q2: [1, 2], Q3: [2, 3], Q4: [3, 4] };
  const gana = (m, t = 'F') => { const [a, s] = margen(m, t); return t === 'F' ? fi(a / s) : [mas(a, s, 0.5), 1 - mas(a, s, 0.5) - fi((-0.5 - a) / s), fi((-0.5 - a) / s)]; };
  const cubre = (m, h, t = 'F') => { const [a, s] = margen(m, t); return mas(a, s, -h); };
  const masDe = (m, l, t = 'F') => { const [a, s] = total(m, t); return mas(a, s, l); };
  const equipoMas = (m, l, lado2, t = 'F') => (t === 'F' ? mas(m[lado2], C().sd.E, l) : mas(m[lado2] * C().sd[t].t, C().sd[t].se, l));
  // Jugador: binomial negativa con la dispersión de cada estadística, y una corrección final comprobada con partidos no vistos.
  const muDe = (j, k) => (COMB[k] ? COMB[k].reduce((s, x) => s + j.mu[x], 0) : j.mu[k]);
  function cruda(mu, k, n) { const D = C().dis[k], r = 1 / (D[0] / mu + D[1]), q = r / (r + mu); let p = q ** r, ac = 0; for (let i = 0; i < n; i++) { ac += p; p *= (i + r) / (i + 1) * (1 - q); } return Math.max(1e-6, Math.min(1 - 1e-6, 1 - ac)); }
  const jugMas = (j, k, n) => { const c = C().cal[k] || [0, 1]; return si(c[0] + c[1] * lg(cruda(muDe(j, k), k, n))); }; // P(n o más)
  // Reparto de probabilidad de cada valor (0, 1, 2...) de un jugador
  function dist(mu, k, D = C().dis[k]) { const r = 1 / (D[0] / mu + D[1]), q = r / (r + mu), o = []; let p = q ** r, s = 0; for (let i = 0; i < 90 && s < 0.9999; i++) { o.push(p); s += p; p *= (i + r) / (i + 1) * (1 - q); } return o; }
  const cali = (k, p) => { const c = C().cal[k] || [0, 1]; p = Math.max(1e-5, Math.min(1 - 1e-5, p)); return si(c[0] + c[1] * lg(p)); };
  const dobleCru = (j) => { const [a, b, c] = ['pts', 'reb', 'asi'].map((k) => jugMas(j, k, 10)); return [a * b + a * c + b * c - 2 * a * b * c, a * b * c]; }, doble = (j) => cali('dd', dobleCru(j)[0]), triple = (j) => Math.min(doble(j), cali('td', dobleCru(j)[1]));
  // Quién es el máximo del partido (si empatan se reparte) y duelo entre dos jugadores
  function maximo(js, k, vs) { const D = js.map((j, i) => { const d = dis2(j, k, vs?.[i]); let s = 0; return { d, F: d.map((x) => { const a = s; s += x; return a + x / 2; }) }; }), v = D.map((a, i) => a.d.reduce((s, x, n) => s + x * D.reduce((q, b, l) => (l === i ? q : q * (b.F[n] ?? 1)), 1), 0)), t = suma(v, 99); return js.map((j, i) => [j, v[i] / t]).sort((a, b) => b[1] - a[1]); }
  function duelo(a, b, k, va, vb) { const x = dis2(a, k, va), y = dis2(b, k, vb); let g = 0, e = 0, s = 0; for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i] || 0; g += p * s; e += p * (y[i] || 0); s += y[i] || 0; } return [g, e, Math.max(0, 1 - g - e)]; }
  // Un cuarto para un jugador: tit dice si se espera que salga de titular
  const muQ = (j, w, tit) => { const c = C().jq[w]; return Math.exp(c[0] + c[1] * Math.log(j.mu[w[0] === 'r' ? 'reb' : w[0] === 'a' ? 'asi' : 'pts']) + c[2] * (tit ? 1 : 0) + c[3] * Math.log(j.min / 30)); };
  const jugQ = (j, w, n, tit) => cali(w, 1 - suma(dist(muQ(j, w, tit), w), n));
  const LQ = { q1: [3, 5, 7, 10, 12], q2: [3, 5, 7, 10, 12], q3: [3, 5, 7, 10, 12], q4: [3, 5, 7, 10, 12], r1: [1, 2, 3, 4, 5], a1: [1, 2, 3, 4] }, IQ = { q1: 0, q2: 1, q3: 2, q4: 3, r1: 4, a1: 5 };
  // Primera canasta en juego (los tiros libres no cuentan): solo los diez titulares esperados
  const pcX = (j) => [Math.log(j.mu.tc / j.min), j.p[0] === 'C' ? 1 : 0, j.p.includes('F') ? 1 : 0, Math.log(j.min)];
  function primera(js) { const c = C().pc, e = js.map((j) => Math.exp(punto(c.b, pcX(j)))), t = suma(e, 99); return js.map((j, i) => [j, c.c * e[i] / t]).sort((a, b) => b[1] - a[1]); }
  const antes = (m, k) => { const c = C()[k]; return si(c[0] + c[1] * (m.L - m.V)); }; // P(el local llega antes a 10 o 20 puntos)
  // Totales de equipo: más de una línea (z = 'L', 'V' o 'T' los dos juntos) y quién hace más
  const teMas = (te, k, z, l) => { const s = C().ts[k]; return z === 'T' ? mas(te.L[k] + te.V[k], s[1], l) : mas(te[z][k], s[0], l); };
  const teQuien = (te, k) => { const d = te.L[k] - te.V[k], s = C().ts[k][2], a = mas(d, s, 0.5), b = fi((-0.5 - d) / s); return [a, 1 - a - b, b]; };
  const entre = (a, s, x, y) => fi((y - a) / s) - fi((x - a) / s);
  const MARG = [[1, 5], [6, 10], [11, 15], [16, 20], [21, 99]];
  function especiales(m) { // m: { L, V }
    const c = C(), [a, s] = margen(m), e0 = entre(a, s, -0.5, 0.5), mg = (g) => MARG.map(([x, y], i) => (g > 0 ? entre(a, s, x - 0.5, y + 0.5) : entre(a, s, -y - 0.5, -x + 0.5)) + (i ? 0 : e0 / 2));
    const [h, sh] = margen(m, 'H'), hf = [0, 0, 0, 0, 0, 0]; for (let d = -60; d <= 60; d++) { const p = entre(h, sh, d - 0.5, d + 0.5), g = fi((a + c.hf[0] * (d - h)) / c.hf[1]), i = d > 0 ? 0 : d ? 4 : 2; hf[i] += p * g; hf[i + 1] += p * (1 - g); }
    const q = ['Q', 'Q2', 'Q3', 'Q4'].map((t) => total(m, t)), top = q.map(([x, sx], i) => { let r = 0; for (let n = 20; n < 110; n++) r += entre(x, sx, n - 0.5, n + 0.5) * q.reduce((z, [y, sy], l) => (l === i ? z : z * fi((n - 0.5 - y) / sy)), 1); return r; });
    return { mL: mg(1), mV: mg(-1), pro: Math.min(0.2, c.pro * e0), par: c.par, hf, top: [...top, 1 - suma(top, 4)], a10: antes(m, 'a10'), a20: antes(m, 'a20') };
  }
  // Probabilidades con el partido en juego: va el marcador, falta una parte «q» del partido (de 0 a 1).
  function enVivo(m, L, V, q) { const c = C().sd.F, x = Math.max(0.0005, q), a = L - V + (m.L - m.V) * x, b = L + V + (m.L + m.V) * x, z = LG().vivo, s = c.sm * Math.sqrt(x) * (z[0] + z[1] * x), st = c.st * Math.sqrt(x) * (z[0] + z[1] * x); return { gana: fi(a / s), L: (b + a) / 2, V: (b - a) / 2, masDe: (l) => mas(b, st, l) }; }
  // Lista de mercados de un partido: cada fila tiene una línea y sus dos lados. «r» es el resultado, si ya se jugó: { L: puntos por cuarto, V: ... }.
  const med = (x) => Math.floor(x) + 0.5;
  const LJ = { pts: [10, 15, 20, 25, 30], reb: [4, 6, 8, 10, 12], asi: [2, 4, 6, 8, 10], t3: [1, 2, 3, 4, 5], rob: [1, 2, 3], tap: [1, 2, 3], rt: [1, 2, 3, 4], per: [1, 2, 3, 4, 5], tl: [1, 2, 4, 6, 8], tc: [2, 4, 6, 8, 10], pra: [15, 20, 25, 30, 35, 40], pr: [15, 20, 25, 30, 35], pa: [15, 20, 25, 30, 35], ra: [5, 8, 11, 14, 17] };
  // te: totales de equipo esperados. ex: lo que pasó aparte del marcador { s: { L, V } totales, a10, a20 }
  function mercados(m, c, r, te, ex) {
    const G = [], x = { L: m[0], V: m[1] }, ok = (f) => (r ? f() : null), pt = (l, T) => r[l].slice(...trozo[T]).reduce((a, b) => a + b, 0);
    for (const T in trozo) {
      const [mm] = margen(x, T), [tt] = total(x, T), mit = T === 'H' || T === 'S', d = () => pt('L', T) - pt('V', T), s = () => pt('L', T) + pt('V', T), paso = T === 'F' ? [-9, -6, -3, 0, 3, 6, 9] : mit ? [-4, -2, 0, 2, 4] : [-2, 0, 2], pasoT = T === 'F' ? [-15, -10, -5, 0, 5, 10, 15] : mit ? [-8, -4, 0, 4, 8] : [-4, 0, 4], pasoE = T === 'F' ? [-10, -5, 0, 5, 10] : mit ? [-6, -3, 0, 3, 6] : [-3, 0, 3];
      if (T === 'F') { const p = gana(x); G.push({ k: 'gana', T, f: [{ a: [p, ok(() => d() > 0)], b: [1 - p, ok(() => d() < 0)] }] }); }
      else { const [a, e, b] = gana(x, T); G.push({ k: 'gana', T, f: [{ a: [a, ok(() => d() > 0)], e: [e, ok(() => d() === 0)], b: [b, ok(() => d() < 0)] }] }); }
      const hs = new Set(paso.map((z) => -med(mm) + z)), ts = new Set(pasoT.map((z) => med(tt) + z)); if (T === 'F' && c) { if (c.h % 1) hs.add(c.h); if (c.t % 1) ts.add(c.t); }
      G.push({ k: 'hand', T, f: [...hs].sort((p, q) => p - q).map((h) => { const p = cubre(x, h, T); return { l: h, casa: T === 'F' && c?.h === h, a: [p, ok(() => d() + h > 0)], b: [1 - p, ok(() => d() + h < 0)] }; }) });
      G.push({ k: 'total', T, f: [...ts].sort((p, q) => p - q).map((l) => { const p = masDe(x, l, T); return { l, casa: T === 'F' && c?.t === l, a: [p, ok(() => s() > l)], b: [1 - p, ok(() => s() < l)] }; }) });
      for (const z of ['L', 'V']) { const e = T === 'F' ? x[z] : x[z] * C().sd[T].t; G.push({ k: 'equipo', T, z, f: pasoE.map((q) => med(e) + q).map((l) => { const p = equipoMas(x, l, z, T); return { l, a: [p, ok(() => pt(z, T) > l)], b: [1 - p, ok(() => pt(z, T) < l)] }; }) }); }
    }
    // Especiales. o: opciones sueltas [clave, probabilidad, salió]
    const E = especiales(x), M = () => pt('L', 'F') - pt('V', 'F'), h = () => pt('L', 'H') - pt('V', 'H'), qs = () => { const q = [0, 1, 2, 3].map((i) => r.L[i] + r.V[i]), mx = Math.max(...q); return q.filter((y) => y === mx).length > 1 ? 4 : q.indexOf(mx); }, sg = (y) => (y > 0 ? 0 : y < 0 ? 2 : 1), una = (k, o) => G.push({ k, T: 'X', o });
    una('margen', [['L', E.mL, 1], ['V', E.mV, -1]].flatMap(([z, p, g]) => MARG.map(([a, b], i) => [z + i, p[i], ok(() => g * M() >= a && g * M() <= b)])));
    una('hf', E.hf.map((p, i) => [i, p, ok(() => sg(h()) * 2 + (M() > 0 ? 0 : 1) === i)]));
    una('top', E.top.map((p, i) => [i, p, ok(() => qs() === i)]));
    una('pro', [['si', E.pro, ok(() => r.L.length > 4)], ['no', 1 - E.pro, ok(() => r.L.length <= 4)]]);
    una('par', [['par', E.par, ok(() => (pt('L', 'F') + pt('V', 'F')) % 2 === 0)], ['impar', 1 - E.par, ok(() => (pt('L', 'F') + pt('V', 'F')) % 2 === 1)]]);
    for (const k of ['a10', 'a20']) una(k, [['L', E[k], ex?.[k] ? ex[k] === 'L' : null], ['V', 1 - E[k], ex?.[k] ? ex[k] === 'V' : null]]);
    if (te?.L) for (const k in TE) { const R = ex?.s, v = (z) => (z === 'T' ? R.L[k] + R.V[k] : R[z][k]), [a, e, b] = teQuien(te, k), D = () => R.L[k] - R.V[k], pa = k === 'reb' || k === 'asi' ? 3 : k === 't3' || k === 'per' ? 2 : 1;
      G.push({ k: 'gana', T: 'E', s: k, f: [{ a: [a, R ? D() > 0 : null], e: [e, R ? D() === 0 : null], b: [b, R ? D() < 0 : null] }] });
      for (const z of ['L', 'V', 'T']) { const n = z === 'T' ? te.L[k] + te.V[k] : te[z][k]; G.push({ k: 'est', T: 'E', s: k, z, f: [-2, -1, 0, 1, 2].map((q) => med(n) + q * pa).filter((l) => l > 0).map((l) => { const p = teMas(te, k, z, l); return { l, a: [p, R ? v(z) > l : null], b: [1 - p, R ? v(z) < l : null] }; }) }); } }
    return G;
  }
  // Jugador guardado: [id, nombre, puesto, minutos, ...lo esperado en cada ES, (minutos reales, ...lo que hizo, [por cuartos])]
  const deFila = (a) => { const n = 4 + ES.length; return { id: a[0], n: a[1], p: a[2], min: a[3], mu: Object.fromEntries(ES.map((k, i) => [k, a[4 + i]])), real: a.length > n ? (a[n] ? { min: a[n], ...Object.fromEntries(ES.map((k, i) => [k, a[n + 1 + i]])), q: a[n + 1 + ES.length] || null } : { min: 0 }) : null }; };
  const hizoQ = (r, w) => (r?.min && r.q ? r.q[IQ[w]] : null), cuantos10 = (r) => ['pts', 'reb', 'asi', 'rob', 'tap'].filter((k) => r[k] >= 10).length;
  const hizo = (r, k) => (r?.min ? (COMB[k] || [k]).reduce((s, x) => s + r[x], 0) : null);

  // Resumen de ESPN -> partido compacto. Jugador: [id, nombre, puesto, titular, min, pts, tc, tci, t3, t3i, tl, tli, reb, asi, per, rob, tap, reo, faltas, +/-]; si no jugó, min 0 y motivo.
  const num = (x) => +x || 0, par = (x) => String(x || '0-0').split('-').map(num);
  function lee(s) {
    const c = s.header.competitions[0], o = { id: +s.header.id, f: c.date, t: s.header.season.year, tipo: s.header.season.type, neutral: c.neutralSite ? 1 : 0 };
    for (const x of c.competitors) o[x.homeAway === 'home' ? 'L' : 'V'] = { id: +x.team.id, a: x.team.abbreviation, p: num(x.score), q: (x.linescores || []).map((y) => num(y.displayValue ?? y.value)) };
    for (const t of s.boxscore?.teams || []) { const k = +t.team.id === o.L.id ? 'L' : 'V', m = Object.fromEntries((t.statistics || []).map((y) => [y.name, y.displayValue])); o[k].s = [...par(m['fieldGoalsMade-fieldGoalsAttempted']), ...par(m['threePointFieldGoalsMade-threePointFieldGoalsAttempted']), ...par(m['freeThrowsMade-freeThrowsAttempted']), num(m.offensiveRebounds), num(m.totalRebounds), num(m.assists), num(m.steals), num(m.blocks), num(m.totalTurnovers ?? m.turnovers), num(m.fouls)]; }
    for (const t of s.boxscore?.players || []) {
      const k = +t.team.id === o.L.id ? 'L' : 'V', z = t.statistics?.[0]; if (!z) continue; const ix = Object.fromEntries((z.keys || []).map((y, i) => [y, i]));
      o[k].j = (z.athletes || []).map((a) => { const v = (n) => a.stats?.[ix[n]], b = [+a.athlete.id, a.athlete.displayName, a.athlete.position?.abbreviation || '', a.starter ? 1 : 0]; if (a.didNotPlay || !a.stats?.length) return [...b, 0, a.reason || '']; return [...b, num(v('minutes')), num(v('points')), ...par(v('fieldGoalsMade-fieldGoalsAttempted')), ...par(v('threePointFieldGoalsMade-threePointFieldGoalsAttempted')), ...par(v('freeThrowsMade-freeThrowsAttempted')), num(v('rebounds')), num(v('assists')), num(v('turnovers')), num(v('steals')), num(v('blocks')), num(v('offensiveRebounds')), num(v('fouls')), num(v('plusMinus'))]; });
    }
    if (s.plays?.length > 100) o.x = jugadas(s);
    const p = (s.pickcenter || [])[0]; if (p?.overUnder) o.c = { casa: p.provider?.name, h: p.spread, t: p.overUnder, o: p.overOdds, u: p.underOdds, L: p.homeTeamOdds?.moneyLine, V: p.awayTeamOdds?.moneyLine, hL: p.homeTeamOdds?.spreadOdds, hV: p.awayTeamOdds?.spreadOdds };
    return o;
  }
  // Jugador en directo. v: { h: lo que lleva en cada estadística, q: parte del partido que falta, dif: diferencia en el marcador, tit: titular esperado }
  const vjX = (j, k, h, q, tit, dif) => { const e = j.mu[k] * (1 - q); return [1, Math.log((h + 1) / (e + 1)), Math.log(j.min / 30), tit ? 1 : 0, dif / 10 * (tit ? 1 : 0), dif / 10 * (tit ? 0 : 1), Math.log(j.mu[k])]; };
  function quedaVivo(j, k, v) { const V = C().vj, T = V[k] || V.pts, x = vjX(j, k, v.h[k] || 0, v.q, v.tit, v.dif), f = (i) => Math.exp(Math.max(-1.5, Math.min(1, punto(T[i] || V.pts[i], x)))), p = Math.max(0, Math.min(2, 3 - 4 * v.q)), i = Math.min(1, Math.floor(p)), g = v.q > 0.75 ? 1 + (f(0) - 1) * (1 - v.q) * 4 : f(i) + (f(i + 1) - f(i)) * (p - i); return Math.max(0.001, j.mu[k] * v.q * g); }
  function jugVivo(j, k, n, v) { const ks = COMB[k] || [k], h = ks.reduce((s, x) => s + (v.h[x] || 0), 0); if (h >= n) return 1; if (v.q <= 0) return 0; if (v.q >= 1) return jugMas(j, k, n); return Math.max(0, Math.min(1, 1 - suma(dist(ks.reduce((s, x) => s + quedaVivo(j, x, v), 0), k), n - h))); }
  // Los demás mercados de jugador en directo. dis2: reparto de lo que hará al final, contando lo que ya lleva
  const dis2 = (j, k, v) => { if (!v) return dist(muDe(j, k), k); const ks = COMB[k] || [k], h = ks.reduce((s, x) => s + (v.h[x] || 0), 0); return [...Array(h).fill(0), ...(v.q <= 0 ? [1] : dist(ks.reduce((s, x) => s + quedaVivo(j, x, v), 0), k))]; };
  function dobleVivo(j, v) { const p = ['pts', 'reb', 'asi'].map((k) => jugVivo(j, k, 10, v)), [a, b, c] = p, ya = p.filter((x) => x === 1).length, d = a * b + a * c + b * c - 2 * a * b * c, t = a * b * c; return [ya > 1 ? 1 : ya ? d : Math.min(1, cali('dd', d)), ya > 2 ? 1 : ya > 1 ? t : Math.min(cali('dd', d), cali('td', t))]; }
  // Cuarto en juego: null si ya acabó. ot: están en la prórroga
  function jugQVivo(j, w, n, v) { const i = w[0] === 'q' ? +w[1] - 1 : 0, f = v.ot ? 0 : Math.max(0, Math.min(1, (v.q - (1 - (i + 1) / 4)) * 4)), h = v.h.q?.[IQ[w]] || 0; if (h >= n) return 1; if (f <= 0) return null; return f >= 1 ? jugQ(j, w, n, v.tit) : Math.max(0, 1 - suma(dist(Math.max(0.001, muQ(j, w, v.tit) * f), w), n - h)); }
  // Bajas de ESPN: { jugador: { n, e: equipo, s: baja o duda, v: vuelta } }
  const leeBajas = (inj) => { const b = {}; for (const t of inj.injuries || []) for (const i of t.injuries || []) { const id = +(i.athlete?.id || String(i.athlete?.links?.[0]?.href).match(/\/id\/(\d+)/)?.[1]); if (id) b[id] = { n: i.athlete.displayName, e: +t.id, s: i.status === 'Out' ? 'baja' : 'duda', v: i.details?.returnDate || '' }; } return b; };
  const fuera = (bajas, f) => { const d = new Date(Date.parse(f) - 5 * 36e5).toISOString().slice(0, 10); return (id) => bajas[id]?.s === 'baja' && !(bajas[id].v && bajas[id].v < d); };
  // Previsión tal como se guarda. La hacen igual el robot y la web (cuando cambia una baja a última hora).
  const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, filaJ = (j) => [j.id, j.n, j.p, r1(j.min), ...ES.map((k) => r2(j.mu[k]))];
  const pre = (S, m, juega) => { const x = predice(S, m, juega); return { m: [r2(x.L), r2(x.V)], b: x.b2b, te: Object.fromEntries(['L', 'V'].map((z) => [z, Object.fromEntries(Object.entries(x.te[z]).map(([k, v]) => [k, r2(v)]))])), tit: x.tit, jL: x.jL.map(filaJ), jV: x.jV.map(filaJ) }; };
  // Donde no se publican las bajas (LG().falta), quien lleva varios partidos sin jugar se da por baja
  function previa(S, m, bajas) { const no0 = fuera(bajas, m.f), li = LG().falta, sin = (li) => (id) => { const e = S.E[S.J[id]?.e]; return bajas[id]?.s !== 'juega' && (no0(id) || (e?.ro[id] ?? 0) * (1 - (e?.cd[id] || 0)) > li); }, no = li ? sin(li) : no0, x = pre(S, m, (id) => !no(id)), vale = (l, e) => l.filter((j) => { const a = S.E[e]?.ro[j[0]] ?? 1, cd = S.E[e]?.cd[j[0]] || 0; return j[3] >= 8 && cd < 0.7 && (a < 0.8 || S.J[j[0]].m >= 18); }); x.jL = vale(x.jL, m.L); x.jV = vale(x.jV, m.V); if (li) { const no2 = sin(LG().faltaE); x.m = pre(S, m, (id) => !no2(id)).m; } return x; } // al marcador le va mejor esperar más antes de dar a alguien por baja
  const RAROS = ['per', 'tl', 'tc']; // casi ninguna casa los ofrece: solo salen si se piden
  // Elegidos: jugadores con minutos seguros. La opción más probable de cada uno dentro del tramo de cuota justa, dos por partido como mucho.
  function elige(ms, a, b, k = '', duda = () => false) {
    return ms.flatMap((m) => ['L', 'V'].flatMap((z) => m['j' + z].map(deFila).filter((j) => j.min >= LG().fijo && (j.real || !duda(j.id))).map((j) => { let w = null; for (const x in LJ) if (k ? x === k : !RAROS.includes(x)) for (const n of LJ[x]) { const p = jugMas(j, x, n); if (1 / p >= a && 1 / p < b && (!w || p > w.p)) w = { m, e: m[z], id: j.id, j: j.n, min: j.min, k: x, n, p, h: j.real ? hizo(j.real, x) : undefined }; } return w; })).filter(Boolean).sort((x, y) => y.p - x.p).slice(0, 2)).sort((x, y) => y.p - x.p);
  }
  // Jugada a jugada resumido. pc: [lado, jugador] de la primera canasta en juego; a10 y a20: quién llega antes; q: puntos por cuarto, y rebotes y asistencias del primero
  function jugadas(s) { const c = s.header.competitions[0], L = +c.competitors.find((x) => x.homeAway === 'home').team.id, o = { q: {} }, de = (id) => (o.q[id] ??= [0, 0, 0, 0, 0, 0]);
  for (const p of s.plays || []) { const q = p.period?.number || 1, a = (p.participants || []).map((x) => +x.athlete?.id), z = +p.team?.id === L ? 'L' : 'V', tl = /free throw/i.test(p.type?.text || '') || /free throw/i.test(p.text || '');
    if (p.scoringPlay && a[0]) { if (q <= 4) de(a[0])[q - 1] += p.scoreValue || 0; if (!tl && !o.pc) o.pc = [z, a[0]]; if (!tl && q === 1 && a[1] && /assist/i.test(p.text || '')) de(a[1])[5]++; }
    if (q === 1 && /rebound/i.test(p.type?.text || '') && a[0]) de(a[0])[4]++;
    for (const [k, n] of [['a10', 10], ['a20', 20]]) if (!o[k]) { if (p.homeScore >= n) o[k] = 'L'; else if (p.awayScore >= n) o[k] = 'V'; } }
  return o; }
  // Cambia de liga: pone sus números de ajuste y sus líneas
  const usa = (x) => { globalThis.SPBC = x; if (x.liga?.K) for (const k in x.liga.K) K[k] = typeof K[k] === 'object' ? { ...K[k], ...x.liga.K[k] } : x.liga.K[k]; if (x.liga?.LJ) Object.assign(LJ, x.liga.LJ); if (x.liga?.LQ) Object.assign(LQ, x.liga.LQ); };
  globalThis.SPB = { usa, LG, dis2, dobleVivo, jugQVivo, vjX, quedaVivo, jugVivo, leeBajas, fuera, pre, previa, RAROS, TE, LQ, IQ, MARG, trozo, dist, cali, dobleCru, doble, triple, maximo, duelo, muQ, jugQ, pcX, primera, antes, teMas, teQuien, especiales, hizoQ, cuantos10, jugadas, lg, si, lee, elige, enVivo, libre, LJ, mercados, deFila, hizo, ES, COMB, POS, K, nuevo, mete, predice, gana, cubre, masDe, equipoMas, jugMas, muDe, cruda, margen, total, dia, eqX, minX, jugX, ritmo, tipo, fi, verano };
})();