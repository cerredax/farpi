# Notificaciones (Web Push)

Estado y pasos para activar los recordatorios por notificación push.

## Validación actual (14-12-2026)

- El 14-12-2026, una comprobación de solo lectura registró 12 ejecuciones del cron de eventos
  en una hora. En las seis horas consultadas, 69 respuestas indicaron que no había avisos
  pendientes y 3 llamadas agotaron el tiempo de espera. No había avisos de eventos previstos
  para esas seis horas.
- Las preferencias por dispositivo están aplicadas en Supabase. La validación de permisos
  pasa 211/211 comprobaciones; detalle en `docs/supabase-validation.md`.
- La versión publicada consulta destinatarios y suscripciones antes de reclamar cada aviso.
  `/api/salud` responde 200 y el job automático de eventos también ha respondido 200 tras el
  despliegue. Los dos trabajos diarios de Vercel están activos a las 05:00 y 06:00 UTC.
- Una prueba dirigida solo a la cuenta propietaria fue aceptada por el proveedor para las
  dos suscripciones registradas (201), pero **el propietario no la recibió en su Android**,
  abierto desde el icono de Farpi y con Ajustes indicando «Activados en este dispositivo».
  La recepción sigue sin resolverse: el 201 no confirma entrega al navegador ni visibilidad.
  En el siguiente intento, el propietario indicó que no veía el botón de prueba o aparecía
  un error; falta distinguir ambos casos antes de dar por validada la prueba en ese Android.
- Ajustes → Cuenta → Recordatorios incorpora **Probar en este dispositivo**. Reenvía las
  claves actuales y solicita una prueba exclusivamente para la suscripción de ese navegador,
  consultada con la sesión y la RLS del usuario; nunca ejecuta el cron ni avisa a la familia.
  El worker comunica si el dispositivo aceptó o rechazó `showNotification`. Tras 20 segundos
  sin respuesta se indica que no se ha podido verificar la recepción. Si el dispositivo
  aceptó mostrarlo y no aparece, revisar los permisos de Android y No molestar. Las
  suscripciones de otros dispositivos no reciben esta prueba.

Comprobación local: `e2e/unit/prueba-avisos.spec.ts` cubre aislamiento entre cuentas,
rechazos del proveedor, reparación tras recargar y respuesta del worker. Contra `npm run start`,
Chromium aceptó mostrar un push sintético por CDP y conservó el precache completo. La entrega
por FCM y la visibilidad en el Android del propietario siguen pendientes de comprobar.

## Qué está hecho (en el repo)

- **Service worker** (`public/sw.js`): maneja `push` (muestra la notificación) y `notificationclick` (enfoca/abre la app).
- **Cliente** (`src/lib/push.ts`): pedir permiso, suscribirse y cancelar. Degrada solo si el navegador no soporta o falta configuración.
- **API** (`src/app/api/push/route.ts`): `POST` guarda la suscripción, `DELETE` la borra y `GET` devuelve los endpoints del propio usuario, que es como Ajustes sabe si **este** navegador está suscrito de verdad (autenticado; bloqueada en modo demo).
  El `POST` **solo acepta los cuatro servidores de push que existen** (`fcm.googleapis.com`,
  `updates.push.services.mozilla.com`, `web.push.apple.com` y `*.notify.windows.com`), porque lo que
  se guarda no es un dato: es una dirección que el cron visita todos los días. La lista y el porqué
  están en `endpointDePushValido`, en `src/lib/push.ts`, con sus unitarios en `e2e/unit/push.spec.ts`.
  **Si un navegador nuevo trae su propio servidor**, el síntoma será que a esa persona no le llegan
  los avisos y en los Runtime Logs de Vercel queda su host: se añade a la lista. Darse de baja no
  comprueba el host a propósito, para que una suscripción vieja siempre se pueda quitar.
- **BD** (`supabase/schema.sql`): tabla `push_subscriptions` con RLS por usuario, ya aplicada.
- **UI**: tarjeta "Recordatorios" en Ajustes (solo en modo real) para activar/desactivar.

La UI solo ofrece activar cuando hay **backend real** y **clave VAPID pública**; si no, muestra "Estarán disponibles próximamente".

## Estado: funcionando desde el 28-08-2026

El camino se recorrió entero por primera vez ese día: claves VAPID en Vercel,
activar los avisos desde Ajustes con una cuenta real y el cron devolviendo
`{ ok: true, sent: 1, fallidos: 0 }`. Lo que sigue queda como referencia de
configuración, no como pendientes.

**Que funcione no significa que le llegue a alguien**, y esa distinción costó una
semana de silencio en septiembre: ver **"Una suscripción es un navegador, no una
persona"** más abajo.

**El cron dispara solo**, y eso ya no es una suposición. Se vio en los logs de Vercel
el 06-08-2026 (la ejecución de las 07:00 UTC devolviendo `keptAlive: true`) y se
revisó otra vez el 15-09-2026 con el CLI, después de cambiar el `CRON_SECRET` y el
texto del aviso: el trabajo está registrado (`0 7 * * *`), activo desde el 17-06-2026
con `disabledAt: null`, enganchado al despliegue vigente, y disparado por la vía del
propio Vercel (`vercel crons run`) contesta 200. El `CRON_SECRET` también está: la
ruta responde 401 y no el 503 de "cron no configurado".

Y una cosa que conviene saber antes de asustarse: **cada ejecución sale marcada como
`error` en los logs de Vercel**, y no lo es. Es un `DeprecationWarning` de `url.parse()`
que escribe `web-push@3.6.7` por stderr, y Vercel pinta de rojo todo lo que salga por
ahí. El `responseStatusCode` de esa misma línea dice 200.

Costó encontrar por qué no arrancaba, y el motivo no estaba en nada de esto: ver
**"El botón que se quedaba en Guardando…"** al final.

### 1. Generar claves VAPID (una vez)
```bash
node scripts/gen-vapid.cjs
```
Imprime el par de claves ya con el nombre de cada variable, listo para copiar.
No caducan y **no se rotan**: cambiarlas invalida todas las suscripciones que
ya existen y obliga a cada persona a volver a activar los avisos. La privada va
donde guardes las contraseñas, nunca en el repositorio.

Después de guardarlas en Vercel hay que **volver a desplegar**: las variables
`NEXT_PUBLIC_*` se incrustan en el build, así que sin redeploy el botón de
activar avisos sigue sin aparecer.

### 2. Variables de entorno (local y Vercel)
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — la pública (la usa el cliente para suscribirse).
- `VAPID_PRIVATE_KEY` — la privada (solo servidor, para enviar).
- `VAPID_SUBJECT` — un `mailto:tuemail` o URL.
- `FARPI_TIME_ZONE` — **opcional, y nunca se ha definido**. Zona horaria para calcular "hoy" en los recordatorios; sin ella vale `Europe/Madrid`, que es lo que se ha usado siempre. Se llamó `NIDO_TIME_ZONE` hasta el 31-08-2026.

Con `NEXT_PUBLIC_VAPID_PUBLIC_KEY` presente, la tarjeta de Ajustes ya deja **activar** y guarda la suscripción en `push_subscriptions`.

### 3. La tabla (hecha)
`push_subscriptions` ya está en el proyecto real, con su RLS por usuario verificada en
la validación del 2026-08-03. Vive en `supabase/schema.sql`, que desde el 26-08-2026 es
el único sitio donde se describe la base.

### 3 bis. Probarlo en local

Así se recorrió por primera vez, y sigue siendo la forma de comprobarlo sin
esperar a las 07:00. **Ojo con `npm run dev`: en desarrollo el service worker no se
registra a propósito** (`ServiceWorkerRegister.tsx` corta si `NODE_ENV !==
'production'`), así que ahí el botón de activar no puede funcionar. Para probar el
flujo entero hace falta el build servido:

```bash
npm run build && npm run start
```

Con las tres variables (más `CRON_SECRET`) en `.env.local`:

1. Ajustes → **Activar notificaciones**. Eso guarda una suscripción real en
   `push_subscriptions` de la base de producción, porque `.env.local` apunta ahí. Es
   la acción normal de un usuario y se deshace con el botón de desactivar.
2. Dispara el cron a mano (PowerShell):

```powershell
Invoke-RestMethod "http://localhost:3000/api/cron/reminders?forzar=1" -Headers @{ Authorization = "Bearer TU_CRON_SECRET" }
```

`?forzar=1` es lo que deja probarlo a cualquier hora: sin él, fuera de las siete de
Madrid la ruta hace el mantenimiento y contesta `{ fueraDeHora: true }` sin enviar nada.

Cómo leer la respuesta:

- `{ sent: 1 }` — ha salido. Mira el móvil o el escritorio.
- `{ sent: 0, fallidos: 0 }` — no había nada que contar. Es lo normal si hoy no
  tienes ningún evento, ninguna tarea que venza ni ningún documento por caducar:
  crea uno y repite.
- `{ sent: 0, fallidos: 2 }` — los envíos fallaron. El motivo sale por consola
  (`[cron] Envío push fallido: …`), normalmente una clave mal pegada.
- `{ skipped: 'VAPID no configurado' }` — faltan variables, o no reiniciaste `dev`
  después de tocar `.env.local`.

### 4. El emisor de recordatorios (hecho)
Ya está implementado en `src/app/api/cron/reminders/route.ts` y programado en `vercel.json` (**dos crons diarios, a las 05:00 y a las 06:00 UTC**, para que el aviso salga a las **siete de Madrid** en verano y en invierno; ver la nota de abajo). Cada ejecución:
1. Hace un **keep-alive** a Supabase (evita la pausa por inactividad del plan free).
2. Lee `push_subscriptions`, agrupa por usuario y busca sus eventos de hoy, sus tareas pendientes que vencen (o vencidas), los documentos que caducan dentro de `DIAS_AVISO_CADUCIDAD` (30 días, en `src/lib/constants.ts`) y los **cumpleaños de hoy**, deducidos de la fecha de nacimiento de las personas de la casa con `proximosCumples` (`src/lib/birthdays.ts`).
3. Envía el push con `web-push` (payload `{ title, body, url }`).
4. Borra las suscripciones caducadas (respuesta 404/410).

Para que envíe (además de las claves VAPID) conviene proteger el endpoint con:
- `CRON_SECRET` — Vercel añade `Authorization: Bearer <CRON_SECRET>` a las llamadas del cron; el endpoint lo verifica.

> Nota: el plan **Hobby de Vercel** admite cien crons por proyecto, cada uno **una vez al día** y con precisión de hora: `0 5 * * *` salta en cualquier minuto entre las 05:00 y las 05:59. Vercel programa en UTC y Madrid cambia de hora, así que ninguna hora UTC son las siete todo el año: en verano lo son las 05:00 y en invierno las 06:00. Por eso hay dos, y la ruta pregunta cada vez `esLaHoraDelAviso` (`src/lib/reminders.ts`): la que cae a las siete de Madrid avisa y la otra hace solo el keep-alive y el cierre de mes, y contesta `fueraDeHora: true`. El aviso llega, pues, **entre las 07:00 y las 07:59**. Hasta el 28-09-2026 era un solo cron a las 07:00 UTC, que son las 09:00 en verano: tarde para acordarse de un cumpleaños. "Hoy" se calcula con `FARPI_TIME_ZONE` (`Europe/Madrid` por defecto).

## El aviso de cada evento («30 minutos antes»)

Además del resumen de las siete, un plan con hora puede pedir que se avise antes: 15
minutos, 30, una hora o un día. Al apuntarlo, el formulario tiene «Avisar» (solo en un plan
con hora: un cumpleaños o unas vacaciones ocupan días enteros y ya los cuenta el resumen).
Llega a **toda la casa que tenga los avisos activados**, como el resumen.

**Cómo funciona.** `events.remind_before_minutes` guarda la antelación. Cada cinco minutos
alguien llama a `/api/cron/event-reminders` (`src/app/api/cron/event-reminders/route.ts`), que
busca los eventos cuyo momento de avisar ya ha llegado (`avisosDeEventoPendientes`, en
`lib/reminders.ts`, con sus tests) y manda el push. Tres reglas que no son evidentes:

- **Se reclama antes de enviar.** La tabla `event_reminders_sent` tiene una fila por
  `(event_id, fire_at)`: la ruta inserta la fila y **solo manda si la fila es nueva**. La clave
  primaria decide quién gana si dos ejecuciones se solapan, así que ningún aviso sale dos veces.
  Mover el evento o cambiar la antelación cambia `fire_at`, y por tanto vuelve a avisar.
- **Tiene margen, pero no infinito.** Un aviso que se retrasó hasta 15 minutos sale igual;
  pasado eso no, porque «en 30 minutos» dicho cuando faltan dos es peor que callar. Y nunca se
  avisa de algo que ya ha empezado.
- **Si falla el envío a todos, se suelta la fila** y la siguiente vuelta lo reintenta (dentro
  del margen). Si nadie tiene los avisos activados, la fila se queda: no hay nada que reintentar.

**Quién llama: Supabase, no Vercel.** El plan Hobby de Vercel solo admite un cron al día, así
que la ruta **no está en `vercel.json`**. La llama `pg_cron` con `pg_net`, desde la propia base.
Se monta **una vez**, en el SQL Editor (sustituye `TU_CRON_SECRET` por el mismo valor que tiene
`CRON_SECRET` en Vercel, y **no lo pegues en ningún archivo del repositorio**):

```sql
-- 1. Las dos extensiones (también se activan en Database → Extensions).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. El secreto, guardado cifrado en Vault en vez de escrito en el job.
select vault.create_secret('TU_CRON_SECRET', 'farpi_cron_secret');

-- 3. El job: cada cinco minutos llama a la ruta con el secreto en la cabecera.
select cron.schedule(
  'farpi-avisos-de-eventos',
  '*/5 * * * *',
  $job$
  select net.http_get(
    url := 'https://www.farpi.app/api/cron/event-reminders',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'farpi_cron_secret')
    )
  );
  $job$
);
```

> **Ejecutado el 30-09-2026** en la base real tal cual está escrito, y funcionó: `vault` y
> `pg_net` aceptan estas llamadas y la primera vuelta contestó 200. Si alguna vez no las
> aceptaran, la alternativa es el mismo job con el secreto escrito a mano en `headers`,
> sabiendo que queda visible en `cron.job`.

**Cómo comprobar que funciona:**

```sql
-- ¿Se ha lanzado el job y con qué resultado?
select start_time, status, return_message from cron.job_run_details order by start_time desc limit 5;
-- ¿Qué contestó la ruta? 200 con {"ok":true,...}; 401 si el secreto no coincide; 503 si falta.
select created, status_code, left(content::text, 200) from net._http_response order by created desc limit 5;
```

Para probarlo de punta a punta: apunta un plan que empiece dentro de 20 minutos con «15
minutos antes» y con los avisos activados en un móvil; en 5 minutos tiene que llegar. La
ruta también se puede llamar a mano (`Authorization: Bearer <CRON_SECRET>`), pero solo
avisa de lo que toque en ese momento. **Para apagarlo**: `select cron.unschedule('farpi-avisos-de-eventos');`.

**Lo que no cubre la suite**: que Supabase llame de verdad a Vercel. Los tests prueban cuándo
toca avisar, que el formulario guarda la antelación y que la ruta rechaza sin secreto; el
disparador se ha comprobado leyendo sus respuestas automáticas y el transporte con una prueba
individual. Sigue pendiente confirmar en el móvil un aviso de evento programado completo.

## El botón que se quedaba en "Guardando…"

Lo que tuvo paradas las notificaciones no fue ninguna clave ni ningún despliegue:
en producción, darle a **Activar recordatorios** dejaba el botón girando para
siempre. Sin mensaje de error, y al salir y volver a entrar seguía desactivado.

La causa son dos cosas que se juntan, y las dos están arregladas:

1. **`navigator.serviceWorker.ready` no rechaza nunca.** Si no hay ningún worker
   activado en el scope, esa promesa se queda **pendiente para siempre**: no
   resuelve y no falla. Un `try/catch` alrededor no sirve de nada, porque no hay
   nada que capturar. Por eso el botón se quedaba colgado en vez de dar un error.
2. **El service worker podía no registrarse.** `ServiceWorkerRegister.tsx`
   registraba dentro de un `window.addEventListener('load', …)`, y si el evento
   `load` ya había ocurrido cuando React monta el efecto, ese listener no se
   dispara jamás. Es una carrera contra la hidratación: unas visitas registraban y
   otras no, que es justo por qué el fallo parecía aleatorio y no salía en local.

De ahí dos reglas para lo que venga:

- **No esperar a `serviceWorker.ready` a pelo.** En `src/lib/push.ts` está
  `registroListo()`, que asegura el registro (`register()` es idempotente) y pone
  reloj a la espera. Activar y desactivar pasan las dos por ahí.
- **Registrar comprobando `document.readyState === 'complete'`**, no solo
  escuchando `load`. Un evento que ya pasó no vuelve.

Y una lección de interfaz que vale más allá de las notificaciones: **un botón en
estado de carga tiene que poder rendirse**. Mientras la espera no tuvo límite, el
fallo se veía como una app rota sin explicación; con límite, se ve como un error
que dice qué hacer.

## Una suscripción es un navegador, no una persona

Del 11 al 15-09-2026 las notificaciones estuvieron "sin funcionar" sin que nada
estuviera roto. En la base había **una sola suscripción y era de otro navegador**:
el móvil no se había dado de alta nunca. Y los tres días anteriores no había nada
que contar —ni un plan, ni una tarea vencida, ni un papel caducando—, así que el
cron acertaba al no enviar nada. Dos cosas distintas que por separado se explican y
juntas parecen una app rota.

Lo que hay que saber, y lo que se arregló:

- **Cada navegador tiene la suya.** La tabla va por `endpoint`: activar los avisos
  en el portátil no suscribe el teléfono. Activarlos hay que hacerlo **en cada
  dispositivo**, y desactivarlos también.
- **La tarjeta de Ajustes le pregunta al servidor**, no solo al navegador. Decidirlo
  con `pushManager.getSubscription()` a secas —lo que se hacía— enseña "Desactivar
  notificaciones" en un móvil sin fila en la base, que es el peor estado posible:
  quien lo lee no vuelve a pulsar. Lo contesta `GET /api/push`, que devuelve los
  endpoints del propio usuario, y `pushActivo()` compara con el de este navegador.
  Si la consulta falla, se enseña "Activar": pulsar repara.
- **Guardar el alta pasa por `pedirApi`.** Con un `fetch` a pelo, una sesión caducada
  se daba por éxito: el proxy contesta 307 a `/auth/login` antes de que la ruta
  devuelva su 401 y `fetch` sigue el redirect, así que llega un 200 con el HTML del
  login y `res.ok` dice que todo fue bien.

### Que no haya que volver a activarlas (28-09-2026)

El permiso es del navegador y hay que darlo una vez en cada aparato; eso lo pone el
sistema y no tiene arreglo. Lo que se perdía sin avisar era la **suscripción**, y desde
el 28-09-2026 se repara sola por tres sitios:

- **Al abrir la app** (`sincronizarPush`, desde `AppShell`): si el permiso está
  concedido y nadie apagó los avisos a mano en ese navegador, se vuelve a guardar su
  suscripción (una vez por carga de la app, `upsert` por `endpoint`). Una recarga
  vuelve a intentar el alta aunque siga en la misma pestaña. Así se recupera la que el
  cron borró por un 410 y la que se quitó al cerrar sesión. No registra el service
  worker: sin uno activo —`npm run dev`— no hace nada.
- **Cuando el navegador la renueva** (`pushsubscriptionchange` en `public/sw.js`): la
  nueva se guarda en cuanto aparece, con las cookies de la sesión. La vieja la limpia el
  cron con el primer 410.
- **Al cerrar sesión** (`darDeBajaEsteDispositivo`, desde `signOut`): se borra la fila
  de ese dispositivo, para que en un móvil compartido no le lleguen a nadie los avisos
  de otra cuenta. La suscripción del navegador se queda, y al volver a entrar se guarda
  con la cuenta que entre.

**Desactivar en Ajustes** deja una marca en `localStorage` (`farpi_avisos_apagados`),
porque el permiso sigue concedido y sin ella la reparación volvería a suscribir a quien
acaba de decir que no. Activar la quita. Cerrar sesión no la pone.

Nada de esto lo cubre la suite, que corre en modo demo sin VAPID. Se comprueba a mano
contra `npm run start`: activar, borrar la fila de `push_subscriptions` y recargar, y
tiene que volver; cerrar sesión, y tiene que irse.

### Cómo mirar qué hay guardado

Con el service role, y **sin escribir nada**:

```sql
select user_id, created_at, left(endpoint, 40) from push_subscriptions;
```

Una fila por dispositivo. Si falta la del móvil, es que ese móvil no está suscrito,
diga lo que diga su pantalla de Ajustes.

## Qué avisos quiere cada dispositivo

En Ajustes, con los avisos activados, hay tres interruptores: **resumen de cada mañana**,
**aviso de cada plan** y **cumpleaños**. Se guardan al tocarlos, sin botón, y **son del
dispositivo, no de la cuenta**: viven en `push_subscriptions` (`notify_daily`,
`notify_events`, `notify_birthdays`, todas `true` por defecto), una fila por navegador.

- `PATCH /api/push` los cambia, solo en la fila del propio usuario, y contesta 404 si ese
  navegador no está dado de alta (el interruptor vuelve atrás: no miente).
- `GET /api/push` los devuelve por `endpoint`; `estadoDeAvisos()` (`lib/push.ts`) elige el de este
  navegador. El alta (`POST`) no los toca, así que volver a activar conserva lo elegido.
- El cron de las siete aplica `datosSegunPreferencias` (`lib/reminders.ts`) **por dispositivo**:
  sin cumpleaños, el resumen pierde esas frases; sin resumen, queda solo lo de los cumpleaños; con
  los dos apagados no sale nada. El de cada plan filtra por `notify_events`.
- **Aplicado y validado en la base real** (15-10-2026): las tres columnas son booleanos
  obligatorios con valor inicial `true`. La API REST las reconoce y el arnés de RLS pasa
  **211/211** comprobaciones, incluidas las cinco de preferencias por dispositivo.
- **El aviso se reclama después de leer sus destinatarios y suscripciones.** Si falla una
  de esas lecturas, no se consume el aviso y la siguiente ejecución puede reintentarlo.
  Lo comprueba `e2e/unit/envio-avisos.spec.ts`.

## Qué dice el aviso

Desde el 15-09-2026 el aviso **nombra** lo que hay en vez de contarlo. El texto lo
escribe `src/lib/reminders.ts` —fuera de la ruta del cron, para poder probarlo sin
levantar nada, con sus 27 unitarios en `e2e/unit/reminders.spec.ts`—:

- El **título es el día**: "Martes 15".
- Un solo plan se dice entero: "Fisio, a las 11:00."
- Varios van en lista con la hora entre paréntesis: "Fisio (11:00) y Dentista (16:30)."
- Del **cuarto en adelante se cuentan**: "…y 2 más."
- Lo de **todo el día** va primero y no se inventa una hora: "Excursión (todo el día)".
- Las **tareas se cuentan**, no se nombran, y cierran la lista.
- El **cumpleaños abre** el cuerpo y lo que **caduca** va en frase aparte.
- El **cumpleaños de mañana** va justo detrás del de hoy: "Mañana Leo cumple 5 años."
  Basta él solo para que salga el aviso.

La hora se calcula en `Europe/Madrid` y no con `extractTime` de `date-utils`: esa lee
la hora **del que mira**, y quien mira aquí es una función de Vercel que va en UTC.

Y el precio, que se aceptó a sabiendas: **el aviso se lee en la pantalla de bloqueo**,
así que el título de un plan se ve sin desbloquear el teléfono. Desde el 27-12-2026 cada
dispositivo puede pedir lo contrario con un cuarto interruptor, **«Ocultar lo que dicen»**
(`push_subscriptions.hide_content`, `false` por defecto). Con él, el resumen, el aviso de un
plan y la prueba llegan como «Farpi / Tienes un recordatorio de Farpi.», **sin `tipo`** (el
emoji ya dice si es un cumpleaños) y con la misma `url`. Lo aplica `cargaDelAviso`
(`src/lib/reminders.ts`) en los tres envíos; sus unitarios están en `reminders.spec.ts` y
`prueba-avisos.spec.ts`. **La columna está en `schema.sql` y falta aplicarla en la base real**:
hasta entonces los dos crons fallan al pedirla. El `alter` está en `docs/project-status.md`,
pendiente «00».

**Cómo se ve** lo decide `public/sw.js`, no el texto. El payload lleva `tipo` (`dia` o
`cumple` o `evento`) y el worker antepone un emoji al título (☀️ el resumen, 🎂 el resumen de
un día con felicitación, ⏰ el aviso de un plan). El título **no lleva «Farpi»**: el icono ya
dice de quién es. Los dos resúmenes llevan `tag` + `renotify`, para sustituir al de ayer si no
se abrió, y la imagen de marca `public/aviso-banner.png` (2:1, la genera `gen-icons.cjs` y no
entra en `PRECACHE`); el de un plan no lleva ni una cosa ni otra: dos planes a la misma hora
se taparían, y a última hora solo importa qué y cuándo. **Lo que no se puede cambiar desde aquí** es el nombre de la página
que algunos navegadores enseñan bajo el título (Chrome en escritorio, o en Android sin la app
instalada): lo pone el navegador. Con la app instalada, o desde Google Play, enseña «Farpi»
en su lugar.

El **badge** —el iconito de la barra de estado de Android— es `icon-badge-96.png`,
monocromo sobre transparente, porque el sistema solo mira el canal alfa y lo tiñe él:
con el icono a color lo que se veía era la silueta de la caja del icono. Lo genera
`node scripts/gen-icons.cjs` y **no** entra en `PRECACHE`, para no invalidar la caché
de todos los móviles por un icono que solo hace falta con red.

## Notas
- iOS soporta Web Push solo si la PWA está **instalada** en la pantalla de inicio (iOS 16.4+).
  En una pestaña normal de Safari no existe `PushManager`, así que la tarjeta de Ajustes
  detecta el caso (`iosSinInstalar()` en `src/lib/push.ts`) y explica cómo añadirla a la
  pantalla de inicio, en vez de decir que el navegador no admite notificaciones.
- Cada dispositivo/navegador genera su propia suscripción; por eso la tabla es por `endpoint`.
- El aviso diario no cuenta las vacaciones como evento del día, igual que
  `selectTodayEvents`: son del calendario, no un plan de hoy.
- El cumpleaños abre el cuerpo del aviso, delante de las tareas y de lo que caduca: es lo
  único de los tres que caduca el mismo día. Se avisa **el día antes y el mismo día**, y
  nada más: el mismo día llega tarde para el regalo (así se olvidó uno el 28-09-2026), y
  avisar con once días de margen a las siete de la mañana no es algo que haya que saber
  hoy en casa. Cuenta lo que el cron sabe: la fecha de nacimiento de quien es de la casa
  y los eventos «cumple» apuntados. Un cumpleaños que no está en ninguno de los dos no
  avisa.
