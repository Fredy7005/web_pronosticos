// ===================== CONFIGURACIÓN DE FIREBASE =====================

const firebaseConfig = {
  apiKey: "AIzaSyCqDo0GzIzXT-E3VPAkJVGg6wHiBBFb-Ac",
  authDomain: "sportpredicts.firebaseapp.com",
  projectId: "sportpredicts",
  storageBucket: "sportpredicts.firebasestorage.app",
  messagingSenderId: "147554075482",
  appId: "1:147554075482:web:2b2827b8699b8c37b0e963",
  measurementId: "G-CL8NTKKTNP"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();

// ===================== CONFIGURACIÓN GENERAL =====================

const UMBRAL_VALOR = 0.02;
const MAX_PARTIDOS = 30;

const INFO_LIGAS = {
  'PD':  { nombre: 'La Liga', icono: '🇪🇸' },
  'SD':  { nombre: 'Segunda División', icono: '🇪🇸' },
  'PL':  { nombre: 'Premier League', icono: '🇬🇧' },
  'CL':  { nombre: 'Champions League', icono: '⭐' },
  'SA':  { nombre: 'Serie A', icono: '🇮🇹' },
  'BL':  { nombre: 'Bundesliga', icono: '🇩🇪' },
  'L1':  { nombre: 'Ligue 1', icono: '🇫🇷' },
  'EL':  { nombre: 'Europa League', icono: '🇪🇺' },
  'ECL': { nombre: 'Conference League', icono: '🇪🇺' },
  'ED':  { nombre: 'Eredivisie', icono: '🇳🇱' },
  'PPL': { nombre: 'Primeira Liga', icono: '🇵🇹' },
  'ELC': { nombre: 'Championship', icono: '🇬🇧' },
  'MLS': { nombre: 'MLS', icono: '🇺🇸' },
  'BR':  { nombre: 'Brasileirão', icono: '🇧🇷' },
  'MX':  { nombre: 'Liga MX', icono: '🇲🇽' },
  'ARG': { nombre: 'Liga Profesional Argentina', icono: '🇦🇷' },
  'BEL': { nombre: 'Jupiler Pro League', icono: '🇧🇪' },
  'TUR': { nombre: 'Süper Lig', icono: '🇹🇷' },
  'COL': { nombre: 'Copa Libertadores', icono: '🏆' },
  'URU': { nombre: 'Primera División Chile', icono: '🇨🇱' },
  'JPN': { nombre: 'J1 League', icono: '🇯🇵' },
  'KOR': { nombre: 'K League 1', icono: '🇰🇷' },
  'AUS': { nombre: 'A-League', icono: '🇦🇺' },
  'E2': { nombre: 'League One', icono: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  'E3': { nombre: 'League Two', icono: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  'EC': { nombre: 'National League', icono: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  'I2': { nombre: 'Serie B', icono: '🇮🇹' },
  'D2': { nombre: '2. Bundesliga', icono: '🇩🇪' },
  'F2': { nombre: 'Ligue 2', icono: '🇫🇷' },
  'G1': { nombre: 'Super League', icono: '🇬🇷' },
  'SC0': { nombre: 'Premiership', icono: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  'SC1': { nombre: 'Championship Escocia', icono: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  'SC2': { nombre: 'League One Escocia', icono: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  'SC3': { nombre: 'League Two Escocia', icono: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' }
};

let ligaActual = 'PD';
let soloValor = false;
let ordenActual = 'fecha';
let modoHistorial = false;
let partidosAnalizados = [];
let dbEstatica = null;
let cargaId = 0;

// ===================== UTILIDADES =====================

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const FECHA = new Intl.DateTimeFormat('es-ES', {
  weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
});
const media = (arr) => arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null;

// ===================== CAPA DE DATOS =====================

async function cargarArchivoEstatico() {
  if (dbEstatica) return dbEstatica;
  try {
    dbEstatica = await SP.estatico(); // próximos partidos, por liga
    return dbEstatica;
  } catch (e) {
    console.warn('No se han podido cargar los datos.', e);
    return null;
  }
}

async function obtenerDatosLiga(codigoLiga) {
  const estatico = await cargarArchivoEstatico();
  if (!estatico) return { partidos: [], restantes: null, origen: 'sin_jornada' };
  await SP.vivo.mira(await SP.crudos(codigoLiga), alCambiarVivo); // marcador en directo de los que ya han empezado
  if (modoHistorial) return { partidos: await SP.jugados(codigoLiga), restantes: null, origen: 'robot' };
  return { partidos: estatico.ligas[codigoLiga] || [], restantes: null, origen: 'robot' };
}

// Un partido ha empezado o ha terminado: se rehace la lista sin recargar la página.
async function alCambiarVivo() {
  const id = cargaId;
  if (modoHistorial) {
    const jugados = await SP.jugados(ligaActual);
    if (id !== cargaId) return;
    partidosAnalizados = jugados.map((p, idx) => analizarPartido(p, idx)).filter(Boolean);
  }
  renderizarPartidos();
}

async function AlimentarCalculadoraSiExiste() {
  if (typeof renderizarPartidosCalculadora !== 'function') return;

  const estatico = await cargarArchivoEstatico();
  let todos = [];

  if (estatico && estatico.ligas) {
    for (const [cod, lista] of Object.entries(estatico.ligas)) {
      if (Array.isArray(lista)) {
        const nombreLiga = INFO_LIGAS[cod]?.nombre || cod;
        lista.forEach((p, idx) => {
          const analizado = analizarPartido(p, idx);
          if (analizado && analizado.cuotasOriginales && analizado.fecha.getTime() > Date.now()) {
            todos.push({
              local: analizado.local,
              visitante: analizado.visitante,
              liga: nombreLiga,
              hora: FECHA.format(analizado.fecha),
              cuota1: analizado.cuotasOriginales.local.toFixed(2),
              cuotaX: analizado.cuotasOriginales.empate.toFixed(2),
              cuota2: analizado.cuotasOriginales.visitante.toFixed(2),
              prob1: analizado.justa.local,
              probX: analizado.justa.empate,
              prob2: analizado.justa.visitante
            });
          }
        });
      }
    }
  } else if (Array.isArray(estatico)) {
    todos = estatico;
  }

  renderizarPartidosCalculadora(todos.slice(0, 30));
}

// ===================== MOTOR DE ANÁLISIS =====================

function analizarPartido(partido, index) {
  if (!partido || !partido.justa) return null;
  const claves = ['local', 'empate', 'visitante'];
  const { justa, mejor, cuotas } = partido;

  // Valor: solo si una casa paga más que la cuota justa del mercado.
  const valor = partido.valor || null;
  const orden = [...claves].sort((x, y) => justa[y] - justa[x]);
  const probable = { clave: orden[0], prob: justa[orden[0]] };

  let etiquetaConfianza = "Partido muy igualado";
  if (probable.prob >= 0.60) etiquetaConfianza = "Favorito muy claro";
  else if (probable.prob >= 0.48) etiquetaConfianza = "Leve favorito";

  return {
    id: partido.id,
    crudo: partido.crudo,
    ligaCodigo: partido.ligaCodigo,
    local: partido.local,
    visitante: partido.visitante,
    fecha: new Date(partido.fecha),
    marcador: partido.goles ? partido.goles.join(' - ') : '',
    escLocal: SP.escudoDe(partido, 'h', 'esc-t'),
    escVisitante: SP.escudoDe(partido, 'a', 'esc-t'),
    acierto: partido.goles ? probable.clave === (partido.goles[0] > partido.goles[1] ? 'local' : partido.goles[0] < partido.goles[1] ? 'visitante' : 'empate') : null,
    valor,
    probable,
    justa,
    cuotasOriginales: cuotas || null, // sin cuotas todavía: solo hay estimación del modelo
    estimado: !!partido.estimado,
    soloRef: !!partido.soloRef, // solo hay cuotas de una casa que no opera aquí
    horaPorConfirmar: !!partido.crudo?.hc,
    etiquetaConfianza,
    mejorCuota: mejor[valor ? valor.clave : probable.clave],
    resultadoSugerido: valor ? valor.clave : probable.clave,
    esOportunidadTop: !!valor,
    probabilidadAcierto: probable.prob,
    jornada: partido.jornada,
    hist: () => SP.historial(partido), // se calcula solo al pintar la tarjeta
    ...SP.tendencias(partido)
  };
}

// ===================== RENDERIZADO =====================

function actualizarEncabezadoLiga(codigoLiga) {
  const info = INFO_LIGAS[codigoLiga] || { nombre: codigoLiga === 'TODAS' ? 'Todas las ligas' : 'Competición Oficial', icono: '⚽' };
  const tituloEl = document.getElementById('liga-titulo');
  const iconoEl = document.getElementById('liga-icono');
  if (tituloEl) tituloEl.textContent = modoHistorial ? `Historial — ${info.nombre}` : info.nombre;
  if (iconoEl) iconoEl.innerHTML = SP.logoLiga(codigoLiga);
}

async function cargarPartidos(codigoLiga = 'PD') {
  const container = document.getElementById('partidos-container');
  if (!container) return;

  const id = ++cargaId;
  actualizarEncabezadoLiga(codigoLiga);
  mostrarEsqueleto();
  setEstado('Sincronizando pronósticos...');

  try {
    const datos = await obtenerDatosLiga(codigoLiga);
    if (id !== cargaId) return;

    partidosAnalizados = (datos.partidos || []).map((p, idx) => analizarPartido(p, idx)).filter(Boolean);
    prepararFiltrosHistorial();
    renderizarPartidos(datos.origen, datos.restantes);
  } catch (error) {
    if (id !== cargaId) return;
    mostrarError(error.message);
  }
}

function setEstado(texto) {
  const el = document.getElementById('estado');
  if (el) el.textContent = texto;
}

function mostrarEsqueleto() {
  const container = document.getElementById('partidos-container');
  if (container) container.innerHTML = '<div class="bg-slate-900/50 animate-pulse h-44 rounded-2xl border border-slate-800"></div>'.repeat(3);
}

function mostrarError(mensaje) {
  const container = document.getElementById('partidos-container');
  if (!container) return;
  container.innerHTML = `<div class="text-center py-12 text-sm text-red-400">Error: ${esc(mensaje)}</div>`;
}

function descripcionApuesta(p, clave) {
  if (clave === 'local') return `Victoria de ${p.local}`;
  if (clave === 'visitante') return `Victoria de ${p.visitante}`;
  return 'Empate';
}

function tarjetaPartido(p) {
  const cuotaFinal = p.mejorCuota.cuota;
  const casaFinal = p.mejorCuota.casa;
  const prob = Math.round(p.justa[p.resultadoSugerido] * 100) + ' %';
  const textoRecomendacion = descripcionApuesta(p, p.resultadoSugerido);
  const enVivo = modoHistorial ? '' : SP.vivo.chip(p.crudo); // vacío si no ha empezado

  return `
    <article onclick="window.location.href='partido.html?liga=${p.ligaCodigo || ligaActual}&id=${p.id}'" class="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 cursor-pointer hover:border-slate-600 transition duration-200 group shadow-lg">
      <div class="flex justify-between items-center text-xs text-slate-400 border-b border-slate-800 pb-3">
        <span>📅 ${esc(FECHA.format(p.fecha))}${p.horaPorConfirmar ? ' (hora por confirmar)' : ''}</span>
        <div class="flex items-center gap-2">
          ${modoHistorial ? '<span class="bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-bold text-[10px]">🏁 Finalizado ' + esc(p.marcador) + '</span>' : enVivo ? enVivo : (p.esOportunidadTop ? '<span class="bg-amber-500/20 text-amber-300 font-bold px-2.5 py-1 rounded-lg border border-amber-500/30">💎 Oportunidad Destacada</span>' : `<span class="text-slate-400">${p.etiquetaConfianza}</span>`)}
          <span class="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded group-hover:bg-slate-700 group-hover:text-white transition">🔍 Ver Partido</span>
          ${SP.estrella(p.id)}
        </div>
      </div>

      ${modoHistorial ? `<div class="hist-liga">${SP.logoLiga(p.ligaCodigo, 'lg-s')}<b>${esc(INFO_LIGAS[p.ligaCodigo]?.nombre || '')}</b><span>${esc(p.jornada?.t || '')}</span></div>` : ''}
      <div class="flex items-center justify-between gap-2 my-1">
        <div class="flex items-center gap-3 w-5/12 justify-end">
          <span class="font-bold text-right text-sm md:text-base truncate">${esc(p.local)}</span>
          ${p.escLocal}
        </div>
        ${enVivo && SP.vivo.conMarcador(p.crudo) ? SP.vivo.marca(p.crudo, 'marca', 'vivo-t') : '<span class="text-slate-500 font-black text-xs px-2">VS</span>'}
        <div class="flex items-center gap-3 w-5/12 justify-start">
          ${p.escVisitante}
          <span class="font-bold text-left text-sm md:text-base truncate">${esc(p.visitante)}</span>
        </div>
      </div>

      ${modoHistorial ? SP.hueco(p.id) : enVivo ? SP.vivo.marca(p.crudo, 'suc', 'blo') : ''}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800 text-xs">
        <div class="flex items-center justify-between sm:justify-start gap-2">
          <span class="text-slate-400">⚽ Goles:</span>
          <span class="font-bold text-slate-200">${esc(p.tendenciaGoles)}</span>
        </div>
        <div class="flex items-center justify-between sm:justify-start gap-2">
          <span class="text-slate-400">🔄 Ambos Marcan:</span>
          <span class="font-bold text-slate-200">${esc(p.ambosMarcanTexto)}</span>
        </div>
        <div class="flex items-center justify-between sm:justify-start gap-2">
          <span class="text-slate-400">🚩 Córners:</span>
          <span class="font-bold text-slate-200">${esc(p.tendenciaCorners)}</span>
        </div>
      </div>

      <div class="bg-slate-950/80 p-4 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-4 border border-slate-800">
        <div class="text-center sm:text-left">
          <div class="text-[11px] text-slate-400 font-medium">${modoHistorial ? 'Favorito según las cuotas previas:' : enVivo ? 'Pronóstico de antes del partido:' : 'Pronóstico recomendado:'}</div>
          <div class="text-sm sm:text-base font-extrabold text-emerald-400">${esc(textoRecomendacion)}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">${p.estimado ? 'Cuota justa' : 'Cuota'}: <strong class="text-white">${cuotaFinal.toFixed(2)}</strong> (${p.estimado ? modoHistorial ? 'según nuestro modelo' : 'aún sin cuotas de las casas' : esc(casaFinal)})</div>
        </div>

        <div class="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-800">
          <div class="text-right text-xs">
            <div class="text-slate-400">${modoHistorial ? 'Probabilidad: ' + prob : 'Probabilidad:'}</div>
            <div class="text-sm font-extrabold ${modoHistorial && !p.acierto ? 'text-rose-400' : 'text-emerald-400'}">${modoHistorial ? p.acierto ? '✓ Acertado' : '✕ Fallado' : prob}</div>
          </div>
          ${modoHistorial || enVivo || p.estimado || p.soloRef ? '' : `<a href="https://www.bet365.com" onclick="event.stopPropagation()" target="_blank" rel="noopener noreferrer" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-5 py-3 rounded-xl text-center active:scale-95 transition shadow-lg">Apostar</a>`}
        </div>
      </div>
      ${modoHistorial ? p.hist() : ''}
    </article>`;
}

// ===================== HISTORIAL: FILTROS Y SEPARADORES =====================

const filtroHist = { jornada: '', fecha: '', acierto: '' };
let histVisibles = 20;
const diaLocal = (d) => d.toLocaleDateString('sv-SE');

function prepararFiltrosHistorial() {
  const caja = document.getElementById('filtros-historial');
  if (!caja || !modoHistorial) return;
  caja.classList.remove('hidden');
  const sel = document.getElementById('filtro-jornada');
  const js = new Map(partidosAnalizados.filter((p) => p.jornada).map((p) => [p.jornada.k, p.jornada.t]));
  sel.classList.toggle('hidden', ligaActual === 'TODAS' || !js.size);
  sel.innerHTML = '<option value="">🗓️ Todas las jornadas</option>' + [...js].sort((a, b) => b[0] - a[0]).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('');
}

function filtrarHistorial(clave, valor) {
  filtroHist[clave] = valor;
  histVisibles = 20;
  renderizarPartidos();
}

function limpiarFiltrosHistorial() {
  for (const k of Object.keys(filtroHist)) filtroHist[k] = '';
  document.querySelectorAll('#filtros-historial select, #filtros-historial input').forEach((e) => { e.value = ''; });
  const buscador = document.getElementById('buscar-equipo');
  if (buscador) buscador.value = '';
  histVisibles = 20;
  SP.buscar('');
}

function verMasHistorial() {
  histVisibles += 20;
  renderizarPartidos();
}

function pintarHistorial(container, lista) {
  lista = lista.filter((p) => (!filtroHist.jornada || String(p.jornada?.k) === filtroHist.jornada) && (!filtroHist.fecha || diaLocal(p.fecha) === filtroHist.fecha) && (!filtroHist.acierto || p.acierto === (filtroHist.acierto === 'si')));
  const ok = lista.filter((p) => p.acierto).length;
  setEstado(`📜 ${lista.length.toLocaleString('es-ES')} partidos finalizados` + (lista.length ? ` · favorito acertado en ${ok.toLocaleString('es-ES')} (${Math.round(ok / lista.length * 100)} %)` : ''));
  if (!lista.length) {
    container.innerHTML = '<div class="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-slate-400 text-center text-sm">No hay partidos en el historial con esos filtros.</div>';
    return;
  }
  // Con todas las ligas se separa por día; dentro de una liga, por jornada.
  const porDia = ligaActual === 'TODAS', separar = ordenActual !== 'probabilidad';
  const clave = (p) => (porDia ? diaLocal(p.fecha) : p.jornada?.k ?? 0), grupos = new Map();
  for (const p of lista) { const k = clave(p); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(p); }
  if (separar && !porDia) lista = [...grupos.values()].sort((a, b) => SP.centro(b.map((p) => +p.fecha)) - SP.centro(a.map((p) => +p.fecha))).flat();
  const nombreDia = (d) => { const t = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
  let ultimo = null;
  container.innerHTML = lista.slice(0, histVisibles).map((p) => {
    const k = clave(p), g = grupos.get(k), nuevo = separar && k !== ultimo;
    ultimo = k;
    return (nuevo ? SP.separador(porDia ? nombreDia(p.fecha) : p.jornada?.t || 'Partidos', g.length, porDia ? null : g.map((x) => +x.fecha)) : '') + tarjetaPartido(p);
  }).join('') + (lista.length > histVisibles ? `<button type="button" onclick="verMasHistorial()" class="bg-slate-900 border border-slate-700 hover:border-emerald-500 text-emerald-400 text-xs font-bold px-5 py-3 rounded-xl transition">Ver más partidos (quedan ${(lista.length - histVisibles).toLocaleString('es-ES')})</button>` : '');
}

function renderizarPartidos() {
  const container = document.getElementById('partidos-container');
  if (!container) return;


  let lista = partidosAnalizados.filter((p) => {
    const esFuturo = p.fecha.getTime() > Date.now();
    return modoHistorial ? !esFuturo : SP.vivo.enLista(p); // los empezados siguen aquí hasta que acaban
  });

  lista = SP.filtrar(lista);

  const empezado = (p) => (!modoHistorial && p.fecha.getTime() <= Date.now() ? 1 : 0);
  if (soloValor) {
    lista = lista.filter(p => p.esOportunidadTop && !empezado(p));
  }

  if (ordenActual === 'probabilidad') {
    lista.sort((a, b) => empezado(b) - empezado(a) || b.probabilidadAcierto - a.probabilidadAcierto);
  } else {
    lista.sort((a, b) => (modoHistorial ? -1 : 1) * (a.fecha.getTime() - b.fecha.getTime()));
  }

  if (modoHistorial) {
    pintarHistorial(container, lista);
    return;
  } else {
    const n = lista.filter((p) => ['juego', 'sin'].includes(SP.vivo.estado(p.crudo)?.e)).length;
    setEstado(`🟢 Motor V5 activo — ${lista.length} partido(s) disponibles${n ? ` · 🔴 ${n} en vivo` : ''}`);
  }

  if (lista.length === 0) {
    container.innerHTML = `<div class="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-slate-400 text-center text-sm">${
      soloValor ? 'No hay oportunidades Top (EV+) en esta jornada.' : (modoHistorial ? 'No hay partidos en el historial para esta competición.' : 'No hay partidos próximos programados en este momento.')
    }</div>`;
    return;
  }

  container.innerHTML = lista.slice(0, MAX_PARTIDOS).map((p) => tarjetaPartido(p)).join('');
}

function toggleVistaHistorial() {
  modoHistorial = !modoHistorial;
  actualizarEncabezadoLiga(ligaActual);
  renderizarPartidos();
}

function cambiarLiga(codigo) {
  ligaActual = codigo || 'PD';
  cargarPartidos(ligaActual);
}

function toggleSoloValor() {
  soloValor = !soloValor;
  const btn = document.getElementById('btn-solo-valor');
  if (btn) {
    btn.setAttribute('aria-pressed', String(soloValor));
    if (soloValor) {
      btn.classList.remove('bg-slate-950', 'border-slate-800', 'text-slate-300');
      btn.classList.add('bg-amber-600', 'border-amber-500', 'text-white');
    } else {
      btn.classList.remove('bg-amber-600', 'border-amber-500', 'text-white');
      btn.classList.add('bg-slate-950', 'border-slate-800', 'text-slate-300');
    }
  }
  renderizarPartidos();
}

function cambiarOrden() {
  const select = document.getElementById('select-orden');
  if (select) {
    ordenActual = select.value;
    renderizarPartidos();
  }
}

// ===================== AUTENTICACIÓN CON FIREBASE =====================

auth.onAuthStateChanged((user) => {
  const authContainer = document.getElementById('auth-user-container');
  if (!authContainer) return;

  if (user) {
    authContainer.innerHTML = `
      <span class="text-xs text-emerald-400 font-bold truncate max-w-[140px]">👤 ${esc(user.email)}</span>
      <button onclick="cerrarSesionFirebase()" class="bg-slate-900 hover:bg-red-950/60 text-slate-300 hover:text-red-400 border border-slate-700 hover:border-red-900 text-xs font-bold px-3 py-2 rounded-xl transition shadow">
        🚪 Salir
      </button>
    `;
  } else {
    authContainer.innerHTML = `
      <button onclick="abrirModalAuth('login')" class="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-bold px-3 py-2 rounded-xl transition shadow flex items-center gap-1.5">
        🔑 Iniciar Sesión
      </button>
      <button onclick="abrirModalAuth('registro')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-2 rounded-xl transition shadow flex items-center gap-1.5">
        📝 Registrarse
      </button>
    `;
  }
});

async function cerrarSesionFirebase() {
  try {
    await auth.signOut();
  } catch (err) {
    console.error(err);
  }
}

// ===================== PARTIDOS GLOBALES POR HORA =====================

async function abrirModalPartidosGlobales() {
    let modal = document.getElementById('modal-global-horas');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-global-horas';
        modal.className = 'fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex justify-center items-center p-4';
        modal.innerHTML = `
            <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[85vh] p-6 relative shadow-2xl flex flex-col gap-4">
                <div class="flex justify-between items-center border-b border-slate-800 pb-3">
                    <div class="flex items-center gap-2">
                        <span class="text-xl">⏰</span>
                        <h3 class="text-base font-black text-white">Próximos Partidos Globales (Por Hora)</h3>
                    </div>
                    <button onclick="document.getElementById('modal-global-horas').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg font-bold px-2">✕</button>
                </div>
                <div id="lista-global-horas" class="flex flex-col gap-2.5 overflow-y-auto pr-1 max-h-[60vh]">
                    <div class="text-xs text-slate-400 text-center py-8">Cargando partidos de todas las ligas...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    } else {
        modal.classList.remove('hidden');
    }

    const contenedorLista = document.getElementById('lista-global-horas');
    const estatico = await cargarArchivoEstatico();

    if (!estatico || !estatico.ligas) {
        contenedorLista.innerHTML = '<div class="text-xs text-slate-500 text-center py-6">No hay datos disponibles en este momento.</div>';
        return;
    }

    let todos = [];
    let globalIndex = 0;
    for (const [codigoLiga, lista] of Object.entries(estatico.ligas)) {
        if (Array.isArray(lista)) {
            const nombreLiga = INFO_LIGAS[codigoLiga]?.nombre || codigoLiga;
            lista.forEach((p, idx) => {
                const analizado = analizarPartido(p, idx);
                if (analizado && SP.vivo.enLista(analizado)) {
                    todos.push({ ...analizado, ligaCodigo: codigoLiga, indexReal: idx, nombreLigaCompeticion: nombreLiga });
                }
            });
        }
    }

    todos.sort((a, b) => a.fecha.getTime() - b.fecha.getTime());

    if (todos.length === 0) {
        contenedorLista.innerHTML = '<div class="text-xs text-slate-500 text-center py-6">No hay partidos futuros programados.</div>';
        return;
    }

    contenedorLista.innerHTML = todos.map(p => `
        <div onclick="window.location.href='partido.html?liga=${p.ligaCodigo}&id=${p.id}'" class="bg-slate-950 border border-slate-800 hover:border-emerald-500/50 p-3 rounded-xl cursor-pointer transition flex items-center justify-between gap-3 group">
            <div class="flex items-center gap-3">
                <span class="text-xs font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-900/50 px-2.5 py-1.5 rounded-lg">
                    ${SP.vivo.chip(p.crudo) || FECHA.format(p.fecha)}
                </span>
                <div class="flex flex-col">
                    <span class="text-xs font-bold text-white group-hover:text-emerald-400 transition">${esc(p.local)} vs ${esc(p.visitante)}</span>
                    <span class="text-[10px] text-slate-400">🏆 ${esc(p.nombreLigaCompeticion)}</span>
                </div>
            </div>
            <div class="text-right">
                <span class="text-[10px] text-slate-400 block">Cuota ${p.mejorCuota.cuota.toFixed(2)}</span>
                <span class="text-[11px] font-bold text-emerald-400">${descripcionApuesta(p, p.resultadoSugerido)}</span>
            </div>
        </div>
    `).join('');
}

document.addEventListener('click', (e) => {
    const modal = document.getElementById('modal-global-horas');
    if (e.target === modal) modal.classList.add('hidden');
});

// ===================== INICIALIZACIÓN AUTOMÁTICA =====================

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  modoHistorial = params.get('historial') === 'true';
  const ligaParam = params.get('liga') || (modoHistorial ? 'TODAS' : 'PD');

  if (document.getElementById('partidos-container')) {
    cambiarLiga(ligaParam);
  }

  AlimentarCalculadoraSiExiste();
});
