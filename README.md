# SportPredicts

Web de partidos, cuotas y estadísticas de fútbol. Contenido informativo, +18.

- `*.html`, `style.css`, `app.js`: la web original. `nuevo.js` y `nuevo.css`: lo añadido. No necesita compilarse.
- `robot/actualizar.mjs`: prepara los archivos de `datos/`. Se ejecuta solo desde GitHub Actions.

Para actualizar a mano: `node robot/actualizar.mjs` (Node 20 o superior). La clave de The Odds API es opcional y va en el secreto `ODDS_API_KEY1` del repositorio, nunca en el código.

Fuentes: football-data.co.uk, datos abiertos de la web de ESPN (no es un servicio oficial para terceros) y The Odds API.

Orden de los robots: resultados, actualizar, sucesos, jugadores, jornadas y pronosticos.

Escudos: `img/escudos` tiene una imagen por liga (y otra pequeña, `-p`) y `escudos.js` dice qué equipo va en cada hueco. Salen de TheSportsDB y de github.com/luukhopman/football-logos, y pertenecen a sus clubes. Un equipo sin escudo sale con sus iniciales.

Logos de liga: `img/ligas/<código>.webp`. En el historial, las opciones de cada apartado se calculan con las cuotas y los partidos anteriores a cada encuentro.

Jornadas: `robot/jornadas.mjs` baja una vez por temporada el calendario de cada liga (fixturedownload.com, openfootball y thesportsdb.com) a `datos/jornadas`. Si a una liga le falta, la web calcula la jornada con las fechas de los partidos.

Jugadores: `robot/jugadores.mjs` guarda en `datos/jugadores` lo que hizo cada jugador en cada partido de la temporada de su equipo, en 30 competiciones, copas incluidas (datos abiertos de la web de ESPN, que no es un servicio oficial para terceros). La web calcula con eso la probabilidad de cada mercado si el jugador sale de titular. Con los mismos datos salen, en la ficha del partido, la pestaña «Jugadores» (tabla partido a partido, con lo que deja hacer cada rival) y «Tendencias», y en Rachas la pestaña «Jugadores» con todos los partidos de cada día. `datos/jugadores/ligas.json` lo escribe el robot y dice qué ligas tienen datos. Si la fuente no da estadísticas de un partido, sale «s/d» y no cuenta. La pestaña «Duelos» empareja a cada jugador con su rival directo según el puesto (`SPM.duelos`), con el once real si el partido ya se jugó y si no con el más repetido en los últimos 5. El rival directo se probó en el modelo y no mejoró de forma clara: no se usa en las probabilidades.

Modelo: `modelo.js` hace todos los cálculos con los números de `coeficientes.js` (entrenados con las temporadas 2019/20 a 2025/26, y los tiros y córners desde 2021/22; los de jugadores, con esta temporada) y lo usan igual la web y los robots. Cuando hay cuotas, el resultado sale de ellas (con un pequeño ajuste, porque se quedan cortas con el favorito y con el empate) y los goles salen de juntar la cuota de más/menos 2,5 con nuestro modelo, que acierta más que cada uno por separado. Si falta esa cuota, los goles los pone nuestro modelo. Sin cuotas, sale todo de nuestro modelo. Los marcadores, las dos partes y el descanso/final salen de una sola cuenta que sigue el partido: el equipo que gana afloja y el que pierde aprieta. En tarjetas, las de un equipo y las del otro van unidas.

Nuestro modelo no mira las cuotas del partido que predice, pero sí lo que las casas esperaban de cada equipo en sus partidos ya jugados (`mk` en `datos/liga`). En Champions, Europa League, Conference y Libertadores, `robot/copas.mjs` junta la fuerza de cada equipo en su liga con el nivel de esa liga y lo hecho en copas (`datos/copas.json`, que avanza solo al cambiar de temporada). Una vez al año, `robot/resultados.mjs` lee también las estadísticas de la temporada pasada en MLS, Brasil, México, Argentina, Japón, Australia y Chile, para que sus equipos no empiecen de cero.

Árbitros: football-data.co.uk solo da el árbitro en Inglaterra y Escocia. En LaLiga, Serie A, Bundesliga, Ligue 1, Eredivisie, Portugal, Bélgica, Turquía y Grecia sale de `datos/arbitros.json`, y cuenta para tarjetas y faltas. `robot/arbitros.mjs` lo pone al día en las seis primeras con una clave gratuita de football-data.org, en el secreto `FOOTBALL_DATA_KEY`. Sin clave, los partidos nuevos salen sin árbitro y el modelo no lo cuenta. Los partidos con más expulsados en un equipo que en otro se corrigen al aprender de sus tiros, tiros a puerta y córners.

Partidos recién acabados: `robot/resultados.mjs` los toma de ESPN hasta que llega el archivo definitivo de football-data. También trae Champions, Europa, Conference, Libertadores, Australia y Chile.

Créditos: `robot/cuotas.mjs` mira gratis qué partidos hay y solo pide cuotas de una liga cuando tiene un partido nuevo a 3 días o menos. Cada petición (1X2 y más/menos goles) gasta 2 créditos, trae la jornada entera y se guarda. El tope del mes es 500 y se cambia con la variable `ODDS_TOPE_MES`. `datos/odds.json` y `datos/cuotas_historial.json` son las cuotas guardadas: no los borres.

Partidos en vivo: al empezar, un partido sigue en las listas con su marcador hasta que acaba, y entonces pasa al historial. El navegador lee el marcador de ESPN cada 30 segundos, sin gastar créditos y solo en las ligas con partidos empezados (`SP.vivo` en `nuevo.js`). `robot/resultados.mjs` prepara `datos/envivo.json`, que dice qué equipo es cada uno en ESPN. No hay marcador en directo en League One y League Two de Escocia, National League y K League.

Goles, asistencias y tarjetas: `robot/sucesos.mjs` guarda en `datos/sucesos` quién y en qué minuto. En algunas ligas la fuente dice quién asistió, pero no en qué gol: entonces salen al final. National League no trae asistencias, y League One y League Two de Escocia no traen nada. ESPN corta (403) si se le pide deprisa: el robot va despacio y, si corta, sigue en la siguiente pasada.

Pronósticos: `robot/pronosticos.mjs` va siempre el último. Prepara `datos/proximos.json` (partidos de los próximos 21 días sin cuotas, calendario de ESPN) y `datos/pronosticos.json` (opciones más probables y comprobación con los partidos terminados).
