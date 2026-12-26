// Prepara los datos de la web. No necesita instalar nada (Node 20 o superior).
//   node robot/actualizar.mjs
// Fuentes:
//   - football-data.co.uk: resultados, estadísticas, cuotas y próximos partidos. Gratis, sin clave.
//   - The Odds API (opcional, variable ODDS_API_KEY): más casas y copas europeas. Se pide solo lo que hace falta: ver cuotas.mjs.
//   - datos/espn.json (lo prepara resultados.mjs): partidos recién acabados, copas y cuotas de DraftKings.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../coeficientes.js';
import '../modelo.js';
import { pedir, archivar } from './cuotas.mjs';
import { prepara, avanza, GRUPO } from './copas.mjs';
import { ponArbitros } from './arbitros.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = path.join(RAIZ, 'datos');
const FD = 'https://www.football-data.co.uk/';
const AHORA = new Date();

// Umbral de valor: cuota x probabilidad - 1. Por encima del máximo se trata como error de cuota.
const VALOR_MIN = 0.03;
const VALOR_MAX = 0.20;
const CUOTA_MAX = 10; // en cuotas muy altas, un error pequeño de probabilidad parece valor

export const LIGAS = [
  ['SP1', 'LaLiga', 'España', 'laliga'], ['SP2', 'Segunda División', 'España', 'laliga2'],
  ['E0', 'Premier League', 'Inglaterra', 'premier'], ['E1', 'Championship', 'Inglaterra', 'championship'],
  ['E2', 'League One', 'Inglaterra', ''], ['E3', 'League Two', 'Inglaterra', ''], ['EC', 'National League', 'Inglaterra', ''],
  ['I1', 'Serie A', 'Italia', 'serie_a'], ['I2', 'Serie B', 'Italia', ''],
  ['D1', 'Bundesliga', 'Alemania', 'bundesliga'], ['D2', '2. Bundesliga', 'Alemania', ''],
  ['F1', 'Ligue 1', 'Francia', 'ligue1'], ['F2', 'Ligue 2', 'Francia', ''],
  ['N1', 'Eredivisie', 'Países Bajos', 'eredivisie'], ['P1', 'Primeira Liga', 'Portugal', 'primeiraliga'],
  ['B1', 'Jupiler Pro League', 'Bélgica', 'jupiler'], ['T1', 'Süper Lig', 'Turquía', 'superlig'],
  ['G1', 'Super League', 'Grecia', ''],
  ['SC0', 'Premiership', 'Escocia', ''], ['SC1', 'Championship', 'Escocia', ''],
  ['SC2', 'League One', 'Escocia', ''], ['SC3', 'League Two', 'Escocia', '']
].map(([id, nombre, pais, logo]) => ({ id, nombre, pais, logo, tipo: 'completa' }));

// Estas ligas solo traen resultado y cuotas, sin tiros, córners ni tarjetas.
const EXTRA = [
  ['USA', 'MLS', 'Estados Unidos', 'mls', 'USA'], ['BRA', 'Brasileirão', 'Brasil', 'brasil', 'Brazil'],
  ['MEX', 'Liga MX', 'México', 'mx', 'Mexico'], ['ARG', 'Liga Profesional', 'Argentina', 'argentina', 'Argentina'],
  ['JPN', 'J1 League', 'Japón', 'jleague', 'Japan']
].map(([id, nombre, pais, logo, fd]) => ({ id, nombre, pais, logo, fd, tipo: 'basica' }));

const COPAS = [
  ['CL', 'Champions League', 'Europa', 'champions'], ['EL', 'Europa League', 'Europa', 'europa.svg'],
  ['ECL', 'Conference League', 'Europa', 'conference'], ['LIB', 'Copa Libertadores', 'Sudamérica', 'libertadores'],
  ['AUS', 'A-League', 'Australia', 'a_league'], ['KOR', 'K League 1', 'Corea del Sur', 'kleague'], ['CHI', 'Primera División', 'Chile', 'ligachile']
].map(([id, nombre, pais, logo]) => ({ id, nombre, pais, logo, tipo: 'cuotas' }));

const CASAS = { B365: 'Bet365', BW: 'bwin', BFD: 'Betfred', BV: 'BetVictor', PP: 'Paddy Power', SKB: 'Sky Bet', BFE: 'Betfair Exchange' };
const ES_INTERCAMBIO = /exchange|matchbook|smarkets|^betfair$/i;

// ---------- utilidades ----------
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const cuota = (v) => { const n = num(v); return n && n > 1 ? n : null; };
const r4 = (n) => Math.round(n * 1e4) / 1e4;
export const slug = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function leerCsv(texto) {
  const filas = [];
  let campo = '', fila = [], comillas = false;
  const t = texto.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; }
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const cab = (filas.shift() || []).map((x) => x.trim());
  return filas.filter((f) => f.some((x) => x.trim())).map((f) => Object.fromEntries(cab.map((k, i) => [k, (f[i] ?? '').trim()])));
}

// Las horas de football-data son de Londres; se guardan en UTC.
const fmtLondres = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23', day: '2-digit' });
export function fechaUtc(d, h) {
  const m = /^(\d{2})\/(\d{2})\/(\d{2,4})$/.exec(d || '');
  if (!m) return null;
  const anio = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  const [hh, mm] = /^\d{1,2}:\d{2}/.test(h || '') ? h.split(':').map(Number) : [12, 0];
  const base = new Date(Date.UTC(anio, +m[2] - 1, +m[1], hh, mm));
  const p = Object.fromEntries(fmtLondres.formatToParts(base).map((x) => [x.type, x.value]));
  const dif = ((+p.hour - hh) + 24) % 24;
  return new Date(base.getTime() - dif * 3600e3).toISOString().slice(0, 16) + 'Z';
}

function temporada(f = AHORA) {
  const a = f.getUTCMonth() >= 6 ? f.getUTCFullYear() : f.getUTCFullYear() - 1;
  const c = (x) => String(x % 100).padStart(2, '0');
  return { actual: c(a) + c(a + 1), previa: c(a - 1) + c(a), texto: `${a}/${c(a + 1)}` };
}

async function bajar(ruta) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(FD + ruta, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (r.ok) { const b = await r.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } return t.replace(/^(\uFEFF|ï»¿)/, ''); }
    } catch { /* se reintenta */ }
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
  throw new Error('No se pudo descargar ' + ruta);
}

const leerJson = (f, defecto) => { try { return JSON.parse(fs.readFileSync(path.join(SALIDA, f), 'utf8')); } catch { return defecto; } };
function guardar(f, datos) {
  const destino = path.join(SALIDA, f);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, JSON.stringify(datos));
}

// ---------- partidos ----------
const par = (f, a, b) => { const x = num(f[a]), y = num(f[b]); return x === null || y === null ? null : [x, y]; };
const trio = (f, p) => { const t = ['H', 'D', 'A'].map((s) => cuota(f[p + s])); return t.every(Boolean) ? t : null; };
const idPartido = (liga, d, h, a) => `${liga}-${d.slice(0, 10).replace(/-/g, '')}-${slug(h)}-${slug(a)}`;

function partidoJugado(liga, f) {
  const d = fechaUtc(f.Date, f.Time), h = f.HomeTeam, a = f.AwayTeam, g = par(f, 'FTHG', 'FTAG');
  if (!d || !h || !a || !g) return null;
  const p = { i: idPartido(liga, d, h, a), d, h, a, g };
  const pon = (k, v) => { if (v) p[k] = v; };
  pon('ht', par(f, 'HTHG', 'HTAG')); pon('xg', par(f, 'HxG', 'AxG'));
  pon('s', par(f, 'HS', 'AS')); pon('st', par(f, 'HST', 'AST')); pon('f', par(f, 'HF', 'AF'));
  pon('c', par(f, 'HC', 'AC')); pon('y', par(f, 'HY', 'AY')); pon('rd', par(f, 'HR', 'AR'));
  if (f.Referee) p.ar = f.Referee;
  pon('o', trio(f, 'Avg'));      // media de casas antes del partido
  pon('oc', trio(f, 'AvgC'));    // media de cierre
  const ou = [cuota(f['Avg>2.5']), cuota(f['Avg<2.5'])];
  if (ou.every(Boolean)) p.ou = ou;
  const oo = [cuota(f['AvgC>2.5']), cuota(f['AvgC<2.5'])];
  return conMercado(p, p.oc || p.o, p.oc && oo.every(Boolean) ? oo : p.ou);
}
// Goles que las casas esperaban de cada equipo (cuotas de cierre). Nuestro modelo los usa solo cuando el partido ya se ha jugado.
function conMercado(p, o, ou) { if (o) p.mk = globalThis.SPM.esperados(sinMargen(o), ou ? sinMargen(ou)[0] : null).map((x) => Math.round(x * 1e3) / 1e3); return p; }

function proximo(liga, f, h, a) {
  const d = fechaUtc(f.Date, f.Time);
  if (!d || !h || !a) return null;
  const p = { i: idPartido(liga, d, h, a), l: liga, d, h, a, casas: {}, fuente: 'fd' };
  if (f.Referee) p.ar = f.Referee;
  for (const [k, nombre] of Object.entries(CASAS)) { const t = trio(f, k); if (t) p.casas[nombre] = t; }
  const media = trio(f, 'Avg'), max = trio(f, 'Max');
  if (media) p.media = media;
  if (max) p.max = max;
  const ou = {};
  for (const [k, nombre] of [['B365', 'Bet365'], ['BFE', 'Betfair Exchange'], ['Max', 'max'], ['Avg', 'media']]) {
    const t = [cuota(f[k + '>2.5']), cuota(f[k + '<2.5'])];
    if (t.every(Boolean)) ou[nombre] = t;
  }
  if (Object.keys(ou).length) p.ou = ou;
  return p;
}

// Quita el margen con el método de potencia. El reparto proporcional infla las cuotas altas y daba señales falsas.
export function sinMargen(t) {
  let a = 0.5, b = 2;
  for (let i = 0; i < 50; i++) { const k = (a + b) / 2; if (t.reduce((x, c) => x + c ** -k, 0) > 1) a = k; else b = k; }
  return t.map((c) => r4(c ** -((a + b) / 2)));
}

// Probabilidad de referencia: Pinnacle sin margen si está; si no, la media de las casas.
export function referencia(p) {
  if (p.casas.Pinnacle) { p.p = sinMargen(p.casas.Pinnacle); p.ref = 'Pinnacle'; }
  else if (p.fuente === 'dk') { p.p = sinMargen(p.media); p.ref = 'DraftKings'; }
  else {
    const casas = Object.entries(p.casas).filter(([n]) => !ES_INTERCAMBIO.test(n)).map(([, t]) => sinMargen(t));
    if (p.fuente === 'odds' && casas.length >= 4) { p.p = [0, 1, 2].map((i) => r4(casas.reduce((s, c) => s + c[i], 0) / casas.length)); p.ref = `media de ${casas.length} casas`; }
    else if (p.media) { p.p = sinMargen(p.media); p.ref = 'media del mercado'; }
    else if (casas.length >= 4) { p.p = [0, 1, 2].map((i) => r4(casas.reduce((s, c) => s + c[i], 0) / casas.length)); p.ref = `media de ${casas.length} casas`; }
  }
  if (p.ou?.media) p.pou = sinMargen(p.ou.media);
  else if (p.dk?.linea) { const x = aLinea25(p.dk.ou, p.dk.linea); if (x) p.pou = x; }
  return p;
}

export function valores(p) {
  if (!p.p) return [];
  const res = [], pr = globalThis.SPM.afina(p.p);
  for (let i = 0; i < 3; i++) {
    let mejor = null;
    for (const [casa, t] of Object.entries(p.casas)) {
      if (ES_INTERCAMBIO.test(casa)) continue;
      if (!mejor || t[i] > mejor.cuota) mejor = { casa, cuota: t[i] };
    }
    if (!mejor) continue;
    const v = mejor.cuota * pr[i] - 1;
    if (v >= VALOR_MIN && v <= VALOR_MAX && mejor.cuota <= CUOTA_MAX) res.push({ s: '1X2'[i], ...mejor, v: r4(v) });
  }
  return res;
}

// ---------- The Odds API ----------
const QUITAR = new Set(['fc', 'cf', 'ud', 'cd', 'rc', 'rcd', 'sd', 'ac', 'as', 'ss', 'ssc', 'us', 'sc', 'afc', 'de', 'la', 'club', 'calcio', '1', 'tsg', 'vfb', 'vfl', 'sv', 'fsv', 'and', 'bc', 'cfc', 'rcl', 'losc', 'ogc', 'aj', 'the', '04', '05', '09', '29', '1846', '1899', '1909']);
const ALIAS = {
  'athletic bilbao': 'ath bilbao', 'atletico madrid': 'ath madrid', 'celta vigo': 'celta', 'espanyol': 'espanol', 'rayo vallecano': 'vallecano',
  'real sociedad': 'sociedad', 'real betis': 'betis', 'deportivo coruna': 'la coruna', 'racing santander': 'santander', 'oviedo': 'oviedo', 'real oviedo': 'oviedo',
  'manchester united': 'man united', 'manchester city': 'man city', 'nottingham forest': "nott'm forest", 'wolverhampton wanderers': 'wolves',
  'newcastle united': 'newcastle', 'leeds united': 'leeds', 'tottenham hotspur': 'tottenham', 'west ham united': 'west ham', 'brighton hove albion': 'brighton',
  'inter milan': 'inter', 'internazionale': 'inter', 'atalanta': 'atalanta', 'hellas verona': 'verona', 'roma': 'roma',
  'bayern munich': 'bayern munich', 'borussia dortmund': 'dortmund', 'borussia monchengladbach': "m'gladbach", 'bayer leverkusen': 'leverkusen',
  'eintracht frankfurt': 'ein frankfurt', 'koln': 'fc koln', 'hamburger': 'hamburg', 'hoffenheim': 'hoffenheim', 'mainz': 'mainz', 'st pauli': 'st pauli',
  'paris saint germain': 'paris sg', 'saint etienne': 'st etienne', 'sporting gijon': 'sp gijon', 'real valladolid': 'valladolid', 'real zaragoza': 'zaragoza',
  'real sociedad b': 'sociedad b', 'ceuta': 'ceuta', 'cultural leonesa': 'leonesa', 'stade rennais': 'rennes', 'stade brestois': 'brest', 'olympique marseille': 'marseille', 'olympique lyonnais': 'lyon'
};
const limpio = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[&.\-/]/g, ' ').replace(/\s+/g, ' ').trim();
const nucleo = (s) => limpio(s).split(' ').filter((x) => !QUITAR.has(x)).join(' ') || limpio(s);

export function emparejar(nombre, equipos) {
  const n = nucleo(nombre), alias = ALIAS[n] ?? ALIAS[limpio(nombre)];
  if (alias) { const e = equipos.find((x) => limpio(x) === limpio(alias)); if (e) return e; }
  const igual = equipos.filter((x) => nucleo(x) === n);
  if (igual.length === 1) return igual[0];
  // Solo se acepta un parecido parcial si hay un único candidato.
  const tok = n.split(' ');
  const cand = equipos.filter((x) => { const t = nucleo(x).split(' '); return t.every((y) => tok.includes(y)) || tok.every((y) => t.includes(y)); });
  return cand.length === 1 ? cand[0] : null;
}

export function deOddsApi(liga, eventos, equipos) {
  const res = [], sinPareja = new Set();
  for (const e of eventos) {
    let h = e.home_team, a = e.away_team;
    if (equipos?.length) {
      const eh = emparejar(h, equipos), ea = emparejar(a, equipos);
      if (!eh) sinPareja.add(h);
      if (!ea) sinPareja.add(a);
      h = eh || h; a = ea || a;
    }
    const d = new Date(e.commence_time).toISOString().slice(0, 16) + 'Z';
    const p = { i: idPartido(liga, d, h, a), l: liga, d, h, a, casas: {}, fuente: 'odds' };
    for (const b of e.bookmakers || []) {
      const m = (b.markets || []).find((x) => x.key === 'h2h');
      const q = (n) => cuota(m?.outcomes?.find((o) => o.name === n)?.price);
      const t = m && [q(e.home_team), q('Draw'), q(e.away_team)], T = (b.markets || []).find((x) => x.key === 'totals'), l = (n) => cuota(T?.outcomes?.find((o) => o.name === n && +o.point === 2.5)?.price);
      if (l('Over') && l('Under') && !ES_INTERCAMBIO.test(b.title)) (p.ous ??= []).push([l('Over'), l('Under')]);
      if (t && t.every(Boolean)) p.casas[b.title] = t;
    }
    if (p.ous) { p.ou = { media: [0, 1].map((i) => r4(p.ous.reduce((s, x) => s + x[i], 0) / p.ous.length)) }; delete p.ous; }
    if (Object.keys(p.casas).length) res.push(p);
  }
  return { partidos: res, sinPareja: [...sinPareja] };
}

const pedirOdds = (equiposPorLiga) => pedir(leerJson('odds.json', {}), process.env.ODDS_API_KEY, (l, ev) => {
  const x = deOddsApi(l, ev, equiposPorLiga[l]); if (x.sinPareja.length) console.warn(`${l}: equipos sin emparejar: ${x.sinPareja.join(', ')}`); return x.partidos;
}, +AHORA);

// ---------- partidos de ESPN ----------
// El mismo partido puede venir con otra fecha si se aplazó: entonces se mira que coincidan marcador, córners y faltas.
export const mismo = (a, b) => a.h === b.h && a.a === b.a && (Math.abs(new Date(a.d) - new Date(b.d)) < 4 * 864e5 || !!(a.g && b.g && a.c && b.c && a.f && b.f && String([a.g, a.c, a.f]) === String([b.g, b.c, b.f])));
// Añade a una liga lo que football-data aún no trae: partidos recién acabados y, en las ligas básicas, las estadísticas.
export function completar(liga, ps, extra, archivo = {}) {
  const r = [...ps], K = ['ht', 's', 'st', 'f', 'c', 'y', 'rd'], fin = ps.at(-1)?.d || '';
  for (const x of extra || []) {
    const q = ps.find((p) => mismo(p, x));
    if (q) { for (const k of K) if (!q[k] && x[k]) q[k] = x[k]; continue; }
    if (ps.length && x.d < new Date(new Date(fin) - 20 * 864e5).toISOString()) continue; // si football-data no lo tiene pasados 20 días, no es de esta competición
    const i = idPartido(liga, x.d, x.h, x.a), c = archivo[i]; const q2 = { i, ...x, ...(c && { o: c.o }), prov: 1 }; if (c) q2.mk = globalThis.SPM.esperados(sinMargen(c.o), c.m ?? null).map((y) => Math.round(y * 1e3) / 1e3); r.push(q2);
  }
  return r.sort((a, b) => (a.d < b.d ? -1 : 1));
}
// Partidos terminados sin cuotas: se guardan los goles que esperaba nuestro modelo antes de jugarse.
function conModelo(D) { for (const p of D.partidos) if (!p.o && !p.oc) { const g = globalThis.SPM.golesPropios(D, p); if (g) p.lam = g.map((x) => Math.round(x * 1e3) / 1e3); } return D; }
// Día en que empieza la temporada de cada copa (igual que en resultados.mjs).
const inicioCopa = (l) => { const a = AHORA.getUTCFullYear(); return l === 'LIB' ? `${a}-02-01` : `${AHORA.getUTCMonth() >= 6 ? a : a - 1}-07-01`; };
// Probabilidad de más de 2,5 goles a partir de otra línea (3,5, por ejemplo).
function aLinea25(ou, linea) {
  const p = sinMargen(ou)[0], cola = (m, l) => { let q = Math.exp(-m), s = 0; for (let k = 0; k <= l; k++) { s += q; q *= m / (k + 1); } return 1 - s; };
  if (linea === 2.5) return [p, 1 - p]; if (linea % 1 !== 0.5) return null;
  let a = 0.3, b = 8; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (cola(m, linea) < p) a = m; else b = m; } const x = r4(cola(a, 2.5)); return [x, r4(1 - x)];
}
// Fuerza de cada equipo antes de la temporada pasada. Al cambiar de temporada avanza un año sola.
function baseDe(F, l, previa) {
  const v = leerJson(`liga/${l}.json`, null);
  if (F[l] && F[l].t !== previa && v?.tp && F[l].t === v.tp && v.temporada !== undefined && v.previa.length) { F[l] = { ...globalThis.SPM.cierra(F[l], v.previa), t: previa }; }
  if (!F[l] || F[l].t !== previa) return undefined;
  const { t, ...e } = F[l]; return e;
}

// Cuántas veces se pasó cada línea en los últimos 20 partidos de cada equipo esta temporada.
export function frecuencias(ps, h, a) {
  const xs = [h, a].flatMap((e) => ps.filter((p) => (p.h === e || p.a === e) && p.c && p.y).slice(-20));
  if (xs.length < 10) return null;
  const c = xs.map((p) => p.c[0] + p.c[1]), y = xs.map((p) => p.y[0] + p.y[1] + (p.rd?.[0] || 0) + (p.rd?.[1] || 0));
  const f = (v, l) => r4(v.filter((x) => x > l).length / v.length);
  return { c85: f(c, 8.5), c95: f(c, 9.5), c105: f(c, 10.5), y35: f(y, 3.5), y45: f(y, 4.5), n: xs.length };
}

// ---------- principal ----------
async function principal() {
  const t = temporada();
  const jugados = new Map(), equipos = {}, indice = [];
  const recientes = [], ESPN = leerJson('espn.json', { jug: {}, prox: [] }), F = leerJson('fuerzas.json', {}), archivo = leerJson('cuotas_historial.json', {}), ARB = leerJson('arbitros.json', {});
  const desde = new Date(AHORA - 8 * 864e5).toISOString();

  for (const L of LIGAS) {
    const texto = await bajar(`mmz4281/${t.actual}/${L.id}.csv`);
    const actual = completar(L.id, (texto ? leerCsv(texto).map((f) => partidoJugado(L.id, f)).filter(Boolean) : []).sort((x, y) => (x.d < y.d ? -1 : 1)), ESPN.jug[L.id], archivo);
    const previo = await bajar(`mmz4281/${t.previa}/${L.id}.csv`);
    const antes = previo ? leerCsv(previo).map((f) => partidoJugado(L.id, f)).filter(Boolean) : [];
    antes.sort((x, y) => (x.d < y.d ? -1 : 1));
    ponArbitros(ARB, L.id, t.actual, actual); ponArbitros(ARB, L.id, t.previa, antes);
    jugados.set(L.id, actual);
    equipos[L.id] = [...new Set((actual.length ? actual : antes).flatMap((p) => [p.h, p.a]))].sort();
    guardar(`liga/${L.id}.json`, conModelo({ id: L.id, temporada: t.texto, tp: t.previa, partidos: actual, previa: antes.map(({ o, oc, ou, ...r }) => r), base: baseDe(F, L.id, t.previa) }));
    indice.push({ ...L, n: actual.length });
    recientes.push(...actual.filter((p) => p.d >= desde).map((p) => ({ i: p.i, l: L.id, d: p.d, h: p.h, a: p.a, g: p.g, o: p.o })));
    console.log(L.id, actual.length, 'partidos');
  }
  for (const L of EXTRA) {
    const texto = await bajar(`new/${L.id}.csv`);
    const filas = texto ? leerCsv(texto) : [];
    const ult = filas.at(-1)?.Season;
    const conv = (f) => {
      const d = fechaUtc(f.Date, f.Time), g = par(f, 'HG', 'AG');
      if (!d || !g || !f.Home || !f.Away) return null;
      const p = { i: idPartido(L.id, d, f.Home, f.Away), d, h: f.Home, a: f.Away, g };
      const o = trio(f, 'AvgC'); if (o) p.oc = o;
      return conMercado(p, o, null);
    };
    const temporadas = [...new Set(filas.map((f) => f.Season))];
    const actual = completar(L.id, filas.filter((f) => f.Season === ult).map(conv).filter(Boolean).sort((x, y) => (x.d < y.d ? -1 : 1)), ESPN.jug[L.id], archivo);
    const antes = filas.filter((f) => f.Season === temporadas.at(-2)).map(conv).filter(Boolean).map(({ oc, ...r }) => r).sort((x, y) => (x.d < y.d ? -1 : 1));
    if (ESPN.previa?.[L.id]?.t === temporadas.at(-2)) for (const x of ESPN.previa[L.id].ps) { const q = antes.find((p) => mismo(p, x)); if (q) for (const k of ['s', 'st', 'c', 'f', 'y', 'rd']) if (x[k]) q[k] = x[k]; }
    jugados.set(L.id, actual);
    equipos[L.id] = [...new Set(actual.flatMap((p) => [p.h, p.a]))].sort();
    guardar(`liga/${L.id}.json`, conModelo({ id: L.id, temporada: ult || '', tp: temporadas.at(-2), partidos: actual, previa: antes, base: baseDe(F, L.id, temporadas.at(-2)) }));
    const { fd, ...info } = L;
    indice.push({ ...info, n: actual.length });
    recientes.push(...actual.filter((p) => p.d >= desde).map((p) => ({ i: p.i, l: L.id, d: p.d, h: p.h, a: p.a, g: p.g, o: p.oc })));
    console.log(L.id, actual.length, 'partidos', ult);
  }

  // Copas y ligas que solo están en ESPN
  const CO = leerJson('copas.json', null), ligas = {}, deCopa = {}; let golesCopa = null;
  if (CO) {
    avanza(CO, inicioCopa, Object.fromEntries(Object.keys(GRUPO).map((l) => [l, leerJson(`liga/${l}.json`, { partidos: [] }).partidos]))); guardar('copas.json', CO);
    for (const L of [...LIGAS, ...EXTRA]) ligas[L.id] = leerJson(`liga/${L.id}.json`, null) || { id: L.id, partidos: [], previa: [] };
    for (const l in GRUPO) deCopa[l] = completar(l, [], ESPN.jug[l], archivo);
    golesCopa = prepara(CO, ligas, deCopa);
  }
  for (const C of COPAS) {
    const ps = completar(C.id, [], ESPN.jug[C.id], archivo).map(({ prov, ...p }) => p); if (!ps.length) continue;
    jugados.set(C.id, ps); equipos[C.id] = [...new Set([...ps, ...ESPN.prox.filter((p) => p.l === C.id)].flatMap((p) => [p.h, p.a]))].sort();
    const inicial = () => ({ T: {}, L: { g: [1.65, 1.3, 100] }, A: {}, n: 0 }), D = { id: C.id, temporada: t.texto, partidos: ps, previa: [], base: inicial() }, v = ESPN.previa?.[C.id]?.ps;
    if (v) D.previa = conModelo({ id: C.id, partidos: v.map((p) => ({ i: idPartido(C.id, p.d, p.h, p.a), ...p })), previa: [], base: inicial() }).partidos.map(({ lam, ...p }) => ({ ...p, mk: lam || [1.65, 1.3] }));
    if (golesCopa && GRUPO[C.id]) for (const p of ps) { p.lam = golesCopa(C.id, p); p.ce = golesCopa.cuentas(C.id, p, p.lam); } else conModelo(D);
    for (const p of ps) if (!p.mk) p.mk = p.lam || [1.65, 1.3]; // sin cuotas guardadas: lo que esperaba nuestro modelo antes de jugarse
    guardar(`liga/${C.id}.json`, D);
    recientes.push(...ps.filter((p) => p.d >= desde).map((p) => ({ i: p.i, l: C.id, d: p.d, h: p.h, a: p.a, g: p.g, o: p.o })));
    console.log(C.id, ps.length, 'partidos');
  }
  guardar('fuerzas.json', F);

  // Próximos partidos
  const ids = new Set(LIGAS.map((l) => l.id));
  const limite = new Date(AHORA - 3 * 3600e3).toISOString();
  const lista = [];
  for (const f of leerCsv((await bajar('fixtures.csv')) || '')) if (ids.has(f.Div)) lista.push(proximo(f.Div, f, f.HomeTeam, f.AwayTeam));
  for (const f of leerCsv((await bajar('new_league_fixtures.csv')) || '')) {
    const L = EXTRA.find((x) => x.fd === f.Country);
    if (L) lista.push(proximo(L.id, f, f.Home, f.Away));
  }
  const odds = await pedirOdds(equipos);
  guardar('odds.json', odds);

  const mapa = new Map();
  const clave = (p) => `${p.l}|${p.h}|${p.a}`;
  for (const p of lista.filter(Boolean)) mapa.set(clave(p), p);
  for (const p of odds.partidos) {
    const e = mapa.get(clave(p));
    // Se juntan las dos fuentes; si una casa está en ambas, manda The Odds API.
    mapa.set(clave(p), e ? { ...e, casas: { ...e.casas, ...p.casas }, fuente: 'odds' } : { ...p, casas: { ...p.casas } });
  }
  // DraftKings: solo como referencia, porque no opera aquí. No cuenta como casa ni para buscar valor.
  for (const x of ESPN.prox) {
    if (!x.dk) continue; const e = mapa.get(clave(x));
    if (e) { e.dk = x.dk; if (!e.ou?.media && !e.pou && x.dk.linea === 2.5) e.ou = { ...e.ou, media: x.dk.ou }; continue; }
    mapa.set(clave(x), { i: idPartido(x.l, x.d, x.h, x.a), l: x.l, d: x.d, h: x.h, a: x.a, casas: {}, fuente: 'dk', media: x.dk.o, dk: x.dk, ...(x.hc && { hc: 1 }) });
  }
  const yaJugado = (p) => (jugados.get(p.l) || []).some((x) => x.h === p.h && x.a === p.a && Math.abs(new Date(x.d) - new Date(p.d)) < 2 * 864e5);
  const proximos = [...mapa.values()].filter((p) => p.d >= limite && !yaJugado(p)).map(referencia);
  for (const p of proximos) { const v = valores(p); if (v.length) p.val = v; }
  if (golesCopa) for (const p of proximos) if (GRUPO[p.l]) { p.lam = golesCopa(p.l, p); p.ce = golesCopa.cuentas(p.l, p, p.lam); }
  for (const p of proximos) ponArbitros(ARB, p.l, t.actual, [p]);
  for (const p of proximos) { const f = frecuencias(jugados.get(p.l) || [], p.h, p.a); if (f) p.fr = f; }
  proximos.sort((x, y) => (x.d < y.d ? -1 : 1));
  guardar('cuotas_historial.json', archivar(archivo, proximos, +AHORA));

  const copas = COPAS.filter((c) => jugados.has(c.id) || proximos.some((p) => p.l === c.id)).map((c) => ({ ...c, n: jugados.get(c.id)?.length || 0 }));
  recientes.sort((x, y) => (x.d < y.d ? 1 : -1));
  guardar('indice.json', {
    actualizado: AHORA.toISOString(), temporada: t.texto, valorMin: VALOR_MIN,
    odds: { fecha: odds.fecha, estado: odds.estado, uso: odds.uso },
    ligas: [...indice, ...copas], proximos, recientes
  });
  console.log(`${proximos.length} próximos, ${recientes.length} recientes, The Odds API: ${odds.estado}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  principal().catch((e) => { console.error(e.message); process.exit(1); });
}
