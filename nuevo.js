// Funciones añadidas a SportPredicts: datos reales, rachas, ligas, equipos y análisis.
// Los archivos de datos/ los prepara robot/actualizar.mjs. Se carga antes que app.js.
window.SP = (() => {
  // Códigos de la web y su código en los datos.
  const COD = { PD: 'SP1', SD: 'SP2', PL: 'E0', SA: 'I1', BL: 'D1', L1: 'F1', ED: 'N1', PPL: 'P1', ELC: 'E1', MLS: 'USA', BR: 'BRA', MX: 'MEX', BEL: 'B1', TUR: 'T1', COL: 'LIB', URU: 'CHI' };
  const INV = Object.fromEntries(Object.entries(COD).map(([a, b]) => [b, a]));
  const aDatos = (c) => COD[c] || c, aWeb = (c) => INV[c] || c;
  const SIN_STATS = ['KOR'];
  const BASICAS = ['USA', 'BRA', 'MEX', 'ARG', 'JPN', 'LIB']; // con grupos o dos torneos: sin clasificación única
  const COPAS = ['CL', 'EL', 'ECL', 'LIB'];
  const tieneStats = (web) => !SIN_STATS.includes(aDatos(web));
  const infoLiga = (l) => INFO_LIGAS[aWeb(l)] || { nombre: l, icono: '⚽' };
  const logoLiga = (web, cls = '') => (INFO_LIGAS[web] ? `<img src="img/ligas/${web}.webp?v=1" alt="" class="lg-l ${cls}">` : '⚽');

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n, d = 2) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pc = (n, d = 0) => (Number.isFinite(n) ? nf(n * 100, d) + ' %' : '-');
  const sg = (n, d = 1) => (n > 0 ? '+' : '') + nf(n, d);
  const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const sinMargen = (t) => { let a = 0.5, b = 2; for (let i = 0; i < 50; i++) { const k = (a + b) / 2; if (t.reduce((x, c) => x + c ** -k, 0) > 1) a = k; else b = k; } return t.map((c) => c ** -((a + b) / 2)); };
  const fDia = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  const fHora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
  const fCorta = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit' });
  const mem = { lee(k, d) { try { return JSON.parse(localStorage.getItem('sp_' + k)) ?? d; } catch { return d; } }, pon(k, v) { try { localStorage.setItem('sp_' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } } };
  const param = (k) => new URLSearchParams(location.search).get(k);
  const urlP = (i) => `partido.html?liga=${aWeb(i.split('-')[0])}&id=${i}`;
  const urlE = (l, e) => `equipo.html?liga=${aWeb(l)}&equipo=${encodeURIComponent(e)}`;

  // football-data abrevia los nombres; aquí se escriben completos.
  const NOMBRES = { 'Ath Bilbao': 'Athletic Club', 'Ath Madrid': 'Atlético de Madrid', Alaves: 'Alavés', Espanol: 'Espanyol', 'La Coruna': 'Deportivo de La Coruña', Malaga: 'Málaga', Santander: 'Racing de Santander', Vallecano: 'Rayo Vallecano', Sociedad: 'Real Sociedad', Betis: 'Real Betis', Celta: 'Celta de Vigo', 'Sp Gijon': 'Sporting de Gijón', Cadiz: 'Cádiz', Cordoba: 'Córdoba', Almeria: 'Almería', Castellon: 'Castellón', Leganes: 'Leganés', Mirandes: 'Mirandés', 'Sociedad B': 'Real Sociedad B', Leonesa: 'Cultural Leonesa', 'Man United': 'Manchester United', 'Man City': 'Manchester City', "Nott'm Forest": 'Nottingham Forest', 'Sheffield Weds': 'Sheffield Wednesday', 'Bayern Munich': 'Bayern', Dortmund: 'Borussia Dortmund', "M'gladbach": 'Mönchengladbach', 'Ein Frankfurt': 'Eintracht Frankfurt', 'FC Koln': 'Colonia', 'Paris SG': 'PSG', 'St Etienne': 'Saint-Étienne', 'Sp Lisbon': 'Sporting CP', 'Sp Braga': 'Braga', Guimaraes: 'Vitória Guimarães', 'Academico Viseu': 'Académico de Viseu', 'For Sittard': 'Fortuna Sittard', 'St. Gilloise': 'Union SG', Buyuksehyr: 'Basaksehir' };
  const nomb = (e) => NOMBRES[e] || e;

  // ---------- datos ----------
  const cache = {};
  const json = (f) => (cache[f] ??= fetch('datos/' + f, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }).catch((e) => { delete cache[f]; throw e; }));
  const indice = () => json('indice.json');
  // Jugadores de una liga, con lo que hicieron en las temporadas anteriores
  const datosJ = (l) => Promise.all([json(`jugadores/${l}.json`), json(`carrera/${l}.json`).catch(() => null)]).then(([T, car]) => { if (car) T.car = car; return T; });
  const proximos = () => json('proximos.json').catch(() => ({ cal: [], c85: {} })); // partidos de las próximas semanas, aún sin cuotas
  const SIN_AJUSTE = ['EC', 'SC2', 'SC3', 'KOR', 'CL', 'EL', 'ECL', 'LIB']; // sin datos de jugadores, o copas
  const datosLiga = (l) => (SIN_STATS.includes(l) ? Promise.resolve({ partidos: [], previa: [] }) : Promise.all([json(`liga/${l}.json`), SIN_AJUSTE.includes(l) ? null : json(`ajuste/${l}.json`).catch(() => null)]).then(([D, J]) => { if (J) D.aj = J.p; return D; }).catch((e) => { if (/ 404/.test(e.message)) return { partidos: [], previa: [] }; throw e; }));
  const INTERCAMBIO = /exchange|matchbook|smarkets|^betfair$/i; // cobran comisión: no se comparan con las casas
  const mejorCasa = (p, i) => { let m = null; for (const [c, t] of Object.entries(p.casas || {})) if (!INTERCAMBIO.test(c) && (!m || t[i] > m.cuota)) m = { casa: c, cuota: t[i] }; return m; };
  const CL = ['local', 'empate', 'visitante'];

  // Pasa un partido de los datos al formato que usan las tarjetas de app.js.
  function convertir(p) {
    const l = p.l || p.i.split('-')[0], jugado = !!p.g;
    const base = jugado ? p.o || p.oc : null;
    const pu = jugado ? base && sinMargen(base) : p.p, pr = pu && SPM.afina(pu);
    const mej = jugado ? base && base.map((q) => ({ cuota: q, casa: 'media de casas' })) : [0, 1, 2].map((i) => mejorCasa(p, i) || (p.fuente === 'dk' ? { cuota: p.media[i], casa: 'DraftKings, orientativa' } : null));
    const obj = (a) => Object.fromEntries(CL.map((k, i) => [k, a[i]]));
    const r = { id: p.i, ligaCodigo: aWeb(l), local: nomb(p.h), visitante: nomb(p.a), fecha: p.d, goles: p.g || null, crudo: p };
    if (!pr && p.lam) { // sin cuotas: probabilidades del modelo
      const m = SPM.deMedias(...p.lam), x = [m.h, m.x, 1 - m.h - m.x];
      return { ...r, estimado: true, justa: obj(x), mejor: obj(x.map((y) => ({ cuota: 1 / y, casa: 'cuota justa del modelo' }))), valor: null };
    }
    if (!pr || !mej || !mej.every(Boolean)) return r;
    const v = (p.val || [])[0] && [...p.val].sort((x, y) => y.v - x.v)[0];
    return { ...r, soloRef: p.fuente === 'dk', cuotas: obj(mej.map((m) => m.cuota)), mejor: obj(mej), justa: obj(pr), valor: v ? { clave: CL['1X2'.indexOf(v.s)], cuota: v.cuota, casa: v.casa } : null };
  }
  // ---------- quién marcó, asistió y vio tarjeta ----------
  const EVV = new Map(), SIN_SUCESOS = ['SC2', 'SC3', 'KOR']; // EVV: los de partidos leídos en directo
  // corto: solo goles y rojas, para las listas.
  function sucesosH(ev, corto) {
    const ICO = { a: '<i class="amar" title="Tarjeta amarilla"></i>', r: '<i class="roja" title="Tarjeta roja"></i>' }, NOTA = { p: 'penalti', o: 'en propia puerta' };
    const lado = (i) => {
      const xs = ev.filter((x) => x[0] === i), as = xs.filter((x) => x[2] === 's');
      return xs.filter((x) => x[2] !== 's' && !(corto && x[2] === 'a')).map(([, m, t, n, a]) => `<div class="suc-f">${ICO[t] || '<span title="Gol">⚽</span>'}<div>${esc(n || 'Jugador sin confirmar')} <span class="suc-m">${esc(m)}</span>${NOTA[t] ? ` <small>(${NOTA[t]})</small>` : ''}${a ? `<small class="suc-a">Asistencia: ${esc(a)}</small>` : ''}</div></div>`).join('')
        + (as.length ? `<div class="suc-f"><span title="Asistencias">👟</span><div><small>${as.length + (as[0][4] > 1) > 1 ? 'Asistencias' : 'Asistencia'}: ${as.map((x) => esc(x[3]) + (x[4] > 1 ? ` (${x[4]})` : '')).join(', ')}</small></div></div>` : '');
    };
    const h = [lado(0), lado(1)]; return h[0] || h[1] ? `<div class="suc"><div>${h[0]}</div><div>${h[1]}</div></div>` : '';
  }
  // Hueco que se rellena solo cuando aparece en la página: <div data-suc="id del partido">.
  const hueco = (id, corto) => (SIN_SUCESOS.includes(id.split('-')[0]) ? '' : `<div data-suc="${esc(id)}" ${corto ? 'data-corto' : ''}></div>`);
  async function rellena(el) {
    const i = el.dataset.suc; el.dataset.ok = 1;
    const ev = EVV.get(i), F = ev?.con ? null : await json(`sucesos/${i.split('-')[0]}.json`).catch(() => null);
    el.innerHTML = sucesosH(F?.p[i] || ev || [], el.dataset.corto !== undefined);
  }
  document.addEventListener('DOMContentLoaded', () => {
    let t = 0; const mira = () => { t = 0; document.querySelectorAll('[data-suc]:not([data-ok])').forEach(rellena); };
    new MutationObserver(() => { t ||= setTimeout(mira, 0); }).observe(document.body, { childList: true, subtree: true }); mira();
  });

  // ---------- partidos en vivo ----------
  // El marcador se lee del mismo sitio que los resultados (ESPN), directamente desde el navegador y sin gastar créditos.
  // Solo se pregunta por las ligas con partidos empezados, cada 30 segundos y con la página a la vista.
  const MV = new Map(); // goles que daba el modelo antes de empezar, para las probabilidades en directo
  // Probabilidades con el marcador y el minuto de ahora. '' si no se puede (prórroga, sin minuto, sin modelo).
  function ahoraH(p, v) {
    const m = MV.get(p.i), x = /^(\d+)'?(?:\+(\d+))?/.exec(v.t || ''), des = v.t === 'Descanso'; if (!m || v.e !== 'juego' || v.pro || (!x && !des)) return '';
    const min = des ? 45 : +x[1], extra = des ? 0 : +(x[2] || 0), parte = des || v.per === 2 || min > 45 ? 2 : 1, rojas = v.rd || [0, 1].map((i) => (v.ev || []).filter((e) => e[0] === i && e[2] === 'r').length);
    const a = SPM.enVivo(m, { g: v.g, parte, min: parte === 2 ? Math.min(45, Math.max(0, min - 45)) : min, extra: extra || (min === 45 && parte === 1) || min >= 90 ? Math.max(extra, 1) : 0, rojas }); if (!a) return '';
    const pr = [a.h, a.x, Math.max(0, 1 - a.h - a.x)], n = v.g[0] + v.g[1], ls = [n + 0.5, n + 1.5], fila = (t, y) => '<div class="aho-f"><span>' + t + '</span><b class="verde">' + pc(y) + '</b><small>' + (y > 0.01 ? nf(1 / y) : '-') + '</small></div>';
    return '<div class="aho"><h3>Probabilidades ahora</h3><div class="prob">' + pr.map((y, i) => (y >= 0.005 ? '<span class="' + 'abc'[i] + '" style="flex:' + y + '">' + (y > 0.06 ? pc(y) : '') + '</span>' : '')).join('') + '</div><div class="prob-l"><span>' + esc(nomb(p.h)) + ' ' + pc(pr[0]) + '</span><span>Empate ' + pc(pr[1]) + '</span><span>' + esc(nomb(p.a)) + ' ' + pc(pr[2]) + '</span></div>' + ls.map((l) => fila('Más de ' + nf(l, 1) + ' goles', a.mas(l))).join('') + (v.g[0] && v.g[1] ? '' : fila('Ambos marcan', a.btts)) + '<p class="peq suave">Cambian con el marcador, el minuto y las expulsiones. No saben quién está atacando ni quién se ha lesionado. Al lado va la cuota justa.</p></div>';
  }
  const vivo = (() => {
    const H = 36e5, V = mem.lee('vivo2', {}), pedido = {}; let M = {}, ps = [], aviso = null, reloj = null, firma = '';
    for (const i in V) if (!V[i].fin || Date.now() - V[i].ts > 4 * 24 * H) delete V[i]; // solo se guardan los terminados
    const edad = (p) => Date.now() - new Date(p.d);
    const diaE = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }); // ESPN ordena los partidos por el día de Nueva York
    function lee(e) {
      const C = e.competitions[0], T = e.status.type, lados = ['home', 'away'].map((x) => C.competitors.find((c) => c.homeAway === x));
      const v = { ts: Date.now(), id: e.id, g: lados.map((c) => +c.score || 0) }, n = T.name, r = e.status.displayClock || '';
      v.e = T.completed ? 'fin' : /POSTPONED|CANCELED|ABANDONED|SUSPENDED|FORFEIT/.test(n) ? 'no' : T.state === 'pre' ? 'pre' : 'juego';
      v.per = e.status.period; v.pro = v.e === 'fin' ? /_(PEN|AET)$/.test(n) : e.status.period > 2;
      v.t = v.e === 'fin' ? (/_PEN$/.test(n) ? 'Final, en los penaltis' : v.pro ? 'Final, con prórroga' : 'Final') : v.e === 'no' ? (/POSTPONED/.test(n) ? 'Aplazado' : /CANCELED/.test(n) ? 'Cancelado' : 'Suspendido') : v.e === 'pre' ? 'A punto de empezar'
        : /SHOOTOUT/.test(n) ? 'Penaltis' : /HALFTIME/.test(n) ? (v.pro ? 'Descanso de la prórroga' : 'Descanso') : /DELAYED/.test(n) ? 'Interrumpido' : v.pro ? `Prórroga ${r}` : r || 'En juego';
      const pen = lados.map((c) => c.shootoutScore); if (pen.every((x) => Number.isFinite(+x) && x !== null && x !== '')) v.pen = pen.map(Number);
      const st = (k) => { const x = lados.map((c) => c.statistics?.find((s) => s.name === k)?.displayValue); return x.every((y) => y !== undefined && y !== '' && Number.isFinite(+y)) ? x.map(Number) : null; };
      for (const [k, m] of [['s', 'totalShots'], ['st', 'shotsOnTarget'], ['c', 'wonCorners'], ['f', 'foulsCommitted'], ['pos', 'possessionPct']]) { const x = st(m); if (x) v[k] = x; }
      if (!v.pos || v.pos[0] + v.pos[1] < 50) delete v.pos;
      if (!v.s || (v.e === 'fin' && v.s[0] + v.s[1] < 5)) for (const k of ['s', 'st', 'c', 'f']) delete v[k]; // sin estadísticas de verdad
      const ds = (C.details || []).filter((x) => !x.shootout), de = (x) => lados.findIndex((c) => String(c.team.id) === String(x.team?.id)), cuenta = (f) => [0, 1].map((i) => ds.filter((x) => f(x) && de(x) === i).length);
      if (v.s) { v.y = cuenta((x) => x.yellowCard && !x.redCard); v.rd = cuenta((x) => x.redCard); }
      v.ev = SPM.sucesos(e);
      const go = v.ev.filter(SPM.esGol); if ([0, 1].every((i) => go.filter((x) => x[0] === i).length === v.g[i])) v.ht = [0, 1].map((i) => go.filter((x) => x[0] === i && parseInt(x[1], 10) <= 45).length);
      return v;
    }
    // Un equipo juega como mucho una vez al día: basta con reconocer a uno de los dos, en su sitio.
    function busca(p, evs, m) {
      const id = (e, x) => m[e.competitions[0].competitors.find((c) => c.homeAway === x)?.team.id];
      const c = evs.filter((e) => Math.abs(new Date(e.date) - new Date(p.d)) < 20 * H), e = c.find((x) => id(x, 'home') === p.h && id(x, 'away') === p.a) || c.find((x) => (id(x, 'home') === p.h && !id(x, 'away')) || (id(x, 'away') === p.a && !id(x, 'home')));
      return e ? lee(e) : null;
    }
    const pendiente = (p) => !p.g && edad(p) >= 0 && edad(p) < 36 * H && V[p.i]?.e !== 'fin' && (edad(p) < 5 * H || !pedido[p.i]);
    // Las asistencias vienen en el resumen de cada partido: se pide al haber un gol nuevo, se repasa unos minutos y una vez más al terminar.
    async function asistencias(xs) {
      const cola = xs.slice(0, 12); // pocas y despacio, para no molestar a la fuente
      await Promise.all([1, 2].map(async () => {
        while (cola.length) {
          const { p, v, s } = cola.shift();
          try {
            const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${s}/summary?event=${v.id}`, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status);
            v.as = SPM.leeAsistencias(await r.json()); v.ev = SPM.conAsistencias(v.ev, v.as); if (v.e === 'fin') v.asFin = 1;
          } catch (e) { console.warn('Asistencias:', p.i, e.message); }
        }
      }));
    }
    async function pregunta() {
      const xs = ps.filter(pendiente); if (!xs.length) return;
      M = await json('envivo.json').catch(() => ({})); const g = {}, conGol = [];
      for (const p of xs) { const l = p.l || p.i.split('-')[0]; if (M[l]) (g[`${M[l].s}/scoreboard?dates=${diaE.format(new Date(p.d)).replace(/-/g, '')}&limit=200`] ??= { m: M[l].m, xs: [] }).xs.push(p); }
      await Promise.all(Object.entries(g).map(async ([u, { m, xs: q }]) => {
        const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
        try {
          const r = await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/' + u, { signal: c.signal }); if (!r.ok) throw new Error(r.status);
          const evs = (await r.json()).events || [];
          for (const p of q) { pedido[p.i] = 1; const v = busca(p, evs, m); if (!v) continue;
            const x = V[p.i], n = v.ev.filter(SPM.esGol).length; v.n = n; v.tg = x && x.n === n ? x.tg : Date.now(); if (x?.as) { v.as = x.as; v.ev = SPM.conAsistencias(v.ev, v.as); }
            if (v.e === 'fin') v.fin = 1; V[p.i] = v; if (n && (!v.as || v.e === 'fin' || Date.now() - v.tg < 5 * 6e4)) conGol.push({ p, v, s: u.split('/')[0] }); }
        } catch (e) { console.warn('Marcador en directo:', u, e.message); } finally { clearTimeout(t); }
      }));
      await asistencias(conGol);
      mem.pon('vivo2', Object.fromEntries(Object.entries(V).filter(([, v]) => v.fin)));
    }
    // null si no ha empezado o ya no toca enseñarlo. e: juego, pre, fin, no (aplazado) o sin (empezado, sin marcador).
    function estado(p) {
      const h = edad(p) / H; if (p.g || h < 0) return null; const v = V[p.i];
      if (v?.e === 'fin') return v;
      if (v && h < 5) return v.e === 'juego' && Date.now() - v.ts > 24e4 ? { ...v, t: v.t + ' · sin conexión' } : v;
      return h < 2.5 ? { e: 'sin', t: 'En juego', hay: !!M[p.l || p.i.split('-')[0]] } : null;
    }
    // Sigue en las listas hasta que acaba. Con prórroga no pasa al historial (los pronósticos son a 90 minutos) y se queda unas horas con su final.
    const activo = (p) => { const v = estado(p); return !!v && (v.e !== 'fin' || (v.pro && edad(p) < 6 * H)); };
    const jugando = (p) => activo(p) && !['no', 'fin'].includes(estado(p).e);
    const enLista = (q) => +new Date(q.d ?? q.crudo.d) > Date.now() || activo(q.crudo || q);
    // Partido terminado que el robot aún no ha recogido: se completa con el marcador y las estadísticas del directo.
    function fin(p) {
      const v = !p.g && V[p.i]; if (!v || v.e !== 'fin' || v.pro) return null;
      const r = { ...p, g: v.g }, o = p.media || p.dk?.o; if (o) r.o = o; if (p.ou?.media) r.ou = p.ou.media; else delete r.ou;
      for (const k of ['ht', 's', 'st', 'c', 'f', 'y', 'rd']) if (v[k]) r[k] = v[k];
      EVV.set(p.i, Object.assign([...v.ev], { con: v.asFin || !v.n }));
      return r;
    }
    // Identificador de ESPN de un partido terminado que se leyó en directo.
    const idFin = (p) => (V[p.i]?.e === 'fin' && !V[p.i].pro ? V[p.i].id : null);
    // Identificador de ESPN de cualquier partido, también antes de empezar.
    const tableros = {};
    async function idDe(p) {
      if (V[p.i]?.id) return V[p.i].id; const E = await json('envivo.json').catch(() => ({})), m = E[p.l || p.i.split('-')[0]]; if (!m) return null;
      const u = `${m.s}/scoreboard?dates=${diaE.format(new Date(p.d)).replace(/-/g, '')}&limit=200`;
      const evs = await (tableros[u] ??= fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/' + u, { signal: AbortSignal.timeout(9000) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((x) => x.events || []).catch((e) => { delete tableros[u]; throw e; }));
      return busca(p, evs, m.m)?.id || null;
    }
    const punto = (v) => (v.e === 'juego' || v.e === 'sin' ? '<i class="punto"></i>' : '');
    const PIEZA = {
      chip: (p, v) => `${punto(v)}${esc(v.t)}`,
      marca: (p, v) => (v.e === 'juego' || v.e === 'fin' ? v.g.join(' - ') : 'VS'),
      suc: (p, v) => (v.ev ? sucesosH(v.ev, true) : ''),
      ficha: (p, v) => {
        if (v.e === 'pre') return `<div class="vivo-c"><span class="vivo gris">${esc(v.t)}</span></div>`;
        if (v.e === 'no') return `<div class="vivo-c"><span class="vivo gris">${esc(v.t)}</span></div>`;
        if (v.e === 'sin') return `<div class="vivo-c"><span class="vivo">${PIEZA.chip(p, v)}</span><p class="peq suave">${v.hay ? 'Ahora mismo no se puede leer el marcador. Lo volvemos a intentar cada 30 segundos.' : 'De esta liga no tenemos marcador en directo. El resultado saldrá en el historial.'}</p></div>`;
        const E = [['pos', 'Posesión (%)'], ['s', 'Tiros'], ['st', 'Tiros a puerta'], ['c', 'Córners'], ['f', 'Faltas'], ['y', 'Amarillas']].filter(([k]) => v[k]);
        return `<div class="vivo-c"><span class="vivo ${v.e === 'fin' ? 'gris' : ''}">${PIEZA.chip(p, v)}</span><b class="vivo-m" aria-label="Marcador">${v.g.join(' - ')}</b>${v.pen ? `<span class="peq suave">Penaltis: ${v.pen.join(' - ')}</span>` : ''}${sucesosH(v.ev)}${E.length ? `<div class="vivo-s">${E.map(([k, n]) => comp(n, ...v[k], 0)).join('')}</div>` : ''}${ahoraH(p, v)}<p class="peq suave">${MV.has(p.i) && v.e === 'juego' ? 'El resto de porcentajes y cuotas' : 'Los porcentajes y las cuotas'} de esta página son de antes del partido.</p></div>`;
      }
    };
    const pieza = (p, q) => { const v = estado(p); return v ? PIEZA[q](p, v) : ''; };
    const marca = (p, q, cls = '') => `<span class="${cls}" data-vivo="${esc(p.i)}" data-q="${q}">${pieza(p, q)}</span>`;
    const chip = (p) => { const v = estado(p); return v ? marca(p, 'chip', 'vivo' + (punto(v) ? '' : ' gris')) : ''; };
    const conMarcador = (p) => ['juego', 'fin'].includes(estado(p)?.e);
    const firmar = () => ps.map((p) => (edad(p) < 0 ? '' : `${p.i}:${estado(p)?.e}${activo(p) ? 1 : 0}`)).join('|');
    // Cambia los números en su sitio. Si un partido empieza o acaba, avisa a la página para que rehaga la lista.
    function pinta() {
      const por = new Map(ps.map((p) => [p.i, p]));
      for (const el of document.querySelectorAll('[data-vivo]')) { const p = por.get(el.dataset.vivo); if (!p) continue; const h = pieza(p, el.dataset.q); if (h !== el._h) { el._h = h; el.innerHTML = h; } }
      const f = firmar(); if (f !== firma) { firma = f; aviso?.(); }
    }
    let enCurso = null;
    const vuelta = () => (enCurso ??= pregunta().catch((e) => console.warn(e)).finally(() => { enCurso = null; }));
    async function mira(xs, f) {
      aviso = null; ps = xs; if (enCurso) await enCurso;
      const v = vuelta(); await Promise.race([v, new Promise((r) => setTimeout(r, 4000))]);
      if (ps !== xs) return; // mientras tanto se ha pedido otra lista
      firma = firmar(); aviso = f; v.then(() => { if (ps === xs) pinta(); });
      if (!reloj) {
        const paso = () => { if (!document.hidden) vuelta().then(pinta); };
        reloj = setInterval(paso, 30000); document.addEventListener('visibilitychange', paso);
      }
    }
    return { mira, estado, activo, jugando, enLista, fin, idFin, idDe, chip, marca, conMarcador };
  })();
  const crudos = async (web) => { const { ligas } = await estatico(); return (web === 'TODAS' ? Object.values(ligas).flat() : ligas[web] || []).map((q) => q.crudo); };
  // Añade a los datos de una liga los partidos que acaban de terminar y el robot aún no ha recogido.
  async function conAcabados(l, D) {
    const xs = (await crudos(aWeb(l)).catch(() => [])).map(vivo.fin).filter((x) => x && !D.partidos.some((y) => y.h === x.h && y.a === x.a && Math.abs(new Date(y.d) - new Date(x.d)) < 4 * 864e5));
    return xs.length ? { ...D, partidos: [...D.partidos, ...xs].sort((a, b) => (a.d < b.d ? -1 : 1)) } : D;
  }
  // Franja con los partidos que se están jugando. Si no hay ninguno, no ocupa nada.
  function franja(el, ps) {
    const xs = ps.filter(vivo.jugando).sort((a, b) => (a.d < b.d ? -1 : 1)); el.hidden = !xs.length;
    el.innerHTML = xs.length ? `<div class="tit-p"><h2>🔴 En vivo</h2></div><section class="grupo">${xs.map((p) => `<a class="fila" href="${urlP(p.i)}"><div><div class="peq suave lig">${logoLiga(aWeb(p.l), 'lg-s')} ${esc(infoLiga(p.l).nombre)}</div><div>${par(p.h, p.a, p.l, vivo.marca(p, 'marca'))}</div>${vivo.marca(p, 'suc', 'blo')}</div>${vivo.chip(p)}</a>`).join('')}</section>` : '';
  }
  async function estatico() {
    const [I, P] = await Promise.all([indice(), proximos()]), ligas = {}, hay = new Set(I.proximos.map((p) => `${p.l}|${p.h}|${p.a}`));
    for (const c of Object.keys(INFO_LIGAS)) ligas[c] = [];
    for (const p of [...I.proximos, ...P.cal.filter((x) => !hay.has(`${x.l}|${x.h}|${x.a}`))]) (ligas[aWeb(p.l)] ??= []).push(convertir({ ...p, c85: P.c85[p.i], gm: P.gm?.[p.i] }));
    return { actualizacion: I.actualizado, ligas };
  }
  // Partidos jugados de una liga, o de todas ('TODAS'), con su jornada.
  async function jugados(web) {
    const una = async (l) => { const D = await conAcabados(l, await datosLiga(l)), J = await jornadas(l, D); return D.partidos.map((p) => ({ ...convertir(p), jornada: J.get(p.i), datos: D })); };
    if (web !== 'TODAS') return una(aDatos(web));
    const rs = await Promise.allSettled(Object.keys(INFO_LIGAS).filter(tieneStats).map((c) => una(aDatos(c))));
    if (rs.every((r) => r.status === 'rejected')) throw new Error('no se han podido cargar los datos');
    return rs.flatMap((r) => r.value || []);
  }
  // Jornada de cada partido: { k: orden, t: texto }. Sale de datos/jornadas; si esa liga no lo tiene aún, se cuentan los partidos de cada equipo.
  async function jornadas(l, D) {
    const C = await json(`jornadas/${l}.json`).catch(() => null), R = new Map(), ps = D.partidos;
    // Argentina y México juegan dos torneos por temporada, cada uno con sus jornadas.
    const copa = COPAS.includes(l), mitad = { ARG: ['Apertura', 'Clausura'], MEX: ['Clausura', 'Apertura'] }[l], seg = (d) => +d.slice(5, 7) > 6;
    const tramo = (d) => (mitad ? (seg(d) === (l === 'ARG') ? 200 : 0) : 0), pre = (d) => (mitad ? mitad[seg(d) ? 1 : 0] + ' · ' : '');
    if (!C || C.t !== D.temporada) {
      const eq = new Set(ps.flatMap((p) => [p.h, p.a])).size;
      for (const t of new Set(ps.map((p) => tramo(p.d)))) {
        const xs = ps.filter((p) => tramo(p.d) === t), L = calcularJornadas(xs), n = {};
        for (const j of L.values()) n[j] = (n[j] || 0) + 1;
        const fase = mitad || copa ? +(Object.keys(n).find((j) => j > 10 && n[j] < eq * 0.3) || 1e3) : 1e3; // eliminatorias: pocas parejas por ronda
        for (const [p, j] of L) R.set(p.i, j >= fase ? { k: t + 199, t: pre(p.d) + 'Fase final' } : { k: t + j, t: `${pre(p.d)}Jornada ${j}` });
      }
      return R;
    }
    const todas = Object.values(C.p).flat(), fin = {};
    for (const [, d] of todas) { const k = tramo(d); if (!(fin[k] > d)) fin[k] = d; }
    const lejos = (d) => (x) => Math.abs(new Date(x[1]) - new Date(d)), cerca = (xs, d) => { const f = lejos(d); return xs.reduce((a, b) => (f(b) < f(a) ? b : a)); };
    for (const p of ps) {
      const xs = (C.p[`${p.h}|${p.a}`] || []).filter((x) => tramo(x[1]) === tramo(p.d)), k = tramo(p.d), ult = fin[k] || '';
      if (p.d.slice(0, 10) > ult && !xs.some((x) => lejos(p.d)(x) < 10 * 864e5)) { R.set(p.i, { k: k + 199, t: pre(p.d) + 'Fase final' }); continue; }
      const j = cerca(xs.length ? xs : todas, p.d)[0]; R.set(p.i, { k: k + j, t: `${pre(p.d)}Jornada ${j}` });
    }
    return R;
  }
  // Sin calendario oficial: cada equipo juega una vez por jornada; los aplazados vuelven al hueco que dejaron.
  function calcularJornadas(ps) {
    const pj = {}, L = new Map(), T = {}, de = (e) => (T[e] ??= []), dia = (p) => +new Date(p.d) / 864e5;
    for (const p of ps) { const k = Math.max(pj[p.h] || 0, pj[p.a] || 0) + 1; L.set(p, k); for (const e of [p.h, p.a]) { pj[e] = (pj[e] || 0) + 1; de(e)[k] = (de(e)[k] || 0) + 1; } }
    const R = Math.max(0, ...Object.values(pj));
    for (let v = 0; v < 12; v++) {
      const D = {}, c = {}; let n = 0;
      for (const [p, k] of L) (D[k] ??= []).push(dia(p));
      for (const k in D) c[k] = centro(D[k]);
      for (const p of [...ps].reverse()) {
        const k = L.get(p), H = de(p.h), A = de(p.a), coste = H[k] + A[k] - 2; let m = null;
        if (!coste) continue;
        for (let r = 1; r <= R; r++) {
          const x = (H[r] || 0) + (A[r] || 0), d = Math.abs((c[r] ?? 1e9) - dia(p));
          if (r !== k && (x < coste || (x === coste && v % 3 === 2 && d < Math.abs(c[k] - dia(p)))) && (!m || x < m.x || (x === m.x && d < m.d))) m = { r, x, d };
        }
        if (m) { H[k]--; A[k]--; H[m.r] = (H[m.r] || 0) + 1; A[m.r] = (A[m.r] || 0) + 1; L.set(p, m.r); n++; }
      }
      if (!n) break;
    }
    return L;
  }
  const rango = (ds) => { const a = new Date(Math.min(...ds)), b = new Date(Math.max(...ds)), f = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }); return f(a) === f(b) ? f(a) : `${f(a)} – ${f(b)}`; };
  const centro = (ds) => [...ds].sort((a, b) => a - b)[ds.length >> 1]; // fecha central: un partido adelantado o aplazado no mueve su jornada
  const separador = (t, n, ds) => `<div class="sep-j"><b>${esc(t)}</b><span>${ds ? rango(ds) + ' · ' : ''}${n} ${n === 1 ? 'partido' : 'partidos'}</span></div>`;
  async function buscarCrudo(id) {
    if (!id) return null;
    const [I, D, P] = await Promise.all([indice(), datosLiga(id.split('-')[0]), proximos()]), q = I.proximos.find((x) => x.i === id) || P.cal.find((x) => x.i === id);
    return D.partidos.find((x) => x.i === id) || (q && (vivo.fin(q) || q)) || D.previa.find((x) => x.i === id) || null;
  }
  const buscarPartido = async (web, id) => { const p = await buscarCrudo(id).catch(() => null); return p && convertir(p); };

  // ---------- probabilidades sacadas de las cuotas ----------
  const memoM = new Map();
  function modelo(q) { // q: partido convertido
    if (!q.justa) return null;
    if (memoM.has(q.id)) return memoM.get(q.id);
    const M = SPM.partido(null, q.crudo), m = M && M.m; if (m) m.over = M.over; memoM.set(q.id, m); return m;
  }
  function tendencias(q) {
    const g = q.goles, xc = q.crudo.c;
    if (g) return { // partido terminado: lo que pasó
      tendenciaGoles: `${g[0] + g[1]} goles`, ambosMarcanTexto: g[0] && g[1] ? 'SÍ' : 'NO', tendenciaCorners: xc ? `${xc[0] + xc[1]} córners` : 'Sin datos' };
    const m = modelo(q), f = q.crudo.c85, o = m.over ?? m.mas(2.5), p0 = (n) => Math.round(n * 100);
    return {
      tendenciaGoles: o >= 0.5 ? `Más de 2.5 Goles (${p0(o)}% prob.)` : `Menos de 2.5 Goles (${p0(1 - o)}% prob.)`,
      ambosMarcanTexto: m.btts >= 0.5 ? `SÍ (${p0(m.btts)}% prob.)` : `NO (${p0(1 - m.btts)}% prob.)`,
      tendenciaCorners: f ? (f >= 0.5 ? `Más de 8.5 (${p0(f)}% prob.)` : `Menos de 8.5 (${p0(1 - f)}% prob.)`) : 'Sin datos'
    };
  }
  // ¿Se cumplió? '1', 'X', '2', dobles ('1X'...) o ambos marcan ('si', 'no'). undefined si no ha terminado.
  function cumple(p, o) { if (!p.g) return undefined; const [a, b] = p.g; return o === 'si' ? !!(a && b) : o === 'no' ? !(a && b) : o.includes(a > b ? '1' : a < b ? '2' : 'X'); }

  // Historial: la opción más probable de cada apartado, calculada solo con lo anterior al partido.
  function historial(q) {
    const p = q.crudo; if (!q.justa || !p.g || !q.datos) return '';
    const M = SPM.partido(q.datos, p), m = M.m; m.over = M.over;
    const j = q.justa, H = q.local, A = q.visitante, [g0, g1] = p.g, S = [];
    const lado = (si, no, x, ok) => (x >= 0.5 ? { t: si, x, ok } : { t: no, x: 1 - x, ok: !ok });
    const mejor = (xs) => { const [t, x, o] = xs.sort((a, b) => b[1] - a[1])[0]; return { t, x, ok: cumple(p, o) }; };
    S.push(['🏆 Resultado', [mejor([[`Gana ${H}`, j.local, '1'], ['Empate', j.empate, 'X'], [`Gana ${A}`, j.visitante, '2']])]]);
    S.push(['➗ Doble oportunidad', [mejor([['1X', j.local + j.empate, '1X'], ['X2', j.empate + j.visitante, 'X2'], ['12', j.local + j.visitante, '12']])]]);
    S.push(['⚽ Goles', [1.5, 2.5, 3.5].map((n) => lado(`Más de ${n}`, `Menos de ${n}`, n === 2.5 && m.over != null ? m.over : m.mas(n), g0 + g1 > n))]);
    S.push(['👕 Goles por equipo', [lado(`${H}: más de 1.5`, `${H}: menos de 1.5`, m.p((a) => a > 1), g0 > 1), lado(`${A}: más de 1.5`, `${A}: menos de 1.5`, m.p((a, b) => b > 1), g1 > 1)]]);
    S.push(['🎯 Ambos marcan', [lado('Sí', 'No', m.btts, g0 > 0 && g1 > 0)]]);
    const hs = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((l) => [l, m.p((a, b) => a - b + l > 0)]).sort((a, b) => Math.abs(a[1] - 0.5) - Math.abs(b[1] - 0.5))[0], sig = (n) => (n > 0 ? '+' : '−') + Math.abs(n);
    S.push(['⚖️ Hándicap', [lado(`${H} (${sig(hs[0])})`, `${A} (${sig(-hs[0])})`, hs[1], g0 - g1 + hs[0] > 0)]]);
    if (p.ht) for (const [n, x, z] of [['⏱️ 1.ª parte', 1, p.ht], ['⏱️ 2.ª parte', 2, [g0 - p.ht[0], g1 - p.ht[1]]]]) {
      const y = m.partes()[x]; S.push([n, [0.5, 1.5].map((l) => lado(`Más de ${l} goles`, `Menos de ${l} goles`, y.mas(l), z[0] + z[1] > l))]);
    }
    for (const [n, k, ls] of [['🚩 Córners', 'c', [8.5, 9.5, 10.5]], ['🟨 Tarjetas', 'y', [3.5, 4.5, 5.5]], ['🛑 Faltas', 'f', [21.5, 23.5, 25.5]], ['🥅 Tiros a puerta', 'st', [7.5, 8.5, 9.5]], ['👟 Tiros', 's', [23.5, 25.5, 27.5]]]) {
      const c = M.c[k], r = suma(p, k);
      if (c && r !== null) S.push([n, ls.map((l) => lado(`Más de ${l}`, `Menos de ${l}`, SPM.total(c, l), r > l))]);
    }
    const todas = S.flatMap(([, o]) => o), si = todas.filter((o) => o.ok).length;
    return `<div class="hist"><div class="hist-c"><b>Opciones que daba cada apartado</b><span>${si} de ${todas.length} acertadas</span></div>${S.map(([n, os]) => `<div class="hist-f"><span class="hist-n">${n}</span><span class="hist-o">${os.map((o) => `<span class="op ${o.ok ? 'op-si' : 'op-no'}">${o.ok ? '✓' : '✕'} ${esc(o.t)} <small>${pc(o.x)}</small></span>`).join('')}</span></div>`).join('')}</div>`;
  }

  async function mercados(q) {
    const p = q.crudo, D = await datosLiga(p.i.split('-')[0]).catch(() => ({ partidos: [] })), M = q.justa ? SPM.partido(D, p) : null, m = M && M.m; if (m) m.over = M.over;
    const antes = D.partidos.filter((x) => x.d < p.d && x.i !== p.i);
    const xs = [p.h, p.a].flatMap((e) => deEquipo(antes, e).filter((x) => x.c && x.y).slice(-20));
    const H = nomb(p.h), A = nomb(p.a), de = (e) => deEquipo(antes, e).filter((x) => x.c && x.y).slice(-20), xh = de(p.h), xa = de(p.a);
    // Partido terminado: ok dice si la opción se cumplió (null = apuesta devuelta).
    const G = p.g, MARCA = { true: ['op-si', '✓ '], false: ['op-no', '✕ '], null: ['op-nula', '= '] };
    const celda = ([t, v, col = 'emerald', ok, nota]) => `<div class="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center ${ok === undefined ? '' : MARCA[ok][0]}"><span class="text-[10px] text-slate-400 block font-bold mb-1 uppercase">${esc(t)}</span><span class="text-${col}-400 font-black text-xs">${ok === undefined ? '' : MARCA[ok][1]}${v}</span>${nota ? `<small class="nota-c">${nota}</small>` : ''}</div>`;
    const titulo = (t, e) => `<div class="col-span-full flex items-center justify-center gap-2 text-[11px] font-bold text-slate-300 pt-1">${e ? escudo(e, p.i.split('-')[0], 'esc-s') : ''}${esc(t)}</div>`;
    const tono = (x) => (x >= 0.55 ? 'emerald' : x >= 0.35 ? 'amber' : 'rose');
    const nada = '<div class="col-span-full text-center text-slate-400 text-xs py-2">Sin datos suficientes en esta competición.</div>';
    // Cada línea lleva la probabilidad del modelo y, debajo, en cuántos de sus últimos partidos se pasó.
    const lineas = (vs, ls, que, real, f) => ls.map((l) => { const x = f(l), h = vs.length >= 5 ? vs.filter((v) => v > l).length : null; return celda([`Más de ${l} ${que}`, pc(x), tono(x), G && Number.isFinite(real) ? real > l : undefined, h === null ? '' : `${h} de ${vs.length}`]); }).join('');
    const NOM = { c: 'Total de Córners', y: 'Total de Tarjetas', f: 'Total de Faltas', st: 'Total de Tiros a puerta', s: 'Total de Tiros' };
    const total = (k, ls, que) => { const c = M?.c[k]; if (!c) return nada; const vs = xs.map((x) => suma(x, k)).filter((v) => v !== null), r = suma(p, k); return titulo(NOM[k] + (G && r !== null ? `: hubo ${r}` : `: se esperan ${nf(c.mh + c.ma, 1)}`)) + lineas(vs, ls, que, r ?? NaN, (l) => SPM.total(c, l)); };
    const propio = (k, ls, que) => { const c = M?.c[k]; return !c ? '' : [[p.h, xh], [p.a, xa]].map(([e, v], lado) => { const vs = v.map((x) => valor(x, e, k, 'favor')).filter((n) => n !== null), real = G ? valor(p, e, k, 'favor') ?? NaN : NaN; return titulo(`${nomb(e)}${Number.isFinite(real) ? `: hizo ${real}` : `: se esperan ${nf(lado ? c.ma : c.mh, 1)}`}`, e) + lineas(vs, ls, que, real, (l) => SPM.propio(c, lado, l)); }).join(''); };
    const prob = (t, x, ok) => celda([t, pc(x), tono(x), G ? ok : undefined]), pr = (t, cond) => prob(t, m.p(cond), G ? !!cond(G[0], G[1]) : undefined), justaDe = (x) => (x > 0.005 ? nf(1 / x) : '-');
    const hTxt = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + nf(Math.abs(n), 1);
    // Hándicap: cuota justa contando que en la línea 0 el empate devuelve la apuesta.
    const cHand = (l, casa) => { const s = (i, j) => (casa ? i - j : j - i) + l, g = m.p((i, j) => s(i, j) > 0), x = m.p((i, j) => s(i, j) < 0); return g > 0.005 ? nf(1 + x / g) : '-'; };
    const tres = (xs) => `<div class="col-span-full grid grid-cols-3 gap-3">${xs.join('')}</div>`;
    const ganador = (k, que) => {
      const c = M?.c[k]; if (!c) return '';
      const [gh, em, ga] = SPM.gana(c), v = G && dato(p, k), z = (t, x, ok) => celda([t, pc(x), tono(x), v ? ok : undefined]);
      return titulo(`Ganador de ${que}${v ? `: ${v[0]} - ${v[1]}` : ''}`) + tres([z(H, gh, v && v[0] > v[1]), z('Empate', em, v && v[0] === v[1]), z(A, ga, v && v[0] < v[1])]);
    };
    // Hándicap de córners, tarjetas...: ventaja o desventaja de cada equipo.
    const ventaja = (k, que, ls) => { const c = M?.c[k]; if (!c) return ''; const v = G && dato(p, k); return titulo(`Hándicap de ${que}`) + ls.map((l) => [l, SPM.gana(c, l)[0]]).filter(([, x]) => x > 0.08 && x < 0.92).map(([l, x]) => celda([`${H} (${hTxt(l)})`, pc(x), tono(x), v ? v[0] - v[1] + l > 0 : undefined]) + celda([`${A} (${hTxt(-l)})`, pc(1 - x), tono(1 - x), v ? v[0] - v[1] + l < 0 : undefined])).join(''); };
    const g1 = G && p.ht, g2 = g1 ? [G[0] - g1[0], G[1] - g1[1]] : null;
    const btts = (n) => {
      const y = m.partes()[n], g = n === 1 ? g1 : g2, si = g && g[0] > 0 && g[1] > 0, c = (t, x, ok) => celda([t, pc(x), tono(x), g ? ok : undefined]);
      return titulo(`Ambos marcan en la ${n}.ª parte${g ? `: ${g[0]} - ${g[1]}` : ''}`) + c('Sí', y.btts, !!si) + c('No', 1 - y.btts, !si);
    };
    const L = {};
    if (m) {
      L.goles = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5].map((n) => { const x = n === 2.5 && m.over != null ? m.over : m.mas(n); const o = Math.round(x * 100), si = G && G[0] + G[1] > n; return celda([`Más / menos ${n}`, G ? `<i class="${si ? 'op-t' : 'op-f'}">${si ? '✓' : '✕'} O: ${o}%</i> | <i class="${si ? 'op-f' : 'op-t'}">${si ? '✕' : '✓'} U: ${100 - o}%</i>` : `O: ${o}% | U: ${100 - o}%`]); }).join('')
        + titulo('Goles de ' + H, p.h) + [0.5, 1.5, 2.5, 3.5].map((n) => pr(`Más de ${n}`, ((i) => i > n))).join('') + titulo('Goles de ' + A, p.a) + [0.5, 1.5, 2.5, 3.5].map((n) => pr(`Más de ${n}`, ((i, j) => j > n))).join('')
        + titulo('Goles exactos del partido') + [0, 1, 2, 3, 4].map((n) => prob(n === 1 ? '1 gol' : n + ' goles', m.t[n], G && G[0] + G[1] === n)).join('') + prob('5 o más', 1 - m.t.slice(0, 5).reduce((s, x) => s + x, 0), G && G[0] + G[1] > 4)
        + titulo('Entre cuántos goles') + [[1, 2], [1, 3], [2, 3], [2, 4], [3, 5], [4, 6]].map(([x, y]) => prob(`De ${x} a ${y}`, m.t.slice(x, y + 1).reduce((s, z) => s + z, 0), G && G[0] + G[1] >= x && G[0] + G[1] <= y)).join('')
        + titulo('Primer equipo en marcar') + m.l.map((l, i) => { const x = (1 - m.t[0]) * l / (m.l[0] + m.l[1]); return celda([i ? A : H, pc(x), tono(x)]); }).join('') + prob('Sin goles', m.t[0], G && G[0] + G[1] === 0)
        + titulo('Par o impar') + prob('Par', m.t.reduce((s, x, i) => (i % 2 ? s : s + x), 0), G && (G[0] + G[1]) % 2 === 0) + prob('Impar', m.t.reduce((s, x, i) => (i % 2 ? s + x : s), 0), G && (G[0] + G[1]) % 2 === 1)
        + `<div class="col-span-full text-center text-slate-500 text-[11px]">${M.propio ? 'Todavía no hay cuotas: sale de nuestro modelo.' : 'Sale de juntar las cuotas de las casas con nuestro modelo.'}</div>` + (M.n && !M.propio ? titulo(`Goles según nuestro modelo: ${nf(M.n.lh, 1)} - ${nf(M.n.la, 1)}`) + [1.5, 2.5, 3.5].map((n) => prob(`Más de ${n}`, M.n.mas(n), G && G[0] + G[1] > n)).join('') + prob('Ambos marcan', M.n.btts, G && G[0] > 0 && G[1] > 0) : '');
      // Cada parte por separado
      L.mitades = [[1, g1], [2, g2]].map(([n, g]) => {
        const y = m.partes()[n], s = g && SPM.signo(g), z = (t, v, ok) => celda([t, pc(v), tono(v), g ? !!ok : undefined]);
        return titulo(`Resultado de la ${n}.ª parte${g ? `: ${g[0]} - ${g[1]}` : ''}`) + tres([z(H, y.h, s === '1'), z('Empate', y.x, s === 'X'), z(A, 1 - y.h - y.x, s === '2')])
          + titulo(`Goles de la ${n}.ª parte`) + [0.5, 1.5, 2.5].map((l) => z(`Más de ${l}`, y.mas(l), g && g[0] + g[1] > l) + z(`Menos de ${l}`, 1 - y.mas(l), g && g[0] + g[1] < l)).join('')
          + titulo(`Marca en la ${n}.ª parte`) + z(H, y.p((i) => i > 0), g && g[0] > 0) + z(A, y.p((i, j) => j > 0), g && g[1] > 0);
      }).join('') + (() => {
        const y = m.partes().mas, s = g1 && [g1[0] + g1[1], g2[0] + g2[1]], z = (t, v, ok) => celda([t, pc(v), tono(v), g1 ? ok : undefined]);
        return titulo('Parte con más goles') + tres([z('1.ª parte', y[0], s && s[0] > s[1]), z('Igual', y[1], s && s[0] === s[1]), z('2.ª parte', y[2], s && s[0] < s[1])]);
      })();
      const df = SPM.descansoFinal(M), nm = { 1: H, X: 'Empate', 2: A }, real = g1 ? SPM.signo(g1) + SPM.signo(G) : null;
      L.descanso = Object.entries(df).sort((x, y) => y[1] - x[1]).map(([k, x]) => celda([`${nm[k[0]]} / ${nm[k[1]]}`, pc(x), x >= 0.2 ? 'emerald' : x >= 0.08 ? 'amber' : 'rose', real ? real === k : undefined, 'Cuota justa ' + justaDe(x)])).join('');
      const mar = []; for (let i = 0; i < 7; i++) for (let k = 0; k < 7; k++) mar.push([i, k, m.p((x, y) => x === i && y === k)]); mar.sort((x, y) => y[2] - x[2]);
      L.exacto = mar.slice(0, 12).map(([i, k, x]) => celda([`${i} - ${k}`, pc(x, 1), x >= 0.09 ? 'emerald' : x >= 0.05 ? 'amber' : 'rose', G ? G[0] === i && G[1] === k : undefined, 'Cuota justa ' + justaDe(x)])).join('') + celda(['Otro marcador', pc(1 - mar.slice(0, 12).reduce((s, x) => s + x[2], 0)), 'amber', G ? !mar.slice(0, 12).some(([i, k]) => i === G[0] && k === G[1]) : undefined]);
      L.margen = [[H, (i, k) => i - k], [A, (i, k) => k - i]].map(([e, f]) => titulo('Gana ' + e) + pr('Por 1 gol', ((i, k) => f(i, k) === 1)) + pr('Por 2 goles', ((i, k) => f(i, k) === 2)) + pr('Por 3 o más', ((i, k) => f(i, k) > 2)) + pr('Sin encajar', ((i, k) => f(i, k) > 0 && Math.min(i, k) === 0))).join('');
      L.btts = btts(1) + btts(2) + titulo('Con más o menos goles') + pr('Sí y más de 2.5', ((i, j) => i && j && i + j > 2)) + pr('No y menos de 2.5', ((i, j) => !(i && j) && i + j < 3)) + pr('Sí y más de 3.5', ((i, j) => i && j && i + j > 3)) + pr('No y menos de 3.5', ((i, j) => !(i && j) && i + j < 4))
        + titulo('Portería a cero') + pr(H, ((i, j) => j === 0)) + pr(A, ((i) => i === 0));
      L.handicap = [-2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5].filter((l) => { const g = m.p((i, j) => i - j + l > 0), x = m.p((i, j) => i - j + l < 0); return Math.min(g, x) / (g + x) > 0.08; }).map((l) => { const c = l === -0.5 ? [justaDe(q.justa.local), justaDe(1 - q.justa.local)] : l === 0.5 ? [justaDe(1 - q.justa.visitante), justaDe(q.justa.visitante)] : [cHand(l, true), cHand(-l, false)]; const r = G ? G[0] - G[1] + l : 0, ok = (x) => (!G ? undefined : r === 0 ? null : x); return celda([`${H} (${hTxt(l)})`, 'Cuota justa ' + c[0], 'emerald', ok(r > 0)]) + celda([`${A} (${hTxt(-l)})`, 'Cuota justa ' + c[1], 'sky', ok(r < 0)]); }).join('');
      L.h2h = titulo('Probabilidad') + [['1', q.justa.local], ['X', q.justa.empate], ['2', q.justa.visitante]].map(([t, x]) => prob(t, x, cumple(p, t))).join('')
        + titulo('Resultado y más de 2.5 goles') + pr('1 y más de 2.5', ((i, j) => i > j && i + j > 2)) + pr('X y más de 2.5', ((i, j) => i === j && i + j > 2)) + pr('2 y más de 2.5', ((i, j) => i < j && i + j > 2))
        + titulo('Resultado y menos de 2.5 goles') + pr('1 y menos de 2.5', ((i, j) => i > j && i + j < 3)) + pr('X y menos de 2.5', ((i, j) => i === j && i + j < 3)) + pr('2 y menos de 2.5', ((i, j) => i < j && i + j < 3));
      const env = (x, y, ok) => celda([x, pc(y / (1 - q.justa.empate)), tono(y / (1 - q.justa.empate)), G ? ok : undefined, 'Cuota justa ' + justaDe(y / (1 - q.justa.empate))]);
      L.doble = titulo('Empate no válido (si empatan, se devuelve)') + `<div class="col-span-full grid grid-cols-2 gap-3">${env(H, q.justa.local, G && (G[0] === G[1] ? null : G[0] > G[1]))}${env(A, q.justa.visitante, G && (G[0] === G[1] ? null : G[0] < G[1]))}</div>` + titulo('Cuota justa') + celda(['1X', justaDe(q.justa.local + q.justa.empate), 'emerald', cumple(p, '1X')]) + celda(['X2', justaDe(q.justa.empate + q.justa.visitante), 'amber', cumple(p, 'X2')]) + celda(['12', justaDe(q.justa.local + q.justa.visitante), 'sky', cumple(p, '12')])
        + titulo('Y más de 1.5 goles') + pr('1X', ((i, j) => i >= j && i + j > 1)) + pr('X2', ((i, j) => i <= j && i + j > 1)) + pr('12', ((i, j) => i !== j && i + j > 1))
        + titulo('Y menos de 3.5 goles') + pr('1X', ((i, j) => i >= j && i + j < 4)) + pr('X2', ((i, j) => i <= j && i + j < 4)) + pr('12', ((i, j) => i !== j && i + j < 4));
    }
    L.corners = total('c', [5.5, 6.5, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5], 'córners') + ganador('c', 'córners') + ventaja('c', 'córners', [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5]) + propio('c', [2.5, 3.5, 4.5, 5.5, 6.5], 'córners');
    L.tarjetas = total('y', [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5], 'tarjetas') + ganador('y', 'tarjetas') + ventaja('y', 'tarjetas', [-1.5, -0.5, 0.5, 1.5]) + propio('y', [0.5, 1.5, 2.5, 3.5], 'tarjetas');
    L.tiros = total('st', [5.5, 6.5, 7.5, 8.5, 9.5, 10.5], 'tiros a puerta') + ganador('st', 'tiros a puerta') + propio('st', [2.5, 3.5, 4.5, 5.5], 'tiros a puerta');
    L.totales = M?.c.s ? total('s', [19.5, 21.5, 23.5, 25.5, 27.5, 29.5], 'tiros') + ganador('s', 'tiros') + propio('s', [8.5, 10.5, 12.5, 14.5], 'tiros') : '';
    L.faltas = total('f', [17.5, 19.5, 21.5, 23.5, 25.5, 27.5], 'faltas') + ganador('f', 'faltas') + propio('f', [8.5, 10.5, 12.5, 14.5], 'faltas');
    const j = q.justa || {};
    return {
      op: (o) => { const x = cumple(p, o); return x === undefined ? '' : x ? 'op-si' : 'op-no'; }, pc: (n) => pc(n), cj: (n) => (n > 0 ? nf(1 / n) : '-'),
      L, esc: (lado, cls) => escudo(p[lado], p.i.split('-')[0], cls),
      d1x: j.local + j.empate, dx2: j.empate + j.visitante, d12: j.local + j.visitante, btts: m ? m.btts : NaN,
      nota: (k) => { const c = M?.c[k], r = G ? suma(p, k) : null; return !c ? 'Sin datos' : r !== null ? `Hubo ${r}` : `Se esperan ${nf(c.mh + c.ma, 1)}`; },
      // Barra de probabilidades y lo más destacado de cada apartado
      barra: m ? (() => {
        const tira = (n, pr, l) => `<div class="bar-n"><b>${n}</b><span>${nf(l.lh, 1)} - ${nf(l.la, 1)} goles esperados</span></div><div class="prob">${pr.map((x, i) => `<span class="${'abc'[i]}" style="flex:${x}">${pc(x)}</span>`).join('')}</div>`, N = M.n;
        return `<div class="sp barra-p">${M.propio ? '' : tira('Cuotas de las casas', [j.local, j.empate, j.visitante], m)}${N ? tira('Nuestro modelo', [N.h, N.x, 1 - N.h - N.x], N) : ''}<div class="prob-l"><span>${esc(H)}</span><span>Empate</span><span>${esc(A)}</span></div>${M.propio ? `<p class="peq suave">${G ? 'No tenemos cuotas de este partido.' : 'Aún no hay cuotas de este partido.'}</p>` : p.fuente === 'dk' ? '<p class="peq suave">Cuotas de DraftKings, solo como referencia.</p>' : ''}</div>`;
      })() : '',
      destacado: m ? (() => {
        const o = SPM.opciones(M, p), xs = SPM.FAM.map((f) => o.filter((x) => x.f === f && x.x >= 0.55 && x.x <= 0.8).sort((x, y) => y.x - x.x)[0]).filter(Boolean).sort((x, y) => y.x - x.x).slice(0, 8);
        return xs.map((x) => `<div class="dest ${x.ok === undefined ? '' : x.ok ? 'op-si' : 'op-no'}"><small>${x.f}</small><b>${x.ok === undefined ? '' : x.ok ? '✓ ' : '✕ '}${esc(x.t.replace('{H}', H).replace('{A}', A))}</b><div><span>${pc(x.x)}</span><em>cuota justa ${nf(1 / x.x)}</em></div></div>`).join('');
      })() : ''
    };
  }

  function mercadosCalc(q) {
    const m = modelo(q); if (!m) return [];
    const j = q.justa, H = q.local, A = q.visitante, o = (n) => (n === 2.5 && m.over != null ? m.over : m.mas(n));
    const h = (l, casa) => m.p((i, k) => (casa ? i - k : k - i) + l > 0);
    return [
      ['Doble oportunidad', [['1X (local o empate)', j.local + j.empate], ['X2 (empate o visitante)', j.empate + j.visitante], ['12 (local o visitante)', j.local + j.visitante]]],
      ['Goles del partido', [0.5, 1.5, 2.5, 3.5, 4.5, 5.5].flatMap((n) => [[`Más de ${n} goles`, o(n)], [`Menos de ${n} goles`, 1 - o(n)]])],
      ['Ambos marcan', [['Ambos marcan: sí', m.btts], ['Ambos marcan: no', 1 - m.btts]]],
      ['Goles de cada equipo', [0.5, 1.5, 2.5].flatMap((n) => [[`${H}: más de ${n} goles`, m.p((i) => i > n)], [`${A}: más de ${n} goles`, m.p((i, k) => k > n)]])],
      ['Hándicap', [-1.5, 1.5].flatMap((l) => [[`${H} (${l > 0 ? '+' : ''}${l})`, h(l, true)], [`${A} (${l > 0 ? '+' : ''}${l})`, h(l, false)]])]
    ].map(([g, xs]) => [g, xs.filter(([, x]) => x > 0.01 && x < 0.995)]);
  }

  // ---------- estadísticas ----------
  const STATS = { g: { n: 'Goles', l: 2.5 }, xg: { n: 'Goles esperados (xG)', l: 2.5, d: 2 }, s: { n: 'Tiros', l: 24.5 }, st: { n: 'Tiros a puerta', l: 8.5 }, c: { n: 'Córners', l: 9.5 }, y: { n: 'Tarjetas', l: 4.5 }, f: { n: 'Faltas', l: 24.5 } };
  const LINEA_EQ = { g: 1.5, xg: 1.5, s: 11.5, st: 3.5, c: 4.5, y: 1.5, f: 11.5 };
  function dato(p, k) { return k === 'y' ? (p.y ? [p.y[0] + (p.rd?.[0] || 0), p.y[1] + (p.rd?.[1] || 0)] : null) : p[k] || null; } // tarjetas = amarillas + rojas
  function deEquipo(ps, e, donde = 'todo') { return ps.filter((p) => (donde !== 'fuera' && p.h === e) || (donde !== 'casa' && p.a === e)); }
  function valor(p, e, k, que) { const v = dato(p, k); if (!v) return null; const i = p.h === e ? 0 : 1; return que === 'favor' ? v[i] : que === 'contra' ? v[1 - i] : v[0] + v[1]; }
  const res = (p, e) => { const i = p.h === e ? 0 : 1, d = p.g[i] - p.g[1 - i]; return d > 0 ? 'G' : d < 0 ? 'P' : 'E'; };
  const forma = (ps, e, n = 5) => `<span class="forma">${deEquipo(ps, e).slice(-n).map((p) => { const r = res(p, e); return `<i class="${r}" title="${esc(nomb(p.h))} ${p.g.join('-')} ${esc(nomb(p.a))}">${r}</i>`; }).join('')}</span>`;
  function clasificacion(ps) {
    const t = {}, f = (e) => (t[e] ??= { e, pj: 0, g: 0, x: 0, p: 0, gf: 0, gc: 0, pt: 0 });
    for (const p of ps) {
      const h = f(p.h), a = f(p.a); h.pj++; a.pj++; h.gf += p.g[0]; h.gc += p.g[1]; a.gf += p.g[1]; a.gc += p.g[0];
      if (p.g[0] > p.g[1]) { h.g++; a.p++; h.pt += 3; } else if (p.g[0] < p.g[1]) { a.g++; h.p++; a.pt += 3; } else { h.x++; a.x++; h.pt++; a.pt++; }
    }
    return Object.values(t).sort((x, y) => y.pt - x.pt || (y.gf - y.gc) - (x.gf - x.gc) || y.gf - x.gf);
  }
  const suma = (p, k) => { const v = dato(p, k); return v ? v[0] + v[1] : null; };
  const linea = (k, n, ls, menos) => [...ls.map((l) => [`Más de ${nf(l, 1)} ${n}`, (p) => suma(p, k) > l, k === 'g' ? undefined : k]), ...menos.map((l) => [`Menos de ${nf(l, 1)} ${n}`, (p) => suma(p, k) < l, k === 'g' ? undefined : k])];
  const MERC = [
    ...linea('g', 'goles', [1.5, 2.5, 3.5], [1.5, 2.5, 3.5, 4.5]),
    ['Ambos marcan', (p) => p.g[0] > 0 && p.g[1] > 0], ['No marcan los dos', (p) => !(p.g[0] > 0 && p.g[1] > 0)],
    ...linea('c', 'córners', [7.5, 8.5, 9.5, 10.5, 11.5], [8.5, 9.5, 10.5, 11.5]),
    ...linea('y', 'tarjetas', [2.5, 3.5, 4.5, 5.5], [2.5, 3.5, 4.5, 5.5]),
    ...linea('st', 'tiros a puerta', [6.5, 7.5, 8.5, 9.5], [7.5, 8.5, 9.5]),
    ...linea('f', 'faltas', [19.5, 21.5, 23.5, 25.5], [21.5, 23.5])
  ];
  function calcRachas(ps, h, a, n = 10) {
    const H = deEquipo(ps, h).slice(-n), A = deEquipo(ps, a).slice(-n);
    if (H.length < 5 || A.length < 5) return [];
    return MERC.map(([nombre, f, k]) => {
      const v = (l) => (k ? l.filter((p) => p[k]) : l), x = v(H), y = v(A), z = v(ps);
      if (x.length < 5 || y.length < 5) return null;
      const ax = x.filter(f).length, ay = y.filter(f).length;
      return { nombre, ax, nx: x.length, ay, ny: y.length, p: (ax + ay) / (x.length + y.length), base: z.filter(f).length / z.length };
    }).filter(Boolean).sort((r, s) => s.p - r.p);
  }

  // ---------- piezas ----------
  // escudos.js trae, por liga, la lista de equipos en el mismo orden que su lámina img/escudos/<liga>.webp
  const ESC = window.ESCUDOS || { col: 6, ligas: {} };
  const llano = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\b(fc|cf|sc|ac|afc|cd|club)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const indiceEsc = new Map();
  for (const [l, eqs] of Object.entries(ESC.ligas)) eqs.forEach((ns, i) => { for (const n of [...ns, nomb(ns[0])]) { const k = llano(n); if (k && !indiceEsc.has(k)) indiceEsc.set(k, [l, i]); } });
  function escudo(e, l, cls = '') {
    const i = (ESC.ligas[l] || []).findIndex((x) => x[0] === e), r = i >= 0 ? [l, i] : indiceEsc.get(llano(e)) || indiceEsc.get(llano(nomb(e)));
    if (r) {
      const f = Math.ceil(ESC.ligas[r[0]].length / ESC.col), x = r[1] % ESC.col, y = Math.floor(r[1] / ESC.col);
      return `<span class="esc-r ${cls}" aria-hidden="true" style="background-image:url(img/escudos/${r[0]}${/esc-[tgf]/.test(cls) ? '' : '-p'}.webp?v=${ESC.v});background-size:${ESC.col * 100}% ${f * 100}%;background-position:${(x / (ESC.col - 1)) * 100}% ${f > 1 ? (y / (f - 1)) * 100 : 0}%"></span>`;
    }
    let h = 0; for (const c of e) h = (h * 31 + c.charCodeAt(0)) % 360;
    const pal = nomb(e).replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean);
    return `<span class="esc-r esc-m ${cls}" style="background:hsl(${h} 42% 34%)" aria-hidden="true">${esc((pal.length > 1 ? pal[0][0] + pal[1][0] : (pal[0] || '?').slice(0, 2)).toUpperCase())}</span>`;
  }
  const aEquipo = (q, lado, html) => (tieneStats(q.ligaCodigo) ? `<a class="ir" href="${urlE(q.ligaCodigo, q.crudo[lado])}" title="Ver ${esc(nomb(q.crudo[lado]))}">${html}</a>` : html);
  const aLiga = (web, html) => (tieneStats(web) ? `<a class="ir" href="liga.html?liga=${web}" title="Ver la liga">${html}</a>` : html);
  const escudoDe = (q, lado, cls) => escudo(q.crudo[lado], q.id.split('-')[0], cls);
  const encuentroH = (t) => { const [h, a] = String(t).split(' vs '); return a ? `${escudo(h, '', 'esc-s')} ${esc(h)} <span class="text-slate-500">vs</span> ${escudo(a, '', 'esc-s')} ${esc(a)}` : esc(t); };
  const par = (h, a, l, m = '-') => `<span class="par"><span class="eq">${escudo(h, l, 'esc-s')}<span>${esc(nomb(h))}</span></span> <b class="num">${m}</b> <span class="eq">${escudo(a, l, 'esc-s')}<span>${esc(nomb(a))}</span></span></span>`;
  const equipoH = (e, l) => `<span class="eq">${escudo(e, l)}<span>${esc(nomb(e))}</span></span>`;
  const opciones = (xs, v) => xs.map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const fichas = (xs, v, at) => xs.map(([k, n]) => `<button type="button" class="ficha-f" data-${at}="${esc(k)}" aria-pressed="${String(k) === String(v)}">${n}</button>`).join('');
  const filaJ = (p) => `<a class="fila" href="${urlP(p.i)}"><div>${par(p.h, p.a, p.i.split('-')[0], p.g.join(' - '))}${hueco(p.i, true)}</div><span class="peq suave">${new Date(p.d).toLocaleDateString('es-ES')}</span></a>`;
  const comp = (n, x, y, d) => `<div class="cmp"><b>${nf(x, d)}</b><span>${n}</span><b>${nf(y, d)}</b><div class="bar"><i style="flex:${x || .01}"></i><i style="flex:${y || .01}"></i></div></div>`;
  const cabecera = (ic, t, s) => { for (const [k, v] of [['sp-icono', ic], ['sp-titulo', t], ['sp-sub', s]]) document.getElementById(k).textContent = v; };
  const seguro = (f) => async (el, ...a) => { try { await f(el, ...a); } catch (e) { console.error(e); el.innerHTML = '<div class="panel vacio">No se han podido cargar los datos. Recarga la página en unos minutos.</div>'; } };
  function pestanas(el, T) {
    let tab = Object.keys(T)[0];
    el.innerHTML = `<div class="tabs" role="tablist">${Object.keys(T).map((t) => `<button type="button" role="tab" data-t="${t}">${t}</button>`).join('')}</div><div></div>`;
    const [bar, caja] = el.children, pinta = () => { caja.innerHTML = T[tab](); for (const b of bar.children) b.setAttribute('aria-selected', b.dataset.t === tab); };
    bar.onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; pinta(); } };
    pinta(); return { caja, pinta };
  }

  // ---------- tabla y tendencias de jugadores ----------
  const { MJ, calcJugadores } = SPM;
  const SUMAN = { gol: 'goles', asis: 'asistencias', part: 'goles y asistencias', tiro: 'tiros', puerta: 'tiros a puerta', falta: 'faltas', recibe: 'faltas recibidas', amar: 'tarjetas amarillas', par: 'paradas' };
  const LINEA_J = (k, n) => (k === 'gol' ? (n === 1 ? 'Marca' : 'Marca ' + n + ' o más') : k === 'asis' ? 'Da una asistencia' : k === 'part' ? (n === 1 ? 'Marca o asiste' : n + ' o más entre goles y asistencias') : k === 'amar' ? 'Ve tarjeta amarilla' : n === 1 && k !== 'par' ? { tiro: '1 tiro o más', puerta: '1 tiro a puerta o más', falta: '1 falta o más', recibe: '1 falta recibida o más' }[k] : n + ' ' + SUMAN[k] + ' o más');
  const vj = (m, k) => m[MJ[k].c] + (MJ[k].c2 ? m[MJ[k].c2] : 0);
  const claveJ = (m) => m[0] + '|' + m[1] + '|' + m[2], sinEmoji = (t) => t.replace(/^[^\p{L}]+/u, ''), llanoJ = (t) => sinEmoji(t).toLowerCase();
  const DE_MARCADOR = ['gol', 'amar']; // lo demás falta en algunos partidos: la fuente lo da todo a cero
  // T: datos/jugadores de la liga. Suma lo que hizo cada equipo y lo que deja hacer a sus rivales antes de ese día.
  function analisisJ(T, D, p) {
    const dia = p.d.slice(0, 10), tot = {}, deja = {}, liga = {};
    for (const [e, E] of Object.entries(T.eq)) for (const J of Object.values(E.j)) for (const m of J.m) {
      const z = ((tot[e] ??= {})[claveJ(m)] ??= {}); for (const k in MJ) z[k] = (z[k] || 0) + vj(m, k);
    }
    for (const ps of Object.values(tot)) for (const [c, z] of Object.entries(ps)) {
      const [d, rival] = c.split('|'); z.vacio = !z.tiro && !z.falta && !z.recibe; if (d >= dia) continue;
      for (const k in MJ) if (!z.vacio || DE_MARCADOR.includes(k)) { ((deja[rival] ??= {})[k] ??= []).push(z[k]); (liga[k] ??= []).push(z[k]); }
    }
    const eqs = calcJugadores(T, p, D && SPM.partido(D, p));
    const partidoDe = (e, c) => { const [d, r, casa] = c.split('|'), xs = (D?.partidos || []).filter((x) => (casa === '1' ? x.h === e && x.a === r : x.a === e && x.h === r)), n = (x) => Math.abs(new Date(x.d.slice(0, 10)) - new Date(d)), x = xs.sort((a, b) => n(a) - n(b))[0]; return x && (xs.length === 1 || n(x) <= 2 * 864e5) ? x : null; };
    return { dia, tot, eqs, partidoDe, sinDato: (e, c, k) => !!tot[e]?.[c]?.vacio && !DE_MARCADOR.includes(k), deja: (e, k) => media(deja[e]?.[k] || []), nDeja: (e) => deja[e]?.tiro?.length || 0, liga: (k) => media(liga[k] || []), hay: (k) => eqs.some((x) => x.js.some((j) => j.P[k])) };
  }
  // Lo que ha hecho cada jugador esta temporada, para la página de la liga y la del equipo. Los partidos sin estadísticas no cuentan, salvo en goles y tarjetas.
  function temporadaJ(T, k, solo) {
    const xs = [], M = MJ[k], suma = (m) => m[7] + m[9] + m[10];
    for (const [e, E] of Object.entries(T.eq)) {
      if (solo && e !== solo) continue; const lleno = {}; for (const J of Object.values(E.j)) for (const m of J.m) lleno[claveJ(m)] = (lleno[claveJ(m)] || 0) + suma(m);
      for (const [id, J] of Object.entries(E.j)) {
        const ms = J.m.filter((m) => m[3] > 0 && (DE_MARCADOR.includes(k) || lleno[claveJ(m)] > 0)); if (!ms.length || (k === 'par' && !ms.some((m) => m[13]))) continue;
        const v = ms.map((m) => Math.min(k === 'amar' ? 1 : 99, vj(m, k))), min = ms.reduce((s, m) => s + m[3], 0), tot = v.reduce((s, x) => s + x, 0), n = M.l[0];
        xs.push({ id, n: J.n, e, pj: ms.length, tit: ms.filter((m) => m[4]).length, min, tot, p90: tot / min * 90, si: v.filter((x) => x >= n).length });
      }
    }
    return xs;
  }
  function rankingJ(T, l, f, solo) {
    const todos = temporadaJ(T, f.k, solo), mx = Math.max(0, ...todos.map((x) => x.min)), xs = todos.filter((x) => f.o === 'tot' || x.min >= mx * 0.3).sort((a, b) => b[f.o] - a[f.o] || b.p90 - a.p90), n = MJ[f.k].l[0];
    return '<div class="tiras">' + fichas(Object.entries(MJ).map(([k, x]) => [k, x.n]), f.k, 'rk') + '</div><div class="filtros"><select class="campo" data-ro aria-label="Orden">' + opciones([['tot', 'Orden: total'], ['p90', 'Orden: por 90 minutos']], f.o) + '</select></div>'
      + (xs.length ? '<section class="panel tabla-c"><table class="rkj"><thead><tr><th class="izq">Jugador</th><th>Total</th><th>Por 90</th><th>' + (f.k === 'amar' ? 'Con tarjeta' : n + ' o más') + '</th><th>Titular</th><th>Minutos</th></tr></thead><tbody>' + xs.slice(0, f.n).map((x) => '<tr><td class="izq"><b>' + esc(x.n) + '</b>' + (solo ? '' : '<small><a href="' + urlE(l, x.e) + '">' + equipoH(x.e, l) + '</a></small>') + '</td><td><b>' + x.tot + '</b></td><td>' + nf(x.p90, 2) + '</td><td>' + x.si + ' de ' + x.pj + '</td><td class="suave">' + x.tit + '</td><td class="suave">' + x.min.toLocaleString('es-ES') + '</td></tr>').join('') + '</tbody></table></section>' + (xs.length > f.n ? '<button type="button" class="ficha-f" data-rn>Ver más (quedan ' + (xs.length - f.n) + ')</button>' : '') : '<p class="vacio">La fuente no da esta estadística aquí.</p>')
      + '<p class="peq suave">Solo esta temporada y esta competición.' + (f.o === 'p90' ? ' Por 90 minutos: solo quien ha jugado al menos el 30 % de los minutos del que más.' : '') + ' No cuentan los partidos de los que la fuente no da estadísticas.</p>';
  }
  const clicRk = (b, f) => { if (b?.dataset.rk) { f.k = b.dataset.rk; f.n = 20; } else if (b?.dataset.rn !== undefined) f.n += 20; else return false; return true; };
  const cambioRk = (e, f) => { if (e.target.dataset.ro === undefined) return false; f.o = e.target.value; f.n = 20; return true; };
  // Frase y color de lo que deja hacer el rival. Con pocos partidos no se dice nada.
  function rivalJ(A, r, k) {
    const x = A.deja(r, k), m = A.liga(k); if (x === null || !m || A.nDeja(r) < 5) return null;
    const v = x / m - 1; return { x, m, v, c: v > 0.05 ? 'facil' : v < -0.05 ? 'dificil' : 'normal' };
  }
  const minJ = (m) => (m[4] ? (m[3] < 90 ? '<i class="sale" title="Fue titular y lo cambiaron">↓</i> ' : '') : '<i class="entra" title="Salió desde el banquillo">↑</i> ') + m[3] + "'";
  const marcaJ = (p, e) => { if (!p?.g) return '<span class="mar">-</span>'; return '<span class="mar ' + res(p, e) + '">' + p.g.join('-') + '</span>'; };
  const diaJ = (d) => fCorta.format(new Date(d + 'T12:00'));
  const SD = '<span class="suave" title="La fuente no da estadísticas de este partido">s/d</span>';
  function tablaJ(p, l, T, A, f) {
    const e = f.e, rival = e === p.h ? p.a : p.h, E = T.eq[e], k = f.k, L = MJ[k].l, n = L.includes(+f.l) ? +f.l : L[0], ln = L.indexOf(n);
    if (!E) return '<div class="panel vacio">No hay datos de jugadores de este equipo.</div>';
    const todas = Object.keys(A.tot[e] || {}).sort().reverse(), este = todas.find((c) => c.split('|')[1] === rival && Math.abs(new Date(c.slice(0, 10)) - new Date(A.dia)) <= 864e5 && c.split('|')[2] === (e === p.h ? '1' : '0'));
    const cs = todas.filter((c) => c.slice(0, 10) < A.dia && c !== este && (f.d === 'todo' || c.split('|')[2] === (f.d === 'casa' ? '1' : '0'))).slice(0, +f.n);
    if (!cs.length) return '<div class="panel vacio">No hay partidos con estos filtros.</div>';
    const prob = new Map((A.eqs.find((x) => x.e === e)?.js || []).map((j) => [j.J, j.P[k]?.x[ln]])), conv = E.d.filter((d) => d.slice(0, 10) < A.dia).slice(-3)[0]?.slice(0, 10) || '';
    const js = Object.values(E.j).map((J) => {
      const por = new Map(J.m.map((m) => [claveJ(m), m])), xs = cs.map((c) => (A.sinDato(e, c, k) ? null : por.get(c))), ju = xs.filter(Boolean), min = ju.reduce((s, m) => s + m[3], 0), v = ju.reduce((s, m) => s + vj(m, k), 0);
      return { J, por, xs, ju, min, media: v / ju.length, p90: min ? (v / min) * 90 : 0, si: ju.filter((m) => vj(m, k) >= n).length, x: prob.get(J), fuera: J.u.slice(0, 10) < conv };
    }).filter((x) => x.ju.length && (k !== 'par' || x.J.p === 'G')).sort((a, b) => a.fuera - b.fuera || b.media - a.media || b.min - a.min);
    const R = rivalJ(A, rival, k), cols = este ? [este, ...cs] : cs, cel = (c, h, x = '') => '<td class="' + (c === este ? 'este ' : '') + x + '">' + h + '</td>';
    const celda = (m) => {
      if (!m) return ['<span class="suave">-</span>', ''];
      const v = vj(m, k), ev = (m[5] && k !== 'gol' ? '⚽' : '') + (m[6] && k !== 'asis' ? '🅰️' : '') + (m[12] ? '🟥' : m[11] && k !== 'amar' ? '🟨' : '');
      return ['<b>' + v + '</b>' + (k === 'tiro' ? '<em title="A puerta">(' + m[8] + ')</em>' : '') + (ev ? '<sup>' + ev + '</sup>' : '') + '<small>' + minJ(m) + '</small>', v >= n ? 'si' : ''];
    };
    return (R ? '<div class="riv ' + R.c + '"><div><b>' + (R.c === 'facil' ? 'Rival favorable' : R.c === 'dificil' ? 'Rival difícil' : 'Rival en la media') + ': ' + esc(nomb(rival)) + '</b><span>Los equipos que juegan contra él suman ' + nf(R.x, 1) + ' ' + SUMAN[k] + ' por partido. La media de la liga es ' + nf(R.m, 1) + '.</span></div><strong>' + sg(R.v * 100, 0) + ' %</strong></div>' : '')
      + '<div class="rejilla"><table><thead><tr><th class="fijo">Partido</th><th>Acierta</th><th>Media</th><th class="p90">Por 90</th><th>Modelo</th>' + cols.map((c) => { const [d, r, casa] = c.split('|'), q = A.partidoDe(e, c); return '<th class="' + (c === este ? 'este' : '') + '"><a href="' + (q ? urlP(q.i) : '#') + '" title="' + esc(nomb(r)) + '"><span>' + (c === este ? 'Este' : diaJ(d)) + '</span>' + escudo(r, l, 'esc-s') + '<span>' + (casa === '1' ? 'Casa' : 'Fuera') + '</span>' + marcaJ(q, e) + '</a></th>'; }).join('') + '</tr></thead><tbody>'
      + '<tr class="res"><td class="fijo">Total del equipo</td><td></td><td>' + nf(media(cs.filter((c) => !A.sinDato(e, c, k)).map((c) => A.tot[e][c][k])) || 0, 1) + '</td><td class="p90"></td><td></td>' + cols.map((c) => cel(c, A.sinDato(e, c, k) ? SD : '<b>' + A.tot[e][c][k] + '</b>')).join('') + '</tr>'
      + '<tr class="res"><td class="fijo">Lo que deja ese rival<small>de media por partido</small></td><td></td><td>' + nf(A.liga(k) || 0, 1) + '<small>liga</small></td><td class="p90"></td><td></td>' + cols.map((c) => { const z = rivalJ(A, c.split('|')[1], k); return cel(c, z ? '<span class="dej ' + z.c + '">' + nf(z.x, 1) + '</span>' : '-'); }).join('') + '</tr>'
      + js.map((x) => '<tr class="' + (x.fuera ? 'fuera' : '') + '"><td class="fijo"><b>' + esc(x.J.n) + '</b><small>' + (x.fuera ? 'Sin ir convocado desde el ' + diaJ(x.J.u.slice(0, 10)) : PUESTO[puestoJ(x.J.p)] + ' · ' + Math.round(x.min / x.ju.length) + "' de media") + '</small></td><td><b class="' + (x.si / x.ju.length >= 0.7 ? 'verde' : '') + '">' + x.si + '/' + x.ju.length + '</b></td><td><b>' + nf(x.media, 1) + '</b></td><td class="p90">' + nf(x.p90, 1) + '</td><td>' + (x.x === undefined ? '<span class="suave">-</span>' : '<b class="verde">' + pc(x.x) + '</b><small>' + (x.x > 0.005 ? nf(1 / x.x) : '-') + '</small>') + '</td>' + cols.map((c) => { const m = x.por.get(c), [h, z] = m && A.sinDato(e, c, k) ? [SD, ''] : celda(m); return cel(c, h, z); }).join('') + '</tr>').join('')
      + '</tbody></table></div><p class="peq suave">En verde, los partidos en los que llegó a «' + llanoJ(LINEA_J(k, n)) + '». Solo cuentan los partidos de esta competición que jugó. ↑ salió desde el banquillo, ↓ fue titular y lo cambiaron. «Modelo» es nuestra probabilidad si sale de titular, con su cuota justa debajo: no es la cuota de una casa.</p>';
  }
  const puestoJ = (q) => (q === 'G' ? 'G' : /^(CD|D$|D-|LB|RB|CB|WB|SW)/.test(q) ? 'D' : /^(F|CF|LF|RF|S$|ST|LW|RW)/.test(q) ? 'F' : 'M');
  // Una tendencia por jugador y estadística: la línea más alta que cumple el mínimo de partidos.
  function tendenciasJ(p, T, A, minimo, nPartidos = 10) {
    return A.eqs.flatMap(({ e, js }) => js.flatMap((j) => {
      const J = j.J, rival = e === p.h ? p.a : p.h, todos = J.m.filter((m) => m[0] < A.dia);
      return Object.keys(j.P).flatMap((k) => {
        const ms = todos.filter((m) => !A.sinDato(e, claveJ(m), k)).slice(-nPartidos).reverse(), min = ms.reduce((s, m) => s + m[3], 0); if (ms.length < 5) return [];
        const op = MJ[k].l.map((n, i) => ({ n, si: ms.filter((m) => vj(m, k) >= n).length, x: j.P[k].x[i] })).filter((o) => o.si / ms.length >= minimo).at(-1); if (!op) return [];
        const v = ms.reduce((s, m) => s + vj(m, k), 0); let racha = 0; while (racha < ms.length && vj(ms[racha], k) >= op.n) racha++;
        return [{ p, e, rival, j, J, k, ms, ...op, racha, media: v / ms.length, p90: (v / min) * 90, riv: rivalJ(A, rival, k), real: j.P[k].real }];
      });
    }));
  }
  const tarjetaJ = (t, l, conP) => '<article class="ten"><header><div>' + escudo(t.e, l, 'esc-s') + '<div><b>' + esc(t.J.n) + '</b><small>' + esc(nomb(t.e)) + ' · ' + PUESTO[t.j.l] + ' · titular ' + t.j.tit + ' de ' + t.j.de + (t.real === null && t.j.pt !== null ? ' · hoy ' + pc(t.j.pt) : '') + '</small></div></div><div class="pro"><b>' + pc(t.x) + '</b><small>modelo · ' + (t.x > 0.005 ? nf(1 / t.x) : '-') + '</small></div></header>'
    + (conP ? '<a class="ten-p" href="' + urlP(t.p.i) + '">' + par(t.p.h, t.p.a, l) + '<span class="suave">' + fDia.format(new Date(t.p.d)) + ' ' + (t.p.hc ? '' : fHora.format(new Date(t.p.d))) + '</span></a>' : '')
    + '<div class="ten-l"><h3>' + LINEA_J(t.k, t.n) + '</h3><div><span><b class="verde">' + t.si + '/' + t.ms.length + '</b>veces</span><span><b class="verde">' + pc(t.si / t.ms.length) + '</b>acierta</span><span><b>' + nf(t.p90, 1) + '</b>por 90</span><span><b>' + nf(t.media, 1) + '</b>media</span></div></div>'
    + '<div class="ten-t">' + t.ms.map((m) => '<div class="' + (vj(m, t.k) >= t.n ? 'si' : '') + '" title="' + esc(nomb(m[1])) + ', ' + diaJ(m[0]) + '"><small>' + (m[2] ? 'Casa' : 'Fuera') + '</small><b>' + vj(m, t.k) + '</b><small>' + minJ(m) + '</small>' + escudo(m[1], l, 'esc-s') + '</div>').join('') + '</div>'
    + '<footer>' + (t.riv ? '<span class="dej ' + t.riv.c + '">' + sg(t.riv.v * 100, 0) + ' %</span> <span>' + 'Contra ' + esc(nomb(t.rival)) + ', ' + nf(t.riv.x, 1) + ' ' + SUMAN[t.k] + ' por partido (liga ' + nf(t.riv.m, 1) + ')</span>' : '<span>Aún hay pocos datos del rival</span>') + (t.real === null ? '' : '<b class="' + (t.real >= t.n ? 'verde' : 'rojo') + '">' + (t.real >= t.n ? '✓' : '✕') + ' hizo ' + t.real + '</b>') + '</footer></article>';
  const AVISO_J = '<div class="aviso">Una tendencia cuenta lo que ya pasó, no lo que va a pasar. Por eso cada tarjeta lleva también la probabilidad de nuestro modelo, que tiene en cuenta los minutos y el rival. Mira la alineación antes.</div>';
  const MINIMOS = [['0.6', 'Al menos 6 de 10'], ['0.7', 'Al menos 7 de 10'], ['0.8', 'Al menos 8 de 10'], ['0.9', 'Al menos 9 de 10'], ['1', 'Todos']];
  const ORDEN_J = [['si', 'Más cumplidas primero'], ['x', 'Más probables según el modelo'], ['riv', 'Rival más favorable']];
  const CUOTAS_J = [['1', 'Cualquier cuota justa'], ['1.15', 'Cuota justa desde 1,15'], ['1.3', 'Cuota justa desde 1,30'], ['1.5', 'Cuota justa desde 1,50'], ['2', 'Cuota justa desde 2,00']];
  const campoJ = (c, n, xs, v) => '<select class="campo" data-cj="' + c + '" aria-label="' + n + '">' + opciones(xs, v) + '</select>';
  function listaJ(ts, f, l, conP) {
    const xs = ts.filter((t) => (!f.k || t.k === f.k) && 1 / t.x >= +f.c), o = { si: (t) => t.si / t.ms.length + t.x / 100, x: (t) => t.x, riv: (t) => (t.riv ? t.riv.v : -9) }[f.o]; xs.sort((a, b) => o(b) - o(a));
    return '<p class="suave peq">' + (xs.length === 1 ? '1 tendencia' : xs.length + ' tendencias') + '</p>' + (xs.length ? '<div class="tens">' + xs.slice(0, f.v).map((t) => tarjetaJ(t, l || t.p.i.split('-')[0], conP)).join('') + '</div>' + (xs.length > f.v ? '<button type="button" class="ficha-f" data-masj>Ver más (quedan ' + (xs.length - f.v) + ')</button>' : '') : '<div class="panel vacio">Ninguna tendencia con estos filtros. Baja el mínimo o cambia de estadística.</div>');
  }
  // ---------- duelos ----------
  const ZN = { POR: 'Portero', LAT: 'Lateral', CEN: 'Central', MED: 'Medio', EXT: 'Banda', DEL: 'Delantero' };
  const puestoD = (q) => { const [z, l] = SPM.zona(q); return (ZN[z] || '') + (l === 'C' ? '' : z === 'EXT' ? (l === 'L' ? ' izquierda' : ' derecha') : l === 'L' ? ' izquierdo' : ' derecho'); };
  const datoD = (t, x, min, d = 1) => { const v = x.m ? x.v / x.m - 1 : 0, r = Math.round(v * 100), c = min < 270 ? 'normal' : v > 0.15 ? 'facil' : v < -0.15 ? 'dificil' : 'normal'; return '<div class="due-d"><span>' + t + '</span><b>' + nf(x.v, d) + '</b> <span class="dej ' + c + '">' + (min < 270 ? 'pocos minutos' : (r ? sg(r, 0) : '0') + ' %') + '</span><small>media de su puesto ' + nf(x.m, d) + '</small></div>'; };
  function dueloH(d, l, A) {
    const { a, b } = d, P = A.eqs.find((x) => x.e === a.e)?.js.find((j) => j.n === a.n)?.P, c = d.calor >= 1.15 ? ['cal', 'Duelo caliente'] : d.calor <= 0.85 ? ['fri', 'Duelo tranquilo'] : ['', 'Duelo normal'], n = a.ult.filter((x) => x[4]).length;
    const j = (x) => '<div class="due-j">' + escudo(x.e, l, 'esc-s') + '<div><b>' + esc(x.n) + '</b><small>' + puestoD(x.p) + ' · ' + x.min + ' min</small></div></div>';
    const real = P?.falta?.real ?? null, am = P?.amar?.real ?? null;
    return '<article class="ten due"><header>' + j(a) + '<span class="due-vs ' + c[0] + '">' + c[1] + '</span>' + j(b) + '</header><div class="due-g">' + datoD('Faltas que hace', a.f, a.min) + datoD('Faltas que recibe su rival', b.r, b.min) + datoD('Amarillas que ve', a.a, a.min, 2) + '<div class="due-d"><span>Sus últimos ' + a.ult.length + '</span><b>' + n + '</b> <span>con amarilla</span><div class="due-u">' + a.ult.map((x) => '<i class="' + (x[4] ? 'am' : '') + '" title="' + esc(nomb(x[1])) + ', ' + diaJ(x[0]) + ': ' + x[2] + (x[2] === 1 ? ' falta' : ' faltas') + '"></i>').join('') + '</div></div></div>'
      + '<footer>' + (P?.falta ? '<span>Modelo: 1 falta o más <b class="verde">' + pc(P.falta.x[0]) + '</b> · 2 o más <b class="verde">' + pc(P.falta.x[1]) + '</b>' + (P.amar ? ' · amarilla <b class="verde">' + pc(P.amar.x[0]) + '</b>' : '') + '</span>' : '<span>Sin probabilidad del modelo</span>') + (real === null ? '' : '<b>Hizo ' + real + (real === 1 ? ' falta' : ' faltas') + (am ? ' y vio amarilla' : '') + '</b>') + '</footer></article>';
  }
  function duelosH(D, p, l, A, i) {
    const xs = D.lados[i], real = D.real[0] && D.real[1];
    return '<div class="aviso">' + (real ? 'Emparejados con los once que salieron de inicio.' : 'La alineación aún no se sabe: son los once que más han repetido en los últimos 5 partidos, sin contar lesiones ni sanciones.') + ' El rival directo se deduce del puesto de cada uno; en el campo puede cambiar.</div>'
      + [['banda', 'En las bandas'], ['centro', 'Centrales contra delanteros'], ['medio', 'En el medio']].map(([z, t]) => { const ys = xs.filter((d) => d.z === z); return ys.length ? '<h2>' + t + '</h2><div class="tens">' + ys.map((d) => dueloH(d, l, A)).join('') + '</div>' : ''; }).join('')
      + '<p class="peq suave">Cada cifra es por 90 minutos en esta competición y se compara con la media de su puesto. Un duelo es caliente cuando uno hace más faltas de lo normal y el otro recibe más de lo normal. Es para leer el partido: al probarlo con partidos ya jugados, el rival directo no mejoró de forma clara nuestro modelo, así que sus porcentajes no lo usan.</p>';
  }
  const clavesJ = (hay) => Object.keys(MJ).filter(hay).map((k) => [k, sinEmoji(MJ[k].n)]);

  // ---------- alineaciones ----------
  const jugC = (j) => `<div class="al-j" title="${esc(j.n)}"><span class="al-c">${j.pt !== undefined ? pc(j.pt) : esc(j.d || '-')}${j.g ? `<i class="al-g" title="Goles">⚽${j.g > 1 ? j.g : ''}</i>` : ''}${j.am || j.ro ? `<i class="al-t ${j.ro ? 'r' : ''}" title="${j.ro ? 'Roja' : 'Amarilla'}"></i>` : ''}</span><b>${esc(j.c)}</b>${j.sale ? `<small class="rojo">↓ ${esc(j.sale)}</small>` : ''}</div>`;
  const mitadC = (js, sis, arriba) => { const L = SPM.lineasOnce(js, sis).map((r) => (arriba ? [...r].reverse() : r)); return `<div class="al-m">${(arriba ? L : [...L].reverse()).map((r) => `<div class="al-f">${r.map(jugC).join('')}</div>`).join('')}</div>`; };
  const campoH = (p, l, A, B, sA, sB) => { const cab = (e, s) => `<div class="al-e">${equipoH(e, l)}${s ? `<span>${esc(s)}</span>` : ''}</div>`; return `<section class="panel al">${cab(p.h, sA)}<div class="al-v">${mitadC(A, sA, true)}${mitadC(B, sB, false)}</div>${cab(p.a, sB)}</section>`; };
  function alineacionH(p, l, c, prob) {
    if (c?.campo) {
      const [A, B] = c.campo, sup = (e, x) => `<div><h2>${equipoH(e, l)}</h2>${[...x.s].sort((a, b) => !!b.entra - !!a.entra || parseInt(a.entra) - parseInt(b.entra)).map((j) => `<p class="al-s ${j.entra ? '' : 'suave'}"><span>${esc(j.d)}</span>${esc(j.n)}${j.g ? ' ⚽' + (j.g > 1 ? j.g : '') : ''}${j.ro ? ' <i class="al-t r"></i>' : j.am ? ' <i class="al-t"></i>' : ''}${j.entra ? ` <small class="verde">↑ ${esc(j.entra)}</small>` : ''}</p>`).join('')}</div>`;
      return campoH(p, l, A.t, B.t, A.sis, B.sis) + `<section class="panel"><p class="suave peq" style="margin:0 0 10px">Suplentes</p><div class="dos">${sup(p.h, A)}${sup(p.a, B)}</div></section>`;
    }
    if (p.g || Date.now() > +new Date(p.d) + 15 * 6e4) return `<div class="panel vacio">${c?.ya ? 'La fuente no da las alineaciones de este partido.' : 'Cargando las alineaciones...'}</div>`;
    return '<div class="aviso">La alineación oficial todavía no ha salido: suele aparecer aquí una hora antes del partido. ' + (prob ? 'Mientras, este es el once más probable según nuestro modelo, que acierta de media 8 o 9 de los 11. No sabe lesiones ni sanciones.' : 'Aún no hay partidos suficientes para calcular un once probable.') + '</div>' + (prob ? campoH(p, l, prob[0], prob[1]) + '<p class="peq suave">El número de cada jugador es la probabilidad de que salga de titular.</p>' : '');
  }

  // ---------- análisis dentro de la ficha ----------
  const ficha = seguro(async (el, id) => {
    const lid = id.split('-')[0], [D, p] = await Promise.all([datosLiga(lid), buscarCrudo(id)]), TJ = p && await jugadoresDe(p);
    if (!p) { el.innerHTML = '<div class="panel vacio">No se han encontrado los datos para este encuentro.</div>'; return; }
    if (!p.g) { const M0 = SPM.partido(D, p); if (M0) MV.set(p.i, M0.m); }
    const fin = !!p.g, H = esc(nomb(p.h)), A = esc(nomb(p.a));
    const temp = D.partidos.filter((x) => x.d < p.d && x.i !== p.i), previos = [...D.previa, ...temp].filter((x) => x.d < p.d && x.i !== p.i);
    const pc0 = convertir(p), pr = pc0.justa ? CL.map((k) => pc0.justa[k]) : null, T = {};
    T.Resumen = () => `<div class="dos"><section class="panel"><h2>${pc0.estimado ? 'Probabilidades según el modelo' : 'Probabilidades según las casas'}</h2>${pr ? `<div class="prob">${pr.map((x, i) => `<span class="${'abc'[i]}" style="flex:${x}">${pc(x)}</span>`).join('')}</div><div class="prob-l"><span>${H}</span><span>Empate</span><span>${A}</span></div><p class="peq suave">${pc0.estimado ? 'Salen de nuestro modelo: no hay cuotas de este partido.' : 'Sacadas de las cuotas, quitando el margen de la casa.'}</p>` : '<p class="suave">Todavía no hay cuotas de este partido.</p>'}${p.ar ? `<p>Árbitro: <b>${esc(p.ar)}</b></p>` : ''}</section>
      <section class="panel"><h2>Forma en esta liga</h2>${temp.length ? [p.h, p.a].map((e) => { const x = deEquipo(temp, e); return `<div class="fila" style="padding:10px 0"><div><a href="${urlE(lid, e)}">${equipoH(e, lid)}</a><div class="peq suave">${x.length ? `${nf(media(x.map((y) => valor(y, e, 'g', 'favor'))), 1)} goles a favor y ${nf(media(x.map((y) => valor(y, e, 'g', 'contra'))), 1)} en contra` : 'Sin partidos esta temporada'}</div></div>${forma(temp, e)}</div>`; }).join('') : '<p class="suave">Todavía no hay partidos jugados.</p>'}</section></div>
      ${fin && p.s ? `<section class="panel"><h2>Estadísticas del partido</h2>${Object.keys(STATS).filter((k) => k !== 'g' && dato(p, k)).map((k) => comp(STATS[k].n, ...dato(p, k), STATS[k].d || 0)).join('')}</section>` : ''}`;
    const AL = { c: null, prob: null }; T.Alineación = () => alineacionH(p, lid, AL.c, AL.prob);
    const AJ = TJ && analisisJ(TJ, D, p), fj = { e: p.h, k: 'tiro', l: 1, n: 10, d: 'todo' }, ft = { e: '', k: '', m: '0.7', c: '1', o: 'si', v: 12 };
    if (AJ && AJ.eqs.some((x) => x.js.length) && AJ.nDeja(p.h) + AJ.nDeja(p.a)) {
      const ks = clavesJ(AJ.hay); if (!AJ.hay('tiro')) fj.k = ks[0][0];
      T.Jugadores = () => '<div class="tiras">' + fichas([p.h, p.a].map((e) => [e, '<span class="eq">' + escudo(e, lid, 'esc-s') + esc(nomb(e)) + '</span>']), fj.e, 'je') + '</div><div class="filtros">' + campoJ('k', 'Estadística', ks, fj.k) + campoJ('l', 'Línea', MJ[fj.k].l.map((n) => [n, LINEA_J(fj.k, n)]), fj.l) + campoJ('n', 'Partidos', [[5, 'Últimos 5'], [10, 'Últimos 10'], [20, 'Últimos 20']], fj.n) + campoJ('d', 'Dónde', [['todo', 'Casa y fuera'], ['casa', 'Solo en casa'], ['fuera', 'Solo fuera']], fj.d) + '</div>' + tablaJ(p, lid, TJ, AJ, fj);
      T.Tendencias = () => AVISO_J + '<div class="tiras">' + fichas([['', 'Los dos equipos'], ...[p.h, p.a].map((e) => [e, esc(nomb(e))])], ft.e, 'te') + '</div><div class="filtros">' + campoJ('tk', 'Estadística', [['', 'Todas las estadísticas'], ...ks], ft.k) + campoJ('tm', 'Mínimo', MINIMOS, ft.m) + campoJ('tc', 'Cuota justa mínima', CUOTAS_J, ft.c) + campoJ('to', 'Orden', ORDEN_J, ft.o) + '</div>' + listaJ(tendenciasJ(p, TJ, AJ, +ft.m).filter((t) => !ft.e || t.e === ft.e), ft, lid);
    }
    const DU = T.Jugadores && AJ.hay('falta') ? SPM.duelos(TJ, p) : null, fd = { i: 0 };
    if (DU && DU.lados.every((x) => x.length)) T.Duelos = () => '<div class="tiras">' + fichas([p.h, p.a].map((e, i) => [i, '<span class="eq">' + escudo(e, lid, 'esc-s') + 'Defiende ' + esc(nomb(e)) + '</span>']), fd.i, 'du') + '</div>' + duelosH(DU, p, lid, AJ, fd.i);
    if (!fin && p.casas && Object.keys(p.casas).length) T.Cuotas = () => {
      const mg = (t) => t.reduce((s, c) => s + 1 / c, 0) - 1, cs = Object.entries(p.casas).sort((a, b) => mg(a[1]) - mg(b[1])), mx = [0, 1, 2].map((i) => Math.max(...cs.map(([, t]) => t[i])));
      const s = combinada().find((x) => x.id === p.i && x.s !== undefined)?.s;
      return `<section class="panel"><h2>Añadir a la combinada</h2><div class="sel">${[0, 1, 2].map((i) => { const m = mejorCasa(p, i); return m && p.p ? `<button type="button" data-sel="${i}" aria-pressed="${s === i}">${i === 1 ? '' : escudo(i ? p.a : p.h, lid)}<span class="nom">${[H, 'Empate', A][i]}</span><b>${nf(m.cuota)}</b>${esc(m.casa)}</button>` : ''; }).join('')}</div><p class="peq suave" style="margin-top:10px">Lo que elijas aparece en la <a class="enl" href="calculadora.html">calculadora</a>.</p></section>
      <section class="panel"><h2>Casa por casa</h2><div class="tabla-c"><table><thead><tr><th>Casa</th><th>1</th><th>X</th><th>2</th><th>Margen</th></tr></thead><tbody>${cs.map(([c, t]) => `<tr><td>${esc(c)}</td>${t.map((q, i) => `<td class="${q === mx[i] ? 'top' : ''}">${nf(q)}</td>`).join('')}<td class="suave">${pc(mg(t), 1)}</td></tr>`).join('')}${p.p ? `<tr class="yo"><td><b>Cuota justa</b></td>${p.p.map((x) => `<td><b>${nf(1 / x)}</b></td>`).join('')}<td></td></tr>` : ''}</tbody></table></div><p class="peq suave" style="margin-top:10px">En verde, la más alta. Pueden haber cambiado: compruébalas en la casa.</p></section>`;
    };
    const f = { n: 10, d: 'todo' };
    if (temp.length) T.Estadísticas = () => {
      const x = (e, loc) => deEquipo(temp, e, f.d === 'todo' ? 'todo' : loc).slice(-(+f.n || 999)), h = x(p.h, 'casa'), a = x(p.a, 'fuera');
      const m = (xs, e, k, q) => media(xs.map((y) => valor(y, e, k, q)).filter((v) => v !== null));
      return `<div class="tiras">${fichas([[5, 'Últimos 5'], [10, 'Últimos 10'], [0, 'Temporada']], f.n, 'n')}${fichas([['todo', 'Todos'], ['loc', 'Local en casa, visitante fuera']], f.d, 'd')}</div><section class="panel"><div class="prob-l"><b class="verde eq">${escudo(p.h, lid)}${H}</b><b class="eq" style="color:var(--azul)">${A}${escudo(p.a, lid)}</b></div>${Object.keys(STATS).filter((k) => h.some((y) => dato(y, k)) && a.some((y) => dato(y, k))).map((k) => comp(STATS[k].n + ' a favor', m(h, p.h, k, 'favor'), m(a, p.a, k, 'favor'), k === 'xg' ? 2 : 1) + comp(STATS[k].n + ' en contra', m(h, p.h, k, 'contra'), m(a, p.a, k, 'contra'), k === 'xg' ? 2 : 1)).join('') || '<p class="suave">Sin datos.</p>'}</section>`;
    };
    const rs = calcRachas(temp, p.h, p.a);
    if (rs.length) T.Rachas = () => `<section class="panel"><h2>Últimos 10 partidos de cada equipo</h2><div class="tabla-c"><table><thead><tr><th>Línea</th><th>${H}</th><th>${A}</th><th>Juntos</th><th>Media liga</th></tr></thead><tbody>${rs.map((r) => `<tr><td>${r.nombre}</td><td>${r.ax}/${r.nx}</td><td>${r.ay}/${r.ny}</td><td><b>${pc(r.p)}</b></td><td class="suave">${pc(r.base)}</td></tr>`).join('')}</tbody></table></div><p class="peq suave" style="margin-top:10px">Una racha cuenta lo que ya pasó. No es la probabilidad de que se repita.</p></section>`;
    const cara = previos.filter((x) => (x.h === p.h && x.a === p.a) || (x.h === p.a && x.a === p.h)).reverse();
    if (previos.length) T['Cara a cara'] = () => `<section class="grupo">${cara.length ? cara.map(filaJ).join('') : '<p class="vacio">No se han enfrentado en esta liga ni esta temporada ni la anterior.</p>'}</section>`;
    if (p.ar && previos.some((x) => x.ar)) T.Árbitro = () => {
      const xs = previos.filter((x) => x.ar === p.ar && suma(x, 'y') !== null), to = previos.filter((x) => suma(x, 'y') !== null), fa = xs.filter((x) => x.f);
      return xs.length ? `<div class="kpis"><div class="kpi"><b>${nf(media(xs.map((x) => suma(x, 'y'))), 1)}</b><span>tarjetas por partido</span></div><div class="kpi"><b>${nf(media(to.map((x) => suma(x, 'y'))), 1)}</b><span>media de la liga</span></div><div class="kpi"><b>${fa.length ? nf(media(fa.map((x) => suma(x, 'f'))), 1) : '-'}</b><span>faltas por partido</span></div><div class="kpi"><b>${xs.length}</b><span>partidos en dos temporadas</span></div></div>` : `<div class="panel vacio">No hay partidos anteriores de ${esc(p.ar)} en esta liga.</div>`;
    };
    if (!fin && TJ) try { const E = calcJugadores(TJ, p, SPM.partido(D, p)), xs = [p.h, p.a].map((e) => SPM.onceEsperado(TJ, E, e)); if (xs.every(Boolean)) AL.prob = xs; } catch (e) { console.warn('Once probable:', e.message); }
    const { caja, pinta } = pestanas(el, T);
    const hayAl = fin || Date.now() > new Date(p.d) - 5 * 36e5, leeAl = async () => { if (!fin && Date.now() < new Date(p.d) - 80 * 6e4) return; const c = await leeOnce(p); c.ya = 1; AL.c = c; if (el.querySelector('[data-t="Alineación"]')?.getAttribute('aria-selected') === 'true') pinta(); };
    if (hayAl) { leeAl(); if (!fin) { clearInterval(el._ral); el._ral = setInterval(() => { if (!el.isConnected || AL.c?.acab) clearInterval(el._ral); else if (!document.hidden) leeAl(); }, 6e4); } }
    // Accesos directos bajo la cabecera del partido
    const at = document.getElementById('sp-atajos'), ve = (t) => { const b = [...el.querySelectorAll('.tabs [data-t]')].find((x) => x.dataset.t === t); if (b) { b.click(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
    if (at && T.Jugadores) { at.innerHTML = '<button type="button" class="ficha-f" data-ve="Alineación">👕 Alineación</button><button type="button" class="ficha-f" data-ve="Jugadores">👤 Jugadores partido a partido</button><button type="button" class="ficha-f" data-ve="Tendencias">🔥 Tendencias</button>' + (T.Duelos ? '<button type="button" class="ficha-f" data-ve="Duelos">⚔️ Duelos</button>' : ''); at.onclick = (e) => { const b = e.target.closest('[data-ve]'); if (b) ve(b.dataset.ve); }; }
    if (param('ver')) setTimeout(() => ve({ alineacion: 'Alineación', jugadores: 'Jugadores', tendencias: 'Tendencias', duelos: 'Duelos' }[param('ver')]), 150);
    caja.onchange = (e) => { const c = e.target.dataset.cj; if (!c) return; if (c[0] === 't') { ft[c[1]] = e.target.value; ft.v = 12; } else { fj[c] = e.target.value; if (c === 'k') fj.l = MJ[fj.k].l[0]; } pinta(); caja.querySelector('[data-cj="' + c + '"]')?.focus({ preventScroll: true }); };
    caja.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.du !== undefined) { fd.i = +b.dataset.du; pinta(); return; }
      if (b.dataset.je !== undefined) { fj.e = b.dataset.je; pinta(); return; }
      if (b.dataset.te !== undefined) { ft.e = b.dataset.te; ft.v = 12; pinta(); return; }
      if (b.dataset.masj !== undefined) { ft.v += 12; pinta(); return; }
      if (b.dataset.n !== undefined) { f.n = b.dataset.n; pinta(); } else if (b.dataset.d) { f.d = b.dataset.d; pinta(); } else if (b.dataset.sel) {
        const i = +b.dataset.sel, xs = combinada(), ya = xs.find((x) => x.id === p.i), resto = xs.filter((x) => x.id !== p.i && x.encuentro !== `${nomb(p.h)} vs ${nomb(p.a)}`);
        guardarCombinada(ya?.s === i ? resto : [...resto, { id: p.i, s: i, d: p.d, encuentro: `${nomb(p.h)} vs ${nomb(p.a)}`, mercado: [`1 (${nomb(p.h)})`, 'X (Empate)', `2 (${nomb(p.a)})`][i], probabilidad: p.p[i], cuota: 1 / p.p[i] }]); pinta();
      }
    };
  });
  const combinada = () => mem.lee('combinada', []).filter((x) => !x.d || new Date(x.d) > Date.now() - 864e5);
  const guardarCombinada = (xs) => mem.pon('combinada', xs);

  // ---------- mercados por jugador ----------
  const PUESTO = { G: 'Portero', D: 'Defensa', M: 'Medio', F: 'Delantero' };
  // Datos de jugadores de la liga de ese partido. Si acaba de terminar y el robot aún no lo ha recogido, lo que hizo cada uno se lee de ESPN.
  const leidosJ = {};
  const jugadoresDe = (p) => (leidosJ[p.i + (p.g ? '' : '-')] ??= (async () => {
    const l = p.i.split('-')[0], T = await datosJ(l).catch(() => null), id = p.g && vivo.idFin(p), dia = p.d.slice(0, 10); if (!T || !id || T.v.includes(id)) return T;
    try {
      const s = (await json('envivo.json'))[l].s, r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${s}/summary?event=${id}`, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status);
      const X = await r.json(), casa = Object.fromEntries((X.rosters || []).map((x) => [x.team.id, x.homeAway === 'home'])), rs = SPM.leerJugadores(X); if (rs.length !== 2 || rs.some((x) => x.j.length < 11)) throw new Error('sin alineaciones');
      for (const { id: q, j } of rs) {
        const [e, rival] = casa[q] ? [p.h, p.a] : [p.a, p.h], E = (T.eq[e] ??= { d: [], j: {} }); E.d.push(p.d); E.d.sort();
        for (const x of j) { const J = (E.j[x.id] ??= { n: x.n, p: x.p === 'SUB' ? '' : x.p, u: '', m: [] }); if (p.d > J.u) J.u = p.d; if (x.min) { J.m.push(SPM.filaJ(dia, rival, casa[q] ? 1 : 0, x)); J.m.sort((a, b) => (a[0] < b[0] ? -1 : 1)); } }
      }
      T.v.push(id);
    } catch (e) { console.warn('Jugadores del partido:', p.i, e.message); delete leidosJ[p.i]; }
    return T;
  })());
  // Alineación confirmada: sale una hora antes, más o menos. { id: puesto } o null si aún no está. Se vuelve a mirar cada 3 minutos.
  const onces = {}, tocaOnce = (p) => !p.g && Date.now() > new Date(p.d) - 80 * 6e4 && Date.now() < +new Date(p.d) + 5 * 36e5;
  // Lee el resumen del partido. Antes de empezar, cada 3 minutos hasta que sale la alineación. Ya empezado, como mucho una vez por minuto.
  async function leeOnce(p) {
    const c = (onces[p.i] ??= { t: 0, o: null, j: null, fin: false }), emp = Date.now() > +new Date(p.d); if (c.fin || (c.o && !emp) || Date.now() - c.t < (emp ? 55e3 : 18e4)) return c.va ? (await c.va, c) : c;
    c.t = Date.now(); c.va = (async () => {
      try {
        const id = await vivo.idDe(p), s = id && (await json('envivo.json'))[p.l || p.i.split('-')[0]].s; if (!id) return;
        const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${s}/summary?event=${id}`, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status);
        const X = await r.json(), st = X.header?.competitions?.[0]?.status?.type || {}; c.o = SPM.leerOnce(X) || c.o; c.campo = SPM.leerCampo(X) || c.campo; c.acab = !!st.completed;
        if (st.state === 'in' || st.completed) {
          const js = SPM.leerJugadores(X).flatMap((x) => x.j), hay = js.some((x) => x.s[2] + x.s[4] + x.s[5] > 0); // si la fuente no da tiros ni faltas de nadie, no se enseña nada
          if (hay) { c.j = Object.fromEntries(js.filter((x) => x.min).map((x) => [x.id, { s: x.s, sale: !!x.tit && x.min < 90 }])); c.fin = !!st.completed; }
        }
      } catch (e) { console.warn('Alineación:', p.i, e.message); }
    })(); await c.va; c.va = null; return c;
  }
  const alineacion = async (p) => (tocaOnce(p) ? (await leeOnce(p)).o : null);
  // Lo que lleva cada jugador en un partido en juego: { j: { id: { s, sale } }, fin }, o null.
  const llevanJ = async (p) => { if (!tocaOnce(p) || Date.now() < +new Date(p.d)) return null; const c = await leeOnce(p); return c.j ? { j: c.j, fin: c.fin } : null; };
  const lleva = (x, k) => { const m = MJ[k], n = x.s[m.c - 5] + (m.c2 ? x.s[m.c2 - 5] : 0); return k === 'amar' ? Math.min(1, n) : n; };
  const jugadores = async (el, p) => {
    if (!el) return;
    const l = p.i.split('-')[0], [T, D, once0, V0] = await Promise.all([jugadoresDe(p), datosLiga(l).catch(() => null), alineacion(p), llevanJ(p)]), MP = D && SPM.partido(D, p); let once = once0, eqs = T ? calcJugadores(T, p, once ? { ...MP, once } : MP) : [];
    if (!eqs.some((x) => x.js.length)) { el.innerHTML = 'Todavía no hay datos de jugadores de esta competición.'; return; }
    const f = { k: eqs.some((x) => x.js.some((j) => j.P.tiro)) ? 'tiro' : 'gol', e: '' };
    // Partido terminado: verde lo que se cumplió, gris oscuro lo que no, y apagado quien no jugó.
    let V = V0;
    const jugo = (j) => Object.values(j.P).some((q) => q.real !== null), hay = !!p.g && eqs.some((x) => x.js.some(jugo));
    const pinta = () => {
      const M = MJ[f.k];
      el.innerHTML = `<div class="sp mj"><div class="tiras">${fichas(Object.entries(MJ).filter(([k]) => eqs.some((x) => x.js.some((j) => j.P[k]))).map(([k, x]) => [k, x.n]), f.k, 'k')}</div><div class="tiras">${fichas([['', 'Los dos equipos'], [p.h, esc(nomb(p.h))], [p.a, esc(nomb(p.a))]], f.e, 'e')}</div>${eqs.filter((x) => !f.e || x.e === f.e).map(({ e, js }) => {
        const xs = js.filter((j) => j.P[f.k]).sort((a, b) => (once && b.pt - a.pt) || (hay && (b.P[f.k].real !== null) - (a.P[f.k].real !== null)) || b.P[f.k].x[0] - a.P[f.k].x[0]);
        return `<section class="panel"><h2><a class="ir" href="${urlE(l, e)}">${equipoH(e, l)}</a></h2>${xs.length ? `<div class="tabla-c"><table><thead><tr><th class="izq">Jugador</th>${M.l.map((n) => `<th>${f.k === 'amar' ? 'Amarilla' : f.k === 'gol' && n === 1 ? 'Marca' : f.k === 'asis' ? 'Asiste' : f.k === 'part' && n === 1 ? 'Marca o asiste' : n + ' o más'}</th>`).join('')}<th>Media</th><th>Últimos 5</th></tr></thead><tbody>${xs.map((j) => { const q = j.P[f.k], vj = V?.j[j.id], ll = vj ? lleva(vj, f.k) : null; return `<tr class="${(hay && q.real === null) || (once && !j.pt && !vj) ? 'mj-nj' : ''}"><td class="izq"><b>${esc(j.n)}</b><small>${hay && !jugo(j) ? 'No jugó' : hay && q.real === null ? 'Sin datos de este partido' : once ? `${PUESTO[j.l]} · ${j.pt ? (V ? 'titular' : '✓ titular confirmado') : vj ? 'entró de suplente' : 'suplente'}${vj ? ` · <b class="mj-ll">${V.fin ? 'hizo' : vj.sale ? 'cambiado, hizo' : 'lleva'} ${ll}</b>` : ''}` : `${PUESTO[j.l]} · titular ${j.tit} de ${j.de}${p.g || j.pt === null ? '' : ` · hoy ${pc(j.pt)}`}`}</small></td>${q.x.map((x, i) => { const ok = q.real === null ? (ll !== null && ll >= M.l[i] ? true : null) : q.real >= M.l[i]; return `<td class="mj-p ${ok === null ? '' : ok ? 'si' : 'no'}"><b>${ok === null ? '' : ok ? '✓ ' : '✕ '}${pc(x)}</b><small>${x > 0.005 ? nf(1 / x) : '-'}</small></td>`; }).join('')}<td>${nf(q.media, 1)}</td><td class="num suave">${q.ult.join(' · ')}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="suave">Sin datos suficientes.</p>'}</section>`;
      }).join('')}${p.g && eqs.some((x) => x.js.some((j) => Object.keys(j.P).length)) ? `<p class="peq suave">${hay ? 'En verde, lo que se cumplió. En gris oscuro, lo que no.' : Date.now() - new Date(p.d) > 2 * 864e5 ? 'La fuente no da lo que hizo cada jugador en este partido, así que no se puede saber qué se cumplió.' : 'Todavía no tenemos lo que hizo cada jugador en este partido. Saldrá en unas horas.'}</p>` : ''}<p class="peq suave">El porcentaje es la probabilidad si sale de titular, y debajo va la cuota justa. Sale de lo que ha hecho esta temporada y las dos anteriores en todas las ligas que tenemos (lo reciente pesa más), su puesto, sus minutos y lo que se espera de su equipo contra ese rival. No son cuotas de las casas. ${V ? 'En verde, lo que ya se ha cumplido. Lo que lleva cada uno se actualiza cada minuto; el porcentaje es el de antes de empezar. ' : ''}${once ? 'La alineación ya está confirmada: los suplentes salen apagados, porque su porcentaje no vale si no son titulares.' : p.g ? '' : '«Hoy» es la probabilidad de que salga de titular. La alineación se confirma aquí una hora antes, más o menos. No sabemos lesiones.'}</p></div>`;
    };
    el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k) f.k = b.dataset.k; else if (b.dataset.e !== undefined) f.e = b.dataset.e; pinta(); };
    pinta(); clearInterval(el._rj);
    if (!p.g && Date.now() > new Date(p.d) - 5 * 36e5) el._rj = setInterval(async () => { if (!el.isConnected || V?.fin) { clearInterval(el._rj); return; } if (document.hidden) return; if (!once && (once = await alineacion(p))) { eqs = calcJugadores(T, p, { ...MP, once }); pinta(); } const n = await llevanJ(p); if (n) { V = n; pinta(); } }, 6e4);
  };

  // ---------- rachas ----------
  const rachas = seguro(async (el) => {
    el.innerHTML = '<div class="tabs" role="tablist"><button type="button" role="tab" data-r="e">Equipos</button><button type="button" role="tab" data-r="j">Jugadores</button></div><div></div><div hidden></div>';
    const [bar, a, b] = el.children, abre = (r) => { a.hidden = r !== 'e'; b.hidden = r !== 'j'; for (const x of bar.children) x.setAttribute('aria-selected', x.dataset.r === r); const c = r === 'e' ? a : b; if (!c.dataset.ya) { c.dataset.ya = 1; c.innerHTML = '<div class="panel vacio">Cargando...</div>'; (r === 'e' ? rachasEquipos : rachasJugadores)(c); } };
    bar.onclick = (e) => { const x = e.target.closest('[data-r]'); if (x) abre(x.dataset.r); };
    abre(param('ver') === 'jugadores' ? 'j' : 'e');
  });
  const rachasJugadores = seguro(async (el) => {
    const k = (d) => new Date(d).toLocaleDateString('sv-SE'), ps = (await crudos('TODAS')).filter((p) => new Date(p.d) > new Date() && new Date(p.d) < Date.now() + 14 * 864e5).sort((a, b) => (a.d < b.d ? -1 : 1));
    const T = {}, lig = (p) => p.i.split('-')[0]; for (const l of [...new Set(ps.map(lig))]) T[l] = null;
    const con = (await json('jugadores/ligas.json').catch(() => null)) || Object.keys(T), util = ps.filter((p) => con.includes(lig(p))), dias = [...new Set(util.map((p) => k(p.d)))].slice(0, 10);
    if (!dias.length) { el.innerHTML = '<div class="panel vacio">No hay próximos partidos con datos de jugadores.</div>'; return; }
    const f = { dia: dias[0], l: '', k: '', m: '0.8', c: '1', o: 'si', v: 18 }, n = { [k(new Date())]: 'Hoy', [k(new Date(Date.now() + 864e5))]: 'Mañana' }, hecho = new Map(); let turno = 0;
    const deP = async (p) => { const l = lig(p), [J, D] = await Promise.all([datosJ(l).catch(() => null), datosLiga(l).catch(() => null)]); if (!J) return []; const c = p.i + f.m; if (!hecho.has(c)) hecho.set(c, tendenciasJ(p, J, analisisJ(J, D, p), +f.m)); return hecho.get(c); };
    const pinta = async () => {
      const yo = ++turno, hoy = util.filter((p) => k(p.d) === f.dia), ligas = [...new Set(hoy.map(lig))]; if (f.l && !ligas.includes(f.l)) f.l = '';
      const ts = (await Promise.all(hoy.filter((p) => !f.l || lig(p) === f.l).map(deP))).flat(); if (yo !== turno) return;
      el.innerHTML = AVISO_J + '<div class="tiras">' + fichas(dias.map((d) => [d, n[d] || fDia.format(new Date(d + 'T12:00'))]), f.dia, 'dj') + '</div><div class="filtros">' + campoJ('l', 'Liga', [['', 'Todas las ligas'], ...ligas.map((l) => [l, infoLiga(l).nombre])], f.l) + campoJ('k', 'Estadística', [['', 'Todas las estadísticas'], ...clavesJ(() => true)], f.k) + campoJ('m', 'Mínimo', MINIMOS, f.m) + campoJ('c', 'Cuota justa mínima', CUOTAS_J, f.c) + campoJ('o', 'Orden', ORDEN_J, f.o) + '</div>' + listaJ(ts, f, '', true);
    };
    el.onchange = async (e) => { const c = e.target.dataset.cj; if (c) { f[c] = e.target.value; f.v = 18; await pinta(); el.querySelector('[data-cj="' + c + '"]')?.focus({ preventScroll: true }); } };
    el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.dj) { f.dia = b.dataset.dj; f.v = 18; } else if (b.dataset.masj !== undefined) f.v += 18; else return; pinta(); };
    await pinta();
  });
  const rachasEquipos = seguro(async (el) => {
    const I = await indice(), ps = I.proximos.filter((p) => new Date(p.d) > new Date());
    const ds = Object.fromEntries(await Promise.all([...new Set(ps.map((p) => p.l))].map(async (l) => [l, await datosLiga(l)])));
    const todo = ps.flatMap((p) => calcRachas(ds[p.l].partidos, p.h, p.a).map((r) => ({ r, p }))), f = { t: '', o: 'dif' };
    el.innerHTML = `<div class="aviso">Aquí solo se ve lo que mejor ha salido. Que una línea lleve 9 de 10 no significa que tenga un 90 % de opciones hoy.</div><div class="filtros"><select class="campo" data-c="t" aria-label="Mercado">${opciones([['', 'Todos los mercados'], ['goles', 'Goles'], ['marcan', 'Ambos marcan'], ['córners', 'Córners'], ['tarjetas', 'Tarjetas'], ['tiros', 'Tiros a puerta'], ['faltas', 'Faltas']], '')}</select><select class="campo" data-c="o" aria-label="Orden">${opciones([['dif', 'Más por encima de su liga'], ['pct', 'Mayor porcentaje']], 'dif')}</select></div><div></div>`;
    const pinta = () => {
      const xs = todo.filter(({ r }) => !f.t || r.nombre.includes(f.t)).sort((x, y) => (f.o === 'dif' ? (y.r.p - y.r.base) - (x.r.p - x.r.base) : y.r.p - x.r.p)).slice(0, 60);
      el.lastElementChild.innerHTML = xs.length ? `<section class="grupo">${xs.map(({ r, p }) => `<a class="fila" href="${urlP(p.i)}"><div><b>${r.nombre}</b><div>${par(p.h, p.a, p.l)}</div><div class="peq suave">${fDia.format(new Date(p.d))} ${fHora.format(new Date(p.d))}</div><div class="peq">${esc(nomb(p.h))} ${r.ax}/${r.nx} · ${esc(nomb(p.a))} ${r.ay}/${r.ny}</div></div><div class="pct">${pc(r.p)}<small>liga ${pc(r.base)}</small></div></a>`).join('')}</section>` : '<div class="panel vacio">No hay próximos partidos con datos suficientes.</div>';
    };
    el.onchange = (e) => { f[e.target.dataset.c] = e.target.value; pinta(); }; pinta();
  });

  // ---------- pronósticos y fiabilidad ----------
  const conEq = (t, p) => esc(t.replace('{H}', nomb(p.h)).replace('{A}', nomb(p.a)));
  const cuando = (p) => `${fDia.format(new Date(p.d))} ${p.hc ? '(hora por confirmar)' : fHora.format(new Date(p.d))}`;
  const barraP = (pr) => `<div class="prob mini">${pr.map((x, i) => `<span class="${'abc'[i]}" style="flex:${x}">${pc(x)}</span>`).join('')}</div>`;
  // Fiabilidad de los jugadores (toda la temporada) y de lo que se guardó antes de cada partido
  function guardados(P) {
    const J = P.fiaJ ? Object.entries(P.fiaJ) : [], filas = (T, nom) => Object.entries(T || {}).filter(([, q]) => q.n >= 30).map(([k, q]) => '<tr><td class="izq"><b>' + nom(k) + '</b></td><td>' + q.n.toLocaleString('es-ES') + '</td><td>' + pc(q.x / q.n) + '</td><td class="top">' + pc(q.ok / q.n) + '</td></tr>').join(''), g = filas(P.reg?.jug, (k) => sinEmoji(MJ[k].n)) + filas(P.reg?.eq, (k) => k);
    return (J.length ? '<section class="panel tabla-c"><h2>Jugadores que salieron de titulares</h2><table class="fia"><thead><tr><th class="izq">Mercado</th><th>Dice</th><th>Pasa</th>' + ['20-40 %', '40-60 %', '60-80 %', '80 % o más'].map((x) => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + J.map(([k, q]) => '<tr><td class="izq"><b>' + sinEmoji(MJ[k].n) + '</b></td><td>' + pc(q.x / q.n) + '</td><td class="top">' + pc(q.ok / q.n) + '</td>' + q.b.map((b) => '<td>' + (b[0] >= 50 ? pc(b[2] / b[0]) : '<span class="suave">-</span>') + '</td>').join('') + '</tr>').join('') + '</tbody></table><p class="peq suave">Las opciones de jugador con un 20 % o más, en uno de cada tres partidos de la temporada. El modelo de jugadores se ajustó con partidos de esta misma temporada, así que aquí parte con ventaja. La prueba limpia es la lista guardada antes de cada partido.</p></section>' : '')
      + '<section class="panel tabla-c"><h2>Guardado antes de empezar</h2>' + (g ? '<table class="fia"><thead><tr><th class="izq">Mercado</th><th>Opciones</th><th>Dice</th><th>Pasa</th></tr></thead><tbody>' + g + '</tbody></table>' : '<p class="suave">Desde ahora cada pronóstico se guarda antes del partido y no se toca más. En cuanto haya 30 terminados de un mercado, saldrán aquí.</p>') + '</section>';
  }
  // ---------- elegidos: los jugadores que mejor ve el modelo en cada partido ----------
  const BANDAS_E = [['1.25', '1,25 a 1,50', 0.67, 0.8], ['1.5', '1,50 a 2', 0.5, 0.67], ['2', '2 a 3', 0.33, 0.5], ['3', '3 a 5', 0.2, 0.33]];
  function elegidosT(E, R, alCambiar) {
    const k = (d) => new Date(d).toLocaleDateString('sv-SE'), ps = Object.entries(E.p).map(([i, p]) => ({ i, ...p })).sort((a, b) => (a.d < b.d ? -1 : 1)), hoy = k(new Date()), n = { [hoy]: 'Hoy', [k(new Date(Date.now() + 864e5))]: 'Mañana', [k(new Date(Date.now() - 864e5))]: 'Ayer' };
    const dias = [...new Set(ps.map((p) => k(p.d)))], f = { d: dias.find((d) => d >= hoy) || dias.at(-1), b: '1.25', k: '', n: 12 }, onceDe = new Map(), vivoDe = new Map(), cuota = {};
    const juicio = (x, q) => { const v = q ? x * q - 1 : null; return v === null ? '<span class="suave">Hay ventaja si paga más de <b>' + nf(1 / x) + '</b></span>' : v > 0.02 ? '<b class="verde">Ventaja de ' + pc(v, 1) + '</b>' : v >= -0.02 ? '<span>Cuota justa, sin ventaja</span>' : '<b class="rojo">Paga poco: pierdes ' + pc(-v, 1) + ' de media</b>'; };
    const elige = () => {
      const [, , a, b] = BANDAS_E.find((x) => x[0] === f.b), del = ps.filter((p) => k(p.d) === f.d);
      const xs = del.flatMap((p) => p.o.map((o, j) => ({ p, o, r: p.r?.[j], once: onceDe.get(p.i) })).filter(({ o }) => o[5] >= a && o[5] < b && (!f.k || o[3] === f.k)).slice(0, 2)).sort((u, v) => v.o[5] * v.o[6] - u.o[5] * u.o[6]); return { del, xs };
    };
    // Cómo va un elegido con el partido en juego
    const pie = (p, o) => { const c = p.i + '|' + o[0] + '|' + o[3] + '|' + o[4]; return '<footer><label class="ele-c">Cuota de tu casa <input class="campo" inputmode="decimal" maxlength="5" placeholder="' + nf(1 / o[5]) + '" data-q="' + esc(c) + '" data-x="' + o[5] + '" value="' + esc(cuota[c] || '') + '"></label><span data-j>' + juicio(o[5], leeC(cuota[c])) + '</span></footer>'; };
    const enJuego = (o, V) => { const x = V.j[o[0]]; if (!x) return ['nj', V.fin ? 'No jugó' : 'No está jugando']; const n = lleva(x, o[3]); return n >= o[4] ? ['si', '✓ Cumplido, ' + (V.fin ? 'hizo ' : 'lleva ') + n] : V.fin || x.sale ? ['no', '✕ ' + (V.fin ? 'No cumplido' : 'Cambiado sin cumplir') + ', hizo ' + n] : ['', '<i class="punto"></i>En juego, lleva ' + n + ' de ' + o[4]]; };
    const html = () => {
      const { del, xs } = elige(); for (const x of xs) { const V = vivoDe.get(x.p.i); if (!x.r && V?.fin) { const j = V.j[x.o[0]]; x.r = [j ? lleva(j, x.o[3]) : null]; } } // recién acabados: cuentan ya, sin esperar al robot
      const vale = xs.filter((x) => x.r && x.r[0] !== null), ok = vale.filter((x) => x.r[0] >= x.o[4]).length;
      return '<div class="aviso">Jugadores con 8 de cada 10 opciones o más de salir de titular. La lista se guarda antes de cada partido y ya no se cambia. No son apuestas seguras: compara siempre con la cuota de tu casa.</div><div class="tiras">' + fichas(dias.map((d) => [d, n[d] || fDia.format(new Date(d + 'T12:00'))]), f.d, 'de') + '</div><div class="filtros"><select class="campo" data-ce="b" aria-label="Cuota justa">' + opciones(BANDAS_E.map((x) => [x[0], 'Cuota justa de ' + x[1]]), f.b) + '</select><select class="campo" data-ce="k" aria-label="Mercado">' + opciones([['', 'Todos los mercados'], ...Object.keys(MJ).filter((x) => x !== 'par').map((x) => [x, sinEmoji(MJ[x].n)])], f.k) + '</select></div>'
        + (vale.length ? '<p class="suave peq"><b class="verde">' + ok + ' de ' + vale.length + '</b> cumplidos. El modelo esperaba ' + nf(vale.reduce((s, x) => s + x.o[5], 0), 1) + '.' + (del.some((p) => p.re) ? ' Los de este día se han calculado después, solo con lo que se sabía antes de cada partido.' : '') + '</p>' : '')
        + (xs.length ? '<div class="tens">' + xs.slice(0, f.n).map(({ p, o, r, once }) => {
          const e = o[2] ? p.a : p.h, est = r ? (r[0] === null ? ['nj', 'No jugó o no hay dato'] : r[0] >= o[4] ? ['si', '✓ Cumplido, hizo ' + r[0]] : ['no', '✕ No cumplido, hizo ' + r[0]]) : vivoDe.has(p.i) ? enJuego(o, vivoDe.get(p.i)) : once ? (o[0] in once ? ['ok', '✓ Titular confirmado'] : ['nj', 'Hoy es suplente: descartado']) : new Date(p.d) < new Date() ? ['', 'Empezado, falta el resultado'] : ['', 'Titular: ' + pc(o[6])];
          return '<article class="ten ele ' + est[0] + '"><header><div>' + escudo(e, p.l, 'esc-s') + '<div><b>' + esc(o[1]) + '</b><small>' + esc(nomb(e)) + ' · ' + PUESTO[o[7]] + '</small></div></div><div class="pro"><b>' + pc(o[5]) + '</b><small>cuota justa ' + nf(1 / o[5]) + '</small></div></header><div class="ten-l"><h3>' + LINEA_J(o[3], o[4]) + '</h3><span class="ele-e">' + est[1] + '</span></div><a class="ten-p" href="' + urlP(p.i) + '">' + par(p.h, p.a, p.l) + '<span class="suave">' + fDia.format(new Date(p.d)) + ' ' + (p.hc ? '' : fHora.format(new Date(p.d))) + '</span></a>'
            + (r || est[0] || vivoDe.has(p.i) ? (est[0] === 'ok' ? pie(p, o) : '') : pie(p, o)) + '</article>';
          
        }).join('') + '</div>' + (xs.length > f.n ? '<button type="button" class="ficha-f" data-mase>Ver más (quedan ' + (xs.length - f.n) + ')</button>' : '') : '<div class="panel vacio">No hay elegidos con estos filtros. Prueba otra cuota, otro mercado u otro día.</div>')
        + '<p class="peq suave">El porcentaje vale si el jugador sale de titular. Si entra desde el banquillo se cumple mucho menos, así que espera a la alineación: aquí se marca sola una hora antes, más o menos, y con el partido en juego se ve lo que lleva cada uno. No sabemos lesiones de última hora.</p>';
    };
    const leeC = (v) => { const q = parseFloat(String(v || '').replace(',', '.')); return q > 1 && q < 100 ? q : null; };
    async function onces() { let hay = 0; for (const p of new Set(elige().xs.slice(0, f.n).map((x) => x.p))) { if (p.r || !tocaOnce(p)) continue; const o = await alineacion(p), V = await llevanJ(p); if (o && !onceDe.has(p.i)) { onceDe.set(p.i, o); hay = 1; } if (V) { const s = JSON.stringify(V); if (vivoDe.get(p.i)?.s !== s) { vivoDe.set(p.i, { ...V, s }); hay = 1; } } } if (hay) alCambiar(); }
    return { html, onces, clic: (b) => { if (b.dataset.de) f.d = b.dataset.de; else if (b.dataset.mase !== undefined) f.n += 12; else return false; if (b.dataset.de) { f.n = 12; onces(); } return true; }, cambio: (e) => { const c = e.target.dataset.ce; if (!c) return false; f[c] = e.target.value; f.n = 12; return true; }, escribe: (e) => { const i = e.target; if (!i.dataset.q) return; cuota[i.dataset.q] = i.value; i.closest('footer').querySelector('[data-j]').innerHTML = juicio(+i.dataset.x, leeC(i.value)); } };
  }
  const pronosticos = seguro(async (el) => {
    const P = await json('pronosticos.json'), k = (d) => new Date(d).toLocaleDateString('sv-SE'), ps = P.ps.filter((p) => new Date(p.d) > new Date());
    const dias = [...new Set(ps.map((p) => k(p.d)))], ligas = [...new Set(ps.map((p) => p.l))].sort((a, b) => infoLiga(a).nombre.localeCompare(infoLiga(b).nombre, 'es'));
    const n = { [k(new Date())]: 'Hoy', [k(new Date(Date.now() + 864e5))]: 'Mañana' }, f = { d: dias[0] || '', l: '', m: '', c: '1.25', o: 'x', u: true, n: 40 };
    const lista = () => {
      const max = 1 / +f.c, fi = f.m === '' ? null : +f.m; let xs = ps.filter((p) => (!f.d || k(p.d) === f.d) && (!f.l || p.l === f.l)).map((p) => ({ p, o: p.o.filter((o) => (fi === null || o[0] === fi) && o[2] <= max).sort((a, b) => b[2] - a[2]) }));
      xs = xs.flatMap(({ p, o }) => (f.u ? o.slice(0, 1) : o).map((x) => ({ p, x })));
      xs.sort((a, b) => (f.o === 'x' ? b.x[2] - a.x[2] : a.p.d < b.p.d ? -1 : a.p.d > b.p.d ? 1 : b.x[2] - a.x[2]));
      return `${xs.length ? `<section class="grupo">${xs.slice(0, f.n).map(({ p, x }) => `<a class="fila" href="${urlP(p.i)}"><div><span class="fam">${SPM.FAM[x[0]]}</span><b class="op-g">${conEq(x[1], p)}</b><div>${par(p.h, p.a, p.l)}</div><div class="peq suave">${esc(infoLiga(p.l).nombre)} · ${cuando(p)}${p.e ? ' · aún sin cuotas' : ''}</div></div><div class="pct verde">${pc(x[2])}<small>cuota justa ${nf(1 / x[2])}</small></div></a>`).join('')}</section>` : '<div class="panel vacio">No hay opciones con estos filtros. Prueba otro día, otro mercado o una cuota más baja.</div>'}${xs.length > f.n ? `<button type="button" class="ficha-f" data-mas>Ver más (quedan ${xs.length - f.n})</button>` : ''}`;
    };
    const E = await json('elegidos.json').catch(() => null), EL = E && Object.keys(E.p).length ? elegidosT(E, P.reg, () => { if (el.querySelector('[data-t="Elegidos"]')?.getAttribute('aria-selected') === 'true' && !document.activeElement?.dataset.q) pinta(); }) : null;
    const { caja, pinta } = pestanas(el, {
      'Mejores opciones': () => `<div class="aviso">Son las opciones con más probabilidad, no apuestas seguras. Solo hay ventaja si tu casa paga más que la cuota justa.</div><div class="tiras">${fichas([...dias.slice(0, 14).map((d) => [d, n[d] || fDia.format(new Date(d + 'T12:00'))]), ['', 'Todos los días']], f.d, 'd')}</div><div class="filtros"><select class="campo" data-c="m" aria-label="Mercado">${opciones([['', 'Todos los mercados'], ...SPM.FAM.map((x, i) => [i, x])], f.m)}</select><select class="campo" data-c="l" aria-label="Liga">${opciones([['', 'Todas las ligas'], ...ligas.map((l) => [l, infoLiga(l).nombre])], f.l)}</select><select class="campo" data-c="c" aria-label="Cuota justa mínima">${opciones([['1.15', 'Cuota justa desde 1,15'], ['1.25', 'Cuota justa desde 1,25'], ['1.4', 'Cuota justa desde 1,40'], ['1.67', 'Cuota justa desde 1,67']], f.c)}</select><select class="campo" data-c="o" aria-label="Orden">${opciones([['x', 'Más probables primero'], ['d', 'Por hora']], f.o)}</select><button type="button" class="ficha-f" data-u aria-pressed="${f.u}">Una por partido</button></div>${lista()}`,
      ...(EL && { Elegidos: () => { setTimeout(EL.onces, 0); return EL.html(); } }),
      Fiabilidad: () => { const F = Object.entries(P.fia).sort((a, b) => SPM.FAM.indexOf(a[0]) - SPM.FAM.indexOf(b[0])); return `<p class="suave">Hemos vuelto a calcular los ${P.partidos.toLocaleString('es-ES')} partidos terminados de esta temporada usando solo lo que se sabía antes de cada uno. La parte de equipos se entrenó con temporadas anteriores, así que estos partidos son nuevos para ella. La parte de jugadores se ajustó también con partidos de esta temporada: para ella, la prueba buena es la de «Guardado antes de empezar», que está más abajo. Tiene en cuenta los goles, tiros, córners, faltas y tarjetas de cada equipo, sus rivales y lo que las casas esperaban de él en partidos ya jugados, pero nunca las cuotas del partido que predice. Si es bueno, lo que dice y lo que pasa se parecen.</p>${P.duelo?.n ? `<section class="panel tabla-c"><h2>Nuestro modelo de goles contra las cuotas</h2><table class="fia"><thead><tr><th class="izq">En ${P.duelo.n.toLocaleString('es-ES')} partidos</th><th>Acierta 1X2</th><th>Error 1X2</th><th>Acierta +/−2,5</th><th>Error +/−2,5</th></tr></thead><tbody>${[['Nuestro modelo', P.duelo.m], ['Cuotas de las casas', P.duelo.c]].map(([n, v]) => `<tr><td class="izq"><b>${n}</b></td><td>${pc(v[0], 1)}</td><td>${nf(v[1], 3)}</td><td>${pc(v[2], 1)}</td><td>${nf(v[3], 3)}</td></tr>`).join('')}</tbody></table><p class="peq suave">Cuanto menor es el error, mejor. En el resultado mandan las cuotas, que se equivocan menos. En los goles se juntan las dos cosas, porque así se acierta más.</p></section>` : ''}<section class="panel tabla-c"><table class="fia"><thead><tr><th class="izq">Mercado</th><th>Dice</th><th>Pasa</th>${['50-60 %', '60-70 %', '70-80 %', '80-90 %', '90 % o más'].map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${F.map(([m, q]) => `<tr><td class="izq"><b>${m}</b></td><td>${pc(q.x / q.n)}</td><td class="top">${pc(q.ok / q.n)}</td>${q.b.map((b) => `<td>${b[0] >= 50 ? pc(b[2] / b[0]) : '<span class="suave">-</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></section><p class="peq suave">Las columnas de la derecha dicen cuántas veces se cumplió lo que el modelo daba entre esos porcentajes. Con menos de 50 casos no se muestra. Acertar un porcentaje no significa ganar dinero: depende de la cuota que consigas.</p>${guardados(P)}`; }
    });
    caja.addEventListener('input', (e) => EL?.escribe(e));
    if (EL) setInterval(() => { if (!document.hidden && el.querySelector('[data-t="Elegidos"]')?.getAttribute('aria-selected') === 'true') EL.onces(); }, 6e4);
    if (param('ver') === 'elegidos') el.querySelector('[data-t="Elegidos"]')?.click();
    caja.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (EL?.clic(b)) { pinta(); return; } if (b.dataset.d !== undefined) f.d = b.dataset.d; else if (b.dataset.u !== undefined) f.u = !f.u; else if (b.dataset.mas !== undefined) { f.n += 40; pinta(); return; } else return; f.n = 40; pinta(); });
    caja.addEventListener('change', (e) => { if (EL?.cambio(e)) { pinta(); return; } const c = e.target.dataset.c; if (c) { f[c] = e.target.value; f.n = 40; pinta(); } });
  });
  // Portada: los próximos partidos de las ligas más seguidas.
  const portada = async (el) => {
    if (!el) return;
    const F = document.createElement('div'); F.className = 'sp'; F.hidden = true; el.before(F);
    crudos('TODAS').then(async (ps) => { const pon = () => franja(F, ps); await vivo.mira(ps, pon); pon(); }).catch((e) => console.warn(e));
    try {
      const P = await json('pronosticos.json'), ORD = ['SP1', 'E0', 'CL', 'I1', 'D1', 'F1', 'P1', 'SP2', 'N1', 'E1', 'EL'], ps = P.ps.filter((p) => new Date(p.d) > new Date());
      const cerca = ps.filter((p) => new Date(p.d) < Date.now() + 5 * 864e5), xs = [...(cerca.length >= 4 ? cerca : ps)].sort((a, b) => (ORD.indexOf(a.l) + 99) % 99 - (ORD.indexOf(b.l) + 99) % 99 || (a.d < b.d ? -1 : 1)).slice(0, 6);
      if (!xs.length) { el.remove(); return; }
      el.innerHTML = `<div class="kpis"><div class="kpi"><b>${ps.length}</b><span>próximos partidos</span></div><div class="kpi"><b>${P.partidos.toLocaleString('es-ES')}</b><span>partidos analizados esta temporada</span></div><div class="kpi"><b>${SPM.FAM.length}</b><span>grupos de mercados</span></div><div class="kpi"><b>${pc(P.fia.Goles.ok / P.fia.Goles.n)}</b><span>de aciertos en goles (el modelo decía ${pc(P.fia.Goles.x / P.fia.Goles.n)})</span></div></div>
        <div class="tit-p"><h2>🎯 Próximos partidos</h2><span class="enls"><a class="enl verde peq" href="pronosticos.html?ver=elegidos">👤 Jugadores elegidos →</a> <a class="enl verde peq" href="pronosticos.html">Ver los pronósticos →</a></span></div><section class="grupo">${xs.map((p) => { const o = p.o.filter((x) => x[2] <= 0.8).sort((x, y) => y[2] - x[2])[0]; return `<a class="fila fila-p" href="${urlP(p.i)}"><div><div class="peq suave lig">${logoLiga(aWeb(p.l), 'lg-s')} ${esc(infoLiga(p.l).nombre)} · ${cuando(p)}</div><div>${par(p.h, p.a, p.l)}</div>${o ? `<div class="peq"><span class="suave">Destacado:</span> ${conEq(o[1], p)} <b class="verde">${pc(o[2])}</b></div>` : ''}</div><div class="der">${barraP(p.pr)}</div></a>`; }).join('')}</section>`;
    } catch (e) { console.error(e); el.remove(); }
  };
  // Pie común de todas las páginas.
  document.addEventListener('DOMContentLoaded', () => {
    if (document.querySelector('.pie-sp')) return;
    const f = document.createElement('footer'); f.className = 'pie-sp';
    f.innerHTML = '<div><div><b>Sport<span>Predicts</span></b><p>Probabilidades y estadísticas de fútbol. Información, no consejos de inversión.</p></div><nav aria-label="Pie"><a href="pronosticos.html">Pronósticos</a><a href="partidos-hora.html">Partidos por hora</a><a href="competiciones.html">Competiciones</a><a href="partidos.html?historial=true">Historial</a><a href="planes.html">Planes</a></nav><div><p><b class="mas18">+18</b> Juega con responsabilidad. Ningún pronóstico es seguro.</p><p>Ayuda: <a href="https://www.jugarbien.es" target="_blank" rel="noopener noreferrer">jugarbien.es</a></p><p id="pie-act"></p></div></div>';
    document.body.append(f);
    indice().then((I) => { document.getElementById('pie-act').textContent = 'Datos actualizados: ' + new Date(I.actualizado).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); }).catch(() => {});
  });

  // ---------- liga ----------
  const liga = seguro(async (el) => {
    const web = param('liga') || 'PD', l = aDatos(web), info = infoLiga(l), enJuego = await crudos(aWeb(l)).catch(() => []), F = document.createElement('div');
    F.className = 'sp'; F.hidden = true; el.before(F); await vivo.mira(enJuego, () => franja(F, enJuego)); franja(F, enJuego);
    const D = await conAcabados(l, await datosLiga(l)), ps = D.partidos, J = await jornadas(l, D), T = {};
    cabecera('', info.nombre, D.temporada ? `Temporada ${D.temporada}` : ''); document.getElementById('sp-icono').innerHTML = logoLiga(aWeb(l)); document.title = `SportPredicts - ${info.nombre}`;
    if (!ps.length) { el.innerHTML = '<div class="panel vacio">De esta competición solo hay cuotas, sin estadísticas.</div>'; return; }
    if (!BASICAS.includes(l)) T.Clasificación = () => `<section class="panel tabla-c"><table><thead><tr><th>#</th><th class="izq">Equipo</th><th>Pts</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>Goles</th><th>Forma</th></tr></thead><tbody>${clasificacion(ps).map((t, i) => `<tr><td class="suave">${i + 1}</td><td class="izq"><a href="${urlE(l, t.e)}">${equipoH(t.e, l)}</a></td><td><b>${t.pt}</b></td><td>${t.pj}</td><td>${t.g}</td><td>${t.x}</td><td>${t.p}</td><td>${t.gf}-${t.gc}</td><td>${forma(ps, t.e)}</td></tr>`).join('')}</tbody></table><p class="peq suave" style="margin-top:10px">Calculada con los resultados. No incluye sanciones ni los desempates propios de cada liga.</p></section>`;
    const f = { k: 'g', q: 'favor', j: '' };
    T.Equipos = () => {
      const xs = [...new Set(ps.flatMap((p) => [p.h, p.a]))].map((t) => { const v = deEquipo(ps, t).map((p) => valor(p, t, f.k, f.q)).filter((x) => x !== null); return { t, m: media(v), n: v.length }; }).filter((x) => x.n).sort((a, b) => b.m - a.m);
      return `<div class="tiras">${fichas(Object.keys(STATS).filter((k) => ps.some((p) => dato(p, k))).map((k) => [k, STATS[k].n]), f.k, 'k')}</div><div class="tiras">${fichas([['favor', 'A favor'], ['contra', 'En contra'], ['total', 'Total del partido']], f.q, 'q')}</div><section class="panel"><table><thead><tr><th>Equipo</th><th>Media</th><th>PJ</th></tr></thead><tbody>${xs.map((x) => `<tr><td><a href="${urlE(l, x.t)}">${equipoH(x.t, l)}</a></td><td><b>${nf(x.m)}</b></td><td class="suave">${x.n}</td></tr>`).join('')}</tbody></table></section>`;
    };
    const TJ = ((await json('jugadores/ligas.json').catch(() => null)) || []).includes(l) ? await datosJ(l).catch(() => null) : null, fr = { k: 'gol', o: 'tot', n: 20 };
    if (TJ) T.Jugadores = () => rankingJ(TJ, l, fr);
    // Resultados separados por jornada, de la última a la primera.
    const porJ = {}; for (const p of ps) { const j = J.get(p.i); (porJ[j.k] ??= { t: j.t, k: j.k, ps: [] }).ps.push(p); }
    const js = Object.values(porJ).map((j) => ({ ...j, c: centro(j.ps.map((p) => +new Date(p.d))) })).sort((a, b) => b.c - a.c);
    T.Resultados = () => `<div class="filtros"><select class="campo" data-j aria-label="Jornada">${opciones([['', 'Todas las jornadas'], ...js.map((j) => [j.k, j.t])], f.j)}</select></div>${js.filter((j) => f.j === '' || String(j.k) === f.j).map((j) => separador(j.t, j.ps.length, j.ps.map((p) => +new Date(p.d))) + `<section class="grupo">${[...j.ps].reverse().map(filaJ).join('')}</section>`).join('')}`;
    const ar = [...D.previa, ...ps].filter((p) => p.ar && p.y);
    if (ar.length > 30) T.Árbitros = () => {
      const g = {}; for (const p of ar) (g[p.ar] ??= []).push(p);
      const xs = Object.entries(g).map(([a, v]) => ({ a, n: v.length, t: media(v.map((p) => suma(p, 'y'))), f: media(v.filter((p) => p.f).map((p) => suma(p, 'f'))) })).filter((x) => x.n >= 5).sort((a, b) => b.t - a.t);
      return `<section class="panel tabla-c"><table><thead><tr><th>Árbitro</th><th>Tarjetas</th><th>Faltas</th><th>Partidos</th></tr></thead><tbody>${xs.map((x) => `<tr><td>${esc(x.a)}</td><td><b>${nf(x.t, 1)}</b></td><td>${x.f === null ? '-' : nf(x.f, 1)}</td><td class="suave">${x.n}</td></tr>`).join('')}</tbody></table><p class="peq suave" style="margin-top:10px">Media por partido, esta temporada y la anterior. Mínimo 5 partidos.</p></section>`;
    };
    const { caja, pinta } = pestanas(el, T);
    caja.onclick = (e) => { const b = e.target.closest('button'); if (clicRk(b, fr)) pinta(); else if (b?.dataset.k) { f.k = b.dataset.k; pinta(); } else if (b?.dataset.q) { f.q = b.dataset.q; pinta(); } };
    caja.onchange = (e) => { if (cambioRk(e, fr)) pinta(); else if (e.target.dataset.j !== undefined) { f.j = e.target.value; pinta(); } };
  });

  // ---------- equipo ----------
  const equipo = seguro(async (el) => {
    const web = param('liga') || 'PD', l = aDatos(web), e = param('equipo') || '', D = await datosLiga(l), todos = [...D.previa, ...D.partidos].filter((p) => p.h === e || p.a === e);
    cabecera('', nomb(e) || 'Equipo', ''); document.getElementById('sp-sub').innerHTML = aLiga(aWeb(l), esc(infoLiga(l).nombre) + ' →'); if (e) document.getElementById('sp-icono').innerHTML = escudo(e, l, 'esc-g'); document.title = `SportPredicts - ${nomb(e)}`;
    if (!todos.length) { el.innerHTML = '<div class="panel vacio">No hay estadísticas de este equipo.</div>'; return; }
    const s = { k: 'g', q: 'total', d: 'todo', n: 10, l: 2.5 }, ks = Object.keys(STATS).filter((k) => todos.some((p) => dato(p, k)));
    const c = clasificacion(D.partidos), pos = c.findIndex((t) => t.e === e), t = c[pos];
    el.innerHTML = `${t ? `<div class="kpis">${BASICAS.includes(l) ? '' : `<div class="kpi"><b>${pos + 1}.º</b><span>${t.pt} puntos</span></div>`}<div class="kpi"><b>${t.g}-${t.x}-${t.p}</b><span>ganados, empates, perdidos</span></div><div class="kpi"><b>${t.gf}-${t.gc}</b><span>goles a favor y en contra</span></div><div class="kpi">${forma(D.partidos, e)}<br><span>últimos 5</span></div></div>` : ''}<div id="sp-sig"></div><div id="sp-eq"></div><div id="sp-ju"></div><h2>Últimos partidos</h2><section class="grupo">${todos.slice(-12).reverse().map(filaJ).join('')}</section>`;
    const caja = el.querySelector('#sp-eq'), defecto = () => { s.l = s.q === 'total' ? STATS[s.k].l : LINEA_EQ[s.k]; };
    const pinta = () => {
      const xs = deEquipo(todos, e, s.d).filter((p) => dato(p, s.k)).slice(-s.n), vs = xs.map((p) => valor(p, e, s.k, s.q)), mx = Math.max(...vs, s.l, 1), d = STATS[s.k].d || 0;
      caja.innerHTML = `<div class="tiras">${fichas(ks.map((k) => [k, STATS[k].n]), s.k, 'k')}</div><div class="filtros"><select class="campo" data-c="q" aria-label="Qué contar">${opciones([['total', 'Total del partido'], ['favor', 'Del equipo'], ['contra', 'Del rival']], s.q)}</select><select class="campo" data-c="d" aria-label="Dónde">${opciones([['todo', 'Casa y fuera'], ['casa', 'Solo en casa'], ['fuera', 'Solo fuera']], s.d)}</select><select class="campo" data-c="n" aria-label="Cuántos partidos">${opciones([[5, 'Últimos 5'], [10, 'Últimos 10'], [20, 'Últimos 20']], s.n)}</select></div>
        <section class="panel"><div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center"><div><b style="font-size:19px;color:#fff" class="num">${vs.filter((v) => v > s.l).length} de ${vs.length}</b> <span class="suave">por encima de ${nf(s.l, 1)}</span><div class="peq suave">Media: ${vs.length ? nf(media(vs), d || 1) : '-'}</div></div><div class="linea-c"><button type="button" data-l="-1" aria-label="Bajar la línea">−</button><b class="num">${nf(s.l, 1)}</b><button type="button" data-l="1" aria-label="Subir la línea">+</button></div></div>
        ${vs.length ? `<div class="graf">${vs.map((v) => `<div class="col ${v > s.l ? 'si' : ''}">${nf(v, d)}<i style="height:${(v / mx) * 85}%"></i></div>`).join('')}<div class="lin" style="bottom:${(s.l / mx) * 85}%"></div></div><div class="ejes">${xs.map((p) => `<a href="${urlP(p.i)}" title="${esc(nomb(p.h))} ${p.g.join('-')} ${esc(nomb(p.a))}">${escudo(p.h === e ? p.a : p.h, l, 'esc-s')}<br>${esc(nomb(p.h === e ? p.a : p.h).slice(0, 3).toUpperCase())}<br>${fCorta.format(new Date(p.d))}</a>`).join('')}</div>` : '<p class="vacio">Sin datos.</p>'}</section>`;
    };
    caja.onclick = (ev) => { const b = ev.target.closest('button'); if (b?.dataset.k) { s.k = b.dataset.k; defecto(); pinta(); } else if (b?.dataset.l) { s.l = Math.max(.5, s.l + +b.dataset.l); pinta(); } };
    caja.onchange = (ev) => { const k = ev.target.dataset.c; if (!k) return; s[k] = k === 'n' ? +ev.target.value : ev.target.value; if (k === 'q') defecto(); pinta(); };
    pinta();
    const sig = (await crudos('TODAS').catch(() => [])).filter((p) => (p.h === e || p.a === e) && aDatos(p.l || p.i.split('-')[0]) === l && new Date(p.d) > new Date()).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 3);
    if (sig.length) el.querySelector('#sp-sig').innerHTML = '<h2>Próximos partidos</h2><section class="grupo">' + sig.map((p) => '<a class="fila" href="' + urlP(p.i) + '"><div>' + par(p.h, p.a, l) + '<div class="peq suave">' + cuando(p) + '</div></div><span class="verde peq">Ver pronóstico →</span></a>').join('') + '</section>';
    const TJ = ((await json('jugadores/ligas.json').catch(() => null)) || []).includes(l) ? await datosJ(l).catch(() => null) : null;
    if (TJ?.eq[e]) { const ju = el.querySelector('#sp-ju'), fr = { k: 'tiro', o: 'tot', n: 20 }, pj = () => { ju.innerHTML = '<h2>Jugadores</h2>' + rankingJ(TJ, l, fr, e); }; ju.onclick = (ev) => { if (clicRk(ev.target.closest('button'), fr)) pj(); }; ju.onchange = (ev) => { if (cambioRk(ev, fr)) pj(); }; pj(); }
  });

  // ---------- guardados, búsqueda y días en las listas ----------
  const lista = { q: '', guardados: false, dia: '' };
  let repintar = null;
  const favs = () => new Set(mem.lee('favs', []));
  const estrella = (id) => { const on = favs().has(id); return `<button type="button" class="sp-estrella" data-fav="${esc(id)}" aria-pressed="${on}" aria-label="Guardar partido">${on ? '★' : '☆'}</button>`; };
  const simple = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const filtrar = (xs) => { const f = favs(), q = lista.q; return xs.filter((p) => (!lista.guardados || f.has(p.id)) && (!q || simple(`${p.local} ${p.visitante}`).includes(q))); };
  const refrescar = () => (repintar ? repintar() : renderizarPartidos());
  function buscar(q) { lista.q = simple(q.trim()); refrescar(); }
  function alternarGuardados(b) { lista.guardados = !lista.guardados; b.setAttribute('aria-pressed', lista.guardados); refrescar(); }
  function listaHora(todos, pintar) {
    const k = (d) => d.toLocaleDateString('sv-SE'), hoy = k(new Date()), dia = (p) => { const d = k(p.fecha); return d < hoy ? hoy : d; }, dias = [...new Set(todos.map(dia))], jugando = todos.filter((p) => vivo.jugando(p.crudo)), barra = document.getElementById('dias-hora');
    const n = { [k(new Date())]: 'Hoy', [k(new Date(Date.now() + 864e5))]: 'Mañana' };
    if (!lista.dia && !lista.visto) { lista.dia = dias[0] || ''; lista.visto = true; }
    if (lista.dia === 'vivo' && !jugando.length) lista.dia = dias[0] || '';
    repintar = () => {
      barra.innerHTML = [...(jugando.length ? [['vivo', `🔴 En vivo (${jugando.length})`]] : []), ...dias.map((d) => [d, `${n[d] || fDia.format(new Date(d + 'T12:00'))} (${todos.filter((p) => dia(p) === d).length})`]), ['', `Todos (${todos.length})`]].map(([d, t]) => `<button type="button" class="sp-dia" data-dia="${d}" aria-pressed="${d === lista.dia}">${t}</button>`).join('');
      pintar(filtrar(lista.dia === 'vivo' ? jugando : todos).filter((p) => !lista.dia || lista.dia === 'vivo' || dia(p) === lista.dia));
    };
    barra.onclick = (e) => { const b = e.target.closest('[data-dia]'); if (b) { lista.dia = b.dataset.dia; repintar(); } };
    repintar();
  }
  // En captura, para que la estrella no abra además el partido.
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-fav]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const f = favs(), id = b.dataset.fav, on = !f.has(id); on ? f.add(id) : f.delete(id); mem.pon('favs', [...f]);
    b.setAttribute('aria-pressed', on); b.textContent = on ? '★' : '☆';
  }, true);

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  return { vivo, crudos, hueco, pronosticos, portada, historial, jugadores, separador, centro, aEquipo, aLiga, logoLiga, escudo, escudoDe, encuentroH, mercadosCalc, estatico, jugados, buscarPartido, mercados, tendencias, tieneStats, ficha, rachas, liga, equipo, combinada, guardarCombinada, estrella, filtrar, buscar, alternarGuardados, listaHora };
})();
