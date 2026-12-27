// Modelo de SportPredicts. Lo usan la web y los robots, así que los dos calculan exactamente lo mismo.
// Cada equipo tiene una fuerza (lo que hace y lo que recibe) en goles, tiros, tiros a puerta, córners, faltas y tarjetas,
// que se corrige después de cada partido según el rival. También en «m»: los goles que las casas esperaban de él en sus partidos YA JUGADOS.
// Con esas fuerzas, una regresión calcula lo que se espera de cada equipo. Las cuotas del propio partido no entran en «nuestro modelo».
// Los números están en coeficientes.js: se ajustaron con las temporadas 2019/20 a 2025/26 (tiros y córners, desde 2021/22; ritmo de gol según el marcador, desde 2022/23), sin tocar la 2026/27. Los de jugadores (jugc, tit), con la 2026/27 y lo que hizo cada uno en las dos temporadas anteriores (datos/carrera), comprobado con partidos no usados en el ajuste. También con la 2026/27: eqj (jugadores que suelen salir, en tiros, faltas y tarjetas) y gol.vr (expulsiones en directo).
(() => {
  const CO = globalThis.SPC, ES = ['g', 'st', 's', 'c', 'f', 'y'], KS = [...ES, 'm'];
  const RHO = -0.06; // corrige los marcadores bajos: hay menos 1-0 y más 1-1 de los que da Poisson
  const sinMargen = (t) => { let a = 0.5, b = 2; for (let i = 0; i < 50; i++) { const k = (a + b) / 2; if (t.reduce((x, c) => x + c ** -k, 0) > 1) a = k; else b = k; } return t.map((c) => c ** -((a + b) / 2)); };
  // Tarjetas = amarillas + rojas.
  const dato = (p, k) => (k === 'y' ? (p.y ? [p.y[0] + (p.rd?.[0] || 0), p.y[1] + (p.rd?.[1] || 0)] : null) : k === 'm' ? p.mk || null : p[k] || null);

  // Con un expulsado un equipo tira menos y el rival más: se corrige al aprender de ese partido, no en el resultado que se enseña.
  function sinRojas(p, k, v) { const j = CO.hip[k].aj, r = p.rd || p.rx, n = v && j && r ? r[0] - r[1] : 0; if (!n) return v; const a = j[0] ** Math.abs(n), b = j[1] ** Math.abs(n); return n > 0 ? [v[0] / a, v[1] / b] : [v[0] / b, v[1] / a]; }

  // ---------- goles ----------
  const pois = (l) => { const v = [Math.exp(-l)]; for (let i = 1; i < 11; i++) v.push(v[i - 1] * l / i); return v; };
  function matriz(lh, la, rho = RHO) {
    const a = pois(lh), b = pois(la), q = []; let s = 0;
    for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) {
      let v = a[i] * b[j];
      if (rho && i < 2 && j < 2) v *= Math.max(0.05, i + j === 0 ? 1 - lh * la * rho : i + j === 2 ? 1 - rho : i === 0 ? 1 + lh * rho : 1 + la * rho);
      q.push(v); s += v;
    }
    let h = 0, x = 0, g = 0; const t = Array(21).fill(0);
    for (let i = 0, n = 0; i < 11; i++) for (let j = 0; j < 11; j++, n++) { const v = (q[n] /= s); t[i + j] += v; if (i > j) h += v; else if (i === j) x += v; if (i && j) g += v; }
    const p = (f) => { let z = 0; for (let i = 0, n = 0; i < 11; i++) for (let j = 0; j < 11; j++, n++) if (f(i, j)) z += q[n]; return z; };
    return { lh, la, h, x, t, p, btts: g, mas: (n) => 1 - t.slice(0, Math.ceil(n)).reduce((z, y) => z + y, 0) };
  }
  // Goles esperados de cada equipo que mejor explican las cuotas de 1X2 y de más/menos 2,5.
  function esperados(pr, over) {
    let x = [1.5, 1.2]; const w = over == null ? 1 : Math.sqrt(0.3), F = (v) => { const m = matriz(v[0], v[1]); return [m.h - pr[0], w * (m.x - pr[1]), 1 - m.h - m.x - pr[2], over == null ? 0 : m.mas(2.5) - over]; };
    for (let i = 0; i < 12; i++) {
      const f = F(x), e = 1e-3, a = F([x[0] + e, x[1]]).map((z, j) => (z - f[j]) / e), b = F([x[0], x[1] + e]).map((z, j) => (z - f[j]) / e), D = (u, v) => u.reduce((s, z, j) => s + z * v[j], 0);
      const A = D(a, a) + 1e-6, B = D(a, b), C = D(b, b) + 1e-6, p = -D(a, f), q = -D(b, f), t = A * C - B * B, dx = [(p * C - q * B) / t, (A * q - B * p) / t].map((z) => Math.max(-0.6, Math.min(0.6, z)));
      x = [0, 1].map((j) => Math.max(0.1, Math.min(6, x[j] + dx[j]))); if (Math.abs(dx[0]) + Math.abs(dx[1]) < 1e-4) break;
    }
    return x;
  }
  const ajustar = (pr, over) => matriz(...esperados(pr, over));

  // ---------- goles según va el marcador ----------
  // El ritmo de gol cambia durante el partido: quien gana afloja, quien pierde aprieta y con 0-0 se marca algo menos. CO.gol.r: cuánto, en cada parte
  // [gana por 1, gana por 2 o más, pierde por 1, pierde por 2 o más, 0-0]. Se sigue minuto a minuto la probabilidad de cada marcador.
  // Así salen de la misma cuenta el resultado, los marcadores, cada parte y el descanso/final.
  const K = 9, GO = CO.gol, lt = (x) => Math.log(x / (1 - x)), sig = (x) => 1 / (1 + Math.exp(-x));
  const desde = (i = 0, j = 0) => { const P = new Float64Array(K * K); P[i * K + j] = 1; return P; };
  const T1 = new Float64Array(K * K), T2 = T1.slice(), T3 = T1.slice(), T4 = T1.slice(), TT = T1.slice();
  function avanza(P, [lh, la], parte, th, pasos) { // parte: qué parte del partido se avanza (de 0 a 1)
    const n = K * K, h = parte / pasos, z = Math.exp(th[4]), ef = (d) => (d === 0 ? 1 : Math.exp(d === 1 ? th[0] : d > 1 ? th[1] : d === -1 ? th[2] : th[3])), fh = [], fa = []; for (let d = -K; d <= K; d++) { fh.push(lh * ef(d)); fa.push(la * ef(-d)); }
    const der = (p, o) => { o.fill(0); for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const c = i * K + j, v = p[c]; if (v < 1e-12) continue; const q = i + j ? v : v * z; if (i < K - 1) { const x = q * fh[i - j + K]; o[c] -= x; o[c + K] += x; } if (j < K - 1) { const x = q * fa[i - j + K]; o[c] -= x; o[c + 1] += x; } } };
    for (let k = 0; k < pasos; k++) {
      der(P, T1); for (let i = 0; i < n; i++) TT[i] = P[i] + h / 2 * T1[i]; der(TT, T2); for (let i = 0; i < n; i++) TT[i] = P[i] + h / 2 * T2[i]; der(TT, T3); for (let i = 0; i < n; i++) TT[i] = P[i] + h * T3[i]; der(TT, T4);
      for (let i = 0; i < n; i++) P[i] += h / 6 * (T1[i] + 2 * T2[i] + 2 * T3[i] + T4[i]);
    }
    return P;
  }
  const primera = (l, q, n) => avanza(desde(), l, q, GO.r[0], n), final = (l, q, n) => avanza(primera(l, q, n), l, 1 - q, GO.r[1], n + 1);
  // Todo lo que se puede preguntar a una tabla de marcadores. lh y la: goles medios de cada equipo.
  function tabla(q) {
    let h = 0, x = 0, g = 0, lh = 0, la = 0; const t = Array(2 * K - 1).fill(0);
    for (let i = 0, n = 0; i < K; i++) for (let j = 0; j < K; j++, n++) { const v = q[n]; t[i + j] += v; if (i > j) h += v; else if (i === j) x += v; if (i && j) g += v; lh += i * v; la += j * v; }
    const p = (f) => { let z = 0; for (let i = 0, n = 0; i < K; i++) for (let j = 0; j < K; j++, n++) if (f(i, j)) z += q[n]; return z; };
    return { lh, la, h, x, t, p, btts: g, mas: (n) => 1 - t.slice(0, Math.ceil(n)).reduce((z, y) => z + y, 0) };
  }
  // l: ritmo de gol de cada equipo con el marcador empatado. q: parte de los goles de antes del descanso.
  function goles(l, q = GO.p[0]) {
    const H = primera(l, q, 3); let R = null; const F = avanza(H.slice(), l, 1 - q, GO.r[1], 4);
    return { ...tabla(F), F, l, q, partes: () => (R ??= partes(H, l, q)) };
  }
  // Retoca los marcadores lo justo para que sumen exactamente el 1X2, el más de 2,5 y el ambos marcan que se enseñan. Así todos los apartados dicen lo mismo.
  function cuadra(m, pr, over, btts) {
    const q = m.F.slice(), ob = [...pr, over, 1 - over, btts, 1 - btts], de = []; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) de.push([i > j ? 0 : i === j ? 1 : 2, i + j > 2 ? 3 : 4, i && j ? 5 : 6]);
    for (let v = 0; v < 12; v++) for (const g of [0, 1, 2]) { const s = [0, 0, 0, 0, 0, 0, 0]; for (let n = 0; n < q.length; n++) s[de[n][g]] += q[n]; for (let n = 0; n < q.length; n++) q[n] *= ob[de[n][g]] / s[de[n][g]]; }
    let R = null; return { ...tabla(q), F: q, l: m.l, q: m.q, partes: () => { if (!R) { const P = m.partes(), s = [0, 0, 0], f = (k) => '1X2'.indexOf(k[1]); for (const k in P.df) s[f(k)] += P.df[k]; R = { ...P, df: Object.fromEntries(Object.entries(P.df).map(([k, x]) => [k, x * pr[f(k)] / s[f(k)]])) }; } return R; } };
  }
  // Cada parte por separado, descanso/final y en qué parte hay más goles.
  function partes(H, l, q) {
    const G = {}, S2 = new Float64Array(K * K), df = { 11: 0, '1X': 0, 12: 0, X1: 0, XX: 0, X2: 0, 21: 0, '2X': 0, 22: 0 }, mas = [0, 0, 0], s = (x) => (x > 0 ? '1' : x < 0 ? '2' : 'X');
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const v = H[i * K + j]; if (v < 1e-9) continue; const g = (G[i + j ? Math.max(-4, Math.min(4, i - j)) : 'cero'] ??= { d: i - j, n: 0, t: [] }); g.n += v; g.t[i + j] = (g.t[i + j] || 0) + v; } // la segunda parte depende de la diferencia al descanso
    for (const [k, g] of Object.entries(G)) {
      const d = k === 'cero' ? 0 : +k, u = k === '0' ? 1 : 0, i0 = Math.max(u, d), j0 = Math.max(u, -d), Z = avanza(desde(i0, j0), l, 1 - q, GO.r[1], 4), t2 = [];
      for (let i = i0; i < K; i++) for (let j = j0; j < K; j++) { const v = Z[i * K + j]; if (!v) continue; const a = i - i0, b = j - j0; S2[a * K + b] += v * g.n; df[s(d) + s(i - j)] += v * g.n; t2[a + b] = (t2[a + b] || 0) + v; }
      g.t.forEach((x, a) => t2.forEach((y, b) => { mas[a > b ? 0 : a === b ? 1 : 2] += x * y; }));
    }
    return { 1: tabla(H), 2: tabla(S2), df, mas };
  }
  // Ritmo de gol que mejor explica unas probabilidades de 1X2 y de más de 2,5.
  function ritmo(pr, over, q, x) {
    const w = over == null ? 1 : Math.sqrt(0.3), F = (v) => { const m = final(v, q, 2); let h = 0, y = 0, o = 0; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const z = m[i * K + j]; if (i > j) h += z; else if (i === j) y += z; if (i + j > 2) o += z; } return [h - pr[0], w * (y - pr[1]), 1 - h - y - pr[2], over == null ? 0 : o - over]; };
    for (let i = 0; i < 6; i++) {
      const f = F(x), e = 1e-3, a = F([x[0] + e, x[1]]).map((z, j) => (z - f[j]) / e), b = F([x[0], x[1] + e]).map((z, j) => (z - f[j]) / e), D = (u, v) => u.reduce((s, z, j) => s + z * v[j], 0);
      const A = D(a, a) + 1e-6, B = D(a, b), C = D(b, b) + 1e-6, p = -D(a, f), r = -D(b, f), t = A * C - B * B, dx = [(p * C - r * B) / t, (A * r - B * p) / t].map((z) => Math.max(-0.6, Math.min(0.6, z)));
      x = [0, 1].map((j) => Math.max(0.05, Math.min(6, x[j] + dx[j]))); if (Math.abs(dx[0]) + Math.abs(dx[1]) < 2e-4) break;
    }
    return x;
  }
  // Marcadores cuando se sabe cuántos goles de media se esperan de cada equipo.
  function deMedias(lh, la, q = GO.p[0]) {
    let x = [lh, la]; for (let i = 0; i < 4; i++) { const m = final(x, q, 2); let a = 0, b = 0; for (let j = 0; j < K; j++) for (let k = 0; k < K; k++) { a += j * m[j * K + k]; b += k * m[j * K + k]; } x = [x[0] * lh / a, x[1] * la / b]; }
    return goles(x, q);
  }
  // ---------- en directo ----------
  // Lo que falta por jugar de cada parte según el minuto (goles de cada 5 minutos en 5.800 partidos; el último número es el añadido).
  const RIT = [[0.72, 0.98, 0.94, 0.92, 0.98, 0.95, 0.91, 1, 1, 0.6], [0.81, 1, 0.89, 0.85, 0.86, 0.82, 0.89, 0.89, 0.94, 1.06]];
  function falta(parte, min, extra) { const w = RIT[parte], t = w.reduce((s, x) => s + x, 0); if (extra) return w[9] * Math.max(0.15, 1 - extra / (parte ? 7 : 4)) / t; let s = 0; for (let i = 0; i < 9; i++) s += w[i] * Math.max(0, Math.min(1, i + 1 - min / 5)); return (s + w[9]) / t; }
  // Probabilidades con el partido empezado. m: goles de partido() · g: marcador · parte 1 o 2 · min: minuto de esa parte (0 a 45) · extra: minutos de añadido · rojas: [local, visitante]
  function enVivo(m, { g, parte, min, extra = 0, rojas = [0, 0] }) {
    if (g[0] > 7 || g[1] > 7) return null; const d = Math.max(-2, Math.min(2, rojas[0] - rojas[1])), f = (n) => GO.vr[n > 0 ? 0 : 1] ** Math.abs(n), l = [m.l[0] * f(d), m.l[1] * f(-d)], P = desde(g[0], g[1]);
    if (parte === 1) { avanza(P, l, m.q * falta(0, min, extra), GO.r[0], 4); avanza(P, l, 1 - m.q, GO.r[1], 5); } else avanza(P, l, (1 - m.q) * falta(1, min, extra), GO.r[1], 5);
    return tabla(P);
  }
  // De la cuota a la probabilidad. Quitado el margen, las casas aún se quedan algo cortas con el favorito y con el empate: esto lo corrige.
  const afina = (t) => { const [a, b, c] = GO.o, e = [Math.exp(a * Math.log(t[0]) + b), Math.exp(a * Math.log(t[1]) + c), Math.exp(a * Math.log(t[2]))], s = e[0] + e[1] + e[2]; return e.map((x) => x / s); };

  // ---------- fuerza de cada equipo ----------
  // Cada equipo guarda, por estadística: [ataque lento, defensa lenta, ataque rápido, defensa rápida, partidos, ventaja en casa].
  const nuevoEstado = () => ({ T: {}, L: {}, A: {}, n: 0 });
  const equipo = (E, e) => (E.T[e] ??= Object.fromEntries(KS.map((k) => [k, [0, 0, 0, 0, 0, 0]])));
  // Al cambiar de temporada las fuerzas se acercan a la media: las plantillas cambian.
  function descanso(E) { for (const e of Object.values(E.T)) for (const k of KS) { const H = CO.hip[k], u = e[k]; for (let z = 0; z < 4; z++) u[z] *= H.corte; u[4] *= H.olvido; u[5] *= 0.9; } E.n = 0; E.d0 = null; }
  function suma(E, p) {
    const h = equipo(E, p.h), a = equipo(E, p.a), r = p.ar ? (E.A[p.ar] ??= { f: [0, 0], y: [0, 0] }) : null; E.n++; E.d0 ??= p.d;
    for (const k of KS) {
      const v = sinRojas(p, k, dato(p, k)); if (!v) continue;
      const H = CO.hip[k], s0 = k === 'm' ? 0 : 0.5, l = (E.L[k] ??= [v[0] + s0, v[1] + s0, 0]), q = Math.max(H.ql, 1 / (l[2] + 2)); if (H.dev && l[2] > 30) l[3] = (l[3] || 0) + H.dev * (Math.log((v[0] + v[1] + 0.5) / (l[0] + l[1] + 0.5)) - (l[3] || 0)); l[0] += q * (v[0] - l[0]); l[1] += q * (v[1] - l[1]); l[2]++;
      if (l[2] < 30) continue;
      const u = h[k], w = a[k], c = (x) => Math.max(-H.lo, Math.min(H.hi, x));
      for (const z of [0, 1]) {
        const e = z ? 1 : Math.exp(u[5]), m0 = l[0] * Math.exp(u[2 * z] + w[2 * z + 1]) * e, m1 = l[1] * Math.exp(w[2 * z] + u[2 * z + 1]) / e, e0 = c((v[0] - m0) / l[0]), e1 = c((v[1] - m1) / l[1]), gu = Math.max(H.eta[z], 1 / (u[4] + H.m0)), gw = Math.max(H.eta[z], 1 / (w[4] + H.m0));
        u[2 * z] += gu * e0; w[2 * z + 1] += gw * e0; w[2 * z] += gw * e1; u[2 * z + 1] += gu * e1; if (!z) u[5] += H.hv * (e0 - e1);
      }
      u[4]++; w[4]++;
      if (r && r[k]) { const m = l[0] * Math.exp(u[0] + w[1]) + l[1] * Math.exp(w[0] + u[1]); r[k][0] += ((v[0] + v[1]) / m - 1 - r[k][0]) / (Math.min(r[k][1], H.max) + H.enc); r[k][1]++; }
    }
  }
  // Lo que se sabe justo antes de un partido: variables de local y visitante, con y sin estadísticas.
  function foto(E, p) {
    const h = E.T[p.h], a = E.T[p.a], L = E.L; if (!h || !a || !L.g || L.g[2] < 60) return null;
    const n = Object.fromEntries(KS.map((k) => [k, Math.min(h[k][4], a[k][4])])), hay = (k) => L[k] && L[k][2] > 59 && n[k] >= 1, st = KS.every(hay), r = p.ar && E.A[p.ar];
    const pares = (ks, lado) => { const o = lado ? a : h, c = lado ? h : a, x = [1]; for (const k of ks) { for (const z of [0, 2]) x.push(o[k][z] + c[k][z + 1], c[k][z] + o[k][z + 1]); x.push(h[k][5]); } return x; };
    const dif = (k) => Math.abs(h[k][0] + a[k][1] - a[k][0] - h[k][1] + 0.25), S = { n, st, sinM: E.sinM, off: Object.fromEntries(KS.filter((k) => L[k]).map((k) => [k, [Math.log(L[k][0]), Math.log(L[k][1])]])) };
    S.b = [0, 1].map((z) => [...pares(['g'], z), dif('g')]); if (hay('m')) S.bm = [0, 1].map((z) => [...pares(['g', 'm'], z), dif('m')]);
    if (st) {
      const f = new Date(p.d), w = f.getUTCDay(), dia = Math.min(1.1, (f - new Date(E.d0 || p.d)) / 864e5 / 270) - 0.5, c7 = 1 / (n.g + 5), h24 = f.getUTCHours() + f.getUTCMinutes() / 60;
      S.r = Object.fromEntries(ES.filter((k) => CO.hip[k].dev).map((k) => [k, [L[k][3] || 0]])); // si en esa liga últimamente se ve más o menos de lo normal
      S.x = [0, 1].map((z) => [...pares(KS, z), r ? r.f[0] : 0, r ? r.y[0] : 0]); S.dg = dif('m');
      // Nivel de la liga, momento de la temporada, hora, día entre semana y cuánto se conoce a los equipos
      S.e = [0, 1].map((z) => [S.off.g[0] - 0.4, S.off.g[1] - 0.2, S.off.s[0] - 2.55, S.off.st[0] - 1.5, dia, dia ** 2, +(dia > 0.4), p.hc || h24 < 10 || h24 > 21.5 ? 0 : (h24 - 16) / 5, !p.hc && w > 0 && w < 5 ? 1 : 0, c7 * (z ? a.m[0] + h.m[1] : h.m[0] + a.m[1]), c7]);
      if (E.otra) for (const e of S.e) e.fill(0, 4, 9); // otro calendario y otro horario: ahí esos ajustes no valen
    }
    return S;
  }
  const FOTOS = new WeakMap(), copia = (x) => (x ? JSON.parse(JSON.stringify(x)) : nuevoEstado());
  const OTRAS_LIGAS = ['USA', 'BRA', 'MEX', 'ARG', 'JPN', 'AUS', 'CHI', 'KOR', 'CL', 'EL', 'ECL', 'LIB'];
  function fotos(D) {
    if (FOTOS.has(D)) return FOTOS.get(D);
    const E = copia(D.base), R = { m: new Map(), E }, por = (xs) => [...(xs || [])].sort((x, y) => (x.d < y.d ? -1 : 1)), de = (E, p) => { equipo(E, p.h); equipo(E, p.a); return foto(E, p); };
    E.otra = OTRAS_LIGAS.includes(D.id); E.sinM = ['AUS', 'CHI', 'KOR'].includes(D.id); // de estas no hay cuotas pasadas
    if (D.base) descanso(E); for (const p of por(D.previa)) suma(E, p); descanso(E);
    for (const p of por(D.partidos)) { R.m.set(p.i, de(E, p)); suma(E, p); }
    FOTOS.set(D, R); return R;
  }
  const fotoDe = (D, p) => { const F = fotos(D); return F.m.has(p.i) ? F.m.get(p.i) : foto(F.E, p); };
  // Estado al terminar una temporada: con él empieza la siguiente.
  function cierra(base, ps) { const E = copia(base); if (base) descanso(E); for (const p of [...ps].sort((x, y) => (x.d < y.d ? -1 : 1))) suma(E, p); return E; }
  const punto = (b, x, off) => { let s = off; for (let j = 0; j < b.length; j++) s += b[j] * x[j]; return Math.exp(s); };
  // Goles esperados según nuestro modelo, sin mirar las cuotas.
  function golesPropios(D, p) {
    const S = fotoDe(D, p); if (!S || S.n.g < 1) return null;
    const st = S.st && !S.sinM, m = [0, 1].map((z) => (st ? punto(CO.x.g[z], [...S.x[z], S.dg, ...S.e[z]], S.off.g[z]) : S.bm && !S.sinM ? punto(CO.bm[z], S.bm[z], S.off.g[z]) : punto(CO.b[z], S.b[z], S.off.g[z]))); if (!st) return m;
    const c = Math.sqrt(m[0] * m[1]), d = (m[0] / m[1]) ** 0.525; return [c * d, c / d]; // la regresión se queda algo corta con los favoritos: se separa un 5 % más
  }
  // Córners, tarjetas, faltas y tiros. mk: goles esperados según las cuotas, si las hay.
  // D.aj: cuánto cambia lo esperado según los jugadores que suelen salir (datos/ajuste, lo prepara el robot antes de cada partido).
  function conteo(D, p, k, mk) {
    const J = D?.aj?.[p.i]?.[k] || [1, 1]; if (p.ce) return p.ce[k] ? { mh: p.ce[k][0] * J[0], ma: p.ce[k][1] * J[1], ...CO.disp['x' + k], n: 10 } : null; // copas: ya viene calculado del robot
    const S = fotoDe(D, p); if (!S || !S.st) return null;
    const m = [0, 1].map((z) => { const a = mk && Math.log(mk[z]), b = mk && Math.log(mk[1 - z]); return punto(CO[mk ? 'xm' : 'x'][k][z], [...S.x[z], ...(mk ? [a, b, Math.abs(a - b)] : [S.dg]), ...S.e[z], ...(S.r[k] || [])], S.off[k][z]); });
    return { mh: m[0] * J[0], ma: m[1] * J[1], ...CO.disp[(mk ? 'xm' : 'x') + k], n: S.n[k] };
  }
  // Parte de los goles de esa liga que llega antes del descanso.
  function parte1(D, d) { let a = 0, b = 0; for (const xs of [D.previa || [], D.partidos || []]) for (const p of xs) { if (p.d >= d) continue; if (p.ht) { a += p.ht[0] + p.ht[1]; b += p.g[0] + p.g[1]; } } return b > 100 ? a / b : 0.444; }

  // ---------- conteos ----------
  const binom = (m, r, n) => { const v = [(r / (r + m)) ** r]; for (let k = 0; k < n; k++) v.push(v[k] * ((r + k) / (k + 1)) * (m / (r + m))); return v; };
  const sobre = (m, r, l) => 1 - binom(m, r, Math.floor(l)).reduce((s, x) => s + x, 0);
  // Tarjetas: van juntas. Si un equipo ve muchas, el otro también (partido caliente, árbitro duro), y por eso empatan más a tarjetas de lo que saldría por separado.
  // Se calcula el total y después cómo se reparte. tau: cuánto se parecen los dos.
  function junta(c) {
    if (c.J) return c.J; const N = 20, m = c.mh + c.ma, p0 = c.mh / m, T = binom(m, c.rT, N), H = Array(N + 1).fill(0), A = H.slice(), dif = {}, l0 = lt(p0), t0 = c.tau;
    for (let t = 0; t <= N; t++) {
      let l = t ? l0 / t0 * (1 + (t0 - 1) / t) : 0, w; for (let k = 0; k < 3; k++) { let s = 0, u = 0, v = 0; w = []; for (let h = 0; h <= t; h++) { const x = Math.exp(t0 * (LF[t] - LF[h] - LF[t - h] - t * Math.LN2) + t0 * l * (h - t / 2)); w.push(x); s += x; u += h * x; v += h * h * x; } w = w.map((x) => x / s); u /= s; v = v / s - u * u; const d = v ? (t * p0 - u) / (v * t0) : 0; if (Math.abs(d) < 1e-5 || k > 1) break; l += d; }
      w.forEach((x, h) => { const y = x * T[t]; H[h] += y; A[t - h] += y; dif[2 * h - t] = (dif[2 * h - t] || 0) + y; });
    }
    Object.defineProperty(c, 'J', { value: { H, A, dif }, enumerable: false }); return c.J;
  }
  const LF = [0]; for (let i = 1; i < 40; i++) LF.push(LF[i - 1] + Math.log(i));
  const total = (c, l) => sobre(c.mh + c.ma, c.rT, l), propio = (c, lado, l) => (c.tau ? 1 - junta(c)[lado ? 'A' : 'H'].slice(0, Math.floor(l) + 1).reduce((s, x) => s + x, 0) : sobre(lado ? c.ma : c.mh, c.r, l));
  // Diferencia entre local y visitante: gana el local contando la ventaja h.
  function gana(c, h = 0) {
    if (c.tau) { let g = 0, e = 0; for (const [d, x] of Object.entries(junta(c).dif)) if (+d + h > 0) g += x; else if (+d + h === 0) e += x; return [g, e, Math.max(0, 1 - g - e)]; }
    const n = 70, r = c.rG || c.r, x = binom(c.mh, r, n), y = binom(c.ma, r, n); let g = 0, e = 0; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const v = i - j + h; if (v > 0) g += x[i] * y[j]; else if (v === 0) e += x[i] * y[j]; } return [g, e, Math.max(0, 1 - g - e)];
  }

  // ---------- partido completo ----------
  // Junta todo lo que se sabe de un partido antes de jugarse. D: datos de su liga.
  function partido(D, p) {
    const o = p.p || (p.o ? sinMargen(p.o) : p.oc ? sinMargen(p.oc) : null), ou = p.pou?.[0] ?? (Array.isArray(p.ou) ? sinMargen(p.ou)[0] : null), q = GO.p[0] + GO.p[1] * ((D ? parte1(D, p.d) : 0.4445) - 0.4445);
    let m, pr = o && afina(o); const g = p.lam || (D && golesPropios(D, p)) || p.gm, n = g ? deMedias(g[0], g[1], q) : null; // n: nuestro modelo, haya cuotas o no
    // Más de 2,5 goles: cuota y modelo juntos aciertan más que cada uno. Si no hay esa cuota, manda nuestro modelo: el 1X2 solo no dice cuántos goles habrá.
    const nu = n && n.mas(2.5), L = GO.l, over = !o ? null : ou == null ? nu : n ? sig(L[0] + L[1] * lt(ou) + L[2] * lt(nu)) : ou, mk = o && esperados(o, ou);
    if (o) m = goles(ritmo(pr, over, q, mk), q); else { if (!n) return null; m = n; pr = [m.h, m.x, 1 - m.h - m.x]; }
    // «Ambos marcan»: juntar las cuotas con nuestro modelo acierta más que cada uno por su lado.
    const B = CO.btts, z = !n ? null : o ? B.con[0] + B.con[1] * lt(m.btts) + B.con[2] * lt(n.btts) : B.sin[0] + B.sin[1] * lt(n.btts); if (z !== null || o) m = cuadra(m, pr, over ?? m.mas(2.5), z === null ? m.btts : Math.min(sig(z), 0.995 * m.p((i) => i > 0), 0.995 * m.p((i, j) => j > 0)));
    const c = {}; if (D) for (const k of ['c', 'y', 'f', 'st', 's']) { const z = conteo(D, p, k, mk); if (z) c[k] = z; }
    return { pr, over, m, n, c, propio: !o, casas: o && { pr: o, over: ou } };
  }
  const descansoFinal = (M) => M.m.partes().df; // nueve combinaciones
  const signo = (g) => (g[0] > g[1] ? '1' : g[0] < g[1] ? '2' : 'X');
  const FAM = ['Resultado', 'Doble oportunidad', 'Goles', 'Goles por equipo', 'Ambos marcan', 'Primera parte', 'Segunda parte', 'Córners', 'Tarjetas', 'Faltas', 'Tiros a puerta', 'Tiros', 'Jugadores'];
  const NC = { c: ['Córners', 'córners', [7.5, 8.5, 9.5, 10.5, 11.5], [3.5, 4.5, 5.5]], y: ['Tarjetas', 'tarjetas', [2.5, 3.5, 4.5, 5.5], [1.5, 2.5]], f: ['Faltas', 'faltas', [19.5, 21.5, 23.5, 25.5, 27.5], [9.5, 11.5, 13.5]], st: ['Tiros a puerta', 'tiros a puerta', [6.5, 7.5, 8.5, 9.5, 10.5], [2.5, 3.5, 4.5, 5.5]], s: ['Tiros', 'tiros', [21.5, 23.5, 25.5, 27.5, 29.5], [9.5, 11.5, 13.5]] };
  // Lista de opciones de un partido: { f: apartado, t: texto ({H} y {A} son los equipos), x: probabilidad, ok: si se cumplió }.
  function opciones(M, p) {
    const R = [], g = p.g, ht = p.ht, g2 = g && ht ? [g[0] - ht[0], g[1] - ht[1]] : null, m = M.m, pon = (f, t, x, ok) => R.push({ f, t, x, ok });
    const dos = (f, t, x, ok) => { pon(f, `${t[0]}`, x, ok); pon(f, `${t[1]}`, 1 - x, ok === undefined ? undefined : !ok); };
    const s = g && signo(g), si = (c) => (g ? c : undefined);
    [['Gana {H}', '1'], ['Empate', 'X'], ['Gana {A}', '2']].forEach(([t, k], i) => pon('Resultado', t, M.pr[i], si(s === k)));
    pon('Doble oportunidad', '{H} o empate (1X)', M.pr[0] + M.pr[1], si(s !== '2')); pon('Doble oportunidad', 'Empate o {A} (X2)', M.pr[1] + M.pr[2], si(s !== '1')); pon('Doble oportunidad', 'No hay empate (12)', M.pr[0] + M.pr[2], si(s !== 'X'));
    for (const n of [1.5, 2.5, 3.5]) dos('Goles', [`Más de ${n} goles`, `Menos de ${n} goles`], n === 2.5 && M.over != null ? M.over : m.mas(n), si(g && g[0] + g[1] > n));
    for (const n of [0.5, 1.5]) { dos('Goles por equipo', [`{H}: más de ${n} goles`, `{H}: menos de ${n} goles`], m.p((i) => i > n), si(g && g[0] > n)); dos('Goles por equipo', [`{A}: más de ${n} goles`, `{A}: menos de ${n} goles`], m.p((i, j) => j > n), si(g && g[1] > n)); }
    dos('Ambos marcan', ['Ambos marcan', 'No marcan los dos'], m.btts, si(g && g[0] > 0 && g[1] > 0));
    for (const [f, q, z, n] of [['Primera parte', 1, g && ht, '1.ª'], ['Segunda parte', 2, g2, '2.ª']]) {
      const x = m.partes()[q], sz = z && signo(z), sj = (c) => (z ? c : undefined);
      pon(f, `{H} gana la ${n} parte`, x.h, sj(sz === '1')); pon(f, `Empate en la ${n} parte`, x.x, sj(sz === 'X')); pon(f, `{A} gana la ${n} parte`, 1 - x.h - x.x, sj(sz === '2'));
      for (const l of [0.5, 1.5]) dos(f, [`Más de ${l} goles en la ${n} parte`, `Menos de ${l} goles en la ${n} parte`], x.mas(l), sj(z && z[0] + z[1] > l));
      dos(f, [`Ambos marcan en la ${n} parte`, `No marcan los dos en la ${n} parte`], x.btts, sj(z && z[0] > 0 && z[1] > 0));
    }
    for (const k in NC) {
      const c = M.c[k], [f, n, lt, le] = NC[k]; if (!c) continue; const v = g && dato(p, k), sv = (x) => (v ? x : undefined);
      for (const l of lt) dos(f, [`Más de ${l} ${n}`, `Menos de ${l} ${n}`], total(c, l), sv(v && v[0] + v[1] > l));
      for (const l of le) for (const e of [0, 1]) dos(f, [`${e ? '{A}' : '{H}'}: más de ${l} ${n}`, `${e ? '{A}' : '{H}'}: menos de ${l} ${n}`], propio(c, e, l), sv(v && v[e] > l));
      const w = gana(c); pon(f, `{H} hace más ${n}`, w[0], sv(v && v[0] > v[1])); pon(f, `{A} hace más ${n}`, w[2], sv(v && v[0] < v[1]));
    }
    return R;
  }
  // Lo que hizo cada jugador en un partido, sacado del resumen de ESPN. Lo usan el robot y la web.
  const CAMPOS = ['totalGoals', 'goalAssists', 'totalShots', 'shotsOnTarget', 'foulsCommitted', 'foulsSuffered', 'yellowCards', 'redCards', 'saves'];
  const minuto = (p) => { const m = /(\d+)/.exec((p.plays || []).find((x) => x.substitution)?.clock?.displayValue || ''); return m ? Math.min(90, +m[1]) : null; };
  function leerJugadores(resumen) {
    const pen = {}, am = new Set(); for (const s of resumen.keyEvents || []) { const id = s.participants?.[0]?.athlete?.id; if (!id || s.shootout) continue; if (/^penalty/.test(s.type?.type || '')) pen[id] = (pen[id] || 0) + 1; if (/yellow/.test(s.type?.type || '')) am.add(id); }
    return (resumen.rosters || []).map((r) => ({
      id: r.team.id,
      j: (r.roster || []).filter((p) => p.athlete?.id && p.stats?.length).map((p) => {
        const s = Object.fromEntries(p.stats.map((x) => [x.name, x.value])), cambio = minuto(p);
        if (am.has(p.athlete.id) || (p.plays || []).some((x) => x.yellowCard)) s.yellowCards = Math.max(1, s.yellowCards || 0); // con doble amarilla la fuente pone 0 amarillas y 1 roja
        const min = p.starter ? (p.subbedOut ? cambio ?? 70 : 90) : p.subbedIn ? 90 - (cambio ?? 70) : 0;
        return { id: p.athlete.id, n: p.athlete.displayName, p: p.position?.abbreviation || '', tit: p.starter ? 1 : 0, min: min || (p.subbedIn ? 1 : 0), s: CAMPOS.map((c) => Math.max(0, s[c] || 0)), z: Math.max(0, ZONAS.indexOf(zona(p.position?.abbreviation === 'SUB' ? '' : p.position?.abbreviation || '')[0])), pen: pen[p.athlete.id] || 0 };
      })
    }));
  }
  // Cómo se guarda un partido de un jugador. Las dos últimas casillas (puesto y penaltis lanzados) solo si hay algo.
  const filaJ = (dia, rival, casa, x) => [dia, rival, casa, x.min, x.tit, ...x.s, ...(x.z || x.pen ? [x.z] : []), ...(x.pen ? [x.pen] : [])];
  // Alineación del resumen de ESPN: { id del jugador: puesto } de los titulares, o null si aún no ha salido.
  function leerOnce(resumen) {
    const o = {}; for (const r of resumen.rosters || []) { const ts = (r.roster || []).filter((p) => p.starter && p.athlete?.id); if (ts.length !== 11) return null; for (const p of ts) o[p.athlete.id] = p.position?.abbreviation || ''; }
    return Object.keys(o).length === 22 ? o : null;
  }
  // Puesto de ESPN -> [altura en el campo, lado]. Altura: portero 0, defensa 1, mediapunta 4, delantero 5. Lado: de -2 (izquierda) a 2 (derecha).
  const HONDO = { G: 0, CD: 1, LB: 1, RB: 1, LWB: 1.5, RWB: 1.5, SW: 1.9, DM: 2, CM: 3, LM: 3, RM: 3, AM: 4, LW: 4.5, RW: 4.5, LF: 4.5, RF: 4.5, LCF: 4.6, RCF: 4.6, CF: 4.6, F: 5 };
  const sitio = (a) => { const [b, z] = String(a || '').split('-'), h = HONDO[b] ?? { D: 1, M: 3, F: 5 }[b.slice(-1)] ?? 3; return [h, z ? (z === 'L' ? -1 : 1) : /^L/.test(b) ? -2 : /^R/.test(b) ? 2 : 0]; };
  // Reparte un once en líneas, de la portería al ataque. Con sistema (4-2-3-1), según sus números; sin él, por puestos.
  function lineasOnce(js, sis) {
    const xs = js.map((j) => ({ j, s: sitio(j.p) })).sort((a, b) => a.s[0] - b.s[0]), ns = String(sis || '').split('-').map(Number), R = [];
    if (ns.length > 1 && ns.reduce((a, b) => a + b, 0) === 10 && xs.length === 11) { let i = 0; for (const n of [1, ...ns]) { R.push(xs.slice(i, i + n)); i += n; } }
    else { // z: zona donde suele jugar (1 portero, 2 y 3 defensa, 4 y 5 medio, 6 delantero). Con muchos medios, los mediapuntas van delante.
      const de = (...z) => xs.filter((x) => z.includes(x.j.z)), M = de(4, 5), at = M.filter((x) => x.s[0] <= 3), ad = M.filter((x) => !at.includes(x));
      for (const r of [de(1), de(2, 3), ...(M.length > 4 && at.length && ad.length ? [at, ad] : [M]), de(6)]) if (r.length) R.push(r);
    }
    return R.flatMap((r) => (r.length > 5 ? [r.slice(0, Math.ceil(r.length / 2)), r.slice(Math.ceil(r.length / 2))] : [r])).map((r) => r.sort((a, b) => a.s[1] - b.s[1]).map((x) => x.j));
  }
  // Alineaciones del resumen de ESPN: por equipo { casa, sis, t: titulares, s: suplentes }, o null si aún no han salido.
  function leerCampo(resumen) {
    const goles = {}; for (const s of resumen.keyEvents || []) if (s.scoringPlay && !s.shootout && !/own/.test(s.type?.type || '')) { const id = s.participants?.[0]?.athlete?.id; if (id) goles[id] = (goles[id] || 0) + 1; }
    const R = (resumen.rosters || []).map((r) => { const js = (r.roster || []).filter((p) => p.athlete?.id).map((p) => { const pl = p.plays || [], cam = pl.find((x) => x.substitution)?.clock?.displayValue || ''; return { id: String(p.athlete.id), n: p.athlete.displayName, c: p.athlete.lastName || p.athlete.displayName, d: p.jersey || '', p: p.position?.abbreviation || '', tit: !!p.starter, sale: p.subbedOut ? cam || ' ' : '', entra: p.subbedIn ? cam || ' ' : '', g: goles[p.athlete.id] || 0, am: pl.some((x) => x.yellowCard), ro: pl.some((x) => x.redCard) }; }); return { casa: r.homeAway === 'home', sis: r.formation || '', t: js.filter((j) => j.tit), s: js.filter((j) => !j.tit) }; }).sort((a, b) => b.casa - a.casa);
    return R.length === 2 && R.every((r) => r.t.length === 11) ? R : null;
  }
  // Zona donde más ha salido de titular en sus últimos 5 partidos con puesto conocido
  const zonaMas = (J, l) => { const n = {}; for (const x of (J?.m || []).filter((y) => y[4] && y[14]).slice(-5)) n[x[14]] = (n[x[14]] || 0) + 1; return +(Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || { G: 1, D: 3, M: 5, F: 6 }[l]); };
  // Once más probable: el portero y los diez de campo con más probabilidad de ser titulares. En 1.440 onces ya jugados acertó 8,7 de 11 de media.
  function onceEsperado(T, eqs, e) {
    const js = (eqs.find((x) => x.e === e)?.js || []).filter((j) => j.pt !== null && j.pt !== undefined).sort((a, b) => b.pt - a.pt), g = js.find((j) => j.l === 'G'), xs = g ? [g, ...js.filter((j) => j.l !== 'G').slice(0, 10)] : [];
    return xs.length === 11 ? xs.map((j) => ({ id: String(j.id), n: j.n, c: j.n.split(' ').length > 1 ? j.n.split(' ').slice(1).join(' ') : j.n, d: '', p: T.eq[e]?.j[j.id]?.p || j.l, z: j.l === 'G' ? 1 : Math.max(2, zonaMas(T.eq[e]?.j[j.id], j.l)), pt: j.pt })) : null;
  }
  // ---------- mercados por jugador ----------
  // Cada partido de un jugador: [fecha, rival, en casa, minutos, titular, goles, asistencias, tiros, a puerta, faltas, recibidas, amarillas, rojas, paradas]
  // c: columna · l: líneas · pr: minutos de la media de su puesto que se mezclan · r: dispersión · riv: cuenta el rival
  const MJ = {
    gol: { n: '⚽ Gol', c: 5, l: [1, 2], pr: 900, riv: 1 }, asis: { n: '🅰️ Asistencia', c: 6, l: [1], pr: 900 }, part: { n: '⚽🅰️ Marca o asiste', c: 5, c2: 6, l: [1, 2], pr: 900 },
    tiro: { n: '👟 Tiros', c: 7, l: [1, 2, 3], pr: 540, r: 8, riv: 1 }, puerta: { n: '🥅 Tiros a puerta', c: 8, l: [1, 2], pr: 540, r: 8, riv: 1 },
    falta: { n: '🛑 Faltas cometidas', c: 9, l: [1, 2, 3], pr: 540, r: 8, riv: 1 }, recibe: { n: '🤕 Faltas recibidas', c: 10, l: [1, 2, 3], pr: 540, r: 8, riv: 1 },
    amar: { n: '🟨 Tarjeta', c: 11, l: [1], pr: 2500 }, par: { n: '🧤 Paradas', c: 13, l: [2, 3, 4], pr: 900, r: 8, riv: 1 }
  };
  const puesto = (p) => (p === 'G' ? 'G' : /^(CD|D$|D-|LB|RB|CB|WB|SW)/.test(p) ? 'D' : /^(F|CF|LF|RF|S$|ST|LW|RW)/.test(p) ? 'F' : 'M');
  const linea = (p) => zona(p)[0] || puesto(p); // más fino: un lateral no es un central, ni un extremo un delantero. Cada uno se compara con los suyos
  // Probabilidad de llegar a n o más con media m (Poisson, o binomial negativa si hay dispersión r).
  function alMenos(m, n, r) { let p = r ? (r / (r + m)) ** r : Math.exp(-m), s = 0; for (let k = 0; k < n; k++) { s += p; p *= (r ? ((r + k) * m) / (r + m) : m) / (k + 1); } return 1 - s; }
  // M: lo que da partido() para ese encuentro. Así los goles o tiros de un jugador dependen de los que se esperan de su equipo.
  const DE = { gol: ['g', 0], asis: ['g', 0], part: ['g', 0], tiro: ['s', 0], puerta: ['st', 0], falta: ['f', 0], recibe: ['f', 1], amar: ['y', 0], par: ['st', 1] }; // 1: cuenta lo que hace el rival
  const OTRAS = ['gol', 'asis', 'tiro', 'puerta', 'falta', 'recibe', 'amar'];
  // En algunos partidos la fuente da todas las estadísticas a cero menos goles y tarjetas: ahí no cuentan.
  const SEGURAS = ['gol', 'amar'];
  function sinEstadisticas(T) {
    const s = {}; for (const [e, E] of Object.entries(T.eq)) for (const J of Object.values(E.j)) for (const x of J.m) { const c = e + '|' + x[0] + '|' + x[1]; s[c] = (s[c] || 0) + x[7] + x[9] + x[10]; }
    const v = new Set(Object.keys(s).filter((c) => !s[c])); v.parte = v.size / (Object.keys(s).length || 1); return v;
  }
  // ---------- carrera: lo que hizo el jugador en las dos temporadas anteriores, en cualquier liga ----------
  // T.car = { d: día de referencia, m: { zona: media por minuto }, pen: { equipo: penaltis }, j: { id: [partidos, penaltis, zona, minutos de titular, peso, lo hecho y lo normal por estadística y memoria] } }
  // Lo hecho se compara con lo normal de su puesto en la liga en la que jugaba. Lo reciente pesa más: a los 100 y a los 600 días vale la mitad.
  const ZONAS = ['', 'POR', 'LAT', 'CEN', 'MED', 'EXT', 'DEL'], MEM = [100, 600], ME_MIN = 200, FIN = 5;
  const queda = (d, h) => 0.5 ** (d / h);
  function carrera(T, id, J, filas, dia, vale) {
    const K = T.car, b = K.j[id] || [], dd = (new Date(dia) - new Date(K.d)) / 864e5, zu0 = b[2] || 0, o = {};
    OTRAS.forEach((k, i) => { o[k] = MEM.map((h, q) => { const f = queda(dd, h), z = FIN + i * 4 + q * 2; return [(b[z] || 0) * f, (b[z + 1] || 0) * f]; }); });
    let zu = zu0, a = (b[3] || 0) * queda(dd, ME_MIN), w = (b[4] || 0) * queda(dd, ME_MIN), pen = b[1] || 0;
    for (const x of filas) {
      const d = (new Date(dia) - new Date(x[0])) / 864e5, z = x[14] || zu || ZONAS.indexOf(linea(J.p)), mz = K.m[z]; if (x[14]) zu = x[14]; if (x[4]) { const f = queda(d, ME_MIN); a += f * x[3]; w += f; } pen += x[15] || 0;
      if (mz) OTRAS.forEach((k, i) => { if (vale(x, k)) MEM.forEach((h, q) => { const f = queda(d, h); o[k][q][0] += f * x[MJ[k].c]; o[k][q][1] += f * x[3] * mz[i]; }); });
    }
    const v = (k, q) => Math.log((o[k][q][0] + 4) / (o[k][q][1] + 4));
    return { v, zu, pen, min: Math.log((a + 160) / (w + 2) / 90), n: Math.min((b[0] || 0) + filas.length, 100) / 100, o, a, w, pj: (b[0] || 0) + filas.length };
  }
  // Resume la carrera de un jugador hasta un día, para guardarla al cambiar de temporada o de liga.
  function resumeCarrera(T, id, J, dia) {
    const vac = sinEstadisticas(T), e = Object.keys(T.eq).find((q) => T.eq[q].j[id] === J), c = carrera(T, id, J, J.m.filter((x) => x[0] < dia), dia, (x, k) => SEGURAS.includes(k) || !vac.has(e + '|' + x[0] + '|' + x[1])), r = (x) => Math.round(x * 100) / 100;
    return [c.pj, r(c.pen), c.zu, Math.round(c.a), r(c.w), ...OTRAS.flatMap((k) => c.o[k].flatMap((x) => x.map(r)))];
  }
  // Variables de la carrera para un mercado. hz: puesto en el que juega ese día (0 si no se sabe: se toma el de siempre).
  function deCarrera(C, k, hz, penEq) {
    const suyas = k === 'part' ? ['gol', 'asis'] : [k], h = hz || C.zu;
    return [...suyas.flatMap((q) => [C.v(q, 0), C.v(q, 1)]), ...OTRAS.filter((q) => !suyas.includes(q)).map((q) => C.v(q, 1)), C.pen / (penEq + 0.7), C.min, C.n, ...(h && C.zu ? [...[2, 3, 4, 5, 6].map((n) => +(h === n)), +(h > C.zu), +(h < C.zu)] : Array(7).fill(0))];
  }
  // Probabilidad de que salga de titular, antes de saberse la alineación. ds: últimos partidos del equipo · m: los del jugador
  function deTitular(ds, m, dia, l, mt) {
    const y = new Map(m.map((x) => [x[0], x])), u = ds.slice(-10).reverse().map((d) => y.get(d.slice(0, 10))), s = (i) => (u[i]?.[4] ? 1 : 0), b = (i) => (u[i] && !u[i][4] ? 1 : 0), n = u.length || 1, por = l === 'G' ? 1 : 0;
    const peso = (h) => { let a = 0, w = 0; u.forEach((x, i) => { const f = 0.5 ** (i / h); w += f; a += f * (x?.[4] || 0); }); return a / (w || 1); }, am = m.reduce((z, x) => z + x[11], 0), r = u[0]?.[12] ? 1 : 0, r2 = !u[0] && u[1]?.[12] ? 1 : 0, cinco = u[0]?.[11] && am % 5 === 0 ? 1 : 0;
    const hace = ds.length ? Math.min(21, (new Date(dia) - new Date(ds.at(-1).slice(0, 10))) / 864e5) : 7, corto = hace <= 4 ? 1 : 0;
    return [1, s(0), s(1), s(2), s(3), s(4), s(5), b(0), b(1), b(2), (u[0]?.[3] || 0) / 90, peso(2), peso(6), por, por * s(0), por * peso(6), r, r2, cinco, corto, corto * s(0), hace / 21, hace / 21 * s(0), mt / 90, u.slice(0, 2).every((x) => !x) ? 1 : 0, n / 10, +(l === 'D'), +(l === 'F')];
  }
  function calcJugadores(T, p, M, crudo) {
    const vac = sinEstadisticas(T), falta = (e, x, k) => vac.size > 0 && !SEGURAS.includes(k) && vac.has(e + '|' + x[0] + '|' + x[1]);
    const dia = p.d.slice(0, 10), rivalP = {}, media1 = {}, contra = {}, favor = {}, tot = {}, val = (x, Q) => x[Q.c] + (Q.c2 ? x[Q.c2] : 0), sumaV = (xs, Q) => xs.reduce((s, x) => s + val(x, Q), 0), minutos = (xs) => xs.reduce((s, x) => s + x[3], 0);
    for (const [e, E] of Object.entries(T.eq)) for (const J of Object.values(E.j)) {
      const l = puesto(J.p), z = linea(J.p);
      for (const x of J.m) if (x[0] < dia) for (const [k, Q] of Object.entries(MJ)) {
        if ((k === 'par') !== (l === 'G') || falta(e, x, k)) continue;
        const v = val(x, Q); for (const g of new Set([z, l])) { const b = (media1[g + k] ??= [0, 0]); b[0] += v; b[1] += x[3]; const b2 = (rivalP[x[1] + '|' + g + k] ??= [0, 0]); b2[0] += v; b2[1] += x[3]; }
        for (const [C, q] of [[contra, x[1]], [favor, e]]) { const u = ((C[q] ??= {})[k] ??= { s: 0, d: new Set() }); u.s += v; u.d.add(x[0]); }
      }
    }
    for (const C of Object.values(contra)) for (const [k, z] of Object.entries(C)) { const t = (tot[k] ??= [0, 0]); t[0] += z.s; t[1] += z.d.size; }
    const completa = tot.tiro && vac.parte < 0.2 && tot.tiro[0] / tot.tiro[1] > 7; // si no, a la fuente le faltan estadísticas: solo valen goles y tarjetas
    const espera = (k, lado) => { if (!M) return null; const [s, otro] = DE[k], z = otro ? 1 - lado : lado, c = s === 'g' ? [M.m.lh, M.m.la] : M.c[s] && [M.c[s].mh, M.c[s].ma]; return c ? c[z] : null; };
    return [[p.h, p.a], [p.a, p.h]].map(([e, rival], lado) => {
      const E = T.eq[e]; if (!E) return { e, js: [] };
      const ds = E.d.filter((d) => d.slice(0, 10) < dia), hace = (n) => (ds.at(-n) || ds[0] || '').slice(0, 10);
      const penEq = T.car ? (T.car.pen[e] || 0) + Object.values(E.j).reduce((s, J) => s + J.m.reduce((z, x) => z + (x[0] < dia && x[15] || 0), 0), 0) : 0;
      const js = Object.entries(E.j).map(([id, J]) => {
        const m = J.m.filter((x) => x[0] < dia), l = puesto(J.p), pz = linea(J.p), tit = m.filter((x) => x[4]), ult = tit.filter((x) => x[0] >= hace(6));
        if (M?.once ? !(id in M.once) && (ult.length < Math.min(2, ds.length) || J.u.slice(0, 10) < hace(3)) : ult.length < Math.min(2, ds.length) || J.u.slice(0, 10) < hace(3)) return null; // lleva semanas sin ser titular o sin ir convocado
        const mv = m.filter((x) => !falta(e, x, 'tiro')), deK = (k) => (SEGURAS.includes(k) ? m : mv), min = minutos(m), minV = minutos(mv), minK = (k) => (SEGURAS.includes(k) ? min : minV), mt = (minutos(tit) + 160) / (tit.length + 2), real = J.m.find((x) => x[1] === rival && Math.abs(new Date(x[0]) - new Date(dia)) <= 864e5);
        const P = {}, sm = m.length || 1, C = T.car && CO.jugc ? carrera(T, id, J, m, dia, (x, k) => !falta(e, x, k)) : null, hz = real ? real[14] || 0 : ZONAS.indexOf(linea(M?.once?.[id] || ''));
        // Lo que hace en cada estadística comparado con la media de su puesto
        const comp = (g) => OTRAS.map((k) => { const z = media1[g + k]; return z && z[0] ? Math.log((sumaV(deK(k), MJ[k]) + z[0] / z[1] * 700) / (minK(k) + 700) / (z[0] / z[1])) : 0; }), fino = comp(pz), grueso = pz === l ? fino : comp(l), fav = Math.log(M ? (lado ? M.m.la / M.m.lh : M.m.lh / M.m.la) : 1);
        for (const [k, Q] of Object.entries(MJ)) {
          const gr = k === 'amar' ? l : pz, otras = k === 'amar' ? grueso : fino, b = media1[gr + k]; if (!b || !b[1] || !b[0] || !tot[k][0] || (!completa && !['gol', 'amar'].includes(k))) continue; // en algunas ligas falta algún dato
          const tasa = (q, pr) => { const z = media1[gr + q]; return (sumaV(deK(q), MJ[q]) + z[0] / z[1] * pr) / (minK(q) + pr); }, g = tot[k][0] / tot[k][1];
          const de = (C) => { const z = C?.[k]; return z ? (z.s + 6 * g) / (z.d.size + 6) / g : 1; }, ex = espera(k, lado), rel = ex ? ex / (g * de(favor[e])) : Q.riv ? de(contra[rival]) : 1;
          // Variables: media de su puesto, su media corta y larga, lo que se espera del equipo, minutos y tiros
          const x = [1, Math.log(b[0] / b[1] * 90), Math.log(tasa(k, 450) * 90), Math.log(tasa(k, 2200) * 90), Math.log(rel), Math.log(mt / 90), l !== 'G' && completa ? Math.log(Math.max(0.02, tasa('puerta', 540) * 90)) : 0, l !== 'G' && completa ? Math.log(Math.max(0.02, tasa('tiro', 540) * 90)) : 0];
          const base = b[0] / b[1], rec = (h, pr) => { let s = 0, c = 0; const mk = deK(k); mk.forEach((y, i) => { const w = 0.5 ** ((mk.length - 1 - i) / h); s += w * val(y, Q); c += w * y[3]; }); return Math.log((s + base * pr) / (c + pr) / base); }, rp = rivalP[rival + '|' + gr + k] || [0, 0];
          x.push(rec(3, 250), rec(8, 400), Math.log((rp[0] + base * 1500) / (rp[1] + 1500) / base), lado ? 0 : 1, tit.length / sm, (m.at(-1)?.[3] || 0) / 90, ...otras, +(l === 'D'), +(l === 'M'), +(l === 'F'), fav); x.push(x[16] ** 2, x[2] ** 2, x[16] * x[21], x[16] * x[22], x[13] * x[12], x[12] ** 2, +(pz === 'LAT'), +(pz === 'EXT')); // curvas: quien ya tira mucho no sube igual en todos los puestos
          const cc = C && l !== 'G' && CO.jugc[k]; if (cc) x.push(...deCarrera(C, k, Math.max(0, hz), penEq));
          const co = cc || CO.jug?.[k], v = co ? punto(co.b, x, 0) : tasa(k, Q.pr) * mt * rel; if (!Number.isFinite(v)) continue; // primeras jornadas: aún no hay con qué comparar
          P[k] = { x: Q.l.map((n, i) => { const z = alMenos(v, n, co ? co.r : Q.r), c = co?.c?.[i]; return c ? sig(c[0] + c[1] * lt(z)) : z; }), media: sumaV(deK(k), Q) / (deK(k).length || 1), ult: deK(k).slice(-5).map((y) => val(y, Q)), real: real && !falta(e, real, k) ? val(real, Q) : null };
          if (crudo) P[k].v = x;
        }
        const vt = deTitular(ds, m, dia, l, mt), pt = M?.once ? +(id in M.once) : CO.tit ? 1 / (1 + 1 / punto(CO.tit, vt, 0)) : null;
        return { J, id, n: J.n, l, pt, ...(crudo && { vt }), tit: ult.length, de: Math.min(6, ds.length), pj: m.length, P, ...(crudo && { titular: real ? real[4] : 0 }) };
      }).filter(Boolean);
      return { e, js };
    });
  }
  // Tiros, faltas y tarjetas de cada equipo según lo que hicieron en temporadas anteriores los jugadores que seguramente salgan.
  // El equipo solo no sabe quién ha fichado: esto sí. { s: [local, visitante], f, y }: por cuánto se multiplica lo esperado.
  function ajusteEquipos(T, p) {
    if (!T?.car || !CO.eqj) return null; const q = calcJugadores(T, p, null, true); if (q.length !== 2 || q.some((x) => x.js.length < 11)) return null;
    const ind = (x, k) => { let a = 0, b = 0; for (const j of x.js) { const v = j.P[k]?.v; if (!v || j.l === 'G' || v.length < 40) continue; const w = j.pt * Math.exp(v[1]); a += w * Math.exp(v[34]); b += w; } return b ? Math.log(a / b) : null; };
    const R = {}; for (const [k, mio, otro, mas] of [['s', 'tiro', 'tiro'], ['f', 'falta', 'recibe'], ['y', 'amar', 'recibe', 'falta']]) {
      const w = CO.eqj[k], v = [0, 1].map((z) => { const x = [ind(q[z], mio), ind(q[1 - z], otro), mas ? ind(q[z], mas) : 0]; return x.includes(null) ? null : Math.round(1e3 * Math.exp(w[0] + w[1] * x[0] + w[2] * x[1] + (w[3] || 0) * x[2])) / 1e3; }); if (!v.includes(null)) R[k] = v;
    } return Object.keys(R).length ? R : null;
  }
  // ---------- duelos: cada jugador con el rival que suele tener enfrente ----------
  // Zona de un puesto de ESPN: [línea, lado]. LAT lateral, CEN central, MED medio, EXT extremo, DEL delantero.
  function zona(p) {
    const L = /^(L|.*-L$)/.test(p) ? 'L' : /^(R|.*-R$)/.test(p) ? 'R' : 'C';
    if (p === 'G') return ['POR', 'C']; if (/^(LB|RB|LWB|RWB|WB)/.test(p)) return ['LAT', L]; if (/^(CD|CB|D$|SW)/.test(p)) return ['CEN', L];
    if (/^(LM|RM|AM-[LR]|LF|RF|LW|RW)/.test(p)) return ['EXT', L]; if (/^(F|CF|S$|ST)/.test(p)) return ['DEL', L]; return p ? ['MED', L] : ['', 'C'];
  }
  // Once: el real si el partido ya está en los datos; si no, los que más han sido titulares en los últimos 5, los recientes pesan más.
  function onceProbable(T, e, p) {
    const E = T.eq[e]; if (!E) return null;
    const dia = p.d.slice(0, 10), rival = e === p.h ? p.a : p.h, js = Object.values(E.j), hoy = js.filter((J) => J.m.some((x) => x[4] && x[1] === rival && Math.abs(new Date(x[0]) - new Date(dia)) <= 864e5));
    if (hoy.length === 11) return { real: true, js: hoy };
    const ds = E.d.map((d) => d.slice(0, 10)).filter((d) => d < dia).slice(-5); if (ds.length < 3) return null;
    const nota = (J) => J.m.reduce((s, x) => { const i = ds.indexOf(x[0]); return i < 0 || !x[4] ? s : s + 1 + i / 5; }, 0), xs = js.filter((J) => J.p && J.u.slice(0, 10) >= ds.at(-2)).map((J) => [J, nota(J)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]), por = xs.find(([J]) => J.p === 'G');
    return { real: false, js: [...(por ? [por[0]] : []), ...xs.filter(([J]) => J.p !== 'G').slice(0, 10).map((x) => x[0])] };
  }
  const OTRO = { L: 'R', R: 'L', C: 'C' };
  // Rival directo de cada uno: el lateral izquierdo con el extremo derecho del otro equipo, el central con el delantero de su lado, etc.
  function parejas(A, B) { // A, B: listas de jugadores. Devuelve [[jugador de A, su rival de B, zona]]
    const z = (J) => zona(J.p), a = A.map((J) => [J, ...z(J)]), b = B.map((J) => [J, ...z(J)]), conLat = a.some((x) => x[1] === 'LAT'), veces = new Map(), R = [];
    const busca = (lado, lineas, mismoLado) => { let mejor = null; b.forEach(([J, l, s]) => { const i = lineas.indexOf(l); if (i < 0 || (mismoLado && s !== OTRO[lado])) return; const c = i * 10 + (s === OTRO[lado] ? 0 : s === 'C' || lado === 'C' ? 1 : 2) + (veces.get(J) || 0) * 1.5; if (!mejor || c < mejor[1]) mejor = [J, c]; }); if (mejor) veces.set(mejor[0], (veces.get(mejor[0]) || 0) + 1); return mejor && mejor[0]; };
    for (const [J, l, s] of a) {
      const r = l === 'LAT' || (l === 'EXT' && !conLat) ? busca(s, ['EXT', 'LAT'], true) : l === 'CEN' ? busca(s, ['DEL']) : l === 'MED' ? busca(s, ['MED']) : null;
      if (r) R.push([J, r, l === 'CEN' ? 'centro' : l === 'MED' ? 'medio' : 'banda']);
    }
    return R;
  }
  function duelos(T, p) {
    const dia = p.d.slice(0, 10), vac = sinEstadisticas(T), base = {}, on = [p.h, p.a].map((e) => onceProbable(T, e, p)); if (!on[0] || !on[1]) return null;
    const vale = (e, x) => x[0] < dia && !vac.has(e + '|' + x[0] + '|' + x[1]);
    for (const [e, E] of Object.entries(T.eq)) for (const J of Object.values(E.j)) { const l = zona(J.p)[0]; if (l) for (const x of J.m) if (vale(e, x)) { const b = (base[l] ??= { min: 0, f: 0, r: 0, a: 0 }); b.min += x[3]; b.f += x[9]; b.r += x[10]; b.a += x[11]; } }
    const ficha = (e, J) => {
      const m = J.m.filter((x) => vale(e, x)), min = m.reduce((s, x) => s + x[3], 0), b = base[zona(J.p)[0]], t = (i, k) => ({ v: min ? m.reduce((s, x) => s + x[i], 0) / min * 90 : 0, m: b.f + b.r ? b[k] / b.min * 90 : 0 });
      return { e, n: J.n, p: J.p, zona: zona(J.p)[0], pj: m.length, min, f: t(9, 'f'), r: t(10, 'r'), a: t(11, 'a'), ult: m.slice(-10).map((x) => [x[0], x[1], x[9], x[10], x[11]]) };
    };
    // Suave: con pocos minutos se acerca a la media de su puesto. calor: 1 es lo normal.
    const rel = (q, k) => (q[k].m ? (q[k].v * q.min + q[k].m * 450) / (q.min + 450) / q[k].m : 1);
    return { real: on.map((o) => o.real), lados: [0, 1].map((i) => { const e = [p.h, p.a][i], o = [p.a, p.h][i]; return parejas(on[i].js, on[1 - i].js).map(([J, K, z]) => { const a = ficha(e, J), b = ficha(o, K); return { z, a, b, calor: Math.sqrt(rel(a, 'f') * rel(b, 'r')) }; }).sort((x, y) => y.calor - x.calor); }) };
  }
  // Quién marcó, asistió y vio tarjeta. Cada suceso: [equipo 0 o 1, minuto, tipo, jugador, asistente].
// Tipos: g gol, p de penalti, o en propia puerta, a amarilla, r roja; s asistencia que no se sabe de qué gol fue (el quinto dato es cuántas).
const esGol = (x) => x[2] === 'g' || x[2] === 'p' || x[2] === 'o';
function sucesos(e) { // e: partido del marcador de ESPN
  const C = e.competitions[0], ids = ['home', 'away'].map((x) => String(C.competitors.find((c) => c.homeAway === x).team.id));
  return (C.details || []).filter((x) => !x.shootout && (x.scoringPlay || x.yellowCard || x.redCard)).map((x) => [ids.indexOf(String(x.team?.id)), x.clock?.displayValue || '', x.redCard ? 'r' : x.yellowCard ? 'a' : x.ownGoal ? 'o' : x.penaltyKick ? 'p' : 'g', x.athletesInvolved?.[0]?.displayName || '']).filter((x) => x[0] >= 0);
}
function leeAsistencias(r) { // r: resumen de un partido de ESPN. k: por gol; r: por jugador
  const cs = r.header?.competitions?.[0]?.competitors || [], ids = ['home', 'away'].map((x) => String(cs.find((c) => c.homeAway === x)?.team?.id));
  return {
    k: (r.keyEvents || []).filter((x) => x.scoringPlay && !x.shootout && x.participants?.length > 1).map((x) => [x.clock?.displayValue || '', x.participants[0].athlete?.displayName || '', x.participants[1].athlete?.displayName || '']).filter((x) => x[2]),
    r: (r.rosters || []).flatMap((t) => (t.roster || []).map((p) => [ids.indexOf(String(t.team?.id)), p.athlete?.displayName || '', p.stats?.find((s) => s.name === 'goalAssists')?.value || 0])).filter((x) => x[0] >= 0 && x[1] && x[2] > 0)
  };
}
function conAsistencias(ev, A) {
  const R = ev.filter((x) => x[2] !== 's').map((x) => x.slice(0, 4)); if (!A) return R;
  for (const [m, n, a] of A.k) { const x = R.find((y) => esGol(y) && !y[4] && y[1] === m && y[3] === n); if (x) x[4] = a; }
  for (const i of [0, 1]) {
    const G = R.filter((x) => x[0] === i && esGol(x)), libres = A.r.filter((x) => x[0] === i).map(([, n, c]) => [n, c - G.filter((x) => x[4] === n).length]).filter((x) => x[1] > 0);
    if (G.length === 1 && G[0][2] === 'g' && !G[0][4] && libres.length === 1 && libres[0][1] === 1 && libres[0][0] !== G[0][3]) G[0][4] = libres[0][0]; // un solo gol: no hay duda
    else if (libres.reduce((s, x) => s + x[1], 0) <= G.filter((x) => !x[4]).length) for (const [n, c] of libres) R.push([i, '', 's', n, c]);
  }
  return R;
}
globalThis.SPM = { zona, parejas, duelos, sinEstadisticas, esGol, sucesos, leeAsistencias, conAsistencias, MJ, leerJugadores, leerOnce, leerCampo, lineasOnce, onceEsperado, filaJ, calcJugadores, ajusteEquipos, resumeCarrera, zonaDe: (p) => ZONAS.indexOf(zona(p)[0]), FAM, ES, nuevoEstado, equipo, descanso, suma, foto, cierra, fotoDe, sinMargen, afina, dato, matriz, goles, deMedias, enVivo, ajustar, esperados, conteo, golesPropios, partido, opciones, descansoFinal, total, propio, gana, sobre, signo };
})();
