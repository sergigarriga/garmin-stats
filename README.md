# garmin_stats

Mi web privada de salud con los datos de mi Garmin. **Todo corre en AWS** (cuenta personal de AWS,
eu-west-1, stack de CloudFormation `garmin-stats`); en el PC solo queda el código.

- Web: https://xxxxxxxxxxxx.cloudfront.net. Solo entra el email del dueño (`OWNER_EMAIL` en `~/.config/garmin/deploy.env`) (login de Google).
- Cada dos horas (de 07:05 a 23:05, hora de Madrid) la Lambda `garmin-stats-sync` descarga lo nuevo de Garmin, recalcula,
  escribe los textos con IA (y los lunes reajusta el plan) y publica la web en S3.
- El chat y el plan: Lambda `garmin-stats-api`. Login: Lambda `garmin-stats-auth`.
- Datos: bucket privado `garmin-stats-site-<cuenta>` (`state/` con la base de datos, el plan, la
  memoria y los FIT originales; `site/` con la web). Versionado, con 3 días de versiones antiguas.
- Desplegar cambios: `infra/deploy.sh`. Para cambiar la web: `cd web && npm ci && npm run build`
  y después `infra/deploy.sh`, que publica `site/index.html`.
- Claves (solo en este PC, para desplegar): `~/.config/garmin/connect-personal-api-key`,
  `~/.config/anthropic/garmin-stats-key`, `~/.config/garmin/google-oauth.json` y
  `~/.config/garmin/aws-secrets.json`. En AWS están en SSM Parameter Store, cifradas.
- Coste de AWS: prácticamente 0 $ al mes (capa gratuita). La IA tiene un presupuesto de 50 $ al mes.

> Lo que sigue describe los módulos y la historia del proyecto. Las secciones de "servidor local" y "cron"
> quedaron obsoletas el 30-10-2026, cuando todo pasó a AWS.

Descarga todos tus datos de Garmin Connect con la **Personal API oficial** y genera un
informe HTML con análisis de sueño, recuperación, entrenamiento y carrera.

## La web

En local se abre con `uv run garmin-stats serve` (o con `npm run build:archivo`, que lo mete todo en un `site/index.html`
que se abre con doble clic, sin servidor). Es una app React +
Material UI con estilo Google Health, con pestañas Hoy, Sueño, Corazón, Actividad, Entreno y
Análisis, y modo automático, claro u oscuro.

Se actualiza sola:

1. Cron ejecuta `bin/update.sh` en el minuto 5 de cada hora. El script sincroniza con Garmin y
   reescribe `site/data.js`. El log está en `data/update.log`.
2. La página pregunta cada minuto, y al volver a la pestaña, si `data.js` ha cambiado (unos bytes) y solo entonces lo
   descarga. Si hay datos nuevos, avisa con "Datos actualizados".

Cron solo funciona mientras WSL está encendido. Si WSL está apagado, la siguiente hora en la que
esté encendido recupera todo lo pendiente.

Si cambias el código de la web (`web/src`), reinstala las dependencias (se borraron para ahorrar espacio) y recompila:

```bash
cd web && npm install && npm run build   # genera site/index.html y site/assets/
npm run dev                               # desarrollo con recarga en caliente
```

## Línea de comandos

```bash
uv run garmin-stats all        # sincroniza y actualiza la web
uv run garmin-stats sync       # solo descarga (la 1.ª vez todo el histórico, después lo nuevo)
uv run garmin-stats report     # solo recalcula el análisis y reescribe site/data.js
```

Opciones de `sync`: `--no-intraday` (sin FC cada 2 min), `--no-fit` (sin archivos FIT),
`--pause 0.35` (segundos entre peticiones).

Salida:

- `site/index.html` y `site/data.js` — la web y sus datos.
- `reports/resumen-AAAA-MM-DD.md` — conclusiones en texto.
- `data/garmin.sqlite` — todo en local:
  - `raw`: JSON tal cual lo da Garmin (dataset, clave, payload).
  - `t_daily`, `t_sleep`, `t_hrv`, `t_weight`, `t_activities`, `t_activity_metrics`,
    `t_load`, `t_day`: tablas limpias para consultar con SQL o pandas.
  - `fit_records`: registros segundo a segundo de cada actividad (FC, velocidad, cadencia, altitud, potencia).
- `data/fit/<id>.fit` — archivo original de cada actividad.

## Credenciales

- Clave: `~/.config/garmin/connect-personal-api-key` (permisos 600). Caduca el **29-10-2027**;
  Garmin avisa por email una semana antes. Se crea o renueva en
  <https://connect.garmin.com/app/settings/personalApiToken>.
- Token de 24 h: `~/.config/garmin/connect-personal-api-bearer-token.json`. Se renueva solo.
- Ninguna de las dos está dentro del proyecto.

## Qué da la API personal (probado el 29-10-2026)

| Dato | Endpoint | Rango máx. por petición |
|---|---|---|
| Resumen diario (pasos, FC reposo/mín/máx, estrés, Body Battery, calorías, minutos de intensidad, respiración, SpO2, pisos) | `usersummary-service/v2/dailysummaries` | ~1 año |
| Sueño (fases, puntuación, necesidad de sueño, SpO2, respiración, estrés nocturno) | `sleep-service/sleep/dailySleepSummariesByDate` | 28-31 días |
| HRV nocturna (media, pico 5 min, rango normal, estado) | `hrv-service/hrv/daily/{a}/{b}` | ~1 año |
| HRV cada 5 min de una noche | `hrv-service/hrv/{fecha}` | 1 día |
| Body Battery a lo largo del día | `wellness-service/wellness/bodyBattery/reports/daily` | 28-31 días |
| FC cada 2 min | `wellness-service/wellness/dailyHeartRate` | 1 día |
| SpO2 | `wellness-service/wellness/daily/spo2acclimation/{fecha}` | 1 día |
| Pasos / estrés / hidratación | `usersummary-service/stats/...` | 28 días |
| Peso | `weight-service/weight/range` | 28 días |
| Edad física | `fitnessage-service/fitnessage/v2/{fecha}` | 1 día |
| Zonas de FC, perfil | `biometric-service/heartRateZones/v2`, `userprofile-service/userprofile/settings` | – |
| Actividades (lista, detalle, archivo FIT original) | `activitylist-service`, `activity-service/activity/{id}`, `download-service/files/activity/{id}` | 100 por página |
| Series de una actividad (muestreadas) | `activity-service/activity/{id}/details` | – |

**No disponible** (HTTP 404 en la API personal): Training Readiness, Training Status, carga
aguda, VO2max, predicciones de carrera, récords, dispositivos, equipo, entrenamientos, insignias.
Por eso:

- El **VO2max** se lee del FIT de cada actividad (mensaje 140, campo 7 × 3,5 / 65536; no documentado
  por Garmin).
- La **carga** se calcula con TRIMP de Banister a partir del pulso segundo a segundo, junto con
  forma (CTL 42 d), fatiga (ATL 7 d), frescura (TSB) y ACWR.
- Las **predicciones** usan la fórmula de Daniels con el VO2max del reloj.

## Análisis del informe

- Sueño: duración, fases, puntuación, horario, regularidad, jet lag social y día de la semana.
- Corazón: FC en reposo, HRV frente a tu rango normal, estrés y Body Battery.
- Entrenamiento: volumen semanal por deporte, zonas de pulso por mes, TRIMP/CTL/ATL/TSB y ACWR.
- Carrera: VO2max, km por semana, eficiencia aeróbica (m/min por latido), desacople en tiradas
  largas, cadencia, mejores tramos y predicciones.
- Relaciones (Spearman, con desfase de un día): sueño → HRV/FC en reposo, carga → HRV, estrés → sueño, pasos → sueño.

## Textos con IA (Claude)

Los titulares, las tarjetas "Para ti" y las observaciones de cada página los escribe Claude
Haiku 5.5 con tono Google Health (`src/garmin_stats/ai.py`).

- Clave: `~/.config/anthropic/garmin-stats-key` (permisos 600, fuera del proyecto).
- Coste: un resumen de unos 4k tokens y unos 1,5k de respuesta, menos de 0,002 $ por llamada.
  Solo se llama cuando cambia el día, la última noche o la última actividad, y como máximo 3 veces
  al día. Unos 5 céntimos al mes. El gasto real queda en `data/ai_usage.log`.
- Caché: `data/ai_cache.json`. Si la API falla (sin saldo, sin red), se usa el último texto o, si
  no hay ninguno, los textos por reglas.
- `uv run garmin-stats report --force-ai` regenera ahora; `--no-ai` lo desactiva.

## Servidor local y chat con la IA (desactivado)

Ahora la web se usa en AWS (más abajo). El servidor local está parado y fuera de cron desde el 30-10-2026;
para volver a usarlo: `uv run garmin-stats serve` y abrir **http://localhost:8765**. El servidor (`garmin-stats serve`) solo escucha en
este ordenador y hace dos cosas:

- sirve la web y sus datos, siempre sin caché;
- responde al chat en `/api/ask`. La clave de Anthropic se queda en el servidor y el navegador nunca
  la ve.

Antes cron lo arrancaba con `bin/serve.sh` (`@reboot` y cada 5 minutos); esas entradas se han quitado.
El log está en `data/serve.log`. El chat cuesta unos 0,0006 $ por pregunta, con un máximo de
80 preguntas al día. Abriendo `site/index.html` como archivo, la web sigue funcionando sin el chat.

## Funciones de la web

- **Preparación diaria (0-100):** HRV 30 %, sueño 30 %, pulso en reposo 20 % y carga 20 %, frente a tus
  últimas 28 mediciones (`extras.readiness`).
- **Avisos:** pulso en reposo alto, HRV baja dos noches seguidas, falta de sueño, subida brusca de
  carga y Body Battery bajo (`extras.alerts`).
- **Objetivos de la semana y rachas:** sueño de 7 h, objetivo de pasos, 150 minutos de intensidad y 3
  entrenos.
- **Tu semana:** comparación con la semana anterior y resumen de la IA, una llamada por semana.
- **Detalle de cada actividad** (pulsa en cualquier actividad): mapa (Esri), pulso, ritmo, altitud,
  zonas, parciales por km y técnica de carrera. Se genera desde los FIT en `site/acts/<id>.js`.
- **Progreso:** últimos 30 días frente a los 30 anteriores, año frente a año, calendario de
  actividad y récords.

## Plan de entreno con IA (pestaña Plan)

- **Crear:** eliges objetivo, fecha, tiempo objetivo, días por semana, día de la tirada larga y notas.
  Claude Opus 5.5 diseña el plan semana a semana a partir de tu nivel real (`coach.profile`): km
  recientes, tirada más larga, ritmo suave real, VO2max, marcas y preparación.
- **Cada día:** se compara cada sesión con tus actividades (hecha, a medias, no hecha) y se da un consejo
  según tu preparación (`coach.today_advice`, sin IA). Puedes valorar cada sesión de 1 a 5.
- **Cada lunes** (primer informe de la semana) o con el botón "Reajustar ahora": Opus revisa lo hecho, tus
  valoraciones, la HRV y los ritmos reales, reajusta las semanas que quedan y actualiza su **memoria**:
  hasta 12 aprendizajes sobre ti, que reutiliza en cada ajuste y en el chat.
- Estado en `data/coach.json` (plan, historial de ajustes, valoraciones y memoria).

## Modelos y gasto

| Uso | Modelo |
|---|---|
| Plan (crear y reajustar) | Claude Opus 5.5 |
| Chat, textos diarios, resumen semanal | Claude Sonnet 5.5 |
| Reserva al llegar a 40 $ en el mes | Claude Haiku 5.5 |

Presupuesto de 50 $ al mes (`ai.MONTHLY_BUDGET`). Opus y Sonnet usan alternativas automáticas del
servidor (`fallbacks: "default"`). El gasto real por tipo y por mes aparece en Análisis → Uso de la IA.

## Copias de seguridad

Desactivadas a petición del usuario (30-10-2026): no hay copia en OneDrive. `bin/backup.sh` sigue en el
repositorio por si se quiere reactivar.

## Web en AWS (privada, con login de Google)

Desplegada con un solo stack de CloudFormation (`infra/stack.yaml`) en la cuenta personal de AWS,
región eu-west-1. Diseño completo en `docs/aws.md`.

- URL: https://xxxxxxxxxxxx.cloudfront.net (solo entra el email del dueño (`OWNER_EMAIL` en `~/.config/garmin/deploy.env`)).
- Desplegar o actualizar: `infra/deploy.sh` (idempotente; empaqueta las Lambda y sube la web).
- Cada hora `bin/update.sh` baja el estado de AWS (`bin/aws-sync.sh down`), genera el informe y sube la
  web y el estado (`bin/aws-sync.sh up`).
- Seguridad: una CloudFront Function comprueba la cookie de sesión (HMAC) antes de servir nada. S3 es
  privado (OAC) y las Lambda solo aceptan la cabecera secreta de CloudFront. Los secretos están en
  `~/.config/garmin/aws-secrets.json` y en SSM.
- Cliente OAuth de Google: `~/.config/garmin/google-oauth.json` (`{"client_id": …, "client_secret": …}`),
  que `infra/deploy.sh` sube a SSM.
- Presupuesto de AWS: aviso por email al 80 % de 5 $ (es de toda la cuenta).

## App instalable, avisos, gimnasio y alarmas (30-10-2026)

- **App instalable (PWA):** `web/public/manifest.webmanifest`, `sw.js` e `icons/`. En el menú (arriba a la derecha):
  "Instalar la app" (Android/Chrome) o instrucciones para el iPhone (Safari → Compartir → Añadir a pantalla de inicio).
- **Aviso de la mañana:** Web Push cada día a las 7:30 (hora de Madrid, Lambda `garmin-stats-notify`) con la preparación y
  la sesión del día. El título es el dato («Preparación 78 · Alta»), nunca «Runch»: el iPhone ya añade «from Runch» y no se puede quitar. Se activa desde el menú con "Avisos de la mañana". En el iPhone, primero hay que instalar la app.
  Claves VAPID en `~/.config/garmin/vapid.json` y en SSM; suscripciones en `state/push.json`.
- **Gimnasio:** las series que registra el reloj (ejercicio, repeticiones y kg) se leen de los FIT (`extras.parse_sets`) y
  se ven en el detalle de cada sesión. El coach las usa para subir cargas o repeticiones.
- **Peso:** el que apuntas en Garmin Connect, en Progreso → Peso; el coach ve la tendencia.
- **Alarmas por email** (SNS `garmin-stats-alerts`): la sincronización falla 2 horas seguidas, lleva 3 horas sin
  ejecutarse o falla el aviso de la mañana. Hay que confirmar la suscripción en el email de AWS.

## Entrenos al reloj (archivos FIT)

La API personal de Garmin es de solo lectura (no se pueden crear entrenos ni ponerlos en el calendario: 404). Por eso:
- Cada sesión de carrera del plan lleva un entreno estructurado (`workout`: bloques y pasos con distancia o tiempo y
  ritmo o pulso objetivo). Los planes nuevos lo traen de Opus; en los existentes, `POST /api/plan/structure` lo genera
  por semana con Sonnet.
- En Plan, el botón **"Pasar al reloj"** genera en el navegador los `.fit` de entrenamiento (SDK oficial `@garmin/fitsdk`,
  `web/src/workouts.ts`) y los descarga en un .zip.
- Gimnasio: cada sesión de fuerza se convierte en ejercicios del catálogo oficial de Garmin (52 categorías y 1.846
  ejercicios, en `src/garmin_stats/garmin_exercises.json`, extraído del SDK). La IA identifica categoría y nombre, y el
  código busca el ejercicio exacto. Cada ejercicio es un bloque [serie con repeticiones o tiempo y peso, descanso] x series.
- Para pasarlos: conectar el reloj por USB → `GARMIN/NewFiles` → copiar los `.fit` → aparecen en Entrenamiento → Entrenamientos.

## Últimos cambios (30-10-2026)

- **Nivel del plan:** "Realista" o "🔥 Exigente" (selector en Plan y al crear un plan). En modo exigente el coach
  mantiene tu tiempo objetivo, sube el volumen hasta un +12 % semanal, pone 2 sesiones de calidad y tiradas con
  bloques a ritmo de carrera, sin quitar las descargas ni los avisos por preparación baja (`POST /api/plan/ambition`).
- **Portada solo con datos de hoy:** si Garmin aún no tiene la noche o el día de hoy, se muestra "—" con "sin datos
  de anoche" o "sin datos de hoy", nunca los valores de ayer. La preparación avisa de que falta sincronizar.
- **Uso de la IA:** desglose por tipo y modelo con nombres claros. El registro (`state/ai_usage*.log`) apunta cada
  llamada con los tokens que devuelve la API, incluidas la escritura y la lectura de caché, así que cuadra con la
  factura de Anthropic.
- **Alarmas:** para probar el email sin provocar un fallo real:
  `aws cloudwatch set-alarm-state --alarm-name garmin-stats-sync-falla --state-value ALARM --state-reason "Prueba"`.
  Vuelve sola a OK en la siguiente comprobación y también avisa por email.

## Actualizar ahora (01-11-2026)

- Botón de actualizar en la barra (móvil y escritorio) y gesto de deslizar hacia abajo en el móvil.
- `POST /api/sync` lanza la Lambda `garmin-stats-sync` en el momento (~30-40 s); `GET /api/sync` da el estado.
- `state/sync_status.json` hace de candado: nunca corren dos sincronizaciones a la vez (botón y la automática),
  una pulsación repetida espera a la que ya está en marcha y en los 45 s siguientes a terminar no se vuelve a llamar a Garmin.
- La IA solo reescribe los textos si hay datos nuevos y con límite diario, así que actualizar a menudo no gasta más.
- Ojo: trae lo que ya está en Garmin Connect. Si el reloj no se ha sincronizado con la app del móvil, no hay nada nuevo.

## Versión multipersona (01-11-2026)

La web admite personas invitadas (pensado para unos 5 amigos y amigas). Cada persona entra con su Google, conecta su propio Garmin y ve
**solo sus datos**.

**Invitar a alguien**
1. En la web, menú → **Administración → Invitar** → nombre + email de Google → Invitar. Copia el mensaje y envíaselo.
2. Mientras la app de Google OAuth esté en modo de prueba, añade también su email en Google Cloud Console →
   Google Auth Platform → Público → **Usuarios de prueba** (si no, Google le muestra "Acceso bloqueado").
3. La persona invitada entra, acepta el aviso de privacidad, crea su clave en Garmin Connect
   (<https://connect.garmin.com/app/settings/personalApiToken>, caducidad 1 año), la pega, elige su objetivo y listo:
   la primera descarga tarda unos minutos y después el coach crea su plan.

**Cómo está montado**
- Registro: `s3://…/admin/users.json` (dueño + personas invitadas, tope de IA por persona, estado).
  El login solo deja entrar a quien está ahí.
- Datos privados: `users/<uid>/state/` (SQLite, plan, chat, gasto de IA, avisos). Web: `site/u/<uid>/`.
  El `uid` es un HMAC del email.
- CloudFront: la función de la cookie reescribe `/data.js` y `/acts/*` a la carpeta de esa persona.
  Pedir `/u/...` directamente da 404.
- Clave de Garmin: SSM SecureString `/garmin-stats/users/<uid>/garmin-key`. Si Garmin la rechaza, el estado pasa a
  `key_invalid` y la web le pide una nueva (sin alarmas por email).
- Sincronización: la programada lanza una ejecución por persona. La primera descarga va por tandas de ~7 min que se
  encadenan solas; al terminar se crea el plan si dejó objetivo.
- IA: tope mensual por persona (5 $ cada persona invitada, 50 $ el dueño). Al 80 % pasa a Haiku, al 100 % se pausa hasta el
  día 1. A las personas invitadas el reajuste semanal se lo hace Sonnet (el plan inicial, Opus).
- Borrar: cada persona invitada puede borrar su cuenta desde el menú y el dueño puede quitarla desde Administración. Se borran todas
  las versiones de sus archivos, su clave y su entrada del registro.
- `infra/migrate_multiuser.sh`: migración única de los datos del dueño (ya ejecutada el 01-11-2026).

## Ritmos, gimnasio, natación, calendario y cómo te encuentras (02-11-2026)

Ideas tomadas de otra app de entrenamiento y escritas de nuevo aquí (solo fórmulas públicas: Daniels, Epley, CSS).

- **Energía de ahora:** la portada muestra la Body Battery **actual** (`bodyBattery.latestValue`) con la hora del último
  dato del reloj, y la curva del día (energía y pulso). Antes enseñaba el máximo de la mañana. Si el último dato tiene
  más de 90 min, avisa: Garmin solo recibe datos cuando el reloj se sincroniza con el móvil (`extras.live`, `data.live`).
- **Hora de Madrid en AWS:** las Lambda iban en UTC (de 0:00 a 1:00/2:00 "hoy" era ayer). Ahora fijan
  `TZ=CET-1CEST,M3.5.0,M10.5.0/3` (regla POSIX, no necesita tzdata).
- **Ritmos y zonas** (Entreno → Ritmos, `training.paces_block`): VDOT de Daniels a partir de tu marca (si la pones), si no
  de tu mejor tramo de los últimos 90 días, si no del VO2max del reloj. Da 8 ritmos de referencia, 5 zonas de ritmo y
  los tiempos que puedes correr. Los pasos del plan llevan `pace_ref` (p. ej. "ritmo de 10K − 5 s"): la web, el reloj
  (FIT) y el calendario calculan el ritmo con tus referencias **actuales**, así el plan se ajusta solo cuando mejoras.
- **Natación** (`training.swim_block`): CSS con el test de 400 + 200 m (o estimado con tu mejor nado continuo), 5 zonas
  por 100 m, metros por semana y SWOLF. El coach puede programar sesiones `swim` (sin archivo para el reloj).
- **Gimnasio** (Entreno → Gimnasio, `training.gym_block`): 1RM estimado (Epley, series de hasta 12 repeticiones),
  series por músculo y semana (los músculos que ayudan cuentan media serie), kilos totales y récords por ejercicio.
- **Cumplimiento fino** (`coach._match`): % de distancia o tiempo, segundos por km más rápido o lento que lo previsto y
  series hechas frente a las previstas. Cuenta como hecha a partir del 85 %.
- **Cómo te encuentras** (portada): ánimo y agujetas de 1 a 5, nota, y molestias o lesiones (zona, intensidad, fechas).
  Se guarda en `state/wellness.json`. El consejo del día y el reajuste del plan lo tienen en cuenta.
- **Calendario:** Plan → icono de calendario → enlace privado `/api/cal/<código>.ics` para Google Calendar, iPhone u
  Outlook. CloudFront lo deja pasar sin cookie solo con ese formato; el código se puede cambiar o desactivar
  (`calToken` en `admin/users.json`).
- API nueva: `POST /api/settings/race`, `/api/settings/swim`, `/api/wellness`, `/api/injury`, `GET|POST /api/calendar`.
  Tras cada cambio la API recalcula esos bloques en `data.js` (sin esperar a la sincronización). La sincronización solo
  **lee** `settings.json` y `wellness.json` (nunca los sube, para no pisar lo que guardes mientras corre).
- Pruebas: `uv run --with pytest pytest -q` (fórmulas, natación, gimnasio, registro, calendario, cumplimiento, energía).

## Tu tiempo y el tiempo que hará (03-11-2026)

- **Tu tiempo, día a día** (Plan → "Tu tiempo"): minutos que tienes cada día de la semana (L-D, con atajos Libre / 30 min /
  … / 3 h / Nada) y excepciones para fechas concretas (hoy 2 h, mañana 45 min). Se guarda en `settings.json`
  (`availability = {"weekly": {"0".."6": minutos | null}, "days": {"AAAA-MM-DD": minutos}}`; null = sin límite, 0 = nada;
  0-480 min; días de hoy a 8 semanas, los pasados se borran al guardar). Guardar no llama a la IA: el plan se ajusta
  el lunes o con "Reajustar el plan con mi tiempo". El coach recibe `tiempo_disponible_por_dia` para cada fecha
  planificada y reglas para encajar cada día; después, una comprobación sin IA (`coach.time_conflicts`) marca los días
  que no caben (`timeWarnings` en el plan, aviso "No cabe" en cada día).
- **El plan mira el tiempo que hará** (Plan → "El tiempo que hará"): eliges tu ciudad (buscador con
  `GET /api/geo?q=`; o la zona de tu última carrera, redondeada a ~10 km) y se guarda en `settings.json` (`location`,
  solo nombre y coordenadas de ciudad). `src/garmin_stats/weather.py` pide a **Open-Meteo** (sin clave) la previsión de
  16 días como mucho cada ~3 h (sincronización, cambio de ciudad y antes de reajustar) y la resume por día en
  `state/weather.json`: mínima/máxima, sensación, lluvia, viento, cielo, amanecer/anochecer y las mejores franjas para
  correr entre las 06:00 y las 22:00. El coach recibe `tiempo_previsto` y reglas (calor → franja fresca y más lento;
  tormenta, lluvia fuerte o viento → cambiar de día o cinta/gimnasio/natación; frío u oscuridad → capas y visibilidad);
  cada sesión puede llevar `weather_note` y `best_time`. A mitad de semana no se llama a la IA: el consejo del día
  (`weather.advice`) avisa si la sesión de hoy choca con la previsión y propone franja o cambio de día. Si Open-Meteo no
  responde, todo funciona como antes, sin previsión.
- **Licencia de Open-Meteo:** el plan gratuito es solo para uso no comercial. Si Runch pasa a ser comercial hay que
  contratar su plan de pago o cambiar de proveedor.
- API nueva: `POST /api/settings/availability`, `POST /api/settings/location` (`{"clear": true}` para quitar),
  `GET /api/geo?q=`. data.js lleva `availability`, `weather` y `lastRunArea`.
- Pruebas: `tests/test_time_weather.py` (validación, franjas, caché, consejo del día, prompts, comprobación y rutas de la API).

## Comida: lo que comes frente a lo que gastas (03-11-2026)

Módulo opcional (Salud → **Comida**), apagado hasta que cada persona lo activa. Código: `src/garmin_stats/food.py`,
`web/src/pages/Food.tsx`.

- **Apuntar:** "Añadir comida" → hacer una foto o elegirla de la galería (el navegador la reduce a ~1024 px en JPEG,
  normalmente < 300 KB; máx. 1,5 MB), o escribir lo que has comido. Nota opcional ("sin aceite", "media ración"), tipo de
  comida (por defecto según la hora) y día/hora. También a mano, sin IA, y **Repetir** una comida anterior o favorita sin
  gastar IA.
- **La foto no se guarda:** llega en la petición, Claude la analiza en memoria y se descarta. Solo se guardan los datos
  (alimentos, gramos, kcal, proteína, hidratos, grasa, fibra y, si se puede, azúcar, saturada y sodio; supuestos, nota,
  tipo y hora) en `users/<uid>/state/food.json`. "Volver a estimar" usa los alimentos guardados y la nota nueva como texto;
  para que la IA mire otra foto, se añade otra vez.
- **IA:** una llamada de Claude Sonnet 5.5 por comida (visión + salida estructurada, `effort: low`, prompt en castellano con
  cocina española y aceites ocultos). Tarda unos segundos; si falla o tarda más de 45 s no se guarda nada y la web deja
  reintentar. Coste: unos 1.900 tokens de entrada (la foto ~1.000) y ~600-900 de salida, **~1-1,5 céntimos por foto**
  (menos con solo texto). Va al registro de gasto de cada persona (`kind=comida`) y respeta su tope mensual: al 80 % pasa a
  Haiku y al 100 % solo se puede apuntar a mano. Precisión: ±20-30 % (la web lo dice).
- **Editar:** gramos de cada alimento (kcal y macros se recalculan en proporción), quitar o añadir alimentos, toda la ración
  (½, ¾, ×1,5, ×2), día, hora, tipo, nota, favorita y borrar.
- **Balance:** gasto de Garmin = `cal` del día (reposo + actividad). Hoy va a medias, así que se usa tu reposo típico de un
  día entero (mediana de 28 días) + la actividad de hoy hasta ahora. Si el reloj no da calorías, solo se ve lo comido.
  Tarjeta del día (comido, gastado, diferencia, macros y proteína por kg con tu último peso; referencia 1,2-1,6 g/kg),
  tendencia de 7 y 30 días y el peso. Las medias cuentan los días completos con algo apuntado.
- **Objetivo opcional:** mantener, bajar o subir (poco a poco o moderado), siempre con límites: nunca más de un 20 % por
  debajo de lo que gastas ni por debajo de tu gasto en reposo, y como mucho +15 %. Los días de tirada larga o calidad del
  plan, un recordatorio de comer hidratos antes y después.
- **Ocultar calorías:** la API quita todas las cifras de kcal y la web enseña solo alimentos, raciones y macros.
- **Coach:** si el módulo está activo y hay algo apuntado en 7 días, `coach.profile` lleva `nutricion_7_dias` (medias,
  balance, proteína por kg, objetivo) y puede comentar cómo comes para entrenar, sin dietas ni juicios.
- API: `GET /api/food`, `POST /api/food/prefs`, `/api/food/add`, `/api/food/update`, `/api/food/reanalyze`,
  `/api/food/repeat`, `/api/food/delete`. Peticiones de más de 2,2 MB → 413. La sincronización solo **lee** `food.json`.
- Pruebas: `tests/test_food.py` (IA simulada, sin fotos reales: una cabecera JPEG sintética).

## Menú y compra de la semana (03-11-2026)

Módulo opcional (Salud → Comida → **Plan de comidas y compra semanal**, página `#compra`), apagado hasta que cada persona
lo activa. Código: `src/garmin_stats/shopping.py`, `ingredients.py`, `catalog.py`, `web/src/pages/Shopping.tsx`.

- **Ajustes:** personas (1-4), comidas (desayuno, comida, cena, snacks; por defecto las tres primeras), vegetariano, sin
  lactosa, sin gluten, sin pescado, alergias (texto libre), cocina rápida o normal y presupuesto en €/semana (opcional).
  La energía sale del objetivo de Comida (con sus mismos límites: nunca más de un 20 % por debajo de lo que gastas ni por
  debajo del reposo) y del gasto de Garmin; los días de tirada larga, carrera, ritmo o series del plan, algo más (+5-12 %).
- **IA (una llamada por menú):** Claude Sonnet 5.5 con salida estructurada propone 7 días × las comidas elegidas (platos
  sencillos de cocina española y mediterránea, raciones por persona, notas de cocinar doble) y la lista de ingredientes
  GENÉRICOS con cantidades. Va en segundo plano (la API se invoca a sí misma; la web pregunta cada 4 s). Coste real medido:
  ~4.100 tokens de entrada y ~3.300 de salida, **unos 4 céntimos por menú** (`kind=compra` en el registro de gasto; respeta
  el tope mensual y al 80 % pasa a Haiku). Tono neutro, sin dietas extremas, y respeta exclusiones y alergias.
- **Sin IA (emparejamiento):** cada ingrediente se busca en el catálogo con la tabla `ingredients.py` (unos 130
  ingredientes: pasillos, palabras que tienen que estar y las que no, gramos por unidad, despensa, si dura semanas). Se elige
  el producto que cubre la cantidad al menor coste razonable (envases enteros, packs "6 x 1 l", piezas sueltas, "12 ud" y a
  peso con su mínimo), con preferencia por el nombre que mejor encaja y la marca propia. Lo que sobra de un envase que dura
  (arroz, latas, aceite) cuenta como ahorro hasta otra semana. Si el total pasa del presupuesto, se repite eligiendo siempre
  lo más barato y, si aun así se pasa, avisa con lo que más pesa. Vegetariano/sin pescado/alergias quitan ingredientes (con
  aviso); sin lactosa/sin gluten buscan esa versión. Dos ingredientes que caen en el mismo producto van en una sola línea.
- **Lista:** por pasillos, con producto, envases, precio, €/kg, enlace a la ficha y casillas. Cambiar de producto (5
  alternativas), quitar o volver a poner, "ya lo tengo" de la despensa (aceite, sal, especias, café, miel: no cuentan en el
  total salvo que digas que lo necesitas), copiar o compartir como texto. Total en caja y lo que usa el menú esta semana.
  Resumen de nutrición por persona y día con la del catálogo (sin los valores marcados como dudosos) frente a la referencia.
- **Datos de Mercadona (permiso del 03-11-2026, solo para esta función):** nombre, formato, precio, €/kg y nutrición. La web
  cita "Productos y precios: Mercadona (tienda.mercadona.es), con su permiso · Precios del <fecha>, CP <código postal>" y enlaza cada
  ficha; nunca se compara con otras cadenas. Si lo piden, se borra `admin/catalog/` y se apaga el refresco. Si Runch pasa a
  ser comercial o pública, hay que avisarles. Nutrición: Open Food Facts (ODbL) y USDA FoodData Central.
- **Los datos NO están en el repositorio** (es público): el catálogo vive en el bucket privado,
  `admin/catalog/mercadona-latest.json` (el que lee la API, en memoria 10 min) y una copia por semana
  `admin/catalog/mercadona-<fecha>.json`. Solo comida (~2.800 productos, 1,4 MB). La web nunca sirve `admin/` (solo `site/`).
- **Refresco semanal:** Lambda `garmin-stats-catalog`, **lunes a las 05:00 (hora de Madrid)**. Pide solo los listados de las
  categorías de comida (traen el precio; ~120 peticiones con 0,75 s entre una y otra, ~3 min) y la ficha solo de los productos
  nuevos (+ nutrición de Open Food Facts por EAN). User-Agent descriptivo. Al primer 403/429 o respuesta que no sea JSON se
  para, sin reintentos (ni la Lambda ni el programador repiten), se queda el último catálogo bueno y llega un email (alarma
  `garmin-stats-catalogo-falla`). Tampoco publica un catálogo con menos del 70 % de productos que el anterior. Resultado en
  `admin/catalog/refresh-status.json`. Código postal: `CATALOG_POSTCODE` en `~/.config/garmin/deploy.env` (dato privado, nunca en el repositorio), que
  `infra/deploy.sh` pasa al parámetro `CatalogPostcode` del stack; la web resuelve el almacén con él.
  Probar sin escribir nada: `aws lambda invoke --function-name garmin-stats-catalog --payload '{"probe": true}' …`
  (3 peticiones; probado el 03-11-2026 desde AWS: responde bien).
- **Plan B si un día bloquean la Lambda:** el mismo refresco desde este PC:
  `PYTHONPATH=src uv run --with boto3 python -m garmin_stats.catalog refresh --bucket <bucket>` (con un temporizador semanal
  de systemd de usuario). Subir un catálogo completo de `research/`: `… catalog build <json> --date AAAA-MM-DD --bucket <bucket>`.
- API: `GET /api/shopping`, `POST /api/shopping/prefs`, `/api/shopping/generate` (`{"start": "today" | "monday"}`, 202),
  `/api/shopping/item` (`{"key", "checked"?, "removed"?, "need"?, "productId"?}` o `{"action": "uncheck-all"}`),
  `/api/shopping/delete`. Estado en `users/<uid>/state/shopping.json`. Desactivar no borra el menú.
- Pruebas: `tests/test_shopping.py` (catálogo sintético mínimo; IA, S3 y la tienda simulados).

## Triatlón: nadar, pedalear y correr (31-12-2026)

Todo lo de esta sección está en `src/garmin_stats/triathlon.py` (Python puro, sin pandas: la Lambda de la API lo recalcula).

- **Unidades de cada deporte:** km/h y vatios en bici, min/100 m y metros en natación, min/km corriendo. Vale para la web,
  los textos con IA y el chat.
- **Lectura de los FIT:** curva de mejores vatios (5 s, 1 min, 5 min, 20 min y 1 h), potencia normalizada, tiempo por zona
  de potencia, mejores parciales nadando (100-1.500 m, aunque vayan dentro de un nado más largo) y los tramos de un
  triatlón o duatlón con sus transiciones.
- **FTP** (`ftp_block`): manda tu test (Entreno → Ritmos → Bici). Sin test, el mayor entre el de tu cuenta de Garmin y lo
  que has demostrado en 6 meses (95 % de tus mejores 20 min, o tu mejor hora). Dice de dónde sale y avisa si el de Garmin
  lleva más de un año sin cambiar. 7 zonas de Coggan, sin huecos.
- **Carga de las sesiones sin pulso:** sale de los vatios (o de tu mediana en ese deporte) y se marca como estimada.
  Las salidas con vatios imposibles para esa persona no cuentan, y una sesión grabada por dos aparatos cuenta una vez.
- **Lo que harías hoy** (`predictions`): sprint, olímpico, 70.3 e Ironman con tu CSS, tu FTP (física de la bici, sin
  drafting) y tu VDOT, corregido con tus propias carreras. Siempre con un margen, y avisa si te falta fondo.
- **Reparto y forma por disciplina** (`balance`) y **transiciones entrenadas** (`bricks`): correr menos de una hora después
  de bajar de la bici.
- **Plan de triatlón** (Plan → Triatlón): cuatro distancias; sesiones de natación, bici y bici + carrera con objetivos en
  vatios y /100 m. Los entrenos de bici se pueden pasar al reloj con la potencia objetivo; los de natación y los de
  bici + carrera, no.
- **Pulso máximo** (`training.hr_max_check`): si en el último año lo superas en 5 lpm o más en al menos 5 sesiones, la web,
  el coach y los textos avisan de que las zonas pueden estar mal.
- API nueva: `POST /api/settings/bike` (test de 20 min o FTP conocido).
- Pruebas: `tests/test_triathlon.py`.

## Sistema de diseño (02-01-2027)

La versión anterior al rediseño está en la etiqueta `antes-rediseno-2027-01-02`.

Todo sale de `web/src/theme.ts` y `web/src/ui.tsx`; no poner radios, márgenes ni tamaños sueltos en las pantallas.

- **Letra**: Google Sans Flex (libre, servida desde la app; se recorta con `web/tools/letra.py`). 500 para títulos, cifras (`DISPLAY`),
  botones y el dato dentro de una frase; 400 para todo lo demás. Iconos de línea fina sin cuadro de color (`web/tools/iconos.ts`).
- **Esquinas** (`R`), suaves como en iOS, sin píldoras: tarjeta 18 · caja, aviso, campo, botón y opción 12 · carril de selector 13 y su
  ficha 9 · etiqueta 7 · diálogo 22. Redondo del todo, solo los botones de icono, los puntos y las barras finas.
- **Cabecera de cada pantalla** (`PageHeader`): rótulo pequeño en mayúsculas, título de 32 que ya es la conclusión («Dormiste poco.») y, si
  aporta, una frase en gris. Debajo, la cifra que manda hecha de puntos (`Hero` o `Dots`, una por pantalla) y una fila de cifras finas sin
  cajas (`Stats`). Las piezas están en `web/src/figures.tsx`; son SVG y CSS a mano para que «Hoy» no baje la librería de gráficas.
- **Un botón principal por pantalla**, en olivo y con lo que hace («Añadir comida»). Los demás, con borde de un pelo.
- **Ritmo**: margen lateral `--edge` (24, 20 en móviles de menos de 360) · 24 dentro y entre tarjetas · 12 entre piezas pequeñas · 48 entre
  secciones. Las listas van sueltas, con líneas de un pelo (`--hair`), sin tarjeta.
- **Variables**: `--card` superficie de tarjeta, `--hair` borde, `--window` fondo de las ventanas, `--glow` luz de arriba. `--chip-edge` es
  una sombra: no sirve como color de borde.
- **Color con significado**: verde y rojo solo dicen bien u ojo. El color de la categoría va en el icono y en la gráfica, no en las cifras.
- **Texto, el justo**: se queda solo si da un dato, hace falta para leer la gráfica o decidir, o avisa de coste, salud o privacidad. Lo que
  repite el título o explica el «?» (`glossary.ts`) sobra. Mismo límite en las instrucciones de la IA: una frase por idea, con dato o acción.
- **Listas largas recogidas**: lo actual a la vista y un botón «Ver…» para el resto.
- **Gris en MUI 9**: `<Typography color="textSecondary">`. Con `color="text.secondary"` sale negro sin avisar (en `sx` sí funciona).
- **Dos selectores**: opciones sueltas (`ToggleButtonGroup` tal cual) o carril con ficha que se desliza (`Seg`, en `liquid.tsx`).
- **Cabecera** (`PageHeader`): `action` para el botón o el selector, `corner` para los iconos de arriba a la derecha.
- **Gráficas**: `chartSx`, `yClean` y los ejes de `charts.ts`; con más de 4 meses, una etiqueta por mes a distancias iguales.

### Cristal y movimiento (`web/src/liquid.tsx`)

- **Cabecera** (`HeaderGlass` en `App.tsx`): sin fondo propio. El contenido pasa por detrás cada vez más borroso y más tapado cuanto más
  arriba; el logo va en una capa superior y nunca se desenfoca. Con la página arriba del todo queda recogida y sale al ritmo del scroll.
  No animar la opacidad de una capa con `backdrop-filter` (el navegador lo apaga) ni saturar el fondo (tiñe el beige).
- **Barra de abajo, menús y avisos**: `GLASS` o el tema. La burbuja se estira al cambiar de sección y se puede arrastrar.
- **Tarjetas o filas que se pulsan**: `press(fn)` de `ui.tsx`, así también funcionan con teclado y lector de pantalla.
- Con «reducir movimiento» o «reducir transparencia» activados en el sistema, no hay animación ni cristal.
- Para capturar el cristal hace falta un Chromium con GPU (`--use-angle=swiftshader --enable-unsafe-swiftshader`): sin ella el
  desenfoque pierde fuerza en los bordes y se ve texto nítido que en un móvil no sale.

## Portada pública y buscadores (31-12-2026)

- Sin sesión, `/` enseña `web/public/landing.html` (qué es, cómo funciona, privacidad, preguntas); con sesión, la app. Lo decide la función
  de CloudFront (`GuardFunction` en `infra/stack.yaml`). El resto de rutas sin sesión da un 404 de verdad y `/api/` un 401.
- `/index.html` y `/landing.html` redirigen a `/`. Solo se indexan la portada, la privacidad y las condiciones; la entrada va con `noindex`.
- `robots.txt`, `sitemap.xml` y la portada llevan el dominio de `PUBLIC_HOST`, que pone `infra/deploy.sh`: al cambiar de dominio, solo eso.
- Imagen al compartir: `web/public/icons/og-v1.png` (si se cambia, nombre nuevo: las redes la guardan). Letra propia en `web/public/fonts/`.

## Velocidad de la web (31-12-2026)

- **Compresión:** con la política `CachingDisabled` CloudFront no comprime nada aunque ponga `Compress: true`. La web usa una política propia
  (`SiteCachePolicy`) que sí comprime; la API y el login se comprimen en su Lambda (`_gz`), porque sus respuestas no pasan por la caché.
- **Por trozos:** al abrir baja solo «Hoy»; las demás pantallas llegan por detrás en ratos libres (`warmUp` en `App.tsx`). Una pantalla nueva
  se añade a `LOAD`. Lo que use «Hoy» no debe importar una página entera ni `@mui/x-charts` (por eso existen `foodToday.tsx`, `weather.tsx`
  y `miniCharts.tsx`): son 80 kB comprimidos en cada apertura.
- **Caché:** `site/assets/*` cambia de nombre con su contenido y se guarda para siempre; `index.html` va con `no-cache`; los datos, `no-store`.
  Al desplegar no se borran los archivos viejos: quien tenga la app abierta aún los pide.
- **Arranque de la API:** la primera llamada tras un rato sin uso tardaba unos 17 s. Ahora 1-3 s: las librerías pesadas (la de IA) solo se
  cargan al usarlas (`lazy_import`, `src/garmin_stats/lazy.py`), el paquete va ya compilado (`compileall` en `infra/deploy.sh`) y la Lambda
  tiene 1024 MB (más memoria = más procesador).
- **Límite de AWS:** la cuenta admite 10 ejecuciones de Lambda a la vez. Si se llena responde 429 y `request()` (`web/src/api.ts`) lo repite
  solo. Toda llamada nueva a la API va por `call()` o `request()`, no por `fetch`. Sin red, el mensaje sale en español y la app se
  recupera sola al volver.
- **Mientras carga una página** la espera ocupa la pantalla entera (`minHeight: '100vh'`): si no, el pie aparece a media pantalla y salta.
- **Ventanas del menú** (cuenta, administración, plan, visita guiada…): van en `extras.tsx`, que se baja después de «Hoy».
- **Accesibilidad:** una tarjeta que se pulsa entera y lleva botones dentro usa `Cover` (`ui.tsx`), no `press`. Se puede ampliar con dos dedos; el zoom que salta solo
  (doble toque, escribir en un campo) sigue evitado con `touch-action` y letra de 16 px. Con la pantalla ampliada, tirar hacia abajo no actualiza.
- **Dos archivos de datos** (`src/garmin_stats/sitefile.py`): `first.js` trae lo justo para la primera pantalla (120 días, 60 actividades o
  más, el plan sin el detalle de las semanas lejanas) y `data.js`, todo. La app pinta con el primero y pide el segundo por detrás. Con
  `partial: true` faltan datos: un total «de siempre» sale de `whole` o espera al completo.
- **Pintar por partes:** al abrir sale primero el marco (cabecera y barra) y, en la tarea siguiente, la página (`framed` en `App.tsx`). Lo de más
  abajo (`Below`, `Steps`, `after` con hueco) hace cola y sale de uno en uno (`turn` en `early.tsx`): el móvil no se queda parado.
- **Peticiones adelantadas:** `index.html` pide mientras baja la app lo primero que usa cada página (`./api/me`, la comida o la compra; en «Hoy»,
  también el resumen del día). `request()` recoge esa respuesta de `window.__API__` en vez de pedirla otra vez.
- **Primera pantalla ligera** (`early.tsx`, `later.tsx`): lo que no se ve al abrir va en su archivo con `after(...)` (ventanas, avisos), en
  `<Below>` (más abajo) o en `<Steps>` (listas largas), y las gráficas se dibujan de una en una: hasta que la persona empieza a bajar, solo
  las que están casi a la vista. Lo que llega de la API se
  guarda dentro de `startTransition`. `index.html` pide a la vez los datos y el archivo de la página (`pageFiles.ts`).
- **Resumen del día** (`brief.tsx`): sale solo únicamente en «Hoy», para no tapar otra página abierta a propósito, y va en una frase por línea. Si el coach pregunta algo, se abre el chat en su lugar.
- **Toda ventana lleva nombre** para lectores de pantalla: `DialogTitle` o `aria-labelledby` con el `id` de su título.
- **No leer medidas al montar** (`offsetWidth`, `document.fonts.ready`…): obliga a recolocar la página entera. Se usa `ResizeObserver`.
- **Letra y compresión:** `web/tools/letra.py` parte la letra en básica y resto; `web/tools/comprimir.mjs` comprime a tope (brotli 11) los
  archivos de `site/assets` al desplegar.
- **Archivos sueltos:** cada uno cuesta casi 1 kB de cabeceras. Los iconos y piezas que bajan siempre juntos se agrupan en `vite.config.ts`
  (`iconos`, `tarjetas`). Las respuestas de la API llevan solo lo que la pantalla enseña (`_alternative` en `shopping.py`).
- **Medida (31-12-2026):** Lighthouse da 100 en velocidad en las 13 páginas, en móvil. El margen es corto: unos 212 kB y 64 ms de bloqueo.

## Reglas de uso en el móvil (31-12-2026)

Comprobadas contra las guías de Apple (HIG), Android/Material, WCAG 2.2, web.dev y las diez heurísticas de Nielsen.

- **Letra:** 12 px es lo mínimo (Apple pide 11); los textos secundarios van a 13. Solo los atajos bajan a 11 en pantallas de 320 px.
- **El tamaño lo elige cada uno:** en el iPhone la app sigue Ajustes → Pantalla y brillo → Tamaño del texto (y los de Accesibilidad). Safari solo lo
  cuenta a través de su letra de sistema: `index.html` la mide en un elemento aparte y suma la diferencia (de −3 a +16 px) a la letra de `<html>`,
  al abrir y al volver a la app. En Mac, Android y ordenador no hace nada. Al escribir una pantalla:
  - `fontSize: 14` en `sx` ya crece solo (`fs` en `theme.ts`). Un texto como `'14px'` se queda fijo: solo para la barra de abajo, los ejes de las
    gráficas y lo que va dentro de un círculo o una casilla. `fsMax(n, vw)` crece con tope: pestañas y los siete días en fila.
  - Rejillas con `cols(n)`: pierden columnas cuando la letra no cabe. Un texto con un número al lado, con `room()` y `flexWrap`: el número baja.
  - Una sola columna es `minmax(0, 1fr)`, no `1fr`: si no, un texto largo ensancha la tarjeta más que la pantalla.
- **Dedo:** todo lo que se toca mide unos 48 px (Android) o 44 (iPhone). Si el botón es más pequeño, `zone()` en `theme.ts` agranda su zona de toque
  sin que se vea. Los días de «Tu tiempo» miden 39 de ancho porque son siete en una fila.
- **Nada cortado:** los nombres de entreno saltan de línea; `noWrap` solo donde el dato completo se ve en otro sitio.
- **Todo gesto tiene su botón:** tirar para actualizar también está en el menú («Actualizar datos»).
- **Lo que no se puede deshacer pregunta antes**, y el botón dice lo que hace («Borrar», «Cancelar»; nunca «Sí» o «No»).
- **Los avisos se apagan donde se encienden** (menú, `disablePush` en `pwa.ts`, `POST /api/push/unsubscribe`). Apagados, no se encienden solos.
- **Teclado:** marco visible en lo elegido y nunca tapado por la cabecera o la barra (`scroll-padding` en `index.html`).
- **Cada página lleva su nombre** en el título del navegador, y los campos un borde con contraste 3:1.

## Qué gusta más (31-12-2026)

- Menú → **Administración → Qué gusta más**: pantallas y funciones ordenadas por **días de uso** (volver cada mañana vale más que veinte
  toques una tarde), votos 👍/👎, los «?» más abiertos y lo que nadie usa. Por defecto no cuenta al dueño.
- `web/src/track.ts` apunta aperturas, páginas (con segundos en cada una), acciones que guardan algo y botones con `data-t="nombre"`.
  Para medir un botón nuevo: ponerle `data-t` y su nombre en palabras en `FEATURES` de `usage.tsx`. Para pedir voto: `<Useful id="…" />`.
- Solo recuentos por persona y día (`users/<uid>/usage/`), 30 días en el panel, sin contenido ni servicios de terceros. Consta en la privacidad.
- Al probar con la sesión del dueño, anular `/api/track` antes de cargar la página: sale con `keepalive` y se escapa de los bloqueos de red.

## El coach pregunta primero (02-01-2027)

Si en los datos hay algo que merezca una pregunta, al abrir la app sale el chat con ella ya escrita y 3-4 respuestas de un toque, en
lugar del resumen del día (nunca las dos cosas). Todo está en `src/garmin_stats/checkin.py`:

- **Qué**: reglas fijas, sin IA (`signals`), de más a menos importante: carrera cerca o recién hecha, mala noche, molestia abierta 3 días,
  pulso o HRV raros, marca nueva, muchos días parado (solo con el reloj puesto), carga alta, entrenos perdidos, entreno duro sin valorar
  y falta de sueño. Si no hay nada, como mucho una a la semana para conocer a la persona (`KNOW`), cada una una sola vez.
- **Cuánto** (`pick`): una al día, 4 a la semana, cada tema descansa unos días (`COOL`), nunca de 22:00 a 7:00 y, tras dos sin
  contestar, una semana de silencio. Las que no llegó a ver no cuentan.
- **La frase** la escribe la IA con los datos justos; sin clave, sin saldo o si sale rara, vale la de la plantilla.
- **La respuesta** se guarda en `state/checkins.json` y la leen el chat, los textos del día y el plan (`lo_que_ha_contado_en_el_chat`). Con un
  botón, además, hace algo: cerrar o cambiar la molestia, o valorar el entreno. Un texto libre se guarda, pero no cambia nada.
- **En el móvil** (`push_message`, `infra/lambda/sync/notify.py`, `{"kind": "care"}` a las 9:30, 11:30, 13:30 y 17:30): apagado hasta que la
  persona dice que sí (se le ofrece una vez, tras contestar) y solo si hoy no ha abierto la app. Uno al día, 3 a la semana y, si los dos
  últimos no le hacen entrar, 14 días de descanso. Sin cifras ni datos de salud: se lee con la pantalla bloqueada. Si coincide con el de la
  mañana, sale uno solo.
- **Se apaga** en el menú: «Preguntas de tu coach» y «Y también en el móvil» (`POST /api/checkin/prefs`).

## Novedades de cada versión (pantalla "Novedades")

La primera vez que cada persona entra después de publicar una versión con novedades, la web le enseña una pantalla
"Novedades" (a pantalla completa en el móvil). Se ve **una vez por persona**: al pulsar Continuar se guarda en su
cuenta (`seenRelease` en `admin/users.json`, `POST /api/whatsnew/seen`), así que no vuelve a salir en otro dispositivo.
Quien se da de alta después de la fecha de la versión no la ve. Siempre se puede abrir desde el menú → **Novedades**.

**Cada vez que se publiquen novedades:** añadir una entrada al principio de `RELEASES` en `web/src/whatsnew.tsx`
(id nuevo `AAAA-MM-DD`, título, subtítulo y 3-7 novedades con icono, color, texto corto y la página a la que llevan),
compilar la web y desplegar. Sin entrada nueva no se anuncia nada.

## Google Health en lugar de Garmin (10-11-2026)

Para quien no tiene Garmin (Pixel Watch, Fitbit, Apple Watch, Oura… todo lo que llega a la app **Google Health**).
Cada persona usa **una sola fuente**: Garmin o Google Health, nunca las dos mezcladas.

**Qué se lee** (Google Health API v4, `health.googleapis.com`, solo lectura, sin ubicación GPS): entrenos, pasos,
distancia, calorías totales y activas, minutos en zona activa, pulso en reposo, HRV, sueño (fases si las hay), peso,
VO2max y el pulso a lo largo del día de la última semana. Se guarda en el mismo SQLite y con la misma forma que los datos
de Garmin (`src/garmin_stats/google_health.py`), así el informe, el coach y la web no cambian. Lo que Google no da
(Body Battery, estrés, FIT con series de fuerza y ruta, pico de pulso del entreno) se queda vacío, como con un reloj que no lo mide.
La primera vez se bajan 2 años; luego, cada dos horas, lo nuevo y los últimos 3 días.

**Cómo se conecta** (todo en la Lambda de la API, detrás de la cookie de sesión):
- `GET /api/google/connect?back=<pestaña>&consent=1` → Google (OAuth con PKCE, `access_type=offline`, `prompt=consent`).
  `consent=1` cuando acaba de aceptar la privacidad en la web; `back` es la pestaña a la que volver (opcional).
- `GET /api/google/callback` → vuelve a `/?google=ok[#pestaña]` o `/?google=error&reason=<motivo>[#pestaña]`.
  Motivos: `unavailable` (falta el cliente OAuth en SSM), `garmin` (ya usa Garmin), `consent` (falta aceptar la privacidad),
  `state` (enlace caducado o de otra sesión), `denied` (canceló en Google), `scopes` (no marcó ningún permiso de salud),
  `token` (Google no aceptó el código), `not_linked` (su cuenta de Google no tiene Google Health enlazado),
  `busy` (hay una descarga en marcha y conectar borraría los datos de la otra fuente: probar en un par de minutos), `error`.
- `POST /api/google/disconnect` con `{"deleteData": true|false}` → retira el permiso en Google y lo borra de SSM;
  con `deleteData` borra también lo descargado (no el plan, la comida ni el chat). Responde
  `{"ok": true, "deleted": bool, "revoked": bool}`; con `revoked: false` Google no lo retiró y la web le dice que lo
  quite en <https://myaccount.google.com/connections>. Con `deleteData` y una descarga en marcha: 409.
- Ninguna descarga en marcha puede resucitar datos borrados: al desconectar o cambiar de fuente se apunta
  `sourceChangedAt` y la sincronización, antes de subir nada, comprueba que la fuente sigue siendo la misma.
- `/api/me` añade `source` (`"garmin"`, `"google"` o `null`) y
  `google: {available, connected, status: "ok"|"reauth"|"not_linked", scopes, connectedAt, linkUrl}`.
  `available` es `false` mientras no existan los parámetros del cliente OAuth o el dominio público (`PublicHost`):
  la web no enseña el botón.

**Estados** (`admin/users.json`): `active` (con datos), `google_reauth` (retiró el permiso o caducó: tiene que volver a
conectar; no salta ninguna alarma) y `google_not_linked` (tiene que abrir la app de Google Health y enlazar su cuenta;
la sincronización lo reintenta cada dos horas y pasa sola a `active`). El permiso (refresh token) se guarda en SSM
SecureString `/garmin-stats/users/<uid>/google-token`; al borrar la cuenta se retira en Google y se borra.
Si alguien cambia de fuente, lo descargado de la anterior se borra para no mezclar datos.

**Lo que hay que preparar una vez** (detalle en `docs/aws.md`): un proyecto de Google Cloud **aparte** del login, con
la Google Health API activada, la pantalla de consentimiento y un cliente OAuth web con la vuelta
`https://<dominio>/api/google/callback` (salida `GoogleHealthRedirectUri` del stack), y sus dos parámetros en SSM.

Pruebas: `tests/test_google_health.py` (respuestas grabadas en `tests/fixtures/google_health/`, sin red).
