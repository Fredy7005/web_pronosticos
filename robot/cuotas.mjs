// Cuándo se piden cuotas a The Odds API y cómo se guardan, para no gastar dos créditos en lo mismo.
//  1. Mirar qué partidos hay es gratis. Solo se piden cuotas de una liga cuando tiene un partido nuevo a 3 días o menos.
//  2. Cada petición trae la jornada entera, así que se guarda entera y esa jornada no se vuelve a pedir.
//  3. Repaso: el día del partido se renuevan si tienen más de dos días, pero solo si el gasto del mes va por debajo del ritmo.
//  4. Nunca se pasa del tope del mes, y lo guardado no se borra hasta que se juega (luego pasa a cuotas_historial.json).
export const COMPETICIONES = {
  SP1: 'soccer_spain_la_liga', SP2: 'soccer_spain_segunda_division', E0: 'soccer_epl',
  I1: 'soccer_italy_serie_a', D1: 'soccer_germany_bundesliga', F1: 'soccer_france_ligue_one',
  CL: 'soccer_uefa_champs_league', EL: 'soccer_uefa_europa_league', ECL: 'soccer_uefa_europa_conference_league',
  LIB: 'soccer_conmebol_copa_libertadores', ARG: 'soccer_argentina_primera_division', MEX: 'soccer_mexico_ligamx',
  AUS: 'soccer_australia_aleague', CHI: 'soccer_chile_campeonato', KOR: 'soccer_korea_kleague1'
};
const H = 3600e3, DIA = 24 * H;
export const CFG = { dias: 3, mercados: 'h2h,totals', tope: +(process.env.ODDS_TOPE_MES || 500), repaso: true, repasoHoras: 14, viejas: 48 };
export const coste = (cfg) => cfg.mercados.split(',').length; // una región; cada mercado, un crédito
// Último partido de la jornada: se sigue mientras no haya un hueco de más de 40 horas.
export function finJornada(ds, desde) { let f = desde; for (const d of ds) if (d > f && d - f <= 40 * H) f = d; return Math.min(f, desde + 5 * DIA); }
// ev: { liga: [{ id, d }] } con d en milisegundos · vistos: { id: cuándo se guardó } → [{ l, desde, hasta, motivo }]
export function plan(ev, vistos, uso, ahora, cfg = CFG) {
  const nuevas = [], repasos = [], c = coste(cfg);
  for (const l in ev) {
    const xs = ev[l].filter((e) => e.d > ahora + 0.25 * H).sort((a, b) => a.d - b.d), ds = xs.map((e) => e.d);
    const n = xs.find((e) => !vistos[e.id] && e.d <= ahora + cfg.dias * DIA);
    if (n) nuevas.push({ l, hasta: finJornada(ds, n.d), motivo: 'nueva' });
    else { const r = xs.find((e) => vistos[e.id] && e.d <= ahora + cfg.repasoHoras * H && ahora - vistos[e.id] > cfg.viejas * H); if (cfg.repaso && r) repasos.push({ l, hasta: finJornada(ds, r.d), motivo: 'repaso' }); }
  }
  let g = uso.gastado; const f = new Date(ahora), dm = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 0)).getUTCDate(), queda = () => Math.min(cfg.tope, g + (uso.quedan ?? Infinity) - (g - uso.gastado)), r = [];
  for (const x of nuevas) if (g + c <= queda()) { r.push(x); g += c; }
  for (const x of repasos) if (g + c <= Math.min(queda(), cfg.tope * 0.85 * f.getUTCDate() / dm)) { r.push(x); g += c; }
  return r;
}
export const usoDe = (G, ahora) => { const m = new Date(ahora).toISOString().slice(0, 7); return G.uso?.mes === m ? G.uso : { mes: m, gastado: 0, peticiones: 0 }; };

const API = 'https://api.the-odds-api.com/v4/sports/';
// G: lo guardado (odds.json). convertir(liga, eventos) devuelve los partidos con los nombres de la web.
export async function pedir(G, clave, convertir, ahora = Date.now(), cfg = CFG, traer = fetch) {
  const vivos = (G.partidos || []).filter((p) => +new Date(p.d) > ahora - 3 * H), uso = usoDe(G, ahora), vistos = Object.fromEntries(Object.entries(G.vistos || {}).filter(([, t]) => ahora - t < 15 * DIA));
  const sale = (estado) => ({ fecha: G.fecha || null, partidos: vivos, vistos, uso, estado });
  if (!clave) return sale('sin clave');
  const baja = async (u) => { try { return await traer(API + u + `apiKey=${clave}`, { signal: AbortSignal.timeout(30000) }); } catch { return null; } }; // nunca se escribe la dirección: lleva la clave
  const ev = {}, fecha = (t) => new Date(t).toISOString().slice(0, 19) + 'Z';
  for (const [l, s] of Object.entries(COMPETICIONES)) {
    const r = await baja(`${s}/events?commenceTimeTo=${fecha(ahora + 8 * DIA)}&`); // gratis
    if (r?.status === 401) return sale('sin créditos o clave no válida'); if (r?.status === 429) return sale('demasiadas peticiones seguidas');
    if (r?.ok) ev[l] = (await r.json()).map((e) => ({ id: e.id, d: +new Date(e.commence_time) }));
    const q = r?.headers?.get('x-requests-remaining'); if (q != null && Number.isFinite(+q)) uso.quedan = +q;
  }
  let estado = 'ok', bien = 0;
  for (const x of plan(ev, vistos, uso, ahora, cfg)) {
    const r = await baja(`${COMPETICIONES[x.l]}/odds?regions=eu&markets=${cfg.mercados}&oddsFormat=decimal&commenceTimeFrom=${fecha(ahora)}&commenceTimeTo=${fecha(x.hasta + H)}&`);
    if (!r) continue; if (!r.ok) { estado = r.status === 401 || r.status === 429 ? 'sin créditos' : 'error ' + r.status; if (r.status === 401 || r.status === 429) break; continue; }
    const xs = await r.json(), ult = r.headers?.get('x-requests-last'), q = r.headers?.get('x-requests-remaining');
    uso.gastado += ult != null ? +ult : coste(cfg); uso.peticiones++; if (q != null && Number.isFinite(+q)) uso.quedan = +q;
    const ps = convertir(x.l, xs).map((p) => ({ ...p, t: ahora }));
    for (const p of ps) { const i = vivos.findIndex((v) => v.i === p.i); if (i >= 0) vivos[i] = p; else vivos.push(p); }
    // También se apuntan los que aún no tienen cuotas, para no volver a pedir la jornada por ellos hasta el repaso.
    for (const e of ev[x.l]) if (e.d <= x.hasta + H) vistos[e.id] = ahora;
    bien++; console.log(`The Odds API: ${x.l} (${x.motivo}), ${ps.length} partidos`);
  }
  if (bien) G.fecha = new Date(ahora).toISOString();
  return sale(estado);
}
// Cuota media que se vio por última vez de cada partido. Sirve para el historial y para seguir mejorando el modelo.
export function archivar(A, ps, ahora = Date.now()) {
  const r3 = (n) => Math.round(n * 1e3) / 1e3;
  for (const p of ps) {
    if (+new Date(p.d) < ahora) continue; // empezado: ya no es una cuota de antes del partido
    const cs = Object.values(p.casas || {}), o = cs.length ? [0, 1, 2].map((i) => r3(cs.reduce((s, c) => s + c[i], 0) / cs.length)) : p.media; if (!o) continue;
    const v = (A[p.i] ??= { a: o, ta: ahora }); v.o = o; v.t = ahora; if (p.pou) v.m = r3(p.pou[0]); // a: primera que se vio; o: última; m: probabilidad de más de 2,5
  }
  for (const i in A) if (ahora - A[i].t > 800 * DIA) delete A[i];
  return A;
}
