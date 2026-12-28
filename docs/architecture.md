# Arquitectura

Qué hay montado y por qué está así. Todo lo de aquí habla **en presente**: es lo que vale
hoy. El relato de cómo se llegó a cada decisión —las vueltas, lo que duró un día, lo que se
deshizo al día siguiente— vive en el **cuerpo del commit** que la hizo (`git log`). De una
decisión vieja queda aquí la **regla** y, cuando se descartó algo que volvería a tentar, el
porqué del descarte.

## Objetivo técnico

Mantener Farpi simple: una app web privada, mobile-first, con Supabase como backend base y
sin introducir backend complejo.

## La frontera de datos: demo y Supabase

La decisión central del proyecto. La UI nunca habla con Supabase directamente:

```text
UI / Pantallas
  -> StoreProvider (src/lib/store-context.tsx)   [async: isLoading / error / reload()]
    -> Repos (contrato src/lib/repos/types.ts)
       ├─ supabaseRepos (src/lib/supabase-repos/*)   ← IS_DEMO_MODE = false
       └─ mockRepos     (src/lib/mock-repos.ts)      ← IS_DEMO_MODE = true
            -> src/lib/store/* -> localStorage
```

`StoreProvider` elige implementación según `IS_DEMO_MODE` sin duplicar pantallas. El modo
demo persiste en `localStorage` y sirve de fallback y de entorno de la suite e2e.

- **La detección de modo demo está en un solo sitio**, `src/lib/supabase/env.ts` (URL o anon
  key ausentes o placeholder), y la comparten cliente, servidor, proxy y rutas API. No
  reimplementarla en otra capa.
- **Cada escritura declara qué porciones recarga**: `runMutation(accion, ['tasks'])`. La
  lista de porciones y la regla —declarar también aquello a lo que llegue el esquema por
  `on delete cascade` o `set null`, y no declarar nada si hay duda— viven en el bloque de
  `Porcion` de `store-context.tsx`.
- Una operación nueva se añade **primero al contrato** `repos/types.ts` y después a las
  **dos** implementaciones.
- Las escrituras del store devuelven si se guardaron. Los formularios esperan ese resultado
  antes de cerrar; un fallo conserva el borrador. `useSheetForm` bloquea envíos simultáneos.
  `sincronizacion.ts` mantiene el orden de las escrituras y descarta lecturas obsoletas por
  porción. Un fallo al refrescar después de guardar conserva el resultado de la escritura,
  muestra un aviso distinto y reintenta solo las lecturas pendientes.
- Los getters de colecciones usan `leerTodas`, en `supabase-repos/shared.ts`: reúnen las páginas
  con un orden único y recuento exacto. El tamaño devuelto por el servidor puede ser inferior
  al solicitado; `paginacion.ts` continúa hasta completar el recuento, sin devolver datos
  parciales si una página falla. El historial completo sigue disponible para búsquedas y cuentas.
- El deshacer lo sirve el store (`undoLabel` / `undo()` / `clearUndo()`). Devolver una tarea
  marcada no es solo desmarcarla: si se repite, marcarla no la completa sino que le empuja
  `due_date` a la siguiente vez. `restaurarTarea` compara con el estado anterior y revierte
  solo lo que cambió, para no repetir en la UI la bifurcación que ya vive en el repo.
  Desde el 30-09-2026 cubre también **marcar un ítem de una lista** y **eliminar una tarea, una
  nota o un ítem** (`restaurarMarcaDeItem`, `restaurarTareaEliminada`, `restaurarNotaEliminada`,
  `restaurarItemEliminado`). Lo eliminado no se reinserta —el contrato de los repos solo sabe
  crear— sino que **se crea otro igual** con los mismos datos: cambia el id y un ítem vuelve al
  final de su lista. Solo se ofrece si la operación salió bien: un «Deshacer» colgando de un
  borrado que falló duplicaría el elemento. Un evento suelto eliminado también se
  puede deshacer (`restauraciones.eventoEliminado`, con `borradorDeEvento`); **el de una serie no**:
  `createEvent` no sabe volver a atar una ocurrencia a su grupo, y la perdería. Lo mismo vale para
  una **comida**, un **apunte** y un **presupuesto pedido** (`comidaEliminada`, `apunteEliminado`,
  `pedidoEliminado`, con `borradorDeComida`, `borradorDeApunte` y `borradorDePedido`). El aviso dura 8 s.
- El hook experimental `src/hooks/useFamily.ts` y los stubs sueltos de `src/lib/repos/*`
  (salvo `types.ts`) se eliminaron por obsoletos.

### Modo demo

Archivos: `src/lib/store/` (un módulo por dominio), `src/lib/store-context.tsx` y
`src/lib/family-config.ts`.

Persistencia: clave `farpi_store_v1` en `localStorage`, con `SCHEMA_VER` en
`src/lib/store/persist.ts` (hoy **20**, la de la ciudad del tiempo). Si cambia
la forma de los datos, sube la versión y revisa la migración. Las dos están
exportadas para la suite: lo que un test siembra pasa por `sembrarDemo`
(`e2e/demo.ts`), que lleva la versión de verdad y no un número escrito a mano.

Al estrenar la demo o reiniciarla desde Ajustes, `src/lib/store/demo.ts` copia la
plantilla de `db.ts` y desplaza la agenda, las tareas, el menú y los apuntes al
día local. Los planes cerrados se sitúan en los dos meses anteriores al que
cierra la app al arrancar. La copia se guarda enseguida. Al volver a entrar,
incluso otro día, se recuperan los datos guardados. Las demos antiguas y las
siembras parciales siguen usando la versión 20.

La fecha de estreno (`fechaDeDemo`, opcional) permite que el primer día llueva
de 16 a 19 en Madrid y coincida con la reunión de las 18:30. Los días siguientes
se calculan con `previsionDeDemo`. Si hay una previsión de ejemplo guardada,
esta tiene prioridad. Playwright y los dos scripts de capturas fijan
`NEXT_PUBLIC_DEMO_FIJA=1` para usar la plantilla del 17 de junio de 2026.

El mock debe comportarse lo más parecido posible a Supabase:

- Datos siempre filtrados por `family_id`.
- Borrado de hijo con `child_id = null` en eventos y documentos.
- Comidas sin duplicados por familia, fecha y slot.
- Invitaciones separadas de miembros reales.
- Lo que en la base hace una clave ajena, el mock lo imita a mano: el `on delete cascade` de
  una familia y el `on delete set null` de una partida o de una persona, en `store/family.ts`
  y en `budgets/`.

## Supabase

Usos: Auth, PostgreSQL y Row Level Security. **Ya no guarda archivos**: el bucket privado de
documentos se borró el 27-08-2026 y los archivos viven en el Google Drive de quien los sube
(ver "Documentos en Google Drive").

Estado: proyecto creado y esquema aplicado; UI conectada por `src/lib/supabase-repos/` (un
módulo por dominio, igual que el mock); auth, invitaciones por magic link y roles operativos.
La última pasada de `node scripts/validate-rls.mjs` dio **206/206** (30-09-2026), con
`fixed_entry_overrides` dentro. El historial de cada validación está en
`docs/supabase-validation.md`, que es donde vive.

`mapFamily` (`src/lib/supabase-repos/family.ts`) normaliza un `meal_slots` ausente a "las
cuatro franjas". Para producción ya no hace falta, pero es lo que permite desplegar código
antes que SQL, que es el orden en el que pasan las cosas aquí.

### El esquema es un solo archivo

Todo está en **`supabase/schema.sql`**: tablas, restricciones, índices, triggers, funciones,
RLS y RPCs. Aplicado sobre un proyecto vacío deja una base idéntica a la de producción.

Se aplica a mano por el SQL Editor. **No hay CLI de Supabase enlazada, y es a propósito**:
local y producción apuntan al mismo proyecto, así que un `db push` distraído escribiría
sobre los datos de una familia de verdad.

Hasta el 26-08-2026 esto eran 21 migraciones numeradas (`001…021`) más un `all_in_one.sql`
generado por concatenación. Se aplastaron porque el historial había dejado de ayudar: para
saber qué valores admitía `events.kind` había que abrir tres archivos y seguir dos
`drop constraint`. Las 21 siguen en git, en el commit anterior al aplastado.

El precio del aplastado, dicho claro: el archivo nuevo **no se ha aplicado nunca a un
proyecto vacío**. Su equivalencia con la base real está comprobada objeto por objeto
—tablas, columnas, restricciones, índices, triggers, funciones, policies y grants, todos
cuadran— pero no ejecutada de punta a punta. Quien levante un proyecto de cero es quien lo
confirmará.

**Para cambiar algo**: se edita `schema.sql` *y* se aplica el `alter` suelto en el SQL
Editor. Las dos cosas, o el archivo miente. Después, `node scripts/validate-rls.mjs`, y se
anota la pasada en `docs/supabase-validation.md`. El trozo suelto sale de
`git diff supabase/schema.sql` y **no se guarda como un `.sql` aparte**: copiar en un segundo
archivo un `create or replace` que ya está en `schema.sql` es mantener dos veces lo mismo, y
las dos veces que se hizo se desincronizó. Lo único que `schema.sql` no sabe contar son los
backfills de datos; si aparece uno, va suelto a `supabase/datos/` con su fecha.

### La regla de RLS

> Un usuario solo puede ver, crear, editar o borrar datos de las familias a las que
> pertenece como miembro en `family_members`.

- `my_family_ids()` es `security definer` con `set search_path = public`.
- `family_members` **solo tiene policy de `select`**: ni insert, ni update, ni delete.
  `Admin gestiona miembros` (`for all`) se sustituyó primero por `Admin inserta miembros`
  (`for insert`), y esa se retiró porque dejaba a un admin meter en su familia una fila con el
  `user_id` que quisiera, sin invitación y sin que la otra persona se enterase. Entrar, cambiar
  de rol y salir van los tres por RPC.
- El perfil se edita con `update_family_member_profile` (RPC `security definer`), que
  restringe los campos a `display_name` y `color` y deja hacerlo a uno mismo o a un admin de
  esa familia. Sustituye a `update_my_family_profile`, que solo dejaba editarse a uno mismo.
- Las policies de `family_invites` para UPDATE incluyen `using` **y** `with check`.
- `families` **no tiene policy de `delete`**: cerrar una familia va por RPC.
- `month_plans` y `month_plan_lines` son las únicas tablas de contenido con policy de solo
  `select`, para nadie y en ningún caso (ver "Finanzas").
- `storage_connections` tiene RLS activada y **ninguna policy** (ver "Documentos").

Lo que no cabe en una policy va por RPC `security definer`: `create_family_with_admin`,
`update_family_member_profile`, `remove_family_member`, `update_family_member_role`,
`accept_family_invite`, `delete_family` y las cinco del cierre de mes.

### La regla del último admin

Una familia tiene siempre **al menos un admin**: está prohibido eliminar o degradar al único
que quede. No se implementa con policies —no tienen acceso fácil a recuentos de roles— sino
en las RPCs de gestión de miembros, y `/api/account/delete` bloquea borrar la cuenta si eso
dejaría una familia compartida sin admin. La UI solo lo refuerza.

- `remove_family_member(p_member_id uuid)` — elimina un miembro; valida que el llamante es
  admin y que el borrado no deja la familia sin ninguno.
- `update_family_member_role(p_member_id uuid, p_role text)` — cambia el rol; mismas
  validaciones.

Las dos son `security definer` con `set search_path = public, auth`.

**Con operaciones a la vez también** (27-12-2026). Contar admins sin cerrojo dejaba un hueco:
dos admins que se degradan a la vez leían cada uno «queda otro» antes de que el cambio del otro
estuviera confirmado, y la familia acababa sin ninguno. Ahora las cuatro RPC que cuentan admins
(esas dos, `delete_family` y `delete_account_families`) empiezan por `select … from families where id = … for update`: la
segunda llamada espera a la primera, y como en plpgsql cada consulta toma una foto nueva en READ
COMMITTED, el recuento de después del cerrojo ya ve lo que hizo la otra. Es una sola fila y una
transacción corta; lo que se bloquea mientras tanto es escribir filas nuevas que apunten a esa
familia, unos milisegundos. Lo comprueba `scripts/validate-rls.mjs` (§13 bis) lanzando las dos
degradaciones en paralelo cinco veces.

### Borrar la cuenta

Es lo único que no tiene vuelta atrás y que no hace un admin sobre otros sino cada cual sobre sí
mismo, así que tiene tres partes que no se negocian:

- **Se enseña antes qué pasa**, con los datos del servidor (`GET /api/account/delete`, con el
  cliente del usuario y su RLS) y no con el store, que solo tiene la familia activa: qué familia
  se borra entera y con qué dentro, de cuál sales y cuántas personas se quedan, cuál lo impide
  (eres la única admin de una compartida) y que los archivos de tu Drive se quedan allí. La regla
  que decide cada familia es `accionAlBorrarCuenta` (`src/lib/borrado-cuenta.ts`), espejo de la RPC.
- **Se confirma escribiendo el correo de la cuenta**, y la ruta lo vuelve a comprobar: un doble
  toque se da sin leer y una llamada suelta no debe borrar nada. **No es autenticación**: quien
  tiene la sesión abierta sabe el correo. No se pide la contraseña otra vez, ni un código, a
  propósito (es la decisión de mantener el acceso como está); el riesgo que queda es el de un
  dispositivo con la sesión abierta en manos de otro, y la defensa es cerrar sesión en los
  dispositivos compartidos.
- **Se hace en una transacción**: `delete_account_families(p_user_id)`, `security definer`, solo
  para la service role. Bloquea las familias de esa persona (en orden de id, para que dos borrados
  no se esperen en círculo), comprueba **todas** antes de tocar nada, borra aquellas en las que está
  sola y la saca de las compartidas. Después la ruta borra la cuenta con la API de admin. Si eso
  falla, la persona ya no está en ninguna familia y la cuenta sigue; reintentar es seguro, porque
  la RPC no encuentra nada que hacer. Sacarla de las compartidas **dentro** del cerrojo es lo que
  impide que el otro admin se degrade justo entre la comprobación y el borrado.

Hasta el 27-12-2026 la ruta leía, comprobaba y borraba familia a familia con el cliente de
servicio: sin cerrojo, y con la primera familia ya borrada si fallaba la segunda.

Desde el 28-12-2026 la RPC deja además **sin dueño** las fichas de documentos que subió esa
cuenta en las familias que siguen, y borra las invitaciones **hechas a su correo** en cualquier
familia: eran los restos identificables que la página `/borrar-cuenta` no podía nombrar. Y la
ruta, antes de borrar la cuenta, **retira el permiso de Drive también en Google**, como hace
«Desconectar» (la fila de `storage_connections` ya se iba sola, `on delete cascade`, pero el
permiso seguía vivo en la cuenta de Google). Si Google no contesta, se borra igual.

### Invitaciones

Entrar en una familia va por `accept_family_invite(p_invite_id uuid)`, que:

1. Verifica que el usuario está autenticado.
2. Busca la invitación y comprueba que es **para su email**.
3. Comprueba que no lleva más de **30 días** esperando. Lo que abre la familia no es el
   enlace del correo —ese lo caduca Supabase en unas horas— sino el `invite_id` de la URL de
   vuelta, y esa URL se puede guardar.
4. Comprueba que la cuenta es **anterior a la invitación, o que nació de ella**
   (`invited_at`). Cotejar el correo da por hecho que tener la cuenta prueba tener el correo,
   y eso lo decide un interruptor del panel de Supabase: con «Confirm email» apagado, quien
   viera un `invite_id` podía registrarse con el correo ajeno.
5. Comprueba que la cuenta ha **aceptado los Términos** vigentes (`terms_acceptances`). La
   pantalla de la invitación los pide antes de llamar a la RPC; esto es la cerradura.
6. Crea el `family_member`, marca la invitación como `accepted` y devuelve el `family_id`.

**Quién ve las invitaciones: solo los administradores** (28-12-2026). Hasta entonces la policy
de lectura dejaba a cualquier miembro ver los correos de todas las invitaciones de su familia,
también las aceptadas y canceladas, aunque la interfaz solo enseñara las pendientes. Ahora la
policy es de admins y `MembersList` no las pinta a quien no gestiona. **Y no se borran solas**:
caducar a los 30 días no es borrarse. Una invitación aceptada, cancelada o caducada se queda con
su correo mientras exista la familia; se va al borrar la familia o la cuenta de la persona
invitada. Una limpieza periódica está propuesta y sin decidir (ver `project-status.md`).
`inviteUserByEmail` crea además la cuenta de la persona invitada antes de que acepte, y si la
invitación se cancela esa cuenta se queda sin usar.

Canal de entrega: **magic link** vía `admin.auth.admin.inviteUserByEmail` en `/api/invite`,
con `redirectTo` a `/auth/callback?invite_id=...`.

`/auth/callback` es una **página de cliente**, no un route handler, y no es un detalle menor:
los enlaces de invitación devuelven la sesión en el **fragmento** de la URL
(`#access_token=…`, flujo implícito), y el fragmento nunca llega al servidor. Resuelto en
servidor, la invitación se perdía en silencio y el usuario quedaba autenticado pero fuera de
la familia. La página atiende los dos flujos —fragmento y `?code=` de PKCE— y avisa cuando el
enlace ha caducado o ya se usó.

**La sesión del fragmento no se abre sola, se ofrece** (23-09-2026). Unos tokens en una URL
los puede escribir cualquiera, así que abrirlos al llegar dejaba a quien pulsara un enlace
preparado dentro de la cuenta de otro, sin notarlo, y lo que subiera después —el DNI
incluido— caía en la familia de quien preparó el enlace. Ahora el fragmento solo vale en un
enlace de invitación (`invite_id`), la pantalla enseña **con qué correo** se va a entrar y hay
que pulsar «Entrar». El alta, la contraseña olvidada y Google no pasan por ahí: vuelven por
PKCE, que solo canjea el navegador que lo pidió, y el cliente de `@supabase/ssr` rechaza por
su cuenta un fragmento con tokens. La invitación no puede ir por PKCE porque la manda el
servidor, y por eso es la única que necesita esta puerta. Las condiciones están en
`sesionDeInvitacion` (`src/lib/peticiones.ts`), con sus unitarios.

### Cerrar una familia

Una familia se puede eliminar, con dos reglas:

- **Solo un admin de esa familia.** Ser admin de otra no sirve, igual que en el resto de RPCs
  de miembros.
- **Nunca la última que te queda.** Farpi siempre trabaja *dentro* de una familia —`AppShell`
  resuelve una activa antes de pintar nada—, así que quedarse sin ninguna no es un estado del
  que la app sepa volver. Para dejarlo todo está borrar la cuenta, que sí se lleva las
  familias donde estabas solo. Cuando no se puede, el sheet lo dice: la ausencia del botón
  sin explicación era justo lo que no se entendía.

Con más gente dentro **sí se puede**, y es deliberado: manda el admin, como en todo lo demás.
Lo que hace la interfaz es contar lo que se lleva por delante —"3 personas, 12 eventos y 4
documentos"— en el segundo paso del borrado, en vez de un genérico "se borrará todo". El
resumen lo arma `selectFamilySummary` en `src/lib/selectors.ts`. El botón que confirma nombra la
familia («Sí, borrar «Casa» con todo»): la acción y su destino, en el mismo sitio.

Cerrar una familia, borrar la cuenta y cerrar sesión son **tres cosas distintas** y se dicen
distintas: cerrar sesión solo sale de este dispositivo (y está en el menú de la cuenta, no en
Ajustes); cerrar una familia la borra para todos sin tocar tu cuenta; borrar la cuenta te saca
de Farpi y se lleva las familias donde estabas sola.

Va por RPC `delete_family(p_family_id uuid)`, `security definer`, porque esas dos
comprobaciones no caben en una policy. Lo demás se va solo, por el `on delete cascade` de las
tablas que cuelgan de `families`; el mock lo imita a mano en `store/family.ts`. **Los
archivos de los documentos no se tocan**, por lo mismo que en `/api/account/delete`: están en
el Drive de quien los subió y son suyos. Lo que se va con la familia es la ficha, y el sheet
lo avisa antes.

## Superficie de seguridad fuera de la base de datos

El arnés de `scripts/validate-rls.mjs` cubre RLS, RPCs e integridad: la base de datos, y nada
más. Lo que queda por encima —las rutas API y el callback de correo— no lo ve, y se revisa a
mano.

- `/api/invite` usa la service role para el tope y para mandar el email; la invitación se inserta
  con el cliente del usuario (RLS) y antes comprueba que quien llama es admin de esa familia.
  Tiene **tope de diez invitaciones en 24 horas por quien invita**: el registro está abierto y
  crear una familia te hace admin de ella, así que sin tope la ruta era un amplificador de
  correo abierto a internet, y lo que se arriesga es la reputación del dominio y con ella los
  correos que la familia sí espera. Se cuenta por persona y no por familia, porque las
  familias se crean gratis, y **en `invite_sends`**, una fila por correo mandado, con RLS y
  sin ninguna policy: la lee y la escribe solo la ruta, con la service role. Se contó sobre
  `family_invites` hasta el 23-09-2026, y ahí no se sostiene: quien invita es admin de esa
  familia y puede borrar sus invitaciones, cambiarles la fecha o cerrar la familia y
  llevárselas en cascada. La service role pasa a hacer tres cosas en esta ruta: contar,
  apuntar el envío y mandar el correo.
- `/api/account/delete` aplica la regla del último admin, con cerrojo y en una transacción (ver
  «Borrar la cuenta»). **Ya no borra archivos**: desde que
  viven en el Drive de quien los subió son suyos, y usar el permiso que dio para guardar
  papeles de la familia para vaciarle el Drive no es lo que autorizó. Se va la ficha, con la
  familia; la conexión se va en cascada al borrar el usuario.
- `/api/documents/*` son las rutas de los documentos. La regla que las sostiene: **primero**
  se comprueba con el cliente del usuario (RLS) que puede ver la ficha, y **solo después** se
  usa el cliente de servicio para leer el token del dueño. Al revés serían una puerta a los
  documentos de cualquier familia.
- `/api/push` se apoya en la policy de `push_subscriptions`: un upsert con el endpoint de
  otra persona no puede robar su suscripción porque el `using` de la policy no deja tocar
  filas ajenas. Admite **diez dispositivos por cuenta** (27-12-2026): cada fila es una dirección
  que el cron visita a diario; volver a guardar una que ya es tuya no cuenta.
- **Los registros no llevan contenido de la familia, enlaces ni secretos**: el motivo del fallo
  (el mensaje de Postgres o del proveedor), un id como mucho y, de una dirección de push
  rechazada, solo el host. Lo que queda por vigilar: un mensaje de Postgres de una restricción
  puede citar el valor que la incumple.
- `/api/cron/reminders` se protege con `CRON_SECRET`, y el proxy la deja pasar sin sesión a
  propósito.
- `/api/salud` queda **fuera del `matcher` de `src/proxy.ts`**: lo que vigila a Supabase no
  puede pasar por la pieza que puede estar colgada.
- **Las rutas que escriben rechazan lo que venga de otra web** (`deOtroSitio` en
  `src/lib/peticiones.ts`). Lo paraba el `SameSite=Lax` de las cookies de Supabase, que es una
  defensa prestada: el día que una cookie pase a `None`, `/api/account/delete` queda a un
  `fetch` ajeno. Se mira `Sec-Fetch-Site` y, si no viene, el `Origin` contra el `Host`; sin
  ninguna de las dos se deja pasar, porque eso no es un navegador y sin navegador no hay
  cookie que viaje sin querer. Un `GET` no entra: la vuelta de Google al conectar Drive es
  cruzada y tiene que pasar, y lo que la protege es el `state`. `requiereSesion` **exige** la
  petición como argumento para que la comprobación no se pueda olvidar en la ruta siguiente.
- El proxy (`src/proxy.ts`, que en Next 16 exporta `proxy()`) manda al login todo lo que no
  sea público. Las rutas públicas son una **lista blanca a mano**, `PUBLIC_ROUTES` en
  `src/lib/supabase/middleware.ts`; `/api/cron/*` pasa por prefijo, no por la lista.
- `?next=` del callback pasa por `safeNextPath`: solo rutas de la propia app. Sin eso, un
  enlace de correo legítimo podía acabar en otra web justo después de iniciar sesión. **No
  basta mirar el principio de la cadena**: el navegador borra tabuladores y saltos de línea
  antes de interpretar una URL, así que se limpian esos tres caracteres y la ruta se resuelve
  con `new URL` contra un origen inventado — decide el navegador, que es quien va a
  interpretarla.

**Un detalle que se paga caro:** sin sesión, el proxy contesta 307 a `/auth/login` antes de
que la ruta llegue a devolver su 401, y `fetch` sigue el redirect, así que lo que ve quien
llamó es un 200 con el HTML del login. Un `res.ok` no basta para dar por buena la respuesta;
hay que mirar `res.redirected`. Está resuelto en `src/lib/supabase-repos/api-farpi.ts`, por
donde pasan todas las llamadas de la UI a rutas propias.

Las rutas que llama la UI **cortan al principio si `IS_DEMO_MODE`**: sin esa guarda, el modo
demo intenta hablar con Supabase y la suite e2e se cae. La del cron no lo necesita porque solo
la invoca Vercel. Una ruta API nueva que la UI vaya a llamar tiene que hacer lo mismo.

### Cabeceras

Seis en `next.config.ts` para todas las rutas, **CSP** y **HSTS** incluidas (la de HSTS la
pone además Vercel por su cuenta; está escrita porque era el único control que vivía en la
plataforma y no aquí). La CSP estuvo meses aparcada por un motivo que sigue siendo cierto
—Next inyecta scripts en línea y una CSP mal puesta rompe producción sin avisar en local—, y
por eso lleva `'unsafe-inline'` en `script-src`: **no para un XSS en línea**, pero sí cargar
scripts de otro dominio, `<object>`, el iframe, reescribir `base`, enviar un formulario fuera
y hablar con cualquier servidor que no sea Supabase. `connect-src` se arma con la URL real del
proyecto, no con un comodín, y abre `www.googleapis.com` por la subida directa a Drive.

Se prueba **contra el build servido** (`npm run build && npm run start`), no contra
`npm run dev`, que no sirve lo mismo: recorriendo las rutas a la escucha de
`securitypolicyviolation`, y dos veces —con credenciales reales, que prueba el `connect-src`
de Supabase, y con un build en modo demo, que es el único que deja entrar en las pantallas con
sesión sin credenciales—.

No hay `dangerouslySetInnerHTML` ni `eval` en todo el código.

**El camino a una CSP sin `'unsafe-inline'` en los scripts está preparado, no aplicado**
(27-12-2026). La política se arma en `src/lib/csp.ts`, la de hoy y la estricta con la misma
función; la estricta solo cambia `script-src` a `'self' 'nonce-…' 'strict-dynamic'`. Con
`CSP_ESTRICTA=ensayo`, el proxy genera un nonce por petición y la manda como
`Content-Security-Policy-Report-Only`: el navegador la evalúa y avisa, y no bloquea nada. Next
lee el nonce de esa cabecera de la petición y se lo pone a sus scripts (lo hace
`get-script-nonce-from-header.js`, que mira la normal y, si no hay, la de solo informe). Lo que
cuesta aplicarla: el nonce exige renderizar en cada petición, y las páginas que hoy se generan al
construir (la portada, las legales) se quedarían sin él. Los estilos quedan fuera del ensayo:
React y Tailwind escriben atributos `style`, que no admiten nonce. El procedimiento, en
`docs/produccion.md`.

Y **el build corta si producción arranca en modo demo**. El fallback sin credenciales es
correcto en local y en un preview; en producción es la app entera abierta sin sesión —el proxy
deja pasar todo en modo demo— sirviendo datos de mentira y aparentando funcionar, que es la
clase de avería que nadie mira.

### La copia de seguridad, cifrada

La copia sale del store en el navegador y **se cifra allí** (27-12-2026): PBKDF2-SHA-256 con
600.000 vueltas y sal aleatoria, y AES-256-GCM con la cabecera como datos autenticados
(`src/lib/copia-cifrada.ts`, WebCrypto y nada más). La clave la elige quien descarga, no es la
contraseña de Farpi, no se guarda y no viaja: si se olvida, la copia no se abre, y eso es lo que
la hace útil en un pendrive perdido. Una clave equivocada y un archivo tocado dan **el mismo
error**, a propósito. Se eligen categorías (la familia, las personas y las invitaciones van
siempre, porque son a quién apunta lo demás) y se ve el recuento antes de descargar. **Sin cifrar
sigue existiendo, pero hay que elegirlo**, y se dice que el archivo queda legible en la carpeta de
descargas y en la nube que la sincronice. Fuera, siempre: tokens de Drive, suscripciones push y
secretos (el store no los tiene, y los tests lo miran sobre el archivo descargado). El camino de
vuelta sin app es `scripts/descifrar-copia.mjs`, que carga el mismo módulo; el formato está en
`docs/project-status.md`.

### Lo que dicen los avisos con el móvil bloqueado

Por defecto, el título del plan y los nombres: es lo que hace útil un aviso. Cada dispositivo
puede pedir **«Ocultar lo que dicen»** (`push_subscriptions.hide_content`), y entonces el resumen,
los cumpleaños, el aviso de un plan y la prueba dicen lo mismo: «Tienes un recordatorio de
Farpi», sin el emoji del tipo, que ya cuenta algo. Lo decide `cargaDelAviso`
(`src/lib/reminders.ts`), por el que pasan los tres envíos. El contenido de un push ya viaja
cifrado de punta a punta (el servidor de push no lo lee): esto es para la pantalla.

### Cerrar sesión

`signOut` **lanza si no ha cerrado**. Sin red, Supabase no revoca la sesión y, a propósito, no
borra la local; durante meses la app se iba a la portada igual y la sesión seguía abierta. Ahora
`useCerrarSesion` dice que la sesión sigue abierta y el mismo botón reintenta. Al salir bien:
se vacían las páginas cacheadas por el service worker, se borra lo que es de la cuenta en el
navegador (la familia activa, el borrador de un documento, el día tocado en Inicio; lo que es del
dispositivo, como el idioma, se queda; `src/lib/sesion-local.ts`) y se avisa a las demás pestañas
por `BroadcastChannel`, que recargan hacia la portada. `AppShell` además mira, al volver a una
pestaña, si la cuenta de la cookie sigue siendo la misma; si no, recarga: cubre los navegadores
sin `BroadcastChannel` y el cambio de cuenta por un enlace de invitación abierto en otra pestaña.

### Documentos privados (propuesta, sin hacer)

Hoy **toda la familia ve todos los documentos**: la policy de `select` de `documents` es por
familia, y la ficha lo dice («Quién puede verlo»), junto a «De quién es», que se leía como si
fuera lo mismo. Si un día se quieren privados, lo que hace falta, por capas:

- **Base**: una columna `visibility text not null default 'familia' check (visibility in
  ('familia', 'solo_yo'))` y la policy de `select` con `visibility = 'familia' or created_by =
  auth.uid()`; las de `update` y `delete`, igual. El `default` deja todo lo que hay como está.
- **API**: `/api/documents/[id]/file` ya comprueba la ficha con el cliente del usuario antes de
  usar el token del dueño, así que un privado ajeno daría 404 sin tocar la ruta. Hay que mirar
  el aviso de caducidad del cron (va con la service role y contaría papeles privados de otro).
- **Copia**: solo llevaría los privados de quien la descarga, que es lo que ya hace el store.
- **Interfaz**: un selector en el sheet («Toda la familia» / «Solo yo») y una marca en la tarjeta.
  Y decidir qué pasa con un privado al borrar la cuenta de quien lo subió (hoy la ficha se queda
  para la familia).

## Documentos en Google Drive

Los archivos de los documentos **no los guarda Farpi**: viven en el Google Drive de quien los
sube. La familia no se entera —los ve igual, en la misma pantalla— y **conectar hace falta
para subir, no para mirar**.

### La segunda frontera

`src/lib/repos/types.ts` es la frontera de la interfaz. Esta es otra, distinta y más abajo, y
**solo de servidor**:

```text
                    Repos (frontera de la interfaz, navegador)
                      └─ documents → /api/documents/*
                                        ↓ (solo servidor)
              DocumentStorageProvider (src/lib/document-storage/types.ts)
                └─ googleDrive (google-drive.ts)
                   [futuro: dropbox (App folder), oneDrive (Microsoft Graph)]
```

La regla que la mantiene pequeña: **el proveedor es solo el disco**. No sabe qué es una
familia, no decide quién puede leer y no toca la base. Quien manda sigue siendo la RLS. Añadir
Dropbox u OneDrive es implementar la interfaz, registrarla en `document-storage/index.ts` y
añadir el valor al `check` de `documents.storage_provider`. Esa columna existe con un solo
valor a propósito: es la que hace que el contrato se use de verdad
(`getProvider(doc.storage_provider)`) en vez de quedar de adorno.

### Proxy para leer, directo para subir

- **Leer**: nadie habla con Drive salvo el servidor. Cuando otro miembro abre un documento,
  Farpi usa el token guardado del **dueño**, se trae el archivo y lo sirve por
  `/api/documents/[id]/file`, aplicando el control de acceso de siempre.
- **Subir**: el navegador manda los bytes **directamente a Google**, a una dirección de un
  solo uso que abre el servidor (`/api/documents/upload-session`). No es una excepción
  caprichosa: una función de Vercel corta el cuerpo de la petición muy por debajo de los
  20 MB que admite un documento, así que proxiar la subida sería bajar el tope del producto. Y
  quien sube es el dueño del Drive, que es el caso en el que el proxy no compra nada.

**La ficha no puede cambiar de disco, y la puede editar cualquiera de la casa.** Son dos
piezas y van juntas. `storage_owner` se comprueba en el `insert` —solo se presta la llave de
uno— y su inmutabilidad, junto con la de `storage_path` y `storage_provider`, la sostiene el
trigger `trg_document_storage_inmutable`, porque una policy no puede comparar con la fila
anterior: `with check` solo ve la nueva. El hueco que cerraba era poder poner a nulo el dueño
de un papel ajeno y dejarlo sin abrirse para toda la casa —no se lleva nada, con `drive.file`
el token de quien mira no ve lo que subió otro, pero es sabotaje que la RLS no veía—.

**Y el trigger tiene una excepción, que no es un descuido.** `documents.storage_owner` es
`on delete set null` contra `auth.users`, y Postgres ejecuta esa acción referencial como un
**update** sobre `documents`: entra por el trigger. Sin la excepción, borrar la cuenta de
quien subió papeles a una familia que le sobrevive —dos adultos, los dos admin, uno ha
subido— se cae entero con un 500 permanente. El trigger deja pasar ese caso y **solo** ese,
y lo reconoce por de dónde sale y no por quién lo pide: que el dueño anterior ya no exista en
`auth.users`, un estado que nadie puede fabricar porque nadie puede borrarle la cuenta a
otro. El detalle está comentado en `schema.sql`, junto a la función.

**Y una segunda excepción, del 28-12-2026**: poner a nulo el dueño cuando ese dueño **ya no es
miembro de la familia del documento**. Es lo que hacen `remove_family_member` y
`delete_account_families` al sacar a alguien, y es lo que impide que volver a invitarle reactive
en silencio el acceso a sus archivos: la ficha se queda sin dueño y para volver a tener el
archivo hay que subirlo otra vez, que es la forma consciente de volver a compartirlo. Un miembro
no puede usarla contra un papel de alguien que sigue en la familia: el trigger mira la
pertenencia, no quién lo pide.

Estuvo todo en una sola policy `for all` con el `with check` del dueño, y **eso rompía el
renombrado**: Postgres aplica el `with check` a la fila nueva de cualquier escritura, y la de
un renombrado sigue llevando dentro el dueño de quien subió el papel, así que nadie podía
editar la ficha de un documento ajeno. Ahora son cuatro policies. Si alguien quita el trigger,
el `update` sin `with check` de dueño vuelve a dejar señalar el Drive de un tercero, esta vez
editando en vez de insertando.

### El permiso prestado

- Scope **`drive.file`** y ninguno más: solo los archivos que crea esta app. Es un scope **no
  sensible**, así que Farpi no pasa por la verificación de Google ni por la auditoría CASA.
  Cambiarlo por `drive` o `drive.readonly` mete el proyecto en un proceso de semanas.
- Los tokens viven en `storage_connections`, **cifrados** (AES-256-GCM, `DOCS_TOKEN_KEY` en
  Vercel), en una tabla con RLS activada y **ninguna policy**: solo entra el service role desde
  una ruta API. Dar `select` al dueño parece inofensivo y no lo es — la CSP lleva
  `'unsafe-inline'` en los scripts y por tanto no para un XSS en línea, que con esa policy se
  llevaría un refresh token. Para saber si hay conexión está `/api/documents/providers`.
- Refresco perezoso, con un minuto de margen antes de caducar. Se hace por adelantado y no
  ante un 401 porque el 401 llega a mitad de una descarga ya empezada.

### Cuando se cae

`invalid_grant` no es un fallo pasajero: el permiso se revocó, o caducó. Se marca `revoked_at`
y **no se borra nada**, ni la conexión ni las fichas ni el archivo.

- A quien intenta abrir se le dice con nombre: «lo subió Marta y su almacenamiento ya no está
  conectado». Sin el nombre el aviso no se puede resolver, porque no dice a quién avisar.
- Al dueño le vuelve a salir el botón de conectar, y al reconectar todo revive: los
  identificadores de archivo no cambian.
- Es distinto de que el dueño borre el archivo en su Drive (`archivo_no_esta`), que no tiene
  arreglo desde la app. Los dos mensajes son distintos a propósito.
- **Quitar a un miembro de la familia corta el acceso a sus archivos en esa familia**, y no en
  las demás donde siga. Lo comprueba el servidor antes de cada lectura, verificación o borrado
  (`sigueEnLaFamilia` en `contextoDeAlmacen`, causa `dueno_fuera`), y la RPC deja la ficha sin
  dueño. Las dos cosas a propósito: la comprobación funciona aunque el esquema aún no tenga la
  RPC nueva, y la ficha sin dueño hace que una reinvitación no lo reactive. El sheet lo avisa
  antes con el recuento de documentos que se quedarán sin poder abrirse. Hasta el 28-12-2026 la
  lectura solo miraba que **quien pide** fuera de la familia, así que la familia seguía usando el
  permiso de quien ya se había ido.

### Borrar un documento: dos acciones

Hasta el 28-12-2026 «Eliminar» quitaba la ficha y llamaba a `files.delete` en el Drive de quien
lo subió, **lo pidiera quien lo pidiera**: cualquier miembro borraba para siempre, sin pasar por
la papelera, un archivo de la cuenta de Google de otro. Ahora son dos:

- **Quitar de Farpi** (cualquiera de la familia, `DELETE /api/documents/[id]`): solo la ficha.
- **Eliminar también de mi Google Drive** (solo quien lo subió, `?archivo=1`): primero el
  archivo, **a la papelera** (`trashed: true`, recuperable), comprobando antes que es de esa
  familia; después la ficha. Si Google falla, no se quita nada y se dice por qué, así que no se
  pierde la referencia. Si el archivo ya no estaba, se sigue. La ruta devuelve 403 a quien no es
  el dueño: que la interfaz no ofrezca el botón no protege el archivo.

En la demo no hay Drive y las dos quitan la ficha.

### Publicación en Google

La pantalla de consentimiento tiene que estar **"In production"**. En **"Testing"**, Google
caduca los refresh tokens a los **7 días** y solo deja entrar a las cuentas de la lista de
prueba: las dos cosas rompen el sistema en silencio y con retraso. Con solo `drive.file` no
hace falta verificación para publicarla.

## Textos legales y aceptación de los Términos

Desde el 28-12-2026. `/terminos`, `/privacidad` y `/borrar-cuenta` se reescribieron **desde el
código**: cada afirmación tiene detrás un sitio del repositorio, y lo que no está acreditado (las
garantías de cada transferencia, por ejemplo) no se afirma, se ofrece a quien lo pida. Si cambia
el código, se revisa la página; la lista de qué sale de dónde está en los comentarios de cada una.

**Están escritos para el caso de hoy: un proyecto personal, gratuito y sin actividad
económica.** Si un día hay ingresos —de pago, publicidad o cualquier contraprestación, también
indirecta— cambian cosas de fondo y no se arreglan con una frase: la información del artículo
10 de la LSSI, el régimen de consumo del TRLGDCU (información previa, desistimiento,
confirmación en soporte duradero), las cláusulas de responsabilidad y, probablemente, el papel
de Farpi frente a los datos.

**La aceptación** es un acto y queda apuntada:

- Al registrarse con correo, el botón «Crear cuenta» con el aviso y sus enlaces a la vista y la
  casilla de la edad (18) marcada. `signUp` manda `terms_version` en los metadatos y el trigger
  `record_signup_terms` (sobre `auth.users`) lo apunta con la hora del servidor.
- Quien entra con Google, por una invitación o tenía cuenta de antes, en la pantalla
  `AceptarTerminos`, que pone delante `PuertaDeTerminos` (en `(app)/layout.tsx` y el onboarding)
  y el callback de la invitación antes de `accept_family_invite`. Escribe la RPC `accept_terms`.
- La tabla `terms_acceptances` guarda cuenta, versión, fecha y vía, **nada más** (ni IP ni
  dispositivo). Cada cuenta lee las suyas y nadie escribe a mano: no hay policy de escritura.
- La puerta **deja pasar si la consulta falla**: la cerradura de verdad son
  `create_family_with_admin` y `accept_family_invite`, que no funcionan sin la aceptación. Una red
  caída no puede dejar a una familia fuera de su casa.
- `TERMS_VERSION` (`src/lib/legal.ts`) es la fecha de edición. Cambiarla hace que **todas** las
  cuentas tengan que volver a aceptarlos; solo con cambios relevantes.
- En la demo, la clave `farpi_demo_terminos`: sin ella cuenta como aceptado, para que la suite no
  tenga que aceptar en cada test.

## Las personas: quién hay en la casa y de quién es cada cosa

### Con cuenta y sin cuenta

La frontera de la app no es adulto/niño, es **con cuenta / sin cuenta**. `family_members`
cuelga de `auth.users` con `user_id not null`: para estar ahí hace falta correo, cuenta y
sesión, y de esa tabla dependen `my_family_ids()`, las policies y la regla del último admin.
Una abuela que recoge a los niños los martes no tiene nada de eso y sin embargo hay que poder
asignarle cosas.

Por eso **los adultos sin cuenta van en `children`** con `kind = 'adulto'`. `children` es ya
la tabla de las personas de las que la familia lleva registro: nombre, color, asignación por
`child_id` en eventos, tareas y documentos, y sus triggers de integridad entre familias. Se
descartó tocar `family_members` —habría metido mano en la tabla de la que cuelga toda la
seguridad para no ganar nada— y se descartó una tabla nueva, que duplicaría policies, triggers
e integridad para lo mismo.

El precio es que la tabla se llama `children` y guarda abuelos. Se paga a gusto: renombrarla
arrastraría claves ajenas, policies y triggers de media base.

En Ajustes son tres grupos dentro de "Personas" —**Adultos con cuenta** (se invitan por
correo), **Adultos sin cuenta** (se añaden con un nombre y un color) e **Hijos**—, y en
"asignar a" los adultos van juntos, con cuenta o sin ella: a la hora de asignar algo da igual
quién entra en la app. Los dos primeros se llamaron "Adultos" y "Otros adultos": nombrar la
frontera es más largo y dice lo que hay, mientras que "otros" dejaba a la abuela como un
adulto de segunda sin explicar por qué está en otra lista.

Quién eres se sabe por `currentMember` del store, que compara los miembros con
`members.getCurrentUserId()` del contrato de repos (en demo, siempre `u1`). Es para reconocer
tu fila, no para decidir permisos: eso lo sigue haciendo la RLS.

### Asignación de eventos, tareas y documentos

Un evento, una tarea o un documento puede pertenecer a **toda la familia**, a **un miembro
adulto** o a **un hijo**, nunca a dos a la vez. Se modela con dos columnas nullables,
`child_id` y `member_id`, y un `check` que impide que ambas estén rellenas. Lo mismo vale para
quién pagó un gasto en Finanzas, que reutiliza ese par: así valen el mismo `AssigneePicker`,
los mismos triggers de integridad entre familias y la misma lectura —los dos a null es "de la
casa", que es el caso normal y no un hueco sin rellenar—.

No se unificaron en una sola columna porque son conceptos distintos: un miembro tiene cuenta y
entra en la app; un hijo es alguien de quien la familia lleva registro. Los hijos guardan su
color en la base; los miembros lo reciben por su posición, en `src/lib/assignees.ts`, que es
la única fuente de ese cálculo para que el color sea el mismo en Ajustes, calendario y
documentos.

Las tareas llegaron las últimas y son donde más falta hacía: en una casa compartida la
pregunta de una tarea es "¿quién la hace?". Guardan además `completed_by`, porque
`completed_at` decía cuándo pero no quién.

Al eliminar a un miembro, sus asignaciones pasan a ser de toda la familia
(`on delete set null`); el mock lo imita en `store/family.ts`. Una persona borrada suelta su
`child_id` o su `member_id` en **seis tablas**, y si es un miembro con documentos, los papeles
que están en **su** Drive dejan de abrirse, porque el permiso prestado se va con ella.

### Los colores de persona

`PERSON_COLORS` (`src/lib/constants.ts`) son **catorce en dos bandas de claridad**: ocho de
adulto y seis de niño. Ese archivo es la fuente de verdad; lo que hay que saber aquí es cómo
está construida:

- **Los grupos se separan por claridad, no por tono.** Adultos en L\* 30-45, niños en L\* 71-88,
  y la franja L\* 52-62 se esquiva: ahí ni el blanco ni la tinta llegan a 4,5:1 encima del
  color, así que no cabe un grupo entero. De ahí sale el reparto de texto: los ocho de adulto
  llevan blanco (el peor, Ladrillo, 5,42:1) y los seis de niño llevan tinta (el peor, Canela
  clara, 6,92:1).
- **Los adultos no se reparten por género.** Estuvieron divididos en "cinco de hombre" y "tres
  de mujer", y esa cuota obligaba a elegir tonos para rellenarla en vez de por cómo se
  distinguen. La app no sabe de géneros —no hay campo para eso— así que la paleta tampoco: los
  ocho son sobrios y se ofrecen igual a cualquiera. Con ese cambio salieron Rosa fuerte y
  Mostaza oscura, y entraron Pizarra (`#536270`) y Ciruela (`#6B3F6D`).
- **No son todos cálidos, a propósito.** Azul (`#4A6C8C`), Verde bosque (`#3D5C42`), Pizarra y
  Ciruela rompen la regla de "solo tierras y ocres": con ella, quien busca "el azul" no lo
  encontraba. Respetan la banda de claridad de los adultos, así que no cuestan contraste. No
  es la versión intermedia que se descartó en su día: aquella era fría **entera**, porque el
  criterio era aguantar el daltonismo. Ese criterio sigue retirado.
- Ninguno es el `FAMILY_COLOR` ni el verde de la app, y ya **ninguno se le parece**: la que se
  confundía con el amarillo de familia era Mostaza oscura, y el adulto más cercano ahora es
  Cuero, a ΔE00 37. Queda un roce medido y de otra clase: Coral claro a ΔE00 8,3 de la
  terracota de marca. No compiten en pantalla —un punto de persona no se pone al lado de un
  botón—, pero está anotado.
- **Lo que cuesta**: once parejas de noventa y una quedan por debajo de ΔE00 15 (eran doce).
  La más cercana es Calabaza clara con Canela clara, a 5,71, las dos de niño; entre adultos,
  Azul con Pizarra a 7,40 y Vino con Granate a 7,71.
- **Quitar un color de la lista no toca lo guardado.** `memberColor` devuelve el que la persona
  tenga, sea de la paleta o no, y `ColorPicker` simplemente no lo marca como elegido. Ya pasa
  con el `#FBC4DC` de Ana en los datos de demo, que no está en la lista desde hace dos paletas.

`e2e/unit/assignees.spec.ts` vigila lo que se puede vigilar sin meter CIEDE2000 en el
repositorio: que no se repitan, que ninguno sea el `FAMILY_COLOR` ni el verde de la app, y que
la inicial de cada uno llegue a 4,5:1 con el color de texto que le toca. Los recuentos
—catorce, ocho y seis— viven en comentarios y no en `expect`: lo que hay que sostener es la
regla, no cuántos colores haya.

Dos funciones que centralizan el resto, las dos en `assignees.ts`:

- **`textColorOn()`** decide el color del texto encima de un color de dato: blanco o la tinta
  de siempre, el que más contraste dé. Antes iba en blanco a pelo y encima de media paleta no
  se leía —sobre el amarillo de "toda la familia" daba 1,67:1—, y la paleta no lo puede
  arreglar sola: la claridad varía por necesidad, así que hay colores oscuros y claros en la
  misma lista.
- **`eventColor()`** da el color con el que se pinta un evento: el propio del evento, si no el
  de quien lo lleve, y si no hay nadie el `FAMILY_COLOR` amarillo. Está centralizado porque
  cuando el cálculo estaba copiado en cada pantalla, Inicio se quedó sin el último escalón y
  los eventos de toda la familia salían sin marca.

El patrón visual de una etiqueta de persona es `.etiqueta-persona` + `fondoDePersona`: **el
color va de fondo y el nombre en tinta**, que es para lo que los seis colores de hijo están en
L\* 71-88.

**«Familia» va siempre sobre el mismo fondo neutro** (`surface`, 27-12-2026), y el color propio de un
plan, si lo tiene, en una **marca aparte**: un punto delante del título (`data-marca-plan`). Lo calcula
`coloresDelPlan()`: `etiqueta` es el color de la persona o `null`, y `marca` el del plan cuando no es el
de la etiqueta. Hasta entonces la etiqueta de «Familia» se pintaba con el color del plan y salía de un
color distinto en cada fila, como si fueran personas distintas.

### Ausencias: vacaciones y descansos

Unas vacaciones **no son una entidad aparte**: son un evento de varios días asignado a una
persona. Reutilizan las policies, la asignación y la integridad entre familias, así que la
única diferencia es `kind = 'vacaciones'` y que `end_at`, que en un evento normal marca la
hora de fin, aquí marca el último día.

Eso obligó a cambiar una suposición repartida por el calendario: que un evento vivía en un
solo día. Los sitios que comparaban `start_at` con el día usan ahora `eventCoversDay`
(`src/lib/events.ts`), que pregunta si el evento cubre esa fecha. Las comparaciones se hacen
sobre cadenas `yyyy-MM-dd`, no sobre `Date`, para no arrastrar líos de zona horaria.

**Vacaciones y descansos son lo mismo para el calendario: quién no está.** Los dos son
`isAbsence`, y ninguno de los dos **sale entre los días de la agenda**: ocupan días seguidos y se
repetían en todos, así que un descanso de tres días eran tres filas con el mismo texto. Desde el
27-12-2026 van en su propio bloque encima de los días, cada periodo una vez (`ausenciasDeLaAgenda`), y en
«Por persona» dentro del grupo de cada uno. Desde el 28-12-2026 el bloque se llama como el de debajo del mes,
**«Vacaciones y descansos»**, y va **una línea por persona**: el nombre una vez y cada periodo en una pastilla
que dice solo sus fechas («17–18 jun», `fechasDeAusencia`), con el tipo en el icono y la frase entera en el
nombre accesible. Una fila por periodo con la frase entera repetía el nombre en cada descanso, y en un móvil
no cabían dos pastillas largas por renglón.

Tampoco son un plan de hoy. Un evento de rango queda **fuera** de la lista de eventos, de los
planes de hoy (`selectTodayEvents`) y del recordatorio diario: estar de vacaciones no es un
plan que haya que recordarle a nadie a las siete de la mañana. Esa regla estuvo escrita de
cuatro maneras por la app y dos de ellas solo apartaban las vacaciones, así que al entrar el
descanso y el festivo nadie volvió a mirarlas y los dos se colaban en Inicio y en el correo de
las siete, donde un festivo se anunciaba como "tenéis 1 evento". Ahora es **una sola**:
`isPlan(event)` en `src/lib/events.ts`, lo contrario de `isRangeKind`, y el cron arma su
filtro contra Postgres con la misma lista (`RANGE_KINDS`).

Y no se les pide título, ni a ellas ni a los descansos: el tipo ya dice lo que son, y exigir un
nombre era exigir que alguien se inventara un texto para poder guardar. El campo sigue ahí
porque "Playa con los abuelos" vale la pena, pero es opcional y `eventTitleOr` pone el nombre
del tipo al guardar. Un plan sí lo exige.

**Cuando no queda nadie se dice una vez y en amarillo.** Un día en el que **todos los adultos
con cuenta** están fuera y por lo mismo lleva una sola franja en `FAMILY_COLOR`, no una por
persona. La lógica está en `familyAbsenceKind` (`src/lib/events.ts`) y sus tres reglas son
deliberadas:

- **Solo `members`**, los adultos con cuenta. No los adultos sin ella ni los hijos: es quien
  tiene un trabajo del que librar, y es la lista que la familia mantiene al día porque da
  acceso a la app. Contando a los hijos, el día dejaría de ser de la familia en cuanto uno
  tuviera colegio, que es casi siempre.
- **Dos como mínimo.** Con un solo adulto, «todos los adultos» es él y cada vacación suya se
  volvería amarilla: el color pasaría a decir «de la casa» cuando sigue siendo de una persona.
- **Del mismo tipo.** Uno de vacaciones y otro descansando no se resumen en una palabra; ese
  día se queda con sus franjas de siempre.

No nace de una idea estética sino de un fallo: la celda pinta dos franjas como mucho, así que
con tres adultos de vacaciones el mismo día la tercera no se pintaba. El día cuya respuesta es
la más simple —«aquí no hay nadie»— era el que peor se leía. Los extremos del tramo no son los de
**un evento**: aquí el tramo lo forman las vacaciones de varias personas, que empiezan y acaban
cada una por su lado, así que hay que preguntar si el día de al lado también es de la casa. Lo hace
`franjasDeLosDias` (`src/lib/ausencias.ts`), que `MonthGrid` llama con todos los días de la rejilla:
la celda solo conoce el suyo.

**`Availability` es la fuente de los nombres**, y sustituye a `VacationLegend`. Una ausencia
sale **una vez**, con nombre escrito, icono según la clase (palmera o taza) y su estado en
palabras: "de vacaciones hasta el 28 ago" si ya ha empezado, "del 3 al 9 sept" si no, "descansa
hoy" o "descansa mañana" si es de un día. Hasta el 27-12-2026 era el único sitio desde el que se
editaban; ahora también se abren desde el detalle del día, la franja de Semana y Día y la agenda. El
bloque **no colapsa** con la rejilla aunque se planteó: la rejilla contesta «¿qué día es este?» y el
bloque «¿quién y hasta cuándo?».

**Dónde se dice el periodo entero** (27-12-2026). Una ausencia se dice igual en el detalle del día, la
agenda y los nombres accesibles: tipo y fechas, «Vacaciones del 15 al 21 de junio», «Descansa el 17 de
junio»; el mes una vez si no cambia y el año solo si cruza de año (`periodoDeAusencia`). En la vista Día
basta con hasta cuándo, «Vacaciones hasta el 21 de junio» (`finDeAusencia`). La fila que lo dice es
`FilaAusencia`, la del detalle del día y los resultados del buscador, y la fila entera abre la ausencia; en
el bloque de la agenda, la pastilla de `AusenciasDePersona`.

El tramo del que habla el bloque es **exactamente** el que se pinta: el mes en modo mes —no sus
seis filas, desde que la rejilla no presta días de fuera—. Contar las seis filas hacía que el
bloque anunciara un descanso del 3 de septiembre mirando agosto, sin ningún día pintado que lo
respaldara.

### Cumpleaños

**Un cumpleaños de la casa no es un evento.** Se pensó en crearlos como eventos recurrentes al
guardar la fecha de nacimiento, y se descartó: habría que darlos de alta, borrarlos al borrar a
la persona, arrastrarlos al cambiar la fecha y decidir qué se hace con los años ya pasados. Un
cumpleaños **se deduce** de un dato que ya estaba guardado en Ajustes, así que es dato derivado
(`src/lib/birthdays.ts`), como "lo que falta en cada lista": nada que mantener y nada que se
desincronice. La consecuencia, y es a propósito: no se puede editar, ni asignar, ni tiene hora,
ni sale en el calendario. Se cambia donde se cambia la persona.

Solo lo tienen los **hijos y los adultos sin cuenta**, que son los que llevan `birth_date`. Los
miembros con cuenta no: añadirlo obliga a tocar el esquema en producción y la RPC del perfil.

**Y el de la abuela sí es un evento.** Para la abuela, un primo o el amigo del cole no hay
ninguna ficha de la que deducir nada, y la única alternativa era darles de alta como persona
—con su color, asignables y saliendo en todos los selectores de "de quién es esto"—, que es
meter en la familia a quien solo queremos felicitar. La salida es `kind = 'cumple'`:

- **El tipo manda sobre la recurrencia.** Un cumpleaños es anual por definición, así que el
  sheet no enseña el selector de repetición: guarda la serie de veinte años (`ANOS_DE_CUMPLE`)
  con la misma maquinaria que los festivos. Preguntar "¿hasta qué año?" al apuntar el
  cumpleaños de la abuela es trabajo administrativo.
- **Día completo, un solo día, de nadie.** Ni hora ni asignación: el color significa "de quién
  es esto" en el resto de la app, y un cumpleaños de fuera no le toca a nadie en particular. Lo
  fija la base con `events_cumple_de_un_dia`.
- **El año de nacimiento es opcional** (`events.birth_year`). De la abuela se sabe; del amigo
  del cole, casi nunca. Lo único que cambia es si Inicio dice "cumple 77 años" o "hoy es el
  cumple de X". **La etiqueta del campo no lo dice** («Año de nacimiento», sin «(opcional)») desde el
  24-12-2026: con ese añadido se partía en dos a 390 px y descuadraba la fila del día; vacío ya dice que
  es opcional y guardar no se apaga por él. (Ese día se quitó el campo entero y se volvió a poner el
  mismo día: los cumpleaños nuevos salían sin edad.) Va en la fila y no se deduce de `start_at` porque la
  serie arranca en el año en curso: la fecha dice el día que se celebra, no el día que nació.

**Los dos orígenes se juntan donde se leen y se separan donde se corrigen.** En Inicio son lo
mismo (`cumplesDeLaCasa`), y en la pantalla de Cumpleaños también —para quien mira son un
nombre y un día—, pero cada fila lleva a su origen: la del apuntado abre ahí mismo el sheet del
calendario en edición y la del de casa lleva a su ficha en Ajustes (`?seccion=familia`). Se
dejó sin tocar cuando nació la pantalla, con el argumento de que corregir era cosa del
calendario; no aguantó, porque ir al calendario obliga a acertar el mes en el que cae el
cumpleaños, que es justo el problema por el que existe la lista. **Editar una serie anual
edita la serie entera** (30-09-2026): nombre, persona, año de nacimiento y día, cada fila en
su año (`updateYearlySeries`). Hasta entonces se editaba solo «el de este año», que dejaba el
nombre o el día viejos en los otros veinte y el error salía el año siguiente; corregir un
cumpleaños nunca es «solo este año». Vale también para un «cada año» cualquiera, y se decide en
`updateEvent` del store (`isYearlySeries`: las filas caen el mismo día del año). Una serie
semanal sigue editándose de una en una. Borrar sí pregunta por la serie entera.

Un cumpleaños **no cuenta como plan del día** (`isDigestPlan`): sin esa distinción salía dos
veces en la misma pantalla de Inicio, arriba como celebración y debajo como una cita más.

**En la lista de Cumpleaños no hay punto de color.** Es la única pantalla donde se quitó, y por
lo que se ve mirándola entera: en doce meses de cumpleaños los de la casa son cuatro o cinco, y
el resto —la abuela, el amigo del cole— no tienen color y llevaban el punto en gris. Una
columna de treinta puntos grises con cuatro de color no dice de quién es cada fila: dice que hay
una decoración. El color de una persona sigue donde sirve, que es donde hay que distinguirla de
cosas que no son personas: los planes de Inicio y la agenda del calendario.

**El nombre va primero y entero** (27-12-2026), en la lista y en el bloque de Inicio: la fecha
y la edad bajan a una segunda línea (en Inicio, el día va encima). Iban en la misma fila que el
nombre, y a 390 px «Cumpleaños de la abuela Marisa» se cortaba justo en lo único que había que
leer.

**El de hoy y los que vienen se leen distinto.** El de hoy abre la tarjeta de hoy, con la tarta
y el color de la persona; los siguientes van en su bloque, con catorce días de ventana
(`DIAS_AVISO_CUMPLE`). Es lo único de Inicio que **caduca el mismo día** —una cita se recupera
por la tarde, un cumpleaños visto a las once de la noche ya no se felicita— y por eso el aviso
de las siete lo pone delante de las tareas y de los papeles que caducan, y solo felicita **el
mismo día**: avisar con antelación no es recordar un cumpleaños, es adelantarlo.

**La asimetría, asumida a propósito**: el cumpleaños de fuera se ve en el calendario y el de
casa no. Es explicable —en el calendario está lo que se apunta, y el de casa no está apuntado en
ninguna parte— y la alternativa era peor: si el apuntado tampoco se viera ahí, no habría dónde
corregirlo ni borrarlo.

## Finanzas: el modelo del mes

La sección tiene más esquema que ninguna otra, y casi todo lo que parece una decisión de
pantalla está sostenido por la base. Va aparte por eso.

### Cuatro piezas y una sola palabra «presupuesto»

"Presupuesto" en una casa española son dos cosas: lo que te puedes gastar al mes en la compra y
el papel que te pasa el fontanero. Cada pieza contesta una pregunta distinta:

| Tabla | En pantalla | Dónde | Contesta |
|---|---|---|---|
| `fixed_entries` | **Fijos** | pestaña «Fijos» | ¿con cuánto contamos y qué está comprometido? |
| `fixed_entry_overrides` | El importe de un fijo **en un mes** | pestaña «Este mes» | ¿y el mes que salió distinto? |
| `budgets` | **Partidas** | «Fijos», y plegadas en «Este mes» | ¿me estoy pasando en lo que sí controlo? |
| `expenses` | **El día a día** (una fila, un **apunte**) | pestaña «Este mes» | ¿qué ha pasado este mes? |
| `quotes` | **Presupuestos** | pestaña «Presupuestos» | ¿cuánto va a costar esto que aún no hemos hecho? |

Así «presupuesto» significa **una sola cosa** en toda la app: lo que cuesta algo que todavía no
has hecho. Las cuatro primeras no se tocan entre ellas salvo `expenses.budget_id`, que es
opcional; `fixed_entry_overrides` no es una pieza más, cuelga de `fixed_entries`.

**Las palabras son de casa y no de banco.** La lista se llama «El día a día» y su fila es un
**apunte**; no «movimientos», que nadie llama así a lo que acaba de apuntar. Y a la compra no se
le pone un «tope» sino una **partida**: «tope» nombra solo el techo —lo que **no** puedes
pasar— y hacía que la pantalla se leyera como una advertencia incluso a primeros de mes, con las
barras vacías, mientras que «partida» nombra la cosa entera, que es lo que la fila enseña (178
de 250, y 72 por delante). La sección se llama **Finanzas** y no «Presupuestos» por lo mismo: si
el contenedor se llamara igual que una de sus piezas, las otras parecerían estar de prestado.

Las cuatro pestañas son **«Este mes», «Estadísticas», «Fijos» y «Presupuestos»**: cuatro
nombres con la misma forma gramatical, que es lo que hace que una barra se lea como las partes
de una cosa y no como cuatro ocurrencias. «Estadísticas» y no «Evolución» porque *evolución*
promete una **tendencia**, y con cuatro meses de datos no hay ninguna que enseñar sin mentir
—que es la misma razón por la que dentro se descartó la estacionalidad—. Se pierde algo y
consta: «Este mes» se queda corto en cuanto se navega a agosto, y lo cubre la tarjeta de debajo,
que dice el mes con su nombre grande.

**La barra es un segmentado, y los cuatro rótulos van en tinta.** Fue una caja blanca con borde
y la pestaña activa en `primary-strong` maciza —el último verde relleno que quedaba en la app—;
hoy es **canal gris (`surface`) y la activa como una tarjeta blanca con sombra**, que dice «estás
aquí» sin pintar nada de color. Y los cuatro en tinta, no el activo en tinta y los demás en gris,
que es lo que haría cualquier barra de pestañas: no llega, porque `muted` (#6E6861) sobre
`surface` (#F0EDE8) da **4,24:1**, por debajo del 4,5 que pide un texto de 13 px, y con
`hairline` de canal tampoco (4,40:1). Lo que separa al activo del resto es la tarjeta y el peso
de la letra — que además es exactamente lo que hace un segmentado de iOS.

**Lo que se renombra es lo de fuera, nunca lo guardado.** `budgets` sigue llamándose `budgets`
aunque en pantalla sean «partidas», `expenses` sigue siendo `expenses` aunque sean «apuntes», el
`check` `expenses_ingreso_sin_tope` conserva su nombre viejo y las claves internas de las
pestañas siguen siendo `resumen` y `plantilla`. Renombrar obliga a migrar una base en
producción con datos de una familia a cambio de una palabra. Lo que sí bajó al código fueron los
conceptos —`resumenPartidas`, `apuntesDelMes`, `abrirPartida`, `guardarApunte`— para no traducir
mentalmente en cada archivo. `MovementKind` se queda en inglés, que es un nombre correcto para
«gasto o ingreso».

La ruta fue `/finanzas` hasta que pasó a **`/finances`** con un **308 permanente** en
`next.config.ts` —permanente porque no se va a deshacer, y para siempre porque no hay forma de
saber qué marcadores siguen ahí—. El redirect salta **antes** del control de sesión del proxy.
Lo que sigue en español es la lógica: `src/lib/finanzas.ts`, `useFinanzasState`, `CuentaDelMes`,
`CadaMesPanel`, el rótulo «Finanzas» y la categoría de documentos `'finanzas'`, que es un valor
guardado en la base.

### El dinero va en céntimos

**Todo en `integer`.** Ni coma flotante —0,1 + 0,2 da 0,30000000000000004, y un céntimo de más
convierte "llevas 300,01 de 300" en un presupuesto incumplido— ni `numeric`, que llegaría a
JavaScript como cadena. El texto tecleado lo convierte `parseAmountToCents`
(`src/lib/finanzas.ts`) en **un solo sitio**, y lo llaman los dos lados de la frontera: si el
mock y Supabase convirtieran cada uno por su cuenta, "12,50" acabaría valiendo distinto según el
modo. El formato se escribe a mano en vez de con `Intl.NumberFormat`, que mete un espacio duro
cuya forma cambia con la versión de ICU: el mismo importe tiene que leerse igual en un test y en
un móvil.

**Los importes llevan siempre sus dos decimales** (`formatCents`). El formato corto se comía el
`,00` y de uno en uno era mejor —una partida se pone en euros enteros y «400,00 €» hace leer dos
ceros que no dicen nada—, pero en una columna donde conviven «400 €», «74,70 €» y «1.234,56 €»
la coma cae en sitios distintos en cada renglón y las cifras dejan de compararse de un vistazo,
que es para lo que están puestas una debajo de otra. `formatCentsCorto` se queda para los dos
sitios donde el importe no es una cifra que se compare: los rótulos de dentro de los gráficos,
redondeados al euro porque a 9 px «1.234,56 €» mide más que la columna de un mes, y el tope del
validador («Como mucho 1.000.000 €»), que es un techo y no dinero de nadie.
Por lo mismo, **toda la pantalla va en `tabular-nums`** (27-12-2026): con cifras proporcionales,
un «1» es más estrecho que un «8» y la coma bailaba aunque los decimales fueran los mismos.

**La cuenta del mes dice en qué mes estás.** Una píldora junto al título: «En curso» en el
salmón de hoy, o «Cerrado» en gris con un candado cuando el mes tiene copia; y en un mes ya
pasado el saldo habla en pasado («Gastado ese mes», «Quedó ese mes»). **La frase sigue a la
píldora** (27-12-2026): el mes en curso cerrado a mano decía «Cerrado» arriba y «queda este mes»
debajo, como si siguiera abierto; ahora dice «queda este mes, ya cerrado». Lo decide
`fraseDelSaldo` (`lib/budgets/cuenta.ts`), que no toca la cuenta ni el cierre: solo las palabras. Antes, enero y el mes en
curso se leían igual, y lo que cambia entre los dos es justo si las cifras todavía se mueven.

### La plantilla y los meses cerrados

El problema que resuelve: `fixed_entries` y `budgets` eran «una cifra que vale hasta que se
cambie», lo que contesta muy bien «¿cómo va este mes?» y no contesta en absoluto «¿cómo fue
enero?» — subir el alquiler de 800 a 850 en marzo hacía que enero también dijera 850. En cuanto
la sección sirve para llevar el control de una casa, un pasado que se reescribe solo no es un
pasado.

**La regla, entera, en una línea:** si el mes tiene copia, manda la copia; si no y el mes no ha
terminado, refleja la plantilla.

El orden importa y no es el obvio. Escrito al revés —preguntando primero «¿ha terminado el
mes?»— no había manera de cerrar un mes antes de tiempo: la copia quedaba guardada y la pantalla
seguía enseñando el espejo.

```
«Fijos» — LA PLANTILLA             «Este mes» — UN MES CONCRETO
  ingresos fijos                      espejo, si es el mes en curso
  gastos fijos          ──copia──▶    copia congelada, si ya terminó
  partidas                            ──────────────────────────────
                                      el día a día (apuntes)
```

- **Las partidas viven en la plantilla.** Una partida es exactamente lo mismo que un fijo —una
  cifra de la plantilla— solo que en vez de gastarse sola se va llenando. Colgando de «Este mes»
  obligaba a contestar qué significaba cambiar una a mitad de mes; en la plantilla no hay nada
  que contestar. En «Este mes» se siguen viendo, con su barra, que es donde tienen sentido.
- **El mes en curso es espejo y no copia, y eso es deliberado.** Se valoró congelarlo también el
  día 1 —lo más literal de «no se puede alterar»— y se descartó por dos casos que pasan de
  verdad: quien monta la app a mitad de mes se habría quedado con una foto vacía imposible de
  rellenar, y quien se equivoca al dar de alta un fijo habría cargado con el error treinta días.
  Congelar sirve para que el pasado no se mueva, no para que el presente no se pueda arreglar.
- **Lo que se congela es el plan, no el día a día.** En un mes cerrado no se editan los fijos ni
  las partidas —eso es el plan— y **sí se apunta, siempre**: la vida llega tarde y los 40 € del
  29 de septiembre tienen que caber en septiembre aunque se apunten el 2 de octubre.
- **La partida se pone una vez, no una por mes.** Se valoró una fila por categoría y mes
  —permitiría "en diciembre gastamos más"— y se descartó: obliga a "abrir septiembre" cada
  treinta días, que es el trabajo administrativo que esta app existe para no pedir. Cambiarla
  vale desde ya para el mes en curso y no toca lo apuntado ni los meses cerrados.

### Un fijo puede valer otra cosa en un mes suelto

La limpieza son 120 € al mes, pero hay meses de 150 y meses de 90, y ninguna de las dos salidas
que había servía: cambiar el fijo sube la referencia y con ella **todos** los meses abiertos, así
que la casa pierde el «esto suele costar 120», que es el dato entero por el que se pone un fijo;
y apuntar la diferencia en el día a día mezcla un recibo con la compra y deja «Gastos fijos»
diciendo lo que no fue.

Son dos cifras y dos sitios: **la referencia vive en `fixed_entries` y se toca en «Fijos»; el
mes vive en `fixed_entry_overrides` y se toca en «Este mes»**. La tabla guarda **solo lo que se
sale de lo normal** —un mes sin fila vale lo que diga la plantilla—, que es la misma forma que
tienen las excepciones de una recurrencia, y por eso no hace falta «abrir septiembre»:
septiembre existe cuando alguien lo ajusta y no antes.

```
fixed_entries          Limpieza · 120 €/mes          ← la referencia, no se mueve
fixed_entry_overrides  Limpieza · 2026-09 · 150 €    ← solo los meses que se salen
                       Limpieza · 2026-11 ·  90 €
```

**Es un ajuste de un mes y no una vigencia.** Poner 150 en septiembre no toca octubre: octubre
vuelve solo a los 120. Se valoró el «de aquí en adelante» —que además arreglaría de otra manera
lo de que subir el alquiler reescriba los meses abiertos— y se descartó por dos cosas: el caso
de la casa es justo el que le da nombre a esto (un mes sale más y el siguiente menos, sin que la
referencia cambie nunca), y una vigencia obliga a decidir qué pasa hacia atrás, que es una
pregunta que aquí no hay que contestar.

**Se aplica en un solo sitio**, `plantillaDelMes`, que es por donde pasan todas las cifras de un
mes: la cuenta, el desglose, la serie y el reparto lo heredan sin saber que existe. Un mes
cerrado **no lo mira** —su copia ya guardó el importe que tuvo, ajuste incluido, porque
`close_month_copy` copia el `coalesce`— y ahí está la razón de que un ajuste puesto hoy no pueda
mover un mes que ya terminó. Cuando un mes lleva ajuste, `FijoDelMes.referenciaCents` trae la
cifra de la plantilla y la pantalla escribe «suele ser 120 €» debajo del nombre; el resto de las
veces va a `null`, porque sin ajuste no hay dos cifras que contar.

El sheet que lo edita es `AjusteDelMesSheet`, de un solo campo, que pregunta por **este** mes,
ofrece volver a la referencia si ya hay ajuste y lleva a «Fijos» de un toque para cuando lo que
ha cambiado es lo de todos los meses. Se descartó un selector de «solo este mes / siempre»
dentro del sheet del fijo: convierte un formulario en dos, y quien se equivoca de opción no se
entera hasta un mes después.

### El cierre

**Nadie cierra nada a mano.** Lo hace la RPC `close_previous_month`, y la llaman dos sitios que
no se coordinan: el cron diario (`/api/cron/reminders`, que ya pasaba por ahí todos los días) y
la propia app al arrancar, si ve que falta el mes pasado. Las dos son idempotentes
(`insert ... on conflict do nothing`) y la de la app solo se intenta cuando falta, así que los
otros treinta días del mes no cuesta ni un viaje. Son **dos** llamadas y no una porque cada una
tapa el agujero de la otra: el cron puede fallar o llegar tarde, y hay familias que abren la app
el día 1 antes de que el cron pase. Y se ejecuta **todos los días**, no solo el 1: la RPC solo
mira el mes anterior, así que el día 2 no hace nada; un `if (día === 1)` haría que un cron caído
esa madrugada perdiera el mes entero sin que nadie se enterase.

Son **cinco funciones en escalera**, porque cada una responde a una pregunta distinta:

| Función | Qué decide | Quién la llama |
|---|---|---|
| `close_month_copy` | nada: copia y punto | nadie de fuera (`execute` revocado) |
| `close_month` | solo meses **terminados** | el cron (`service_role`) |
| `close_previous_month` | el mes anterior, y tu familia | la app al arrancar |
| `close_month_now` | no futuros, y tu familia | el botón de cerrar ya |
| `reopen_month` | solo el mes **en curso**, y tu familia | el botón de deshacer |

Las dos primeras llevan el `execute` **revocado** de `public`, `anon` y `authenticated`:
Postgres lo concede a `public` por defecto en cada función nueva, y sin ese `revoke` cualquiera
podría congelarle el mes a cualquier familia con la plantilla equivocada. `close_month_copy` es
la peligrosa de verdad, porque no tiene ninguna guarda de fecha.

- **Solo se cierra el mes anterior, nunca más atrás.** Si el cron estuviera caído tres meses,
  copiar la plantilla de hoy en enero escribiría unos números que puede que en enero no fueran
  esos. Un mes sin cerrar se ve —la tarjeta lo dice— y se puede arreglar; un mes cerrado con
  datos inventados, no.
- **Y solo se copia lo que ya existía antes de que el mes acabara.** La regla anterior dejaba un
  hueco de un mes por el que se colaba justo lo que venía a evitar: agosto se cerró el 1 de
  septiembre copiando unas nóminas y unos recibos creados ese mismo día 1, y acabó diciendo que
  entraron 3.130 € que nadie vio. `close_month_copy` filtra por `created_at` contra el primer
  instante del mes siguiente (`existiaEnElMes` en `budgets/plantilla.ts` hace lo mismo en el mock), y **si
  había plantilla pero nada de ella estuvo en ese mes, no cierra**: el mes se queda en
  `sin-plan`, que suma cero y lo dice.
- **El cierre a mano existe, y es un atajo, no una tarea.** Como el mes en curso es espejo, no se
  puede dejar preparado un cambio «para el mes que viene»: subir el alquiler el 20 de septiembre
  lo mete también en septiembre. Con «Cerrar mes» se congela el día que se dé por terminado y a
  partir de ahí la plantilla solo mira al siguiente. **Si nadie lo toca, el mes se cierra solo
  igual.** Se descartó la versión obligatoria —el mes no pasa hasta que alguien lo cierra— por lo
  de siempre: es la tarea administrativa que esta app existe para no pedir, y en una casa la haría
  quien llegara antes, por los dos.
- **Deshacer, solo mientras el mes siga siendo el de hoy.** `reopen_month` es lo que permite
  ofrecer el cierre anticipado sin miedo a un toque de más. Un mes terminado no se reabre jamás:
  si el pasado se pudiera reabrir, no estaría cerrado, y todo lo demás sobra.

**El relleno de los meses viejos se hizo una vez, el día que se aplicó.** Cerrar con la plantilla
de hoy todos los meses terminados que tuvieran algún apunte era correcto **ese día y solo ese
día**, porque la plantilla no había cambiado desde que se puso. La misma sentencia un mes más
tarde habría escrito números inventados. Está en `schema.sql` como un `do $$ ... $$` idempotente
y ahí se queda, como registro de lo que se hizo.

### Poner un mes a cero, y lo que no tiene vuelta

`empty_month` existe porque la regla del `created_at` evita el próximo mes inventado pero no
arregla el que ya se guardó. **Vacía el plan y deja la cabecera**, y esa es toda la sutileza: si
borrara la cabecera —lo que hace `reopen_month`— la app vería «falta el mes pasado» en la
siguiente carga y lo cerraría otra vez con la plantilla de hoy. Una cabecera sin líneas dice las
dos cosas que hay que decir —ese mes está cerrado, y de él no se guardó nada— y se queda quieta.
Los apuntes **no** se tocan: lo que se vacía es el plan.

**No tiene vuelta atrás desde la app, y el esquema decía que sí.** Con la cabecera puesta,
`close_month_copy` se sale por su `insert … on conflict do nothing` seguido de
`if v_filas = 0 then return false`, sin escribir nada; y la UI no ofrece nada, porque un mes
pasado con copia vacía falla las tres condiciones de `CierreDelMes`. Recuperarlo es cosa del SQL
Editor, por dos caminos según lo que haya pasado: borrar la cabecera y llamar a
`close_month_now`, que recopia **solo lo que existía antes de que el mes acabara**, o escribir
las líneas a mano, que es lo único que sirve cuando la plantilla es posterior a ese mes. Darle
salida por la app es una RPC nueva —borrar la cabecera y recopiar en una sola operación— y por
tanto `scripts/validate-rls.mjs` y `docs/supabase-validation.md` detrás.

### Vaciar el día a día de un mes

El otro botón que borra, y **hace lo contrario que el de arriba**: «Poner el mes a cero» quita
el plan y no toca los apuntes; «Borrar los apuntes del mes» (22-09-2026) quita los apuntes y no
toca el plan. Los nombres se parecen lo justo para confundirse, así que cada diálogo dice qué
**no** se lleva.

Nace de que no había salida para un mes llenado mal —una importación del banco que no era— y
borrar cuarenta apuntes de uno en uno no es una alternativa. Va al pie de «El día a día», debajo
de la lista que vacía y junto al enlace que la llena; en `ViewHeader` habría quedado pegado al
`+`, que es el peor sitio para un botón de borrar.

**Vale en cualquier mes, no solo en el de hoy.** Apuntar en un mes cerrado siempre se ha podido
—un mes cerrado congela el plan, no el día a día—, así que corregirlo también. Y **el mes en
curso no se puede «poner a cero»** por el otro camino, porque no tiene copia que borrar: es el
espejo de la plantilla.

Pide confirmación con diálogo, como el cierre, y por el mismo motivo: el doble toque de
`useConfirmAction` vale para deshacer algo que sigue a la vista, y aquí desaparece la lista
entera. El diálogo dice **cuántos son y cuánto suman**, que es lo único que deja darse cuenta a
tiempo de que el mes abierto no era el que uno creía. No hay vuelta atrás y lo dice.

Por debajo es `deleteExpenses(ids)`, una sola escritura con `in` y no una por fila: cuarenta
borrados sueltos pueden quedarse a medias y dejar el mes en un estado que nadie pidió.

### Las dos tablas de la copia

`month_plans` y `month_plan_lines` son las únicas tablas de contenido con policy de solo
`select`: no hay insert, update ni delete para nadie, ni siquiera para el dueño. **Lo que hace
que un mes cerrado se pueda dar por bueno es que la app no pueda reescribirlo.** Quien escribe
es `close_month_copy`.

**Son dos tablas y no una** porque hace falta distinguir «este mes se cerró y no había nada
puesto» de «este mes no se ha cerrado»: con solo las líneas, las dos cosas son cero filas y la
pantalla tiene que decir cosas distintas.

**La copia guarda el nombre y el emoji, no solo el importe.** Borrar la partida «Coche» en abril
no puede dejar a enero con un hueco donde decía «Coche 150 €». Por eso
`month_plan_lines.budget_id` es `on delete set null` y no `cascade`: el enlace sirve para casar
los gastos con su barra mientras la partida exista, y la línea vive sin él.

**Qué se puede tocar lo dice el dato y no un `if` de la vista**: `FijoDelMes.fixedId` lleva el id
del fijo vivo cuando la línea es el espejo y `null` cuando viene de la copia, igual que
`budgetId` en `PartidaDelMes`. Por eso una partida de un mes pasado se abre pero no ofrece
editarse, y una línea de fijo de un mes cerrado tampoco: la línea de la copia **no sabe de qué
fijo salió**.

### Los cuatro estados de un mes

`en curso` (espejo), `cerrado` (copia), `sin-plan` y `por-venir`.

**`sin-plan` no es un fallo, es la respuesta honesta**: de ese mes no se guardó el plan.

**`por-venir`**: hacia delante también se navega, y hasta que se separó, octubre se veía en
septiembre exactamente igual que septiembre, con su «quedan 2.194 €» y ni una palabra que dijera
que ese mes no ha llegado. Ahora sale **a cero mientras esté vacío** —una cifra puesta donde el
resto de los meses llevan un saldo se lee como un saldo, por mucho que la letra pequeña diga que
no lo es— y con aviso y condicional. **En un mes que no ha llegado sí se puede apuntar**: sabes
que en octubre llega el IBI y lo que quieres saber es si octubre cuadra **contándolo**; una tarea
no suma en la cuenta del mes, así que no contestaba la pregunta, y además la puerta ya estaba
abierta y solo escondida, porque el campo de fecha es un `<input type="date">` sin tope. En
cuanto tiene algo dentro, la cifra grande lo cuenta y dice **«apuntado para ese mes»** —ni
«gastado», que hablaría de un mes que no ha llegado, ni un cero con trescientos euros listados
debajo—. Lo que **sigue sin poderse** es cerrarlo: no ha pasado.

**La previsión se pide.** Un enlace en la tarjeta («ver qué quedaría con lo fijo de hoy») abre
las cifras de la plantilla, y entonces sí habla en condicional y vuelven las partidas —sin
previsión no hay plantilla resuelta contra la que medir una barra—. Se valoró cerrar la puerta
del todo, que la flecha no pasara del mes en curso, y se descartó: mirar si el mes que viene
cuadra es justamente para lo que sirve tener una plantilla. **Se cierra al cambiar de mes**: se
abre para una pregunta concreta, y dejarla abierta haría que noviembre saliera con cifras que
nadie pidió. En el código es un parámetro de `plantillaDelMes` (`conPrevision`, apagado por
defecto), no un quinto origen.

**Un mes cerrado y vacío no cuenta como un mes.** La serie ya tiraba los meses sin plan, pero
miraba cómo está **guardado** el mes y no lo que **dice**: un mes sin cabecera y un mes con
cabecera y sin una sola línea afirman lo mismo —de ese mes no se sabe nada—, y el segundo se
colaba con `entra = 0` y `sale = 0`, poniendo una barra a cero (la mentira que la regla existía
para evitar) y **un mes más en el divisor de la media** de `cuentasDelAño`. Se pide que esté
vacío **y que no tenga apuntes**, y lo segundo no sobra: un mes que se cerró sin plantilla pero
en el que se apuntaron 200 € sí tiene algo que contar, y saltárselo escondería dinero de verdad.
Solo se aplica a los cerrados: el mes en curso vacío se queda, porque ahí no es que no se sepa,
es que todavía no ha pasado nada. Lo que **no** cambia es lo que dice la tarjeta al navegar a ese
mes, que sigue distinguiendo «no se guardó ningún fijo ni ninguna partida» de «no se guardó el
plan»; lo que se iguala es cuánto cuentan, que es nada.

### Los fijos

- **Son un dato, no una plantilla que genere apuntes.** La plantilla —dos nóminas, alquiler,
  luz, suscripciones— se guarda como filas que **valen todos los meses**. Se valoraron las otras
  dos formas y se descartaron: que cada fijo apareciera como pendiente y hubiera que marcarlo
  pagado, y que el día 1 se crearan solos los apuntes del mes. Las dos son más fieles a la
  realidad —la luz varía— y las dos piden abrir el mes y tachar seis cosas cada treinta días.
- **Sin vigencias, y ya no hace falta que las tengan.** Lo que hay es la foto del mes al
  cerrarse. Lo único que se pierde es el tramo dentro de un mes —subir el alquiler el día 15
  cuenta como si valiera para todo el mes—, y eso sí es una contrapartida asumida: una casa no
  lleva el alquiler prorrateado por días.
- **Viven en Finanzas, no en Ajustes.** Se tocan dos veces al año, así que parecían
  configuración; no lo son. Ajustes guarda **cómo se comporta la app**, y una nómina de 1.650 €
  es un **dato de la familia**, más parecido a un hijo o a una lista que a "activar push". Y la
  cuenta del mes necesita leerlos al lado del día a día.
- **Un fijo no cuelga de una partida.** Un fijo es exacto y una partida es para lo que varía.
  Colgar el alquiler de una partida la llenaría sola, sin que nadie haya apuntado nada, y la
  barra dejaría de medir lo único que sabe medir. Por eso `fixed_entries` no tiene `budget_id`.
- **Dar de alta solo pide nombre e importe.** El bloque de origen prepara ingreso o gasto y el
  título lo dice; tipo, icono y persona quedan en «Más opciones», con su valor en el resumen.
  «Guardar y añadir otro» guarda el fijo antes de limpiar nombre, importe e icono, conserva
  tipo y persona y devuelve el foco al nombre. Si falla, conserva el borrador. El botón
  principal y Enter guardan y cierran; editar no ofrece continuar con otro. Los textos del
  formulario están en los diccionarios de Finanzas, en castellano e inglés.
- **Sin ningún fijo, la tarjeta del mes enseña otra cosa**: "Queda" sería el gasto del mes en
  negativo, que no significa nada y asusta a quien acaba de entrar. El número grande vuelve a ser
  lo gastado y debajo se ofrece ponerlos, que es además la única pista de que la cuenta existe.
- **Los dos totales de fijos se abren** y enseñan sus líneas, porque el desglose contesta
  «¿cuánto?» y dejaba detrás «¿de qué?»; un mes cerrado enseña los recibos que tuvo, con el
  alquiler de entonces, que es lo que «Fijos» no puede dar porque enseña la plantilla de hoy. **Y
  dentro se edita**, porque el desglose es **donde se descubre** que el alquiler está mal. Los
  apuntados **no se abren**: sus líneas son «El día a día», que está entero un poco más abajo en
  la misma pantalla.

### Los apuntes y las partidas

- **Un apunte es un gasto o un ingreso, y el importe es siempre positivo.** Lo que los separa es
  la columna `kind`, no el signo: un ingreso guardado como gasto negativo haría que cada suma
  dependiera del signo de cada fila. En pantalla el ingreso lleva un `+` delante **y** el verde de
  la marca, porque un ingreso y un gasto de 120 € serían la misma fila para quien no distingue el
  verde.
- **Un ingreso no puede colgar de una partida, y lo impide la base** (`check`
  `expenses_ingreso_sin_tope`): si un ingreso descontara de una partida, una devolución de 40 €
  "liberaría" 40 € de la compra sin que nadie haya dejado de comprar. El formulario ni pregunta
  —el campo desaparece al elegir «Apuntar un ingreso»— y las dos implementaciones del repo fuerzan el
  `null` en vez de confiar en el formulario.
- **El reparto de quién pagó es solo de gastos.** Con los ingresos dentro diría "Carlos 1.710 €"
  mezclando la nómina con la compra. Lo que entra se lee en «Fijos».
- **Se ve el reparto, nunca un saldo.** La pantalla dice "Omar 60 €, Sofía 20 €" y ahí se para.
  Nada de "Sofía te debe 40 €": en cuanto una app de casa lleva la cuenta de quién debe a quién
  deja de ser una app de casa y pasa a ser un árbitro.
- **Una partida no tiene color, tiene emoji.** El color dice **de quién** es algo, y una partida
  no es de nadie: dárselo la haría indistinguible de una persona en la misma pantalla donde sí
  hay personas.
- **Borrar una partida no borra sus apuntes.** Se quedan, con `budget_id` a null, bajo «Sin
  partida». Perder el histórico de agosto por reorganizar las categorías en septiembre sería el
  peor modo posible de fallar, y "sin partida" es además un estado legítimo: la mitad de los
  gastos de una casa no caen en ninguna categoría, y obligar a elegir una hace que se apunten mal
  o que no se apunten. Por eso es también **el valor por defecto de un apunte nuevo**.
- **"Te has pasado" se dice con palabras.** La barra se pone roja, pero lo que lleva el mensaje
  es el texto: "te has pasado por 40 €". La barra además se recorta al 100 %: pasarse un 300 % no
  dibuja una barra que se sale de la tarjeta.
- **Las partidas se abren** y enseñan sus líneas, con su fecha, quién lo puso y su importe;
  tocar una línea abre ese apunte. Las líneas salen de `resumenPartidas`, en el mismo recorrido
  que suma `gastado`, y no se filtran en la pantalla: si la fila dice «412 de 350», las de debajo
  suman 412 y no hay dos maneras de contarlo. Tocar la fila **no edita** la partida —eso es un
  enlace dentro del desplegable—, porque una fila que se despliega y además hace otra cosa al
  tocarla no se puede aprender.
- **Salen plegadas, con su número en el título**, y debajo está el día a día. Con cinco partidas
  las barras se comían media pantalla de móvil entre la cuenta del mes y lo último, que es a lo
  que se entra: apuntar y mirar lo apuntado. Se plegó esto en vez de subir el día a día por
  encima, que habría dejado las partidas al fondo detrás de setenta filas. Abierto se queda **al
  cambiar de mes** —quien las abre suele estar comparando, «¿en junio también nos pasamos con la
  compra?»— y vuelve a plegarse al salir de la pantalla, que es como se quieren al entrar; mismo
  criterio que `SeccionPlegable` en el calendario.
- **«Nueva partida» abre el sheet ahí mismo**, y no lleva a «Fijos». El enlace saltaba a la
  pestaña de la plantilla por una razón de vocabulario —una partida es de la plantilla y no de un
  mes, y crearla desde enero haría creer que se está creando en enero—, y la razón sigue siendo
  verdad pero ya no hace falta defenderla mandando a nadie a otra pantalla: de eso se encarga
  `planVivo`, que es lo que impide que ese botón exista en enero. La partida sigue naciendo en la
  plantilla, así que se ve en el mes en curso al momento —es su espejo— y también el mes que
  viene; una partida que existiera **solo** en un mes sería otro concepto y otra columna.
- **No hay nota de los gastos sin partida.** «Hay 3 gastos sin partida: no cuentan para ninguna»
  contaba una consecuencia del sistema en vez de algo que pase en la casa, y estaba todo el rato
  aunque no hubiera nada que hacer con ella. Lo que decía sigue donde importa: en «en qué se va»,
  «Sin partida» sale como un trozo más, con su importe y su porcentaje. Con la nota se fue
  `gastosSinPartida`, que se quedaba sin ningún consumidor.
- **Lo que ya se apuntó se ofrece, pero no se adivina.** Las sugerencias de «Lo de siempre»
  salen del historial con dos límites: **solo lo que se repite** (dos veces o más), porque
  sugerir algo escrito una sola vez es el historial y no una sugerencia; y **traen su partida**,
  la de la última vez, porque quien apunta «Gasolina» la carga siempre al coche. La partida solo
  la trae quien elige una sugerencia, que es alguien diciendo «esto otra vez».
- **El alta de un apunte empieza por el importe.** Los atajos habituales aparecen antes del
  concepto opcional y al elegir uno el foco vuelve al importe. Partida, fecha y persona se
  resumen en un bloque que se puede abrir y volver a plegar; al editar o apuntar en otro mes
  empieza abierto. Reabrir un alta limpia el borrador y reinicia el bloque. El cambio a ingreso
  es una acción secundaria que conserva importe y concepto y suelta la partida. Los textos
  del formulario viven en los diccionarios de Finanzas en castellano e inglés.

### Buscar, y los presupuestos que te pasan de fuera

**Buscar en Finanzas es buscar en todos los meses.** Lo que lleva a buscar aquí no es una
pregunta de septiembre: es «¿cuánto llevamos en el dentista?», «¿cuándo pagamos la ITV?». Un
buscador que solo mirase el mes abierto obligaría a repetirlo mes a mes. **Mientras se busca, la
cuenta del mes y las partidas no están**: las dos hablan de un mes concreto y lo que hay debajo
ya no es de ninguno. Y **la respuesta empieza por la cifra**: «7 apuntes con «farmacia». Se han
ido 134,20 €».

Los **presupuestos pedidos** se agrupan por para qué son: `title` es el trabajo ("Cambiar la
caldera") y `provider` quién lo da ("Fontanería López"), así que los tres de la caldera salen
juntos, ordenados de más barato a más caro. Se descartó una tabla de trabajos y otra de
proveedores —dos tablas más para que una casa apunte tres presupuestos al año—; el formulario
ofrece los títulos ya usados, y aun así la agrupación no depende de escribirlo clavado, porque
compara sin tildes, sin mayúsculas y sin espacios de más.

- **El más barato se marca solo mientras el trabajo sigue abierto.** Marcarlo en uno ya decidido
  sería un reproche —"el que aceptaste no era el barato"— y esa decisión ya está tomada, a veces
  por razones que la app no sabe. Un descartado tampoco puede serlo, y con uno solo no se marca
  nada porque no hay comparación.
- **Un precio caducado se dice, no se esconde ni se tacha.** Sigue sirviendo para comparar y
  ocultarlo dejaría un hueco sin explicar. Sale de comparar `valid_until` con hoy, igual que en
  los documentos.
- **Aceptar un presupuesto no es pagarlo.** Un aceptado ofrece **apuntarse** como gasto del mes
  en que se pague, y hasta ahí llega el puente entre las dos mitades de Finanzas. **No se crea
  nada solo**: aceptar es decir «con este me quedo», y puede pasar un mes hasta que el pintor
  cobre. El enlace abre el formulario de siempre con lo que consta —el importe y para qué era—;
  la fecha no viaja, porque un presupuesto no sabe cuándo se paga, y la partida tampoco, porque
  no es algo que un presupuesto tenga. Tampoco queda vínculo en la base: son dos cosas distintas
  y unirlas obligaría a decidir qué pasa al borrar una. Al guardar, la pantalla se va **al mes en
  el que ha caído**, con la previsión abierta si ese mes aún no ha llegado.

### «Estadísticas»

El criterio de los bloques **no fue «qué se puede dibujar» sino «qué se pregunta una casa y hoy
no contesta nadie»**. Del mes son cuatro: si vamos bien este mes, si estamos ahorrando más que
antes, en qué se va y qué ha cambiado, y cómo está montada la casa. Del **año natural** —el
periodo que la gente ya tiene en la cabeza, frente a una ventana móvil de doce meses que nadie
usa para hablar— son tres: la cabecera de lo que ha entrado, salido y quedado con su media
mensual; el mismo desglose de «en qué se va» sumando el año; y «lo que más se repite».

**El orden es de lo ancho a lo estrecho**: el año, los meses, el mes que se mira. Con los
bloques metidos donde cayeron, la pestaña alternaba escalas en cada tarjeta —año, mes, meses,
mes, año, mes, año—, que es lo que hace que un cuadro de mandos se lea como un montón de
tarjetas sueltas. Se paga un precio y consta: «Cómo va el mes», el único bloque **accionable**
—vas rápido, frena—, baja del primer sitio al quinto.

**La cabecera va primero porque la pestaña abría con un gráfico**: un dibujo contesta «¿cómo de
distinto?» y no contesta «¿cuánto?», y lo primero que se quiere de unas cuentas es el cuánto. No
es un gráfico ni debería serlo: el dibujo de tres números son tres números.

Reglas de dentro:

- **Dice sobre cuántos meses está hecha la media**: «de media quedan 2.169 € al mes» sobre
  cuatro meses y sobre doce no son la misma frase. Los meses de los que no consta nada no entran.
- **El desglose del año se agrupa por el nombre y no por la clave.** La clave de un fijo es el id
  de su línea y cada mes cerrado guardó la suya, así que agrupar por clave daría el mismo
  alquiler repetido una vez por mes.
- **La variación se casa también por nombre**, y por lo mismo: la clave de un mes en curso es el
  id de la partida y la de uno cerrado es el id de su línea del plan. Renombrar una partida
  cuesta perder una variación, y es honesto: durante ese mes, «Comida» y «Compra» no son lo mismo
  para nadie que mire la pantalla. **«Otras» nunca la lleva**, porque agrupa lo que sobra y lo
  que sobra no es lo mismo cada mes. Y **`null` no es cero**: un trozo que no existía el mes
  pasado no ha subido un 100 %, así que no se escribe nada.
- **Los gastos fijos entran en «en qué se va».** Es lo que arregla que el bloque dijera «se han
  ido 291,45 €» en un mes en el que se fueron 1.162,35: el alquiler, el mayor gasto de la casa
  con diferencia, no aparecía. Lo que se pide de un trozo aquí es que tenga nombre y que haya
  salido este mes. El tope de trozos es **7** y no 5: con los recibos dentro, cinco dejaba fuera
  media casa.
- **Las partidas que se pasan** son lo único de la pestaña que señala algo que se puede
  arreglar, y lo que se arregla está en «Fijos». Hace falta **más de la mitad de los meses y
  nunca con uno solo**: pasarse una vez de dos es un mes raro, no una costumbre. Se escribe «3 de
  los últimos 4» y no «casi siempre», para que quien lo lee juzgue por su cuenta.
- **«De cada 100 € que entran» es la única que cambia el denominador**, y en eso está su valor:
  el resto dice cuánto sale y en qué, y ninguna contesta «¿cuánto de lo que ganamos se lo lleva
  el alquiler?». Sus **cuatro segmentos se pintan con dos colores**: los tres de gasto son el
  mismo `sale` con la opacidad bajando y lo que queda es `entra`. Un mes que se fue de las manos
  **no se dibuja partido**: con lo que queda en negativo no hay proporción que repartir, así que
  la barra se llena de gasto y el exceso se dice con palabras.
- **«Cómo va el mes» solo sale en el mes en curso** y habiendo meses cerrados con los que
  compararse: en un mes que ya pasó la pregunta no tiene respuesta útil, y sin referencia una
  línea sola no dice si vas rápido. **Lleva leyenda, y es la única de la pantalla**: el resto no
  tiene porque no hay dos cosas que separar. La línea de lo habitual va en **gris punteado**
  —es una referencia, no un dato del mes, y con los dos trazos del mismo peso el ojo no sabe cuál
  mirar—, la de este mes **se corta en hoy** —seguir hasta fin de mes la dejaría plana y
  parecería que se ha dejado de gastar— y **la escala la manda el mayor de los dos al acabar el
  mes**: reescalando cada día, la línea de este mes tocaría siempre el techo.
- **«Lo que más se repite» ordena por dinero, no por veces**, y ahí está lo que lo separa de las
  sugerencias de apuntar, que son la misma materia ordenada al revés: un café de 1,20 € tomado
  ochenta veces encabeza aquella lista y casi cierra esta. Allí la pregunta es «¿qué escribo?» y
  aquí «¿dónde se va?». Solo cuenta lo que se repite dos veces o más: un gasto único no es un
  hábito, es una compra, y ya sale en el desglose.

### Los gráficos

**Nada de librerías de visualización**: SVG escritos a mano. Una librería pesa más que toda la
app y trae su propio sistema de temas, que habría que pelear con el de Tailwind. Los tokens y el
porqué del color están en `globals.css`, bloque «Gráficos de Finanzas».

**Un detalle que cuesta una tarde si no se sabe:** los `var(--color-…)` de un SVG **se escriben
enteros y nunca se arman con una plantilla**. Tailwind v4 solo emite las variables del tema que
encuentra literales en el código, así que un `` fill={`var(--color-chart-${x})`} `` las deja
fuera del CSS y el `fill` cae en negro, sin error de ninguna clase.

**El color se calcula, no se elige, y esa fue la lección.** Se iba a usar el verde y el salmón de
marca como par de series, y medidos están a **ΔE 2,3 en protanopía** y a 11,3 con visión normal,
por debajo del suelo de 15: para mucha gente serían el mismo color. El verde de marca además es
de baja saturación por diseño, así que suspende el suelo de croma en cualquier pareja.

- **La serie de meses** es entra y sale, dos barras por mes, y **lo que quedó va como línea con
  un punto por mes** encima de las barras, con la cifra escrita. Lo que aporta la línea es la
  **forma**: tres meses cuesta abajo se ven de un vistazo, leyendo cuatro cifras no. Va **en
  tinta y no en un tercer color de gráfico, y eso se midió**: `chart-entra` (#5C7A59) y
  `chart-sale` (#B26A3C) están a **ΔE 3,8 en protanopía y 13,6 con visión normal**, por debajo
  del suelo de 15 —por eso los tokens los declaran **divergentes**, donde el trabajo lo hace la
  posición respecto al cero—, y meter un tercer tono entre esos dos sería añadir otra confusión.
  La tinta separa de las dos por encima de ΔE 28 y además **no es el mismo tipo de marca**: una
  línea con puntos entre rectángulos rellenos se distingue sin mirar el color. Cada punto lleva
  un aro del color de la tarjeta para no leerse como una muesca de la barra de debajo.
- Si algún mes se fue en rojo, el dibujo abre **sótano** por debajo del cero y aparece la línea
  del cero; sin ningún mes negativo eso vale cero y no se pinta una raya que no diría nada.
- **La serie va siempre hasta hoy**, mires el mes que mires: la tendencia es de la casa y no del
  mes. Cortándola en el mes seleccionado, mirando junio quedaba una sola barra.
- **Un mes sin plan se cae de la serie, no sale a cero.** Una barra a cero dice «ese mes no
  gastasteis nada», que es distinto de «de ese mes no sabemos».
- **«En qué se va» es un anillo, y el color va ordenado, no repartido.** Dar un color a cada
  partida rompería la regla central —el color dice de quién es algo, y una partida no es de
  nadie—, así que los trozos vienen de mayor a menor y el anillo los pinta con el mismo tono cada
  vez más claro: la posición en la lista y el tono son el mismo dato dicho dos veces. Eso respeta
  además la paleta —dos colores de gráfico y no seis— porque **la claridad se distingue en
  protanopía y el tono no**. **Y no hay leyenda**: la lista de debajo lleva su cuadradito al lado
  del nombre y **es** la leyenda, con el importe y el porcentaje puestos. Estuvo un tiempo como
  barras ordenadas, por dos pegas que hoy están resueltas de otra manera: dos partidas parecidas
  eran dos arcos parecidos (lo arregla el tono ordenado) y la leyenda iba aparte, obligando a ir y
  venir entre el color y el nombre (lo arregla la lista). La identidad de cada trozo la llevan el
  emoji y el nombre.
- **Debajo de las barras están los números, en una tabla plegada.** El dibujo acompaña, nunca
  lleva el mensaje solo; y además un importe no cabe bajo la columna de un mes sin partirse en
  dos líneas.
- **Lo que no se ha arreglado, y consta:** las dos barras de la serie siguen siendo verde y
  naranja, una al lado de otra, distinguidas solo por el tono, y siguen fallando el suelo de
  contraste. La salida limpia es cambiar uno de los dos colores, y el único candidato de la
  familia que pasa la separación CVD es un azul (ΔE 12,8 en protanopía) — verde contra cualquier
  naranja o rojo no pasa nunca. Cambiar el verde de «entra» es tocar el color de marca, así que
  no se hace sin decidirlo aparte.

### Navegar los meses, y los botones del cierre

**El mes se elige con las flechas y con el nombre**, como en el calendario y por lo mismo: una
flecha contesta «uno más» y deja sin contestar «¿cuál?». Se copian dos cosas de
`CalendarHeader`: **las flechas no se mueven** —el grupo ocupa el ancho libre y el nombre se
estira dentro, porque «Septiembre 2026» y «Junio 2026» no miden igual— y **el menú se cierra con
`pointerdown` y no con `click`**, porque esperando al clic, tocar una flecha con el menú abierto
la activaría con el menú todavía encima.

Qué meses ofrece **la lista** lo decide `mesesNavegables`: por detrás, hasta el mes más viejo
con algo y nunca más allá; por delante, **tres fijos** —el horizonte real de «lo que sé que me va
a llegar»— y los que hagan falta si alguien apuntó más lejos. La regla que sostiene las dos
mitades es una: **un mes que tiene algo siempre está en la lista**. **Las flechas no miran esa
lista**, y ahí está el reparto: ellas siguen siendo «el de al lado» y llegan a donde haga falta.
El mes de hoy va marcado con un «hoy» escrito —no con un color—, y eso es lo que hace innecesario
un «volver a este mes», que se quitó porque puesto sobre «Junio 2026» parece que va a hacerle
algo a junio.

**Los tres botones del cierre van al pie de «Este mes»** y son `Button variant="secondary"`:
**Cerrar mes**, **Reabrir mes** y **Poner el mes a cero**. Al pie porque cerrar es lo que se hace
**cuando has terminado de mirar el mes**, no de camino a mirarlo; debajo de la tarjeta se cruzaba
en el camino cada vez que se entraba. No son `fullWidth`: una barra a todo lo ancho devolvería a
la tarjeta el panel de mandos que se le quitó. Con el cierre al pie, la tarjeta **dejó de ser una
`dl`**: desde que la fila entera es el botón que abre, un `button` no cabe entre un `dt` y un `dd`
sin romper el modelo de contenido de una lista de definiciones, y la alternativa —hacer botón solo
la etiqueta— dejaba media fila muerta para el dedo.

**«Cerrar mes» va en ámbar y no en rojo**, con el token `sand` que `globals.css` ya reservaba
para «avisos suaves» y que entró en `Button` como variante `warn`: cerrar el mes **no destruye
nada** y se deshace mientras siga siendo el mes en curso. El rojo se queda para «Poner el mes a
cero», que sí borra; si lo llevaran los dos, el que de verdad hay que pensarse dos veces dejaría
de distinguirse.

**Los dos destructivos piden confirmación en un diálogo** y no con el doble toque de
`useConfirmAction`, que es el patrón del resto de la app. Es la excepción y tiene motivo: **el
doble toque vale para lo que se ve**. Aquí lo que cambia es el mes entero, fuera de la vista, y
un renglón que se pone en rojo un segundo no es sitio para contar que se van a congelar los fijos
de hoy. Con el diálogo **se fue la letra pequeña** que lo contaba a 10 px todo el rato a alguien
que casi nunca va a pulsar ese botón.

**Farpi no se conecta a ningún banco** y no lo va a hacer: nada de números de cuenta, de
tarjeta ni credenciales. Lo que sí se puede es **traer el extracto que descargas tú**, que es
otra cosa y se cuenta justo aquí debajo.

### El extracto del banco

Desde el 21-09-2026 se puede soltar en Finanzas el fichero de la **Norma 43** que dan todos los
bancos españoles, y convertir en apuntes lo que uno elija de él. Vive en `/finances/importar`,
se entra desde el pie de «El día a día» y son dos piezas de `src/lib`: `n43.ts` lee el fichero
e `importacion.ts` decide qué se propone apuntar.

**Y los dos bancos que no la dan** (23-09-2026). La descarga de movimientos de la banca online
del Sabadell da un `.txt` con siete campos separados por `|`, y la del BBVA un Excel. Los lee
`extractos.ts` al **mismo** `ExtractoN43`, así que la revisión no sabe de dónde vino, y elige el
lector por lo que hay dentro y nunca por la extensión: un zip es un Excel, una línea que empieza
por fecha con barras es el Sabadell y lo demás es la norma. El Excel se abre con `xlsx.ts`, **sin
librería**: un `.xlsx` es un zip con XML, el navegador ya descomprime (`DecompressionStream`) y
de todo el formato solo hace falta sacar las celdas de la primera hoja.

Ninguno de los dos trae los totales de la norma, pero **los dos traen el saldo tras cada
movimiento**, y con él se cuadran línea a línea: si falta uno, la cadena se rompe justo ahí.
Tampoco traen clave de la AEB, así que se deduce del texto —los adeudos y los recibos son `03`,
que es lo que mantiene la comparación con los fijos—. Y **del concepto se quitan los números
privados**: la tarjeta enmascarada del Sabadell y cualquier tira de doce dígitos o más, que es lo
que el BBVA pone en «Adeudo mensual de tarjeta» (la tarjeta entera) y en el préstamo (la cuenta
entera). Todo eso iría a «Qué fue».

**El criterio: un lector por cada banco de la familia que no dé la norma**, no un importador de
CSV genérico ni una pantalla para elegir columnas. Cada uno cuesta un archivo de ejemplo y unas
decenas de líneas; lo genérico costaría una pantalla entera que casi nadie entendería.

**El problema no es leer el fichero, es qué dejar entrar.** La cuenta del mes es
`(ingresos fijos − gastos fijos) + ingresos apuntados − gastos apuntados`, y un extracto trae
las dos mitades revueltas: la nómina y el alquiler, que **ya** están en la plantilla, y la
compra del martes, que no. Importarlo entero cuenta dos veces lo que ya estaba y deja «queda» a
miles de euros de la verdad. Por eso **no entra nada sin que alguien lo confirme**, y las tres
razones para llegar sin marcar son las tres formas de contar dos veces el mismo dinero:

| No entra porque… | Cómo se sabe |
|---|---|
| **ya está apuntado** | su huella ya está en la base, o hay un apunte de ese día por ese importe |
| **lo cubre un fijo** | es un concepto que se domicilia (03, 04, 05, 15 de la AEB) y encaja con un fijo del mes, con un 10 % de margen o cinco euros |
| **es un traspaso** | tiene su espejo del mismo importe en **otra cuenta del mismo fichero**, con tres días de tolerancia |

Las tres **se ven igual, con el motivo escrito**: repasar que la luz de este mes fueron 34,12 €
es la mitad de para qué se abre esa pantalla. Lo que no hacen es entrar solas. Y el margen del
fijo no se aplica a cualquier cosa, solo a los conceptos que se domicilian: sin esa lista, una
compra de 120 € en el súper se confundiría con la limpieza de 120 €.

**El fichero se cuadra consigo mismo antes de enseñar nada.** El registro final de cada cuenta
dice cuántos apuntes hay de cada signo, cuánto suman y el saldo final; se comprueban los cuatro
y lo que no cuadre sale escrito arriba. En un lector de campos en posiciones fijas eso no es
lujo: un campo leído una posición más allá no da error, da cifras creíbles y equivocadas.

**Qué se guarda de todo esto: `expenses.import_ref`**, una huella por movimiento, con una
restricción `unique (family_id, import_ref)` detrás. Es lo que hace que importar dos rangos de
fechas solapados —«del 1 al 30» y luego «del 25 al 25»— no apunte los días de en medio dos
veces, y se decide en la base porque lo que revisa una persona a las once de la noche no es una
garantía. De la cuenta, la huella se queda **solo con los cuatro últimos dígitos**: lo demás
sería guardar un número de cuenta, que es justo lo que la línea de arriba promete que no se
hace. Y el fichero **no se sube a ningún sitio**: se lee en el propio navegador y lo único que
viaja son los apuntes confirmados.

**Por qué un fichero y no un agregador bancario** (21-09-2026). Se valoró conectar con un
agregador PSD2 —Afterbanks, que hoy es Minsait Payments, y Enable Banking— y se descartó para
esta vuelta: el primero es venta B2B con contrato y comercial de por medio, y el segundo, que sí
tiene alta de autoservicio, obliga a guardar credenciales de acceso a cuentas bancarias en el
mismo Supabase de producción y a reconectar cada 180 días. Un fichero que descarga la familia no
cuesta nada, no caduca y no guarda ninguna llave de nadie. Si algún día el cuello de botella es
bajar el archivo, el agregador se enchufa detrás de la misma pantalla de revisión, que es la
parte que vale.

## Lógica en `src/lib`

La regla que las junta a todas: **si se puede probar sin navegador, vive en `src/lib/` y no
dentro de un componente ni de una ruta**. Y si se toca, su test en `e2e/unit/` con ella.

- **Fechas** (`date-utils.ts`): para fechas familiares como comidas o "hoy", **fecha local**.
  Evitar `toISOString().split('T')[0]` para representar una fecha local. Los eventos con hora
  pueden usar datetime, pero hay que tratar con cuidado los de todo el día.
- **Validaciones** (`validators.ts`) y constantes compartidas (`constants.ts`). Sin librerías
  pesadas de validación salvo que el proyecto crezca.
- Y el resto, cada una con su significado y su archivo: `selectors.ts` (datos derivados),
  `recurrence.ts`, `assignees.ts` (a quién se asigna algo), `events.ts` (qué días ocupa un
  evento y quién no está), `meal-slots.ts`, `agenda.ts` (los tramos de la agenda),
  `timeline.ts` (dónde cae cada evento en el eje de horas y cómo se reparten los que
  coinciden), `budgets/`, `quotes.ts` —aparte de `budgets/` para que un archivo no tenga
  dentro los dos significados de «presupuesto»—, `finanzas.ts` (el dinero en céntimos y cómo se
  escribe), `birthdays.ts`, `reminders.ts`, `errores.ts` (el fallo de Postgres dicho en
  castellano), `export.ts`, `peticiones.ts`, `push.ts`, `family-config.ts`, `tiempo.ts` (un lugar
  válido, leer lo que contesta el proveedor y qué dibujo toca a cada código; `tiempo-openmeteo.ts`
  es la única que conoce al proveedor) y `text.ts`.

## UI compartida

Antes de escribir un componente, mirar `src/components/ui/`. Los que resuelven algo que ya se
decidió:

- `Button`, `Card`, `Field` (etiqueta + control con el espaciado estándar), `EmptyState`,
  `SearchField`, `SectionLink`, `Suggestions`.
- `BottomSheet` — **todos** los sheets salen de aquí (patrón `form` + `footer` fijo). No crear
  overlays propios.
- `SheetFooter` — pie con error, acción principal y borrado.
- `SelectChip` y `DotOption` — opciones seleccionables. `DotOption` es para `AssigneePicker` y
  solo para ella, que es donde el círculo de color sí es la identidad de alguien.
- `EmojiPicker` y `ColorPicker` — las dos rejillas de «con qué se reconoce esto». **El
  vocabulario no vive en el componente**: cada pantalla trae su juego de emoji y lo razona en su
  archivo, porque una lista se nombra con el súper y una nota con lo que se consulta (📶, 🔐).
  Lo que se comparte es el control, que estaba copiado en los cuatro sheets.
- `CircleCheck` y `CirclePlus` — el círculo de marcar y su hermano de sumar, con las mismas
  medidas y área de toque.
- `DeleteButton` — el borrado de la app: por doble toque, o de un toque (`alToque`) en lo que se puede deshacer.
- `src/components/layout/SaveStatus.tsx` — el único sitio que cuenta qué pasa con los datos: si
  algo se está guardando, si ha fallado y si lo último se puede deshacer. Vive en el armazón,
  así que cubre todas las pantallas.

Hooks compartidos en `src/hooks/`: `useSheetForm`, `useSheetDelete` y `useSheetDeleteDialog`
(los tres en `useSheetForm.ts`), `useConfirmAction`, `useIsClient`, `useMediaQuery` y `useSwipe`.

Un sheet con formulario se monta así: `useSheetForm` para el estado, `Field` para cada campo,
`SheetFooter` para el pie y `useSheetDelete` cuando hay borrado. Las vistas remontan los sheets
con `key` al abrirlos, por eso el draft inicial se evalúa una sola vez. El `BottomSheet` ya
resuelve el móvil pequeño y da modal centrado en escritorio: `max-h-[92dvh]`, scroll interno con
`flex-1 overflow-y-auto min-h-0` y botón principal en el `footer` fijo, visible aunque el teclado
esté abierto.

### Reglas que no se negocian

**Un sheet no va dentro de un contenedor con `space-y-*`**: va fuera, como hermano suyo, con la
pantalla envuelta en un fragmento. Un `BottomSheet` cerrado es `fixed bottom-0` con
`translate-y-full`, y el margen que `space-y` mete entre hermanos entra en la cuenta del `bottom`
de una caja fija: corre el ancla hacia arriba, el desplazamiento —el 100 % de su propia altura—
ya no basta y el sheet asoma tapando las etiquetas de `BottomNav`. Cuadra exactamente: panel de
651 px en un viewport de 839, `839 − 651 − 24 = 164`, `164 + 651 = 815`. Lo vigila
`e2e/movil.spec.ts`, que en cada ruta comprueba que ningún `[role="dialog"][inert]` invade el
viewport. No lo veía nada de lo que ya había: ni desborda a lo ancho ni es un control pequeño,
simplemente está encima.

**El color de marca no es color de texto.** `primary` (#8BA888) da 2,61:1 sobre blanco, y
`faint`/`muted-soft` menos todavía: los tres son para fondos, decoración y lo que está apagado a
propósito. Todo lo que hay que leer o pulsar va en su versión `-strong` (`primary-strong` da
4,81:1, `danger-strong`, `accent-strong`, `sand-strong`) o en `muted`/`ink`.
`sand-strong` es `#6E5612` desde el 27-12-2026: el ocre anterior daba 3,4-3,8:1 en las
píldoras de «caduca pronto», y este da 6,0-6,7:1 en los mismos fondos.

**El verde es para lo que se toca, no para nombrar.** Los títulos —el de cada pantalla en
`TopBar`, la fecha de Inicio incluida, y el de cada sheet— van en tinta y con el mismo peso
(27-12-2026). Estaban en `primary-strong`, y con el verde también en los enlaces, la selección y
los botones, un título y un control se parecían; un verde que lo marca todo no marca nada. Los
bloques de Ajustes llevan `CardSection`, el rótulo de sección de toda la app (12 px, versalitas
grises), y no el título de 16 px con una rayita verde que tenían hasta el 27-12-2026; sus grupos
van un escalón por debajo, en gris y sin versalitas.

**El rojo de borrar es `danger-strong` (#B24D4D), no `danger` (#D96C6C).** Todo lo que hay en
`DeleteButton` es texto pequeño —12 y 14 px, que no entra en la excepción de «texto grande» de
WCAG, que empieza en 18,66 px en negrita— y `danger` sobre blanco da **3,33:1**, por debajo del
4,5:1 de AA; sobre el fondo del hover, 2,83:1. Falla justo donde más importa: en el «Borrar»
blanco sobre rojo relleno, que es el rótulo que hay que leer **antes** de tocar.
`danger-strong` da 5,17:1 en las dos direcciones. La paleta no crece: ya existía. `danger` se
queda para lo que **no** es texto, donde 3,33:1 cumple el 3:1 de la 1.4.11 — bordes
(`danger-line`), fondos suaves (`danger-soft`, `danger-tint`), la barra de una partida pasada y
el punto y la línea del `Timeline`.

**Un botón primario se hace con `Button`.** Once estaban escritos a mano con
`bg-primary text-white` y por eso se quedaron atrás cuando la paleta cambió.

**El botón de alta va arriba, en `ViewHeader`**, nunca flotando sobre el contenido, y es el mismo
círculo de 44 px en todas partes: `BotonAlta` (`src/components/ui/`). Cuando una pantalla no pueda
usar `ViewHeader` —la cabecera de Comidas en escritorio, que lleva además el paso de semana; la
tarjeta de hoy de Inicio; la cabecera del calendario—, usa `BotonAlta` directamente y le pasa solo
dónde va (`className`), no otra cara. Copiado a mano deriva: el de Comidas acabó en una pastilla
verde con la palabra al lado, y el del calendario, con otro trazo.

**Un botón de guardar no se deshabilita porque falte un campo**: se deja pulsable y que hable el
`required` del campo o `formError`. Apagado sin explicación no dice qué falta, y el mensaje del
validador no llega a verse nunca. `disabled` es para «hay algo en curso».

**Si una acción la limita la RLS o una RPC, la interfaz no la ofrece a quien no puede.** Ajustes
lo hace con `currentMember.role`, y dice por qué en una línea en vez de dejar un hueco. En duda
se enseña: solo se cierra cuando consta que no.

**Lo que hace una fila se decide por lo que se hace en ella**, no por lo que cabe. La de una
lista llevaba cuatro botones de 28 px pegados en el borde por donde pasa el pulgar —`−`, `+`,
mover y borrar— para algo que el 95 % de las veces es marcar. Mover y borrar viven en el sheet,
que se abre tocando el nombre y donde caben con su nombre escrito.

**El orden de los campos de un sheet lo manda lo que más se contesta**, no el orden en que se
pensaron. En una nota, «Fijar» decide **dónde se lee** la nota y el icono solo la nombra, y al
fondo —detrás de un textarea de seis filas, del aviso de las contraseñas y de tres filas de
emoji— un chip de un toque quedaba fuera de la pantalla a 390 px. Primero subió delante del icono
y **desde el 24-12-2026 es una chincheta a la derecha del título**, solo el icono (era una fila entera
con etiqueta y un chip «Arriba del todo» para un gesto de un toque): se tinta y se rellena si está
fijada, `aria-pressed` y nombre «Fijar: Arriba del todo». **Dictar productos**, en Listas, es igual:
un micro de 44 px en la fila del buscador y el `+` (`ViewHeader` admite `acciones`), con el nombre
en `aria-label`; antes era un botón con texto en una fila propia.
En una tarea, la fecha va segunda y las notas últimas: «¿cuándo?» es lo segundo que se contesta y
estaba al final, detrás de dos rejillas de chips, ocupando el sitio unas notas que casi nunca se
escriben. Lo que cuesta el cambio, y se acepta: la etiqueta pasa a «Empieza el» cuando la tarea
se repite, y eso queda dos campos por encima de donde se toca la repetición.

**Borrar una tarea, una nota, un ítem, un evento suelto, una comida, un apunte o un presupuesto
pedido es un toque, y la red es el «Deshacer».**
Hasta el 16-12-2026 pedían además confirmación (el doble toque de `DeleteButton`, con la
papelera de la fila que crecía hasta decir «Borrar» y se desarmaba sola a los 4 s). Con el
«Deshacer» de 8 s detrás, ese paso era protección doble y obligaba a tocar dos veces —y a abrir
el ítem antes— para algo que se puede devolver. `useSheetDelete` lo recibe como `alToque`. La
papelera de la tarea sigue en el borde derecho de la tarjeta, donde aterriza el pulgar, y un
toque sin querer se arregla con el aviso, no con un paso previo. **Solo vale para lo que el store
sabe deshacer**: un evento de una serie no (ver arriba) y conserva su confirmación. Una comida
restaurada no pisa el hueco si otra persona lo ha rellenado mientras tanto (el repo la
sobrescribiría): lo dice y no la recupera. Un apunte vuelve con su huella del banco.

**Siguen con el doble toque de `DeleteButton`**: el fijo y el documento. Un fijo se lleva con él
sus ajustes de mes (`on delete cascade`), que no se pueden volver a crear con `createFixedEntry`, y
un documento es un papel importante. «Eliminar» pasa a «Confirmar» y el segundo toque cierra el sheet.

**Cuatro borrados se salen de ahí y preguntan en el sheet**: eliminar una lista, una partida, una
persona y una familia. El criterio es el mismo —*el doble toque vale para lo que se ve*—: estos
cuatro no tocan lo que hay en pantalla, tocan lo que hay detrás, y cada uno de una forma distinta
que **solo se puede decir con palabras**.

- Una **lista** se lleva sus ítems (`list_items` cuelga con `on delete cascade`), y desde el
  sheet no se ve ni uno. Es el único de los cuatro que destruye algo, y por eso el único que
  cuenta cuántos: aquí el número es la consecuencia, no adorno.
- Una **partida** no borra nada: suelta sus gastos, que se quedan en «Sin partida», y los meses
  cerrados siguen enseñándola tal cual.
- Una **persona** suelta su `child_id` o su `member_id` en seis tablas; lo que llevaba se queda
  sin dueño, y si es un miembro con documentos, los papeles de **su** Drive dejan de abrirse.
- Una **familia** sí se lo lleva todo, en cascada, y es lo único de Ajustes sin vuelta atrás.

**Es el mismo sheet y no uno encima.** Dos `BottomSheet` a la vez no se sostienen: el overlay del
segundo va a `z-50` y el panel del primero a `z-[60]`, así que el de debajo se quedaría a la
vista y pulsable alrededor de la pregunta, con dos `aria-modal` abiertos y, en escritorio, dos
modales centrados en el mismo punto. El sheet **se convierte** en la pregunta: cambia el título,
el formulario deja el sitio a lo que se va a perder y el pie pasa a «Sí, eliminar…» y «Cancelar»,
que —como la X, Escape y el overlay— devuelve el formulario con lo escrito donde estaba. Las
piezas son `ConfirmDeleteBody` / `ConfirmDeleteFooter` y `useSheetDeleteDialog`. Con la pregunta
se fue la letra pequeña que contaba todo el rato, a 10 y 11 px, algo que solo importa al pulsar;
el único aviso que se queda en el formulario es el de «esta es tu única familia, no se puede
eliminar», que explica por qué **no hay** botón, y sin botón no hay pregunta donde contarlo. Lo
que no se hizo: llevarlos a un diálogo genérico de «¿Seguro?», que se pulsa igual de rápido y
solo añade un toque — lo que justifica sacarlos del doble toque es que **hay algo que contar**.

**Los gráficos se dibujan a mano, con SVG en línea**, y el color se calcula, no se elige. El
detalle, en «Finanzas».

## Móvil y escritorio

La app se diseña para el teléfono y crece hacia el escritorio en **`lg` (1024 px)**, nunca al
revés. El corte está solo ahí, y **lo que hay por debajo no se toca al añadir escritorio**. Si un
cambio de escritorio necesita tocar un valor que ya se usa en móvil, se mueve a una clase con el
mismo valor base y se le añade la variante `lg:`. Tres límites que `e2e/movil.spec.ts` comprueba:
nada desborda a lo ancho a **390 px**, ningún control baja de **24×24 px** (mínimo WCAG 2.5.8) y
ninguno baja de **44×44** (Apple y Material). La única excepción es la que recoge la propia
2.5.8: un enlace `display: inline` dentro de una frase, que en Farpi es uno, el correo del
texto de Omar en la portada. `e2e/escritorio.spec.ts` vigila desde los dos lados: a 1440 px y a **1023
px**, un píxel por debajo del corte, donde todo tiene que seguir igual.

### La navegación

Es lo único que cambia de sitio: `BottomNav` desaparece con `lg:hidden` y `SideNav`
(`hidden lg:flex`, 224 px a la izquierda) toma su lugar. **No enseñan lo mismo**: la columna
lleva las **seis** secciones (`SECCIONES`) y la barra de abajo cinco más "Más"
(`SECCIONES_MOVIL`, que se deriva de la anterior quitando Documentos). Ajustes no es una sección
en ninguna de las dos: en escritorio se entra por el pie de `SideNav` (`AccountFooter`) y en
móvil por "Más" (`MoreMenu`); a 390 px no caben siete etiquetas.

`AppShell` monta `SideNav` **después** de `TopBar` —con el mismo `z-50`, lo último se pinta
encima y la columna tiene que tapar la esquina de la cabecera— y **antes** de `main`, para que el
velo de un sheet la cubra al abrirse.

Un detalle que se paga en cualquier `sticky` de la app: **quien hace scroll es el `<main>` de
`AppShell`** (`overflow-y-auto pt-14`), no la ventana. El desplazamiento se mide contra ese
contenedor, que ya empieza por debajo de `TopBar`, así que el `top` va en el orden del padding de
la vista (24 px) y no en el alto de la cabecera.

### Cómo aprovecha el ancho cada vista

- `CalendarView`: dos columnas desde `lg`.
- `MealsView`: rejilla semanal de siete días desde `lg` (`WeekGrid`) y, junto a ella o debajo, el menú en lista
  (`WeekMenuList`), con la lista vertical (`WeekList`) por debajo de `lg`. Cambiaba en `md` y era la única pantalla que se adelantaba al corte.
- `TasksView`: las pendientes en dos columnas desde `lg`, y las completadas igual al desplegarse.
- `ListsView`: el índice en rejilla (dos desde `lg`, tres desde `xl`) y la lista abierta hasta
  `lg:max-w-3xl`, porque una lista de la compra sigue siendo una columna.
- `DocsView`: rejilla de tarjetas (dos y tres) y los filtros sin arrastre.
- `SettingsView`: las secciones se ponen de pie. Desde `lg` son una columna de 13 rem a la
  izquierda —con icono, y pegada con `lg:sticky`— y el contenido ocupa el resto hasta
  `lg:max-w-5xl`. Esa columna es el `role="tablist"`, y **hay uno solo**: duplicarlo repetiría los
  `id` de cada pestaña y dejaría los `aria-controls` apuntando a dos sitios.
- Home sigue siendo la columna de móvil centrada.

El truco que se repite: la rejilla se pone en el contenedor que ya existía y la cabecera de la
sección ocupa la fila con `lg:col-span-2`. Así no hace falta envolver la lista en un div nuevo y
por debajo de `lg` el DOM es idéntico. Lo que sí hay que apagar es el `space-y-*` de móvil con
`lg:space-y-0`: los márgenes entre hermanos y el `gap` de la rejilla se suman y descuadran las
filas.

**Una trampa que ya costó una vez**: un `style` en línea gana a cualquier clase, así que no se
puede sobreescribir por ancho de pantalla. Las columnas de `WeekGrid` estaban ahí y hubo que
moverlas a clases —con el valor base idéntico— para poder apretarlas en `lg`, donde `SideNav` se
lleva 224 px. Hoy son **un solo juego de valores** (112 + 7×84 = 700) y sin variante: la rejilla
solo se pinta desde `lg`, y allí `SideNav` está siempre.

### `ViewHeader`: las pantallas de lista abren igual

Bajo el título de `TopBar`, una fila con el resumen de lo que hay (**opcional**), el buscador y el `+` de alta.
Lo tenían escrito por separado y ya había divergido: Tareas ponía el `+` flotando abajo a la
derecha, Listas y Comidas lo ponían arriba con el buscador debajo, y Documentos lo subía a la
fila solo en escritorio. Eran cuatro sitios distintos donde buscar lo mismo según en qué pantalla
estuvieras.

En **móvil, cuando hay buscador el resumen se calla**: a 390 px no caben las tres cosas, y el
buscador ocupa su sitio. **Notas, Tareas y Documentos llevan el buscador siempre** (24-12-2026, «en lugar de
poner 1 nota de la familia, un buscador»): lo ocultaban por debajo de `MINIMO_PARA_BUSCAR` (tres) y en el
móvil lo único de la fila era la cuenta («0 tareas de la familia», que ya no existe). Con el campo siempre ahí el
placeholder ya no lleva la cuenta (`Buscar…`, como Listas): «Buscar en 0 notas…» no se lee. En escritorio caben, así que, **donde lo hay**, el
resumen manda a la izquierda y el buscador se queda con tope de ancho (`lg:max-w-sm`), que
estirado a todo el contenedor era lo que hacía que la pantalla pareciese el móvil ensanchado.
Comidas no tiene buscador —el menú de la semana cabe entero— y enseña siempre el resumen.
**Notas, Tareas, Listas, Documentos y Cumpleaños no llevan resumen** (24-12-2026, «quitar el total, solo buscador más el `+`»):
`resumen` es opcional y sin él la fila no pinta nada a la izquierda; el buscador **ocupa todo el ancho que deja el `+`**
(sin tope de `lg:max-w-sm`, que es solo de las pantallas con resumen) y el
`+` cierra por la derecha (`ml-auto` en las acciones, porque Cumpleaños solo busca con tres o más y sin buscador
el `+` se iría a la izquierda). Solo Comidas (y Finanzas) conservan su resumen. Tareas y Listas lo
tuvieron hasta el 24-12-2026: en escritorio seguía a la izquierda y era el único sitio donde se veía la cuenta.

## Decisiones de producto

Estas decisiones se tomaron con motivo y costaron varias vueltas cada una. Vistas desde fuera
parecen incoherencias que hay que arreglar, y no lo son: si algo de aquí va a cambiar, que sea a
propósito.

### Reglas que cruzan toda la app

**El color puede decir "de quién", pero nunca "qué" ni "si".** Lo que significa una marca va en
su forma y su sitio, que se leen igual en blanco y negro; el color añade el matiz. Con
daltonismo rojo-verde —en torno al 8 % de los hombres— varios colores de la paleta se juntan:
Coral claro con Melocotón son indistinguibles, y Cuero con Granate y con Vino, casi. Si el color
fuera la única vía, esas familias perderían información; siendo el matiz, solo pierden el matiz.

**Buscando se enseña todo**, incluido el catálogo de una lista, las tareas ya completadas y el
pasado del calendario. Con una excepción, la carpeta puesta en Documentos, que sí acota: el porqué
está en «Documentos». Esconder algo que sí coincide sería contestar "no hay nada" a una búsqueda
que encontró algo. Y **buscando no se ofrece plegar**, que importa tanto como lo primero: sin
ello el pliegue vuelve a esconder lo que la búsqueda acaba de encontrar. En el calendario eso
significa que buscar cambia lo que se lee —el detalle del día y los próximos días dejan paso a
los resultados, porque una búsqueda atraviesa el calendario entero y no cabe en un día—; el mes se
queda donde está, que es navegación, y al vaciar el campo vuelves justo al día en el que estabas.

**Un vacío dice cuál de los tres vacíos es.** «No hay nada que hacer» y «aquí no ha habido nunca
nada» no son el mismo mensaje: con cero tareas, una familia que estrenaba la app se encontraba un
«✅ Todo al día» felicitándola por lo que no había hecho. Son tres estados —sin coincidencias, sin
tareas todavía, todo al día— y el de estreno pone ejemplos.

**Pero un hueco vacío no explica la pantalla.** Los `EmptyState` habían acabado siendo el manual
de la app: doce párrafos explicando para qué sirve cada pantalla, que se leen una vez, en el
estreno, y estorban el resto de la vida de la app — que es casi toda, porque una casa en marcha ve
esos huecos cuando acaba de vaciar una lista, no cuando la estrena. Queda **el emoji y el
título**; la `description` sobrevive con un único uso, decir qué se ha buscado («Ninguna tarea
pendiente con «pan»»), que no explica, informa. Donde el motivo del vacío **sí** era información
se subió al título. Una excepción, de forma: el vacío de la agenda de 45 días conserva su llamada
(«Apuntar algo») como `action` y no como descripción, porque esa tarjeta entera es un botón y sin
nada escrito dentro se lee como un agujero.

**El aviso de un evento sale del servidor cada cinco minutos, y lo dispara Supabase** (30-09-2026).
Un plan con hora puede pedir que se avise 15 minutos, 30, una hora o un día antes
(`events.remind_before_minutes`, con un `check` que lo repite en la base: cuatro valores, solo
en un plan y solo con hora). Cuatro decisiones, cada una con su porqué:
- **El disparador es `pg_cron` de Supabase y no Vercel**: Hobby solo admite un cron al día, y
  «30 minutos antes» pide uno cada pocos minutos. Se descartaron UptimeRobot (el plan gratis no
  admite cabeceras, así que el secreto iría en la URL), GitHub Actions (retrasa los cron 5 a 15
  minutos, que es justo la precisión que se busca) y subir a Pro (dinero por algo que ya se
  puede hacer gratis). Por eso la ruta no está en `vercel.json`.
- **Se reclama antes de enviar**, con una fila en `event_reminders_sent` por `(event_id, fire_at)`
  y la clave primaria como árbitro: ninguna ejecución solapada avisa dos veces. La tabla va con
  RLS **sin policies**, como `invite_sends`: si un miembro pudiera borrar sus filas, un aviso se
  mandaría otra vez.
- **Los destinatarios se consultan antes de reclamar.** Si falla la lectura de miembros o
  suscripciones, el aviso sigue pendiente para la siguiente ejecución. El orden y el filtrado
  por familia y preferencia viven en `envio-avisos.ts`, con pruebas sin Supabase ni envíos reales.
- **Avisa a toda la casa con los avisos activados**, como el resumen de las siete. Avisar solo a
  la persona asignada dejaba sin aviso a los eventos de un hijo (los hijos no tienen cuenta).
- **No hay aviso en un evento de todo el día ni en un cumpleaños**: «30 minutos antes de las
  00:00» es una alarma a medianoche, y el resumen de las siete ya los cuenta. Pasar un plan a
  «todo el día» **descarta** el aviso en vez de rechazar el guardado (`antelacionDelAviso`).
Qué toca avisar ahora lo decide `avisosDeEventoPendientes` (`lib/reminders.ts`), con margen de 15
minutos y sin avisar nunca de lo que ya empezó. Como todo lo de `lib/`, se prueba sin servidor.

**Lo que cambia otra persona se ve sin recargar, pero sin tiempo real** (30-09-2026). Los datos
se traían al abrir la app y al escribir uno mismo, así que lo que la pareja añadía a la compra
no se veía hasta recargar. El `StoreProvider` vuelve a pedir en silencio **solo lo del día a día**
—eventos, tareas, listas, ítems, comidas y notas— al volver a la app, al recuperar la conexión y
cada minuto mientras está a la vista (`PORCIONES_DEL_DIA`). No corre en segundo plano ni mientras
se guarda, y **no avisa si falla**: no poder refrescar no es un error de nadie. Se descartó
Supabase Realtime: otra pieza que mantener y otra policy que validar para una casa de dos o tres
personas que no necesita el segundo exacto. Finanzas, Documentos y Ajustes se refrescan solos solo mientras se está en su pantalla (`lib/refresco.ts`).
En modo demo relee `localStorage` antes de pedir, así que dos pestañas se ven entre sí, que es
también como se prueba.

**Lo que hay que leer no se apaga con color** (ver «UI compartida»).

### Listas

**Una lista de casa no es una lista de tareas.** "Leche" no se completa: se acaba, se compra y se
vuelve a acabar. Por eso las listas marcan **lo que falta**, no lo que se ha hecho. Arriba lo
pendiente, bajo «Hace falta ahora» con la cuenta al lado; debajo «Lo de siempre», que es el
catálogo de lo que compráis siempre y del que se tira con un toque. Nada de barras de progreso ni
de "2/5" — a nadie le importa haber comprado el 40 % de la compra. En la base no cambia nada: un
ítem que hace falta es el que antes estaba pendiente; cambia lo que significa en pantalla.

- **La cuenta va solo en los pendientes** —cuántas cosas faltan **ahora** es la pregunta de la
  pantalla— y no en el catálogo, que sería medir lo hecho.
- **Lo del catálogo no se tacha ni se atenúa**: no está muerto, está a un toque de volver a hacer
  falta. Entre las dos filas hay **tres diferencias y no una**: la forma (tarjeta blanca con
  sombra contra plano sobre el fondo), el peso del texto y el círculo. Quien no distinga un gris
  de un blanco tiene las otras dos. **La tarjeta es del grupo y no de cada fila** (27-12-2026):
  lo que hace falta va en una sola tarjeta blanca con un filete entre fila y fila, y el catálogo
  en un solo bloque plano; con una tarjeta por fila, diez cosas eran diez cajas con diez sombras
  y el ojo contaba bordes en vez de cosas.
- **«Lo que falta», de todas las listas a la vez** (27-12-2026). Ir al súper era abrir la compra, volver,
  abrir la farmacia, volver… Ahora Listas tiene dos vistas bajo el buscador, «Por lista» y «Lo que falta», y la
  elegida va **en la URL** (`?vista=falta`): aguanta una recarga, Inicio puede enlazarla y la barra de abajo
  sigue abriendo «Por lista». Cambiar de vista es `replace` y no deja pasos atrás. **No es una pantalla con su
  propio estado**: agrupa `allListItems` (`selectLoQueFalta`) y pinta las filas de siempre, así que marcar,
  las unidades, renombrar y mover son los mismos y lo que se hace aquí se ve en la lista y en Inicio. «Lo de
  siempre» no sale: es el catálogo de cada lista, a un toque en la cabecera del grupo. Buscar aquí busca solo
  en lo pendiente, y se dice. El `+` de esta vista apunta algo y **deja elegir la lista** (arranca en la de la
  cesta, la que más tiene pendiente); en Inicio, en cambio, el `+` de la cesta sigue yendo directo a esa lista
  sin preguntar, que es lo que lo hace de dos toques, y ahora lo dice a la vista en el sheet.
  En ambos casos la lista queda fijada al abrir el formulario. Si otra persona termina la compra
  mientras se escribe, lo apuntado sigue yendo a la misma lista. Si la borra, el formulario
  conserva el texto y pide elegir otra antes de guardar.
- **El catálogo se pide con un `+`, no con un tic.** Un tic ahí diría "hecho", que en este modelo
  no significa nada. De ahí que `CircleCheck` y `CirclePlus` sean hermanos con las mismas medidas.
- **El catálogo entra abierto.** Arrancaba plegado, con el argumento de que crece para siempre y
  taparía lo que de verdad hace falta; en uso resultó que entrar en una lista es casi siempre ir
  a apuntar de ahí, así que el pliegue era un toque de más en el camino principal. Se puede
  plegar a mano y **no se recuerda**: el estado de un pliegue no es un ajuste.

### Tareas

**Lo atrasado se arrastra al día de hoy.** El tramo del calendario empieza hoy, así que todo lo
vencido caía fuera: lo que más urge era lo único invisible. Una tarea vencida aparece hoy marcada
como atrasada —con la palabra en Inicio y con un icono etiquetado en el calendario, donde a 390 px
no cabe—. Desaparecer no es lo que le pasa a una tarea sin hacer.

El efecto es que hoy acumula todo el atraso, y en la agenda eso se notaba demasiado: seis tareas
hacían la fila de hoy seis veces más alta, con seis triángulos rojos seguidos, y el calendario
abría enseñando la lista de tareas en vez de los planes. Desde `TAREAS_PARA_PLEGAR` (3) van
plegadas bajo una línea que dice cuántas hay y cuántas van tarde. **Resumir no es esconder**: el
recuento está a la vista. Los eventos no se pliegan nunca — esto es el calendario, y lo que pasa
manda sobre lo que hay que hacer.

**La prioridad no se dice con color.** En el sheet eran tres círculos de color con su etiqueta
—el mismo `DotOption` de "Asignar a"— en el `Field` inmediatamente siguiente: dos filas idénticas
seguidas, dos significados. Y el círculo de "Media" era `#E9C46A`, el `FAMILY_COLOR` **exacto**
(ΔE00 0), con Champán dorado a 9,4 y Canela clara a 12,1 por detrás, los dos por debajo del
umbral 15 que se le exige a cualquier pareja de `PERSON_COLORS`. No se retocaron los tonos porque
el problema no era el tono: **el color dice "de quién"**, y la prioridad es un grado, no una
identidad. Por eso `TASK_PRIORITIES` ya no tiene campo `color` y ahora son chips de texto, los
mismos que "Repetición" (**desde el 24-12-2026 los dos son desplegables nativos, en una sola fila**: eran dos
rejillas de chips que se llevaban dos filas del formulario para dos decisiones que casi siempre son la de por
defecto). En la lista sí queda señal de color —la banda de 4 px al borde de la
tarjeta, en `PRIORITY_BORDER`—, y ahí no choca: una banda pegada al canto no se confunde con un
punto que además lleva el nombre al lado. **Y la alta lleva una bandera** (`MarcaPrioridad`, 27-12-2026),
la misma en Tareas (con la palabra «Alta»), en Inicio y en el calendario (sola, con el nombre para quien
escucha): la banda solo existía en Tareas, y en Inicio o en la agenda «Llamar al seguro del coche» se leía
igual que «Poner una lavadora». Es una forma y no un color, así que se lee en blanco y negro. La tarjeta
de Tareas se lee en un orden fijo: título y bandera; de quién, cuándo vence y si se repite; las notas, en
su línea al final.

**«¿Qué me toca a mí?» se filtra por persona** (30-09-2026). Sobre la lista hay una fila de
chips —«Todas», «Mías» para quien está dentro, y cada persona o **«Compartidas»** (las que no son de
nadie en concreto; se llamaba «Familia» y se confundía con «Todas», 27-12-2026) que **tenga alguna
tarea**— (`assigneesConTareas`, `selectTasksOf`). Solo sale si hay más de una opción: con las
tareas todas de la misma persona no separaría nada. No se guarda entre visitas, y si la persona
elegida se queda sin tareas se vuelve a «Todas». Los chips van en el verde de siempre y no en el
color de cada persona, por la misma razón que el nombre va en tinta y no pintado.
**Una tarea es una casilla, y la compra un círculo** (27-12-2026, `CasillaTarea`). Un cuadrado vacío
es lo que falta y verde con tic lo hecho, igual en Inicio, Tareas y el calendario; la lista de la compra
conserva su círculo y su `+` porque marca lo que falta, no lo hecho, y no tiene que parecerse. **En
todas partes, el título edita y la casilla marca**: antes el título de una tarea de Inicio marcaba, y
el de Tareas editaba. En el mes y en «Esta semana» del móvil las tareas se **cuentan**: «□ 2», un
cuadrado de 8 px, hueco y en tinta, con el número al lado (ver «La celda del móvil», en Calendario). Es a propósito
mucho más pequeño que la casilla de marcar (20 px, redondeada y sin cifra): la del resumen no se pulsa.

**Marcar una tarea con fecha distinta de hoy pide confirmar, con su nombre y su fecha**, venga de
donde venga (`pideConfirmarAlMarcar` en `lib/marcar-tarea.ts`, y `useTareaAMano`, que es el único
sitio que abre ese diálogo y el formulario de la tarea). Es el error típico de marcar la de mañana
creyendo que es la de hoy; antes solo lo preguntaban unas pantallas. Y lo que se dice después sale de
**lo que devuelve el repositorio**, no de suponerlo: `toggleTask` devuelve `{ completed, due_date }` y
`queHizoMarcar` lo traduce en «Hecha hoy · Próxima vez, mañana», «Hecha · Era la última de la serie» u
«Otra vez pendiente». Con «Deshacer», que devuelve la fecha de antes.

**Una tarea completada dice quién la hizo** («Hecha por María», desde `completed_by`, que es el
`user_id` del miembro). Solo las que se completan del todo: una tarea que se repite no se
completa, le empuja la fecha, y no queda a nombre de nadie.

### Comidas

**En el móvil se puede pasar de semana** (30-09-2026). La vista semanal eran los siete días desde
hoy y ninguno más, así que planificar la semana que viene no se podía hacer desde el móvil. Ahora
hay flechas en las dos direcciones y, estando en otra semana, «Volver a hoy». **Cada paso son
siete días desde hoy y no la semana natural**: es el mismo criterio de siempre —empezar en lunes
enseñaba seis días ya pasados un domingo—, así que «la semana que viene» sigue siendo lo que se
puede planificar. **En escritorio, la semana de Comidas es la misma** (24-12-2026): siete días desde hoy y de siete en siete,
no lunes-domingo (un jueves la rejilla arrancaba con tres columnas ya pasadas). La cabecera lleva `‹ ›` y,
estando en otra semana, un botón «Hoy» a su izquierda —como el del calendario, y a la izquierda para que las
flechas no se muevan cuando aparece—; el botón central con el nombre del mes se quitó.

**El menú, también como listado en escritorio** (24-12-2026, «que salga un listado de comidas también»).
`WeekMenuList` va **a la derecha de la rejilla desde 1440 px** (una columna de 20 rem; la rejilla pide 700 px y a 1440
sobran ~790) y **debajo de ella, en dos columnas, por debajo**. Cada día dice lo que se come **con los platos enteros**
(en la celda se recortan) y solo las franjas que tienen algo; los días vacíos, «Sin menú». Tocar una comida la edita. Para
**añadir** se usa la rejilla. Sus botones **no llevan `aria-label`**: el nombre es lo que dicen, para no repetir los de la
rejilla (`Editar comida del 17 jun`), que en la misma página serían ambiguos. Se descartaron un conmutador
Rejilla/Lista y el catálogo de todos los platos. El nombre de cada día («Miércoles 17 · Hoy») es `NombreDelDia`, el
mismo de la semana del móvil (`WeekList`).

**En la rejilla, la franja la dice la fila** (27-12-2026): la celda ya no repite «Desayuno» o
«Cena» encima del plato —solo la oye un lector de pantalla— y el lápiz de editar aparece al pasar
o al enfocar, sin ocupar sitio. Con las dos cosas dentro, a 1440 px se partían palabras («Tost
adas»). **Hoy va en salmón**, como en Inicio, el calendario y Tareas: la cabecera y su columna.

**«Los que más repetís» es un desplegable** (24-12-2026). Salían como chips —primero todo el catálogo con scroll, luego
seis— y no gustaba verlos varios a la vista. Sin teclear nada, el campo «Plato» lleva debajo un `<select>` con los veinte
más repetidos (`PLATOS_MAS_REPETIDOS`); elegir uno lo escribe en el campo. **En cuanto se teclea, vuelven los chips** del
catálogo buscable (`Ya lo habéis hecho (N)`): ahí lo que se quiere es ver las coincidencias.

**Las franjas se eligen, y son de la familia.** Las de casa —desayuno, comida, merienda y cena,
más el comedor— están fijas en el código, pero en una casa que no merienda esa fila es un hueco
que la app pide llenar siete veces por semana. En Ajustes se apagan las que no se usan, con tres
cosas decididas a propósito:

- **Se guarda en `families`, no por dispositivo.** "En casa no merendamos" es un hecho de la
  casa, no la preferencia de un teléfono. Como el nombre de la familia, lo cambia un admin.
- **Ocultar no borra.** `meal_plans` no se toca: lo apuntado en una franja oculta sigue en la
  base y vuelve a verse si se reactiva.
- **Siempre queda al menos una**, igual que siempre queda un admin: con cero franjas la pantalla
  se queda sin filas y sin manera de reactivarlas desde ella. Se comprueba en los tres sitios: el
  `check` del esquema, `toggleMealSlot` y la propia fila de Ajustes, que lo dice en vez de ofrecer
  un botón que no hace nada.

**El comedor es una franja más, no una marca de la comida.** En una casa con niños en el comedor
hay dos menús el mismo día y a la misma hora. Se resolvió añadiendo `school` —justo detrás de
`Comida`— en vez de partir cada comida en dos públicos, por tres razones: el
`unique(family_id, date, slot)` **sigue en pie**, que es lo que deja que la pantalla escriba un
hueco sin preguntar antes si ya había algo (un `audience` en la fila obligaba a ampliarlo y a que
cada celda pasara de una comida a una lista); la configuración por familia **ya existía**, así que
no hay pantalla nueva; y **lo que no cabe se dice** — dos hijos en dos comedores distintos no caben
en una fila, que es el mismo límite del resto de Comidas, una casa y un menú. Entra **apagado**
(`DEFAULT_MEAL_SLOTS`, que no es `ALL_MEAL_SLOTS`): en una casa donde nadie come fuera sería una
fila vacía que la app pide llenar siete veces por semana.

**Una comida tiene hasta tres platos.** El menú del comedor viene en primero, segundo y postre, y
todo junto en `name` queda como una frase sin forma. De ahí `second_course` y `dessert`, los dos
opcionales y nulos en casi todas: una tostada no tiene segundo. El formulario los enseña **solo**
en `MEAL_SLOTS_CON_PLATOS` —comida y comedor—, y al cambiar a una franja sin platos se **vacían**:
dejarlos puestos guardaría un segundo que ya no se ve en ninguna parte. Las pantallas no miran
campo a campo, piden la lista a `mealCourses()`: en la tarjeta de la semana y en la lista de hoy
van en renglones; en la semana de móvil y en Inicio, el primero en su línea y el resto debajo
separados por puntos —los tres seguidos cortaban el postre a 390 px—; y en el sheet de copiar, los
tres con puntos.

### Calendario

**Una serie semanal admite «una semana sí y otra no» y no obliga a poner fin** (30-09-2026). Cada
ocurrencia es una fila, así que «sin fin» no puede ser infinito: son las 52 semanas del tope
(`maxWeeklyEndDate`), y el formulario lo dice antes de guardar («durante las próximas 52
semanas»). Las semanas se cuentan de lunes a domingo desde la del inicio (`buildWeeklyDates`,
`everyWeeks`). Lo que sigue **sin existir**: una repetición mensual de eventos y una serie de
verdad infinita —haría falta generar las filas al vuelo—. Editar una serie semanal edita una
ocurrencia; una anual, la serie entera (ver «Cumpleaños»).

**Es una lista continua, y el mes un mapa que se despliega.** En móvil la pantalla es la vista
Programación de Google Calendar: cabecera y **una sola lista** que arranca en hoy. Hubo pestañas
`Agenda` / `Mes` y se fueron al abrir la app: la pestaña por defecto era la lista, así que **el
calendario se abría sin enseñar ningún calendario**, y obligar a elegir entre ver el mes o ver lo
que hay era una elección falsa.

De dónde viene: la agenda apilaba **siete bandas** en una pantalla de 390 px —cabecera con mes y
flechas, pestañas, tira de siete días, "Vacaciones y descansos", buscador, tarjeta del día elegido
y los tramos—. El problema no era ninguna de ellas: era tener **dos navegadores a la vez** (la
tira y la pestaña de mes) y **dos capas de contenido** (el día elegido como tarjeta y lo que viene
como lista). Se fueron la tira (`WeekStrip`, borrado, y con ella sus dos rótulos de `DayCell`: la
inicial del día de la semana encima del número, que la rejilla ya tiene en su cabecera, y el mes
debajo, que existía porque un tramo de siete días rodantes podía cruzar de mes) y la tarjeta del
día elegido. Quedan dos bandas: cabecera y lista.

**Dónde arranca la lista es lo que separa las dos vistas.** En agenda, **hoy**, y no se mueve:
estuvo anclada al día elegido y apuntar algo para el 6 de septiembre movía el ancla allí, así que
la agenda se quedaba empezando en septiembre, sin hoy ni el resto de la semana a la vista. Con el
mes delante arranca en el **día elegido**, porque ahí tocar un día tiene que enseñar ese día o la
rejilla es un adorno. Y elegir un día **no reencuadra la lista: la desliza** hasta él
(`scrollIntoView` sobre el `id` de la fila); reencuadrarla escondía todo lo anterior al día
tocado.

**Entrar en la vista Agenda coloca la página en el día elegido** (27-12-2026), desde el selector de
vista y desde «Ver todo lo que viene» del mes. La página conservaba el desplazamiento de la vista
anterior: en Semana el eje baja hasta la hora actual, y la lista aparecía empezada varios días más
tarde. Lo decide `destinoEnLaAgenda` (`src/lib/agenda.ts`): con **hoy** elegido, o buscando, o con el
día fuera de lo que pinta la lista, **arriba del todo** (la cabecera, el `+`, el buscador y «Hoy»);
con **otro día**, su fila va justo bajo la cabecera fija, con el rótulo de su tramo si es la primera.
Un día **sin nada** no se salta: `conDiaVacio` mete en su sitio una fila que dice «No hay planes ni
tareas para este día.», y debajo sigue lo siguiente. **El ancla de la lista no se mueve** —sigue
siendo hoy, o el día 1 del mes que se mira—: solo cambia dónde se mira. Un día pasado del mes de hoy
queda antes del ancla y abre arriba. Solo en el móvil: en escritorio no hay vista Agenda.

**La lista va agrupada por tramos** (`tramoDeAgenda`, en `src/lib/agenda.ts`): "Hoy", "Mañana",
"Esta semana", "La semana que viene" y después uno por mes. El día de arranque es su propio tramo
y es lo que sustituye a la tarjeta que tenía. Sin tramos la lista era plana de aquí a 45 días: el
jueves que viene y un cumpleaños de octubre se leían igual. **"Mañana"** solo sale cuando la
agenda arranca hoy: es la pregunta que más se hace después de "¿qué hay hoy?" y dentro de "Esta
semana" se leía igual que el sábado; atado a hoy nunca desordena los rótulos. La función recibe
`hoy` como parámetro en vez de mirar el reloj por dentro, para poder probarla sin depender del día
en que corran los tests.

- Un día sin nada **no se pinta**, tampoco el primero: en una lista continua un hueco vacío es
  ruido. Solo hay un vacío, el de verdad: cuarenta y cinco días por delante sin nada.
- El chip de la fecha **no es un botón**. Lo fue, y se anunciaba como "Ver 6 de septiembre"; en
  una lista continua no lleva a ninguna parte. Hoy se marca ahí, en el color del chip, que es
  donde lo marca Google y donde lo busca el ojo.
- El bloque del día elegido es el **titular**: rótulo más grande que las versalitas de los tramos
  y, cuando es hoy, un aro verde en la tarjeta — el mismo idioma con el que `WeekList` marca hoy
  en Comidas.
- Cada línea dice hora (o "Todo el día"), título y **de quién es, siempre**: lo que no es de nadie
  pone "Familia" en gris. Antes se quedaba sin texto y solo lo decía el punto amarillo, que es
  exactamente lo que la app no quiere — saberse la paleta de memoria para entender a quién afecta
  algo. En gris y no en el amarillo de familia porque ese color no tiene contraste como texto.

**La lista tiene dos ejes: por días y por persona.** Una casa con varios se hace dos preguntas
—"¿qué hay el jueves?" y "¿qué lleva cada uno?"— y la agenda solo contestaba la primera. **Es un
eje, no una vista nueva**: la misma lista, los mismos cuarenta y cinco días, las mismas filas; lo
único que se mueve es el rótulo. Por eso el interruptor vive en la lista y no en la cabecera, y
por eso tampoco se recuerda entre visitas. Se descartó **una columna por persona**, que choca con
la razón por la que no hay siete columnas en el móvil: a 390 px, una casa de cinco deja columnas
de ~65 px y un bloque ahí no dice nada. Agrupar no necesita ancho. Las reglas del reparto están en
`agruparPorPersona` (`agenda.ts`), con sus unitarios:

- **El orden de las personas es el de siempre**, el de `buildAssignees`: familia, adultos, hijos.
  La familia va primera: no es de nadie en particular pero afecta a todos, y colgarla del final
  sería esconder la cena de los abuelos debajo del pequeño.
- **Quien no tiene nada no sale**, la misma regla que ya cumple un día vacío.
- Un evento de varios días **sale en cada día que ocupa**, igual que en el eje de días.
- Dentro del grupo las filas **dejan de decir el nombre**: ya está en el rótulo, y repetirlo era
  escribir tres veces "Marta" para tres citas de Marta.
- El salto desde el mes va por `id` y un mismo día sale bajo varias personas: **el ancla se la
  queda la primera aparición**, porque dos elementos con el mismo `id` dejarían el salto a merced
  de cuál encuentre el navegador primero.

**La rejilla del mes es de un solo mes, y las puntas se rellenan.** Se dibuja por semanas
completas —si no, las columnas dejarían de ser días de la semana— y los días de los meses vecinos
**sí se pintan**, con su número en gris claro y **el fondo teñido**: cuando septiembre empieza en
martes, dejar el 31 de agosto en blanco parte la semana por la mitad. Estuvieron en blanco y antes
se pintaban igual que los días del mes, y así se leían como días sueltos que no decían de qué mes
eran —era el mayor foco de ruido de la pantalla—; el relleno es lo que lo arregla. Siguen sin ser
botones y sin enseñar nada: están para cerrar la semana, no para consultarlos.

**Se dibuja como una rejilla, también en móvil.** Las líneas entraron solo en escritorio,
apostando a que a 52 px de celda la proximidad bastaba en móvil. No bastaba: un número y sus
puntos se confundían con los del día de al lado. Van en `--color-line`, el borde normal de la app,
y no en el `hairline` con el que nacieron: a ese tamaño el hairline sobre blanco casi no existe.
Tienen que morir en el borde de la `Card`, o la última columna y la última fila quedan flotando a
dos píxeles del marco. La celda gana un alto mínimo de **52 px** en móvil, para que un día sin
nada no encoja su fila.

**La celda del móvil dice cuatro cosas, de arriba abajo** (27-12-2026): el número; las franjas de quien
falta; **cuántos planes y cuántas tareas**, «● 2» y «□ 2», en tinta; y el tiempo al pie. Fueron puntos
de colores, **uno por persona**: dos citas de Cris eran un punto, y un día con cinco planes de tres
personas se veía igual que uno con tres. El color decía de quién era pero no cuánto, y «cuánto hay» es
lo que se pregunta mirando el mes; el color de cada persona se queda para las franjas y las etiquetas
del detalle, que sí dicen quién. Más de nueve se escribe «9+» (el número exacto va en palabras). Cada
fila tiene su alto reservado aunque el día no tenga nada, y el número de carriles de ausencia es el
mismo en toda la rejilla, así que números y recuentos quedan a la misma altura en la semana.

Lo que la celda **no** hace: escribir títulos (a 50 px salían como "09:0…"; en escritorio sí), llevar
tooltip (no existe con el dedo) ni tener botones dentro. **Es un solo botón, entero**, y su nombre
accesible lo dice en palabras, quién falta incluido con su nombre: "miércoles, 17 de junio, 2 planes,
2 tareas, Carlos de vacaciones, María descansa". «1 de vacaciones» obligaba a abrir el día para saber
quién. Por debajo de 360 px la tarjeta del mes va de borde a borde: a 320 px la celda medía 40.

**Las ausencias son una línea justo debajo del número, en una fila reservada** (27-12-2026). Iban
pegadas al borde de arriba de la celda y se leían como un subrayado de la semana anterior. **Continua
para las vacaciones y discontinua para los descansos**, en el color de cada persona con un contorno fino
en tinta: el color solo dice de quién ("Champán dorado" macizo sobre blanco da 1,37:1), y la forma dice
qué. **Cada ausencia va en el mismo carril todo su tramo** (`franjasDeLosDias`): antes cada celda apilaba
las suyas por su cuenta y unas vacaciones bajaban a la segunda línea el día que entraba el descanso de
otro, rompiendo la línea justo donde había que seguirla. Los carriles se reparten como aulas: por orden
de inicio, cada tramo se queda el primero libre en todos sus días. Se redondean donde el tramo empieza y
acaba **de verdad**, también al cruzar de semana o de mes. Caben dos; la tercera se cuenta en «+N» y el
detalle del día las dice todas. Son decorativas: se toca el día entero, y desde su detalle se editan.

**En Semana y Día, una franja por ausencia** en «Todo el día» (`tramosDeAusencia`), que cruza las
columnas de sus días con **un solo rótulo**: eran siete etiquetas iguales, cortadas en cada borde. Si
sigue antes o después de lo que se ve, ese lado va recto y con flecha. En la semana del móvil el rótulo
es `sticky` (unas vacaciones que empezaron el lunes siguen diciendo de quién son mirando el jueves) y
mide como mucho una columna, así que dice solo el nombre: el tipo lo dicen el icono y la línea, y la
etiqueta accesible lo dice entero. Aquí no se agrupa la casa entera: cada franja ya lleva su nombre.

**Tocar un día del mes asoma su detalle lo justo** (`desplazamientoParaVer`): que se vean el encabezado
y las primeras filas, sin mandar el mes fuera de la pantalla. Un `scrollIntoView` lo hacía, y el mes,
que es lo que se estaba mirando, desaparecía. Solo al tocar en el mes: las flechas de la vista Día no
mueven la pantalla.

Por el camino se derogaron tres formas, y se dejan escritas porque volverían a tentar:

- **Teñir la celda con la trama de día libre en el color de quien falta.** La paleta va en dos
  bandas de claridad, así que la misma opacidad daba pesos incompatibles —las vacaciones de un
  adulto pesaban cuatro veces más que el fin de semana y las de un hijo se veían menos— y bajarla
  no arregla nada. Un fondo no puede decir "día libre" y "de quién" a la vez.
- **Una etiqueta con el nombre de quien falta.** En móvil el nombre no cabe —la celda son 50 px—
  así que allí se quedaba en la barra de color, que es lo que ya hace la franja.
- **Pintar el número del día con el color de quien descansa.** Eran dos señales para lo mismo, y
  de las dos el número decía menos ("aquí pasa algo", y para saber quién había que saberse la
  paleta); además no era fiable, porque hoy y el día elegido le ganaban y un descanso hoy no se
  veía.

**Se probó pintar la raya en gris** cuando falta más de uno y se descartó al verlo: un martes de
descanso en medio de una semana de vacaciones partía la banda amarilla con un trozo gris, que se lee
como que las vacaciones se acaban ahí. Quiénes son lo dice el nombre accesible del día ("Carlos de
vacaciones, María descansa"): el color no es la única vía.

**Los días en los que no se trabaja llevan trama diagonal**: sábado, domingo y festivo, los tres
igual. Es un solo concepto y por eso una sola clase, `dia-libre` en `globals.css`: lo que tienen en
común un sábado y el 12 de octubre es que no hay trabajo ni colegio. Va en la rejilla, en la
cabecera de columnas y en la vista Semana. Se probó **rellenar la celda en crema** y se descartó
—una masa de color se lee como "esto está apagado", y en una casa el fin de semana es cuando más
pasa; además el color significa persona, y un fondo que no es de nadie va contra esa regla, cosa
que una textura no hace—, y se probó **una línea vertical** donde acaba la semana laboral, que a
tamaño real era una raya más entre las de la rejilla. La trama va **muy separada** —1 px cada 10
desde el 27-12-2026; cada 7 antes, y en las columnas del eje, que miden casi un metro, pesaba más que
los planes— porque la celda de escritorio escribe títulos a 10 px encima.

**Hoy es la celda entera en salmón claro, y el día elegido un aro verde** (30-09-2026; azul hasta el 24-12-2026). Se
distinguen por la forma —relleno y aro— y no por el tono, así que sobreviven a cualquier
dicromacia (el verde y el salmón de marca están a **ΔE 2,3 en protanopía**: como dos círculos
de distinto tono eran el mismo). **Hoy es un rectángulo y no un número** porque, por más formas
que se le dieron al número —aro, disco macizo, aro sobre tinte, filete, pastilla—, seguía
siendo un círculo de 32 px que buscar entre treinta. **Salmón desde el 24-12-2026, que antes era azul**: el
azul (`#DCE8F4`) significaba «hoy» sin competir con nada, pero **se comía los iconos del tiempo** de la
tira de Inicio y del calendario, que son azul y lila (nubes y lluvia). El salmón no choca con ninguno (el sol es
amarillo intenso). Lo que se descartó entonces sigue siendo cierto —es de la familia de dos colores de persona y puede
leerse como alerta—, y se acepta a cambio del tiempo; el verde sigue siendo marca y día elegido, el amarillo «toda la
casa», el lila un cumpleaños y el rojo lo atrasado. **Claro y no pleno** (`hoy`, `#F3E2DB`; número en `hoy-strong` `#8A4A37`, 5,3:1)
porque encima van los puntos de cada persona —sobre `#3B6FA0` un punto Cuero daba 1,2:1 y
desaparecía— y, en escritorio, los títulos. Hoy no lleva la trama de fin de semana (se dibuja
encima del fondo y lo ensucia). **Es el mismo salmón en todo el calendario**: la fecha de hoy en la
agenda y el panel del día en `hoy-strong`, y en las vistas Día y Semana el número de la cabecera
sobre `hoy` y la columna de hoy tintada al 40 %. La raya roja de la hora actual no cambia: dice
«ahora», no «hoy», y el rojo es su convención. **Y fuera del calendario, igual** (27-12-2026): la
píldora «Hoy» de una tarea va en `hoy`/`hoy-strong` y el rojo queda para la atrasada —llevaban el
mismo fondo rojizo y se leían igual—, y en Comidas el día de hoy va en salmón en la rejilla, la
semana del móvil y el menú en lista.

**Lo que ya ha pasado se pinta más apagado, con el mismo color** (30-09-2026).
`eventoYaPasado` (`lib/events.ts`) decide qué: un plan con hora cuyo fin ya pasó (sin hora de
fin, los 45 minutos que dibuja el eje: apagarlo a las 10:01 sería apagar el dentista con la
persona dentro), y cualquier evento de un día anterior. **Hoy no**, y **las ausencias no se apagan
nunca** —vacaciones, descansos y festivos son tramos, no citas—. Se apaga el **fondo**
(`fondoDePersonaApagado`: 25 % y no 50 %), los puntos de la rejilla y, en la lista, el título pasa
de `ink` a `muted`; **no se baja la opacidad de la fila entera**, porque eso se comía también el
contraste del texto y «¿a qué hora fue?» tiene que seguir leyéndose. Un punto solo se apaga si
**todo lo que junta** ha pasado. Se recalcula al pintar, no al segundo: un plan pasa a apagado
cuando la pantalla se vuelve a dibujar.

**Las flechas no se mueven de sitio.** El grupo del título ocupa el ancho libre —topado a
`lg:max-w-sm` en escritorio— y el título se estira dentro, así que anterior y siguiente caen
siempre en el mismo píxel. Encogiéndose al texto, "Lunes, 1 de septiembre" y "Martes, 2 de
septiembre" no miden igual y la flecha se desplazaba a cada toque.

**Y se pasa de mes con el dedo** (`src/hooks/useSwipe.ts`), que es el gesto que ya tiene cualquier
calendario del móvil. Lo que hay que cuidar es **no robarle el gesto al desplazamiento vertical**:
se mide al levantar el dedo —así no hace falta `preventDefault` en `touchmove`, que es lo que
congela el desplazamiento— y solo cuenta si el recorrido pasa de 50 px y es más del doble de
horizontal que de vertical. Cuelga de la rejilla y del eje de horas, **no de la tarjeta entera**:
debajo están las ausencias y los cumpleaños del mes, y arrastrar el dedo por una lista para leerla
no puede cambiar el mes que tiene encima.

**En escritorio hay tres vistas: Día, Semana y Mes**, el trío de Google Calendar, con su selector
en la cabecera. En móvil el selector también está, con una cuarta —Agenda— como un desplegable
**en la cabecera de la app, a la derecha de «Calendario»** (24-12-2026): ese lado estaba vacío, y en la
fila del mes le quitaba ~90 px al título («31 ago – 6 sep» más el botón «Hoy» ya iban justos). Lo pinta
`CalendarHeader` con un portal en `#acciones-cabecera` de `TopBar` —el estado del selector es del
calendario, no de la cabecera—. Se gana ancho y no una fila: el mes, las flechas, «Hoy» y el `+` siguen
en la suya.

- Día y Semana son **la misma vista** (`Timeline`) con una columna o con siete. La aritmética es
  `src/lib/timeline.ts`: dónde cae cada bloque, cómo se reparten en columnas los que se pisan y
  qué horas se pintan.
- **El eje es uno solo para las siete columnas** y se calcula sobre lo que hay en todas: con siete
  ejes distintos no se podría comparar un martes con un jueves, que es para lo que sirve mirar la
  semana. Cubre **de siete a diez de la noche como mínimo** y se estira si hay algo antes o
  después; recortarlo a las horas con algo dejaba una semana con dos huecos de tres horas. El alto
  de una hora se calcula en CSS (`--alto-hora`, con suelo de 28 px para que una cita corta siga
  siendo pulsable) y las posiciones van en `calc()` sobre esa variable, en vez de vivir en una
  caja con `max-h` y scroll propio, que es lo que se veía cortado.
- **La cabecera dice qué estás mirando**: el mes, la semana como tramo ("24 – 30 de agosto") o el
  día entero ("Jueves, 27 de agosto"). Antes siempre ponía el mes, también mirando una semana, y
  entonces las flechas parecían de mes. Sus etiquetas accesibles acompañan ("Semana anterior",
  "Día siguiente"), y en la vista de un día desaparece la cabecera de columna, que repetía lo que
  el título acaba de decir.
- **Con Día o Semana delante no hay lista al lado.** Google tampoco la pone, y con ella la rejilla
  se queda sin el ancho que un bloque necesita. La lista contesta "¿qué viene después?" y esa
  pregunta la acompaña el mes, que sí la lleva.
- **Con el mes, la rejilla se lleva el espacio libre** —de 380 px a más de 900 en una pantalla de
  1440— y la agenda se queda en una columna fija de 380 a la derecha. Estaba al revés, con el mes
  encajado en 380 px y mil píxeles de crema al lado. A ese ancho **la celda sí escribe títulos**:
  hasta dos, con su punto de color, más el resto contado y una línea con las tareas del día. Los
  puntos se quedan para el móvil (`lg:hidden`). No contradice lo de arriba: aquello era por el
  ancho, y una celda de escritorio pasa de 120 px.

**La semana (23-12-2026): en el móvil es la vista de partida, y en móvil y escritorio arranca hoy.**
Escritorio sigue abriendo en Mes; el teléfono abre en Semana, porque ahí la pregunta es qué viene estos días y la
rejilla del mes, con su lista, está a un toque. Lo que se decidió, con su porqué:

- **La semana empieza en el día que se mira, no en el lunes**: siete días seguidos, del miércoles
  al martes si hoy es miércoles. Lo que ya ha pasado no ocupa columna y un domingo no enseña una
  sola (que es lo que daría ocultar solo los días pasados de la semana de lunes a domingo, y por
  eso se descartó). Lo pasado se sigue pudiendo mirar con la flecha de atrás.
- **Las flechas pasan de siete en siete**, «Hoy» recoloca la semana en hoy —también cuando hoy ya
  estaba entre los siete— y apuntar algo fuera de esos días la lleva hasta él. Entrar en Semana
  desde el mes la arranca en el día elegido. Pulsar una franja de otro día **no** la corre.
- **Escritorio hace lo mismo** (24-12-2026, «tiene que empezar con el día actual también»): nació de
  lunes a domingo, y era el único sitio donde la semana enseñaba días ya pasados. Ahora el inicio de la
  semana es uno solo (`inicioSemana`) para los dos anchos; la vista de partida sigue siendo cada una la
  suya (`vistaMovil` y `vistaEscritorio`: Semana en móvil, Mes en escritorio).
- **Siete columnas, y no se encogen**: desde el 28-08-2026 cada una mide **al menos 110 px** y la
  semana se recorre con el dedo. Ya no hay que evitar la semana en columnas en el móvil: lo que no
  funcionaba eran siete columnas de ~50 px, con bloques sin texto.
- **En el móvil el mínimo es 96 px** (28-12-2026, «¿por qué carga de dos en dos días?»). Con 110, tres
  columnas pedían 386 px de eje, una pantalla de 388: en un Android de 360 o 384 y en un iPhone de 375 se
  veían dos. Con 96 caben tres desde 346 px (tres de 100,7 a 360). En escritorio sigue en 110. El precio
  está en la cabecera de los días con tareas: el botón del día deja ~40 px y «19° · 💧58 %» mide ~60,
  así que el tiempo entra en el botón de las tareas; por eso su icono va **pegado al borde derecho** en el
  móvil (el botón sigue midiendo 44) y un «100 %» no lo pisa.
- **Las que se ven, enteras, y una tira dice cuáles son** (27-12-2026). El eje se mide en el navegador
  y las columnas se reparten el ancho que deja el canal entre las que caben (`columnasALaVista`: tres de
  110,7 px a 390, tres de 118 a 412), y el desplazamiento **se ajusta a columnas** (`scroll-snap`, con el
  margen del canal): ningún día queda a medias bajo las horas. Encima, solo cuando no caben todos, la
  **tira de los siete días** (`data-tira-semana`, `lg:hidden`): una ventana salvia marca los que están a
  la vista (`primeraALaVista`) y tocar un día lleva a su columna. Cada botón mide 44×~53. A 1023 px caben
  los siete y no hay tira. La línea de «ahora» se coloca **después** de medir, porque la tira la empujaba.
- **La franja de cada hora es un botón y en el móvil mide 88 px como mínimo** (28 desde `lg`).
  Mientras abría en Mes nadie las medía y eran de 29; al pasar a ser la vista de partida,
  `e2e/movil.spec.ts` las cazó y se subieron a 44. El 27-12-2026 pasaron a 88 para que **media
  hora mida 44** (ver el punto de los planes cortos, más abajo). El precio: en un teléfono el día
  ya no entra entero y la página se desliza hacia abajo, que es lo que hace cualquier calendario
  del móvil.
- **Cada hora tiene una raya que se ve, y cruza también el canal** (24-12-2026, «la separación de
  horas es un poco caótica»). Eran `hairline` al 70 % —~1,06:1 sobre blanco, casi invisibles— y solo
  existían en las columnas: en el canal, la etiqueta de cada hora flotaba y, en Día, con el tiempo
  de cada hora a media franja, era una columna de números alternos sin nada que dijera cuál iba
  con cuál. Ahora son `border-line` (~1,2:1, el borde normal de la casa) y **la raya sigue por el
  canal con la etiqueta encima** (fondo blanco que la tapa): el eje se lee como una regla y
  lo que hay entre dos rayas es una franja. Se miró también el borde fuerte (`line-strong`,
  ~1,5:1): marcaba demasiado y la raya cruzaba el texto de los planes de una hora (los bloques
  son translúcidos a propósito, para que se vea la lluvia de debajo). Referencia: según la
  prensa (9to5Google, 08-2025), Google Calendar para Android cambió las líneas finas de su vista
  de día por franjas con fondo precisamente porque se veían poco; no se probó la aplicación. Vale para Día y Semana, que comparten `Timeline`; `e2e/tiempo.spec.ts` mide que hay
  una por hora, a la misma altura en el canal y en la columna, y que es un color con contraste.
- **Al abrir el eje con hoy dentro, la página baja hasta la hora actual** (23-12-2026; Semana y
  Día, solo por debajo de `lg`). Con el eje de ~1.000 px (hoy ~1.300), a las seis de la tarde la raya roja
  caía justo detrás de `BottomNav` y había que ir a buscarla. Baja hasta dejarla **como mucho al
  55 % de la altura de la pantalla** (`AHORA_COMO_MUCHO_A`) y **nunca sube**: por la mañana ya se
  ve y la página se queda arriba con la cabecera de los días y su tiempo, que es lo que se pierde
  al bajar (con la hora de 88 px, a las 14:00 son ~520 px). Se coloca **una
  vez por tramo y por vista** (depende de `ahoraListo`, no de `ahora`): `ahora` se refresca cada
  minuto y la página no puede volver a la raya mientras alguien la mira
  (`e2e/movil.spec.ts` lo comprueba adelantando el reloj un minuto). Descartado el centro de la
  pantalla (bajaba más y escondía la cabecera) y hacer pegajosa la cabecera de los días (es un
  rediseño; si se echa de menos, es el siguiente paso). Lo que llega después de colocar —el
  tiempo o los eventos— puede empujar la raya unas decenas de píxeles hacia abajo en un
  navegador sin anclaje de scroll (Safari): sigue a la vista. Con la hora de 88 px, la página
  empieza a bajar poco después de las ocho (a las 9:40, unos 135 px) y la cabecera del calendario
  se queda arriba, fuera de la vista: se aceptó a cambio de que cada plan se toque entero.
- **En el móvil, ningún plan del eje baja de 44×44** (27-12-2026). «Pediatra de Cris», 45 minutos,
  medía 33 px y un toque un píxel por debajo abría el alta en vez de la cita; un cuarto de hora
  eran 11. Lo que lo había frenado era que subir el suelo hace que dos citas seguidas se pisen. Se
  resolvió con tres piezas: **la hora a 88 px** (media hora ya son 44, y la posición y la duración
  siguen leyéndose en el eje), **un suelo de 44 px** para lo más corto (un cuarto de hora) y
  **`repartirSolapados` con una duración mínima de 30 minutos** al decidir quién se solapa: dos
  citas que no caben una debajo de otra se reparten el ancho en vez de montarse. El bloque es el
  botón y su caja es lo que se ve, así que no hay zona invisible que robe el toque a la franja de
  al lado. Los planes de todo el día son botones de 44 px con su etiqueta dentro. Desde `lg` nada
  cambia: la hora y el suelo de 28 px de siempre, y `repartirSolapados` sin mínimo.
  **Sin resolver**: tres o más a la vez en la semana se reparten una columna de ~107 px y quedan
  por debajo de 44 de ancho (ver `project-status.md`).

**Derogado: el día sobre un eje de horas en el móvil.** Hasta el 24-08-2026 el móvil abría en
`DayTimeline`, y se retiró entero con el rediseño —componente, `timeline.ts` y sus 19 unitarios—
porque en la estructura nueva no queda sitio para una tercera vista y el detalle del día ya se lee
en lista. `timeline.ts` volvió intacto con el escritorio, con sus 19 tests, sin tocar una línea, y
con él `extractMinutes`, `DURACION_SIN_HORA_FIN` y `HORAS_MINIMAS_AGENDA`. Lo que se perdió en
móvil, por si algún día se vuelve: la posición como forma de decir la hora, el alto como forma de
decir la duración y el reparto en columnas de lo que se solapa. Dos decisiones que vivían ahí y ya
no aplican: un evento sin hora de fin se dibujaba con 45 minutos, y el eje se recortaba a las
horas con algo porque de 00:00 a 24:00 era casi todo blanco.

**Los cumpleaños tienen su propio bloque, y no salen ni en la rejilla ni en la agenda.** Uno se
apunta una vez y se repite veinte años, así que una casa con cuatro abuelos y tres amigos del cole
metía siete filas fijas al mes que no son nada que hacer. `CalendarView` los aparta **una sola
vez** (`allEvents.filter(e => !isBirthday(e))`) y los pinta `Birthdays`, debajo del mes y pegado a
"Vacaciones y descansos". Es el mismo razonamiento que sacó los festivos de la agenda y las
ausencias de las filas de cada día: **lo que _es_ el día se dice una vez y aparte**, y la lista se
queda para lo que hay que hacer; por eso los dos bloques son vecinos y tienen la misma forma. Se
descartó un interruptor "Ver cumpleaños": obligaba a la misma elección falsa de las pestañas
Agenda/Mes, y encendido devolvía el problema entero. La etiqueta del bloque es **el nombre sobre
el lila de `CUMPLE_COLOR`**, ni un color de persona ni el amarillo de familia — decía "Familia", y
eso metía a la abuela en la familia por la puerta de atrás justo después de haber decidido no
darla de alta.

**Los dos bloques del mes nacen plegados, y van en su propia tarjeta.** «Vacaciones y
descansos» y «Cumpleaños» cuentan **cómo es el mes**, no lo que hay que hacer hoy, y
desplegados empujaban la agenda fuera de la pantalla: en agosto, con unas vacaciones y un par
de cumpleaños apuntados, entre la rejilla y la primera fila de la lista había media pantalla de
móvil que casi nunca se estaba leyendo. Cada uno se anuncia en una línea —el título es el
botón, con cuántos hay al lado— y se abre quien quiera verlos (`SeccionPlegable`). Cuatro cosas
decididas ahí:

- **Son dos y no uno.** Juntarlos bajo un mismo título obligaba a abrir los cumpleaños para
  saber si alguien está fuera, y plegados ocupan una línea cada uno, que es justo lo que se
  quería ahorrar.
- **No es el interruptor «Ver cumpleaños» que se descartó**: aquel escondía los cumpleaños del
  mes entero y obligaba a elegir entre ver el mes o verlos; esto solo pliega una lista que sigue
  ahí, contada y a un toque.
- **Van en su propia tarjeta**, no dentro de la del calendario: colgando de la rejilla se leían
  como una parte más de ella, y no lo son — el calendario dice qué días son y esto dice cómo es
  el mes. La separación es la mínima que se nota: el hueco de `mt-2` y el borde de la tarjeta.
- **Si no hay ni ausencias ni cumpleaños, la tarjeta no se pinta**, que si no queda una caja
  blanca vacía debajo del mes.

Lo que dice la rejilla no cambia: la raya bajo el día sigue avisando de que alguien no está.

#### El día elegido en Día y Semana (27-12-2026)

**Tocar un día en la Semana lo elige, y el `+` y la vista Día le hacen caso.** Antes el `+` proponía
el día del tramo y no el que se acababa de mirar: se tocaba el martes 23 y el formulario salía con el
17. Ahora el día elegido lleva el aro verde (hoy sigue en salmón), se elige tocando la tira de los
siete días o la cabecera de su columna, y **el formulario dice a qué día va** («Se apunta el martes 23
de junio · Cambiar el día») para que el error, si lo hay, se vea antes de guardar.

**La cabecera del calendario se queda pegada en Día y Semana del móvil**, y en Semana también la
tira de los días debajo. El eje mide ~1.300 px y la página baja sola hasta la hora actual, así que a
media tarde el título con la fecha, las flechas y el `+` se iban de la pantalla y no se sabía qué día
se miraba. Para que algo se pegue, el `main` de `AppShell` ya no tiene scroll propio por debajo de
`lg` (`overflow-x-clip`): en el móvil se desliza la ventana. El eje sigue a 88 px por hora.

#### El tiempo (23-12-2026)

El calendario enseña el tiempo de **una ciudad por familia**, elegida en Ajustes → Casa. Las
decisiones, cada una con su porqué:

- **No es una vista nueva, es un dato más de las que hay.** En móvil el selector de vista
  comparte fila con el título (le quedan unos 150 px) y una quinta pestaña no cabía. Va como chip
  **no pulsable** (`ChipTiempo`): junto a la fecha en Agenda.
  **En la Agenda la fecha y su tiempo van en una fila, encima de lo que pasa ese día** (27-12-2026):
  `17 MIÉ ☀️ 18/14°`, con la máxima y la mínima, y debajo los planes y las tareas con el ancho entero. Del
  24-12 al 27-12 iban a la izquierda, en una columna de 112 px con ciudad, y a 390 px un título se quedaba en
  palabra y media; ahora un título ocupa hasta **dos líneas** antes de cortarse, y lo de al lado (la persona)
  cede antes que él. Es igual en la columna de la agenda de escritorio. En el resto de vistas va bajo el número de cada columna en Semana (con la mínima), en su propia
  línea con palabras en Día y a la derecha del rótulo en el panel del día. **En la rejilla del
  mes sí, desde el 23-12-2026** (ver «El mes y las horas»): hasta entonces no, porque las celdas
  parecían no tener sitio.
- **El mes y las horas (23-12-2026).** Se pidieron las dos cosas el mismo día que se vio el tiempo
  funcionando, y cada una tiene su decisión:
  - **Hora a hora solo para hoy y los tres días siguientes** (`DIAS_CON_HORAS`, 4; fueron 3 hasta el
    28-12-2026, y el cuarto se añadió sabiendo que a cuatro días la hora exacta de la lluvia acierta
    menos): más allá la previsión por horas se afina poco y el resumen del día dice lo mismo. Open-Meteo
    da horas de los dieciséis días y no deja pedir menos horas que días (las 384 son ~11 KB y 0,26 s,
    medido), así que **es una sola petición** con `daily` y `hourly` y el recorte a 96 horas se hace en el servidor (`leerHoras`);
    entran en la misma entrada de memoria de 30 minutos y `/api/tiempo` contesta `{ dias, horas }`.
    Que no lleguen horas **no es un error**: queda el resumen del día, que es lo que había.
  - **Día: desplegado de partida** (28-12-2026, «poner por defecto el tiempo que hace»). Del 27 al 28-12-2026
    abrió plegado («reduce el peso visual del tiempo por horas»: diecisiete filas de dibujo, grados y
    porcentaje se comían 48 px de la columna), y lo que se buscaba al abrir un día era justo eso. La línea
    del día lleva un botón **«Por horas»** (`aria-expanded`) que lo pliega y lo despliega, y lo plegado
    sigue plegado al pasar de día (el estado vive en `CalendarView`). Plegado, el canal es el de siempre (56 px) y **la lluvia se dice en la columna**, igual que en la
    semana: una **banda** en las horas de ≥ 40 % (`data-banda-lluvia`, salvia `primary-line` al 60 %, por
    debajo de los planes y sin comerse el toque) y el porcentaje en la esquina de las horas desde el 20 %
    (`data-lluvia-hora`). La banda va también en la semana. Desplegado, la esquina se calla: lo dice el canal.
  - **Día, desplegado: el tiempo de cada hora en el canal de la izquierda**, a media altura de su franja
    (`data-tiempo-hora`), con el dibujo, la temperatura y **el porcentaje de lluvia de cada hora**
    (también un 3 % o un 14 %: se mira para saber cuándo sí y cuándo no; donde llueve, ≥ 40 %, va en
    negrita y de marca, y el resto apagado), **precedido de una gota** (`Droplet`, relleno): junto a la
    temperatura, `18° 57 %` no dice de qué es el segundo número. **El 0 % no se dice**: ni gota ni
    número, la hora queda con el dibujo y los grados y la tercera columna vacía, así que las
    temperaturas no se mueven (24-12-2026: «si es cero por ciento sería mejor no sacar nada»; una
    gota pegada a los grados con un cero detrás daba a entender que algo pasaba). A un lector de
    pantalla sí se le dice, en el `aria-label`, que no se ve. El canal pasa de 56 a 104 px
    **solo en Día y solo si hay horas**: el peor caso (`-10° 💧100 %`) mide ~93 px y las horas dejan
    8 de margen a la derecha (con 84 el `100 %` se salía por la izquierda; la gota pidió 12 más).
    **Va en tres columnas** (dibujo, temperatura y lluvia; las dos de la derecha de ancho fijo, la del
    dibujo del suyo) y no como un grupo pegado a la derecha: con `3 %`, `10 %` y `100 %` de anchos
    distintos, las temperaturas y las gotas de una hora a otra no caían en la misma vertical y el
    canal se leía desordenado (24-12-2026, «el diario no lo veo mal, pero analiza si se puede
    mejorar»). Teñir las franjas de lluvia se descartó mientras hoy fue azul (chocaba con la columna
    de hoy); con hoy en salmón, es la banda de arriba.
    Va en el canal y no en la columna para no
    competir con los bloques de los eventos, y a media altura para que no pise la etiqueta de
    ninguna hora ni con el suelo de 28 px de escritorio (`e2e/tiempo.spec.ts` mide las cajas, y
    mide también ese peor caso).
  - **Semana: no un dibujo por hora, sino el porcentaje y cuándo llueve.** Siete columnas por quince
    horas son 105 dibujos, con columnas de 110 px y bloques encima (que taparían justo la hora que
    importa). La cabecera de cada día con horas dice **el porcentaje del día, también el
    bajo, pero no el 0 %** (`57 %`, `14 %`; con 0 % no sale gota ni número) y, **en la misma línea**,
    **de cuándo a cuándo** (`16–19 h`, `ventanaDeLluvia`); los demás días conservan lo que había, el
    porcentaje solo desde el 20 %. Se
    dicen las dos cosas y no una en vez de la otra: la ventana (`Lluvia 16–19 h`) sin el porcentaje
    no dice si es probable o un chubasco (23-12-2026, a petición de la familia: «se tiene que ver»).
    Con palabras («de lluvia», «de 16 a 19 h») solo en el `aria-label`. La línea del día en Día sí
    las lleva (`57 % de lluvia · de 16 a 19 h`). La ventana va **de la
    primera hora lluviosa (≥ 40 %, `LLUVIA_POR_HORAS`) a la última, solo entre las 7:00 y las
    23:00** (las 22:00 hasta el 28-12-2026: la última fila del eje es la de las 22:00 y la banda la pintaba): si llueve en dos momentos sale más larga que la verdad, pero nunca dice que no llueve
    cuando llueve. El detalle está en Día.
  - **Semana: la cabecera de cada columna es tres líneas, no seis** (24-12-2026, «la forma de
    pirámide no me conviene nada»). Antes era una pila centrada de siete piezas (día, número, dibujo,
    mínima, máxima, porcentaje, tramo) de 156 px, con el dibujo entre el número y las temperaturas.
    Ahora: **el día y el número solos en su fila**; debajo, **el dibujo y las temperaturas en otra**
    (`⛅ 🌡18°/14°`); y debajo `💧57 % · 16–19 h`, solo si hay porcentaje. Mide 89 px (45 sin tiempo: el
    tiempo suma 44, y se reservan 3 rem = 48 para las horas).
    **El dibujo va delante de las temperaturas y no detrás** (24-12-2026, «¿antes o después?»): es el
    orden del canal de Día (dibujo, temperatura, lluvia) y de la píldora de Inicio en escritorio
    (`🌧️ 🌡18°/14° · 💧57 %`), y se lee igual en todas partes. Antes iba arriba a la derecha, en la
    fila del día (`absolute`), y el día y el tiempo se mezclaban en una fila. **El ancho manda:** la
    fila mide ~97 px y la columna deja 94 de contenido (110 menos el relleno), así que ya asoma ~3 px
    por el relleno de la derecha; con `-5°/-8°` sigue dentro de la columna (lo vigila
    `e2e/tiempo.spec.ts`), pero **con `-10°/-15°` mide ~114 y se pasa ~12 px** de ella. No se corrige: es
    un frío que en España es raro, y la salida era quitar el termómetro o encoger el dibujo, que es
    lo que se pidió que se leyera. Si aparece en una ciudad de montaña, se quita el termómetro.
  - **Semana: y además la lluvia de cada hora, dentro de las columnas** (`data-lluvia-hora`,
    23-12-2026, «en la agenda semanal no veo desglosado el porcentaje por horas»). En los tres
    primeros días, una gota con el porcentaje en la esquina de arriba a la derecha de cada franja.
    **Solo las horas desde el 20 %** (`LLUVIA_QUE_SE_DICE`, la regla del mes): se probó con las de
    todas las horas y la columna era una fila de «3, 4, 5…» que tapaba el 57 que se buscaba; Día,
    que tiene un canal para decirlas, sigue diciendo todas. Va **debajo de los bloques** (los de los
    planes son translúcidos, así que se ve a través) y con `pointer-events-none`: pulsar donde hay
    una etiqueta sigue abriendo el alta de esa hora. Sin `aria-label`: son hasta ~45 etiquetas y el
    día ya dice su tramo en la cabecera; quien quiera hora a hora, la vista Día las lee una a una.
  - **Qué icono lleva cada número** (23-12-2026). **La lluvia lleva siempre una gota** (`Droplet`,
    rellena, una sola: tres `Droplets` a 6–10 px son una mancha), porque un `57 %` suelto no dice de
    qué es. **La temperatura lleva un termómetro solo donde hay palabras y sitio**: la cabecera de
    cada día en Semana y la línea de Día; en las horas de Día y en el mes no, donde el `°` ya la
    identifica y el ancho es el que es (en el canal habría pedido ~12 px más, hasta 116). Y la línea
    de Día va en **tres grupos que no se parten por dentro** (`estado · 🌡 18°/14°`, `· 💧57 % de
    lluvia`, `· de 16 a 19 h`) y salta de grupo si no cabe: con `whitespace-nowrap` en todo, un
    `Chubascos de nieve` la recortaba por el borde de la tarjeta (`e2e/tiempo.spec.ts` le pone ese
    estado y mide que sigue dentro).
  - **Mes: el tiempo del día, todo junto en una línea** (24-12-2026, «se ve raro»: eran tres piezas
    sueltas alrededor del número, y la mínima no salía). **Móvil: abajo del todo, bajo los puntos**,
    el dibujo y **la máxima** (`⛅ 18°`; la mínima solo desde `xl`, 27-12-2026: `15/11°` en una celda de
    ~51 px se salía por el borde en la semana de Inicio, y la previsión entera está en el panel del día), en el
    flujo y centrado, **en gris y un punto más fino** (el dibujo, de 12 px): con las temperaturas en
    tinta y negrita los **puntos de lo que hay ese día**, que son lo importante de la celda, quedaban en
    segundo plano («que se note más», 24-12-2026). Por eso los puntos miden **9 px y no 7** (los de días
    pasados, al 55 % y no al 40 %) y la línea reservada, 14 px. Es igual en la semana de Inicio, que usa las
    mismas celdas. Desde `lg` el tiempo sigue en tinta y negrita. **Escritorio: a la derecha de la misma fila del número**, que pasa a la
    izquierda y deja de ir en un círculo: el dibujo, la máxima (y la mínima desde `xl`, donde la celda
    pasa de unos 140 px) y la lluvia (ver abajo); es `absolute` y no hace crecer la celda. Es una
    sola caja y un solo `data-tiempo`: no se renderiza dos veces. Antes: el dibujo a la izquierda del
    número, la máxima a la derecha y la lluvia debajo; y antes, en móvil, una franja encima del
    número (se probó abajo a la derecha y **tapaba el tercer punto de actividad**). `reservaTiempo`
    ya no suma relleno arriba sino que deja **la línea reservada abajo** aunque ese día no tenga
    previsión, para que las filas midan igual. `e2e/tiempo.spec.ts` comprueba que en las dieciséis
    celdas va centrada, bajo el número y los puntos, dentro de la celda y con la máxima. El nombre
    del botón lleva el tiempo escrito (**también la lluvia, que la celda ya no pinta en el móvil**):
    dentro de un botón el `aria-label` de un hijo no se lee.
  - **Mes: la lluvia del día, con su gota, si merece decirse** (`LluviaDelDia`, `data-lluvia-dia`;
    23-12-2026). Es una pieza aparte del chip y también `absolute`, **solo desde el 20 %**
    (`LLUVIA_QUE_SE_DICE`: por debajo es ruido, y en el mes no hay horas que lo maticen). No cabe al
    lado: la celda mide ~51 px en el móvil y ~109 en escritorio con el número en medio. En
    **escritorio** va a continuación de las temperaturas, en la misma fila (`💧57`), y **el signo
    solo desde `2xl`** (1536 px): a 1440 px el mes comparte ancho con la agenda y la celda mide ~108 px.
    **Entre 1400 y 1439 px no se pinta**, porque ahí el mes se estrecha para dejar sitio a la agenda y
    pisaba el número; por debajo de `xl` tampoco. **En el móvil no se pinta** (24-12-2026, «en
    móvil quita el porcentaje»): no cabe junto a `máx/mín°` en una celda de ~51 px y se prefirió ganar la
    mínima; el dibujo ya distingue la lluvia y el porcentaje sigue en el detalle del día y en el nombre
    del botón. Se probó antes apilada bajo el dibujo (pegada a las cifras se leía «1757»), en la
    esquina opuesta y, en móvil, junto al dibujo sobre el número. Va en negrita y de marca desde el
    40 % y apagada entre el 20 y el 39. `e2e/tiempo.spec.ts` mide las celdas (dentro,
    sin pisar dibujo, puntos, títulos ni la **tinta** del número: la caja de su línea trae aire de
    interlineado y la rozaba sin tocar un píxel pintado).
- **El dibujo es un emoji, y no todos se dibujan bien en todas partes.** `🌫️` (niebla) y `🌁` salen en
  Windows 11 como un **cuadrado** pálido —el segundo con una ciudad dentro— que a 20 px no se sabe qué
  es (24-12-2026, «el icono de nubes en forma de cuadrado queda fatal»). La niebla usa `☁️`, el mismo que
  «cubierto»: se parecen y la palabra va al lado (`aria-label`, `title` y la línea de Día). Está en
  `EMOJI_POR_ESTADO` y un test unitario impide que vuelvan. Se miró cómo salían los demás
  (`☀️ 🌤️ ⛅ ☁️ 🌦️ 🌧️ 🌨️ ⛈️`) en el mismo navegador y todos se leen. **Solo se ha mirado en este
  Windows**: en Android o iOS cada emoji es otro dibujo; si alguno sale raro, el cambio es esa línea.
  La salida de fondo, si hay más sorpresas, es sustituirlos por iconos SVG propios (`lucide`), que
  salen igual en todas partes pero pierden el color.
- **Se lee de un vistazo.** El dibujo mide 20–24 px y las temperaturas van en tinta (la máxima en
  negrita, la mínima más suave; **salvo en la celda del mes del móvil**, donde van en gris para que manden los puntos), apiladas bajo el número del día. Empezó en 11 px y gris apagado, y
  con el móvil a un brazo no se veía (23-12-2026). En la semana, el dibujo y las temperaturas van en una
  fila bajo el número del día. La semana descuenta de la altura de la hora lo que
  ocupa la fila de días con el tiempo delante (3 rem). `e2e/tiempo.spec.ts` fija los tamaños.
- **El dibujo nunca va solo.** El estado, las temperaturas y la lluvia van en `aria-label` y
  `title`, y el color no dice nada (es tinta). La probabilidad de lluvia de un día **sin horas** se
  dice solo desde el 20 % (`LLUVIA_QUE_SE_DICE`), en el panel del día y bajo cada columna de la
  semana más allá del tercer día: por debajo es ruido. **Con horas** (la vista Día y los tres
  primeros días de la semana) se dice también el bajo (un 3 %, un 14 %): ahí es la respuesta a «¿llueve
  hoy?». **El 0 % no**: no sale ni la gota ni el número, que la ausencia ya dice lo mismo (a un lector
  de pantalla sí, en el `aria-label`).
- **La ciudad es de la familia y no del dispositivo**: columnas `weather_city`, `weather_lat` y
  `weather_lon` en `families` (las tres o ninguna, con el `check` `families_tiempo_valido`), y
  solo un admin la cambia, como las franjas de comida. Por dispositivo habría pedido a cada
  persona repetir el paso. Se elige **buscando por nombre y tocando un resultado con su
  provincia** (hay tres «San Sebastián»), no con coordenadas.
- **El navegador nunca habla con Open-Meteo.** Aunque la API contesta con CORS abierto,
  `connect-src` no se toca: abrirlo en una app con DNI e informes médicos para pintar un emoji era
  pagar mucho por poco, y cada móvil mandaría su IP a un tercero. Pasa por `/api/tiempo` y
  `/api/tiempo/ciudades`, con `requiereSesion`, y una previsión se guarda **30 minutos en memoria
  del proceso** (la clave son las coordenadas redondeadas a dos decimales, así que dos familias
  de la misma ciudad comparten entrada). Si Open-Meteo falla se sirve la última de hace menos de
  seis horas.
- **`/api/tiempo` solo sirve la ciudad de una familia de quien pregunta**: antes de salir a
  ningún sitio consulta `families` con el cliente del usuario (RLS) por esas coordenadas. Sin eso
  sería un proxy abierto a cualquier cuenta —el registro está abierto— y un bucle de coordenadas
  gastaría el cupo diario de todas las casas.
- **Que falle no es un error de la pantalla.** Sin ciudad, sin red o con el proveedor caído, el
  calendario se pinta igual y sin chips; el hook no escribe en la consola (`runtime.spec` falla
  con cualquier `console.error`). Los días fuera de los 16 de previsión, y los pasados, no llevan
  nada: la previsión empieza hoy.
- **En modo demo no se sale a la red**: `previsionDeDemo` da un tiempo de mentira que es el mismo
  para la misma fecha, `horasDeDemo` sus veinticuatro horas (coherentes con el día: la máxima a las
  15, la mínima a las 3 y, si llueve, de 16 a 19) y `ciudadesDeDemo` una lista corta. Así la suite
  no depende de un servidor ajeno.
- **Proveedor: Open-Meteo, solo uso no comercial.** Gratis, sin clave y con geocoding propio;
  sin garantías de servicio y con tope de 10.000 llamadas al día. Si Farpi llevara publicidad o
  cobrara, habría que pasar al plan de pago o cambiar de proveedor. La licencia (CC BY 4.0) pide
  decir de dónde sale el dato: lo dice la tarjeta de Ajustes, con enlace, y `/privacidad`. Cambiar
  de proveedor es tocar `tiempo-openmeteo.ts`: lo demás solo conoce `TiempoDelDia`,
  `TiempoDeLaHora` y `CiudadEncontrada`. Se descartó AEMET (oficial, pero pide clave, solo cubre España y
  no se leyeron sus condiciones enteras) y MET Noruega (exige identificarse con un contacto real
  en cada petición).
- **Sale en Inicio**, junto al saludo de la tarjeta del día, **con palabras** (27-12-2026): «🌧️ Madrid ·
  18°/14°» y debajo «Lluvia posible de 16 a 19 h · hasta 57 %». Era `🌧️ 🌡18°/14° · 💧57 % · 16–19 h`: no
  decía de dónde era el tiempo —es el de la casa, no el de donde está el móvil— y el 57 % del día parecía
  el de esas tres horas; ahora el porcentaje es **el más alto de las horas con lluvia**. **Tocarlo abre un
  sheet con el tiempo de hoy** (`TiempoDelDiaSheet`) y no el detalle de «Esta semana», que es lo que hizo
  unas horas: bajaba la página y se llevaba el día que se tenía elegido allí. El sheet dice la ciudad, la
  máxima y la mínima con su nombre, la lluvia por tramos, qué planes con hora coinciden con ellos, «Ver por
  horas» y, solo desde `lg`, Ajustes → Casa (la línea «El tiempo de Madrid, la ciudad de la casa · Se cambia en
  Ajustes → Casa» no sale en el móvil desde el 28-12-2026, ni aquí ni en el detalle de hoy de «Esta semana»: era
  una línea entera para algo que se cambia una vez); al cerrarse todo sigue donde estaba. Va sin entrada de historial, como
  `MoreMenu`, porque lleva enlaces que navegan. **Sigue sin salir en el resumen de las siete**, que sería
  barato (ya sale del servidor) y no se pidió.
- **Un plan «coincide con la lluvia» solo con las horas del día** (`tramoDeLluviaDelPlan` y
  `planesConLluvia`, en `lib/timeline.ts`): se solapa al menos un minuto con un tramo (`tramoDelEvento`, que da
  una hora a lo que no tiene fin). **Nunca por el porcentaje del día**: un 70 % el domingo no dice a qué hora
  llueve, y atribuírselo a un plan de las 11 sería inventarlo. Lo dicen el sheet del tiempo y la Agenda
  («Posible lluvia», debajo del título para que título, hora y dueño se sigan leyendo enteros). Un plan de
  todo el día no coincide con nada.
- **La lluvia se dice por tramos, no como una ventana** (27-12-2026, `tramosDeLluvia` y
  `resumenDeLluvia` en `lib/tiempo.ts`). La ventana iba de la primera hora con lluvia a la última: si
  llovía de 8 a 9 y de 17 a 19 decía «de 8 a 19» y se comía justo lo que se quería saber, que a
  mediodía no llueve. Uno o dos tramos se nombran («de 8 a 9 y de 17 a 19 h»); con más, «lluvia
  intermitente», y el detalle está hora a hora en Día. En Día cada tramo es una banda azul suave
  (`--color-lluvia`, con el texto en `--color-lluvia-strong`, 5,4:1 sobre la banda) con un solo
  rótulo. **Qué frase toca lo decide `cuandoLlueve` y no el diccionario**, que solo recibe números.
- **«Sin lluvia», «lluvia sin dato» y «sin detalle por horas aún» son tres cosas** en el detalle del
  día: el 0 %, que el proveedor no dé el dato, y un día de lluvia que aún no entra en las horas. **Lo
  último solo se dice si de verdad faltan**: el panel del día (`DayPanel`, en Inicio y en Mes) recibía el
  resumen del día y no sus horas, y de hoy, con dos tramos que Inicio ya decía, contestaba «sin detalle
  por horas aún». Ahora recibe las horas del día elegido, de la misma respuesta de `useTiempo` (ninguna
  petición más), y con tramos dice lo mismo que Inicio: «Lluvia posible de 8 a 9 y de 17 a 19 h · hasta 57 %».
- **En el eje, un porcentaje por cambio y no por hora** (`lluviaDelEje`). Tres horas al 57 % eran tres
  «57 %» en la misma banda. Un tramo igual de principio a fin lo dice una vez, en su rótulo («16–19 h · 57
  %»); uno que sube o baja, en la primera hora y en cada hora en que cambia. El detalle completo sigue en
  «Por horas». Los umbrales (20 % para decirse, 40 % para la banda) no cambian.
- **En modo demo se puede probar con otra previsión** (`CLAVE_TIEMPO_DE_EJEMPLO` en `localStorage`): la
  de la demo llueve siempre de 16 a 19 con el mismo porcentaje, y dos tramos, un porcentaje que cambia o
  un día sin dato no salían nunca. Solo lo lee `tiempo-cliente.ts`, y solo sin credenciales.
- **Las cabeceras del eje se quedan pegadas** (27-12-2026). En la semana del móvil la cabecera de las
  columnas iba dentro del eje, que se desliza a lo ancho, y un contenedor así no deja pegarse nada a lo alto:
  al bajar a la tarde se iban los días, su tiempo y su «2 tareas». Ahora, cuando no caben los siete, va
  **fuera del eje y junto a la tira**, compacta (el día, el dibujo con la máxima y la gota, y la casilla con
  las tareas), y sigue al eje con un `translateX` de su desplazamiento. Lo que no cabe —el tiempo entero—
  sale al tocar el día, en el mismo sheet del tiempo. Donde caben los siete por debajo de `lg`, el eje deja
  de ser un contenedor con scroll y la cabecera de siempre se pega sola. En Día, la línea del tiempo con
  «Por horas» va fuera del eje y pegada bajo la fecha; por eso `porHoras` vive en `CalendarView` y no en
  `Timeline`. En escritorio, todo como estaba.
- **El sheet del tiempo lleva el día hora a hora** (28-12-2026, «en la semana del móvil tendría que salir el
  tiempo por horas»). En la Semana no cabe el canal de «Por horas» de Día (son siete días), así que va en
  el sheet que se abre al tocar el tiempo de un día: una tira que se desliza a lo ancho, de 7 a 21 h
  (`horasDeLaTira`), con la hora, el dibujo, los grados y la lluvia si la hay, y en azul desde el 40 %, como
  las bandas del eje. Hoy arranca en la hora en curso. Solo los cuatro primeros días tienen horas; del
  quinto en adelante, el sheet sale como antes. Es el mismo sheet que abre Inicio.
### Inicio

Inicio contesta **"¿qué tenemos que saber hoy?"**, y de ahí salen casi todas sus reglas: **no
salen** ni las notas (la clave del wifi es de siempre, que es lo contrario de hoy) ni Finanzas
("llevas 180 de 300 en la compra" es del mes), porque meterlo ahí convertiría la primera pantalla
en un cuadro de mandos.

**Contesta "qué queda", no "qué había".** Los planes que ya han pasado se atenúan y el siguiente
lleva la hora en verde: el desayuno de las 8:00 y la cena de las 21:00 se leían igual a las 20:00.
Manda la **hora de fin** cuando la hay, así que una comida de 14:00 a 16:00 no se apaga a las
15:00: apagar lo que está pasando es lo contrario de lo que se busca. Lo de todo el día no se
atenúa nunca —no tiene hora— y tampoco puede ser "el siguiente". Y **no se marca nada antes de
hidratar**: `/home` se prerenderiza y el HTML servido llevaría la hora del build. Se descartó una
etiqueta "Ahora" en la fila: puede faltar hora y media para el dentista, y además añade un
elemento a una tarjeta que ya lleva cuatro bloques.

**La fecha va en la cabecera de la app, no en la tarjeta** (23-12-2026, a petición de la familia:
«quedaría sutil»). `TopBar` pone en Inicio, donde las demás pantallas ponen su nombre, «Miércoles,
17 de junio», **con el mismo peso que el título de cualquier otra pantalla** (18 px extrabold en tinta,
desde el 27-12-2026: del 24-12 al 27-12 fue `muted` a 16 px, y se leía como un subtítulo de nada; los
títulos de pantalla dejaron a la vez el verde, que se queda para lo que se pulsa); el encabezado sigue llamándose «Inicio: Miércoles, 17 de junio» para quien escucha
(`sr-only`). Dónde estás ya lo dice la pestaña marcada de la barra de abajo. Solo se pinta tras
hidratar (el HTML servido llevaría el día del build) y la tarjeta ya no la repite: es la
reversión **deliberada** de lo que decía el comentario de `TopBar` (el saludo con la fecha debajo en
dos sitios era decir la hora dos veces); el saludo sigue solo en la tarjeta.

**La tarjeta dice tres cosas que antes había que buscar** (23-12-2026): el tiempo de hoy, cuál es el
siguiente plan y cuánto falta, y un `+` para apuntar. **Y en el móvil cabe en menos sitio**
(24-12-2026, «el buenos días y demás se come mucho espacio»): de 134 px de cabecera antes del primer
plan a ~114, y las filas de debajo, de 77 a 46 los planes y de 68 a 45 las tareas. Lo que se
decidió, y lo que se descartó:

- **La cabecera es una sola fila y la tarjeta es blanca** (`HomeView`, 24-12-2026, «lo veo mucho saludo y poca
  información»). El saludo, **en pequeño**, y **el tiempo a su derecha, en la misma línea**, como ya iba en
  escritorio (en el móvil bajaba a una fila propia: una fila menos; si no cupiera, salta debajo en vez de
  recortarse). **El `+` va a la derecha de esta misma fila** (24-12-2026, «da de alta muchas cosas»: arriba, que es
  donde se busca; ver más abajo). Ya no hay casita con
  sol ni saludo grande ni caja crema con degradado: la tarjeta es la misma superficie blanca, con borde y
  sombra, que las demás secciones, y lo primero que se ve de la pantalla son los planes.
  `DayIllustration` se queda solo en el login y la portada. Desde `lg` el saludo se agranda y la línea
  de «Siguiente» ocupa lo que sobra; por debajo de `lg` no se pinta.
- **El tiempo es `ChipTiempo forma="hoy"` dentro de `TiempoDeHoy`**: el dibujo, «Madrid · Máx. 18° ·
  Mín. 14°» y, si llueve, «Lluvia posible de 16 a 19 h · Hasta 57 %» —sin la palabra del estado, que ya
  dicen el dibujo y el `aria-label`—. **En el móvil tiene su propia fila** bajo el saludo y el `+`
  (27-12-2026), de lado a lado y tocable entera (abre el sheet del tiempo de hoy), con una tercera línea
  **solo si un plan con hora cae en un tramo de lluvia**: «Coincide con Reunión de vecinos a las 18:30», o
  «Coincide con 2 planes» (los nombres, en el sheet). La ciudad es lo que se recorta si no cabe; las
  temperaturas y la hora, nunca. Desde `lg` va junto al saludo, como antes. Es un único marcado (la
  cabecera es una rejilla en el móvil y `display: contents` hace que el saludo y el tiempo caigan en ella).
  El porcentaje sin tramos solo desde el 20 %: aquí el sitio es lo que falta y un «3 %» no es algo que
  saber hoy. Sin ciudad, o con el proveedor caído, **no
  sale nada**; con ciudad reserva su fila desde el primer pintado.
- **Un día sin planes ni tareas, en escritorio** (24-12-2026, «¿no se puede dejar mejor estéticamente?»): la columna de
  planes mide lo que la de Comidas, y el mensaje de calma pequeño y a media altura la dejaba casi vacía. Ahora lleva su
  rótulo («Planes de hoy»), como las otras columnas, y el mensaje va **centrado**, con el corazón más grande (en los
  tokens `calma` y `calma-strong` de `globals.css`, el crema y el marrón de siempre) y un enlace
  «Apuntar un plan» que abre el formulario del calendario. En el móvil sigue siendo una fila compacta, sin enlace (el `+`
  de la cabecera está a un dedo). El saludo, la ciudad y el tiempo se centran en vertical (`lg:items-center`): por la
  línea base el tiempo quedaba unos píxeles por encima.
- **«Siguiente»** usa `siguientePlan` y `cuantoFalta` (`lib/inicio.ts`). **En el móvil ya no es una
  línea de la cabecera: va bajo el título del propio plan resaltado** («Siguiente · en 4 h 30 min»),
  que es de lo que habla; la cabecera gastaba una fila para decir lo que el plan de debajo ya dice.
  **En escritorio, la línea junto al saludo dice solo cuánto falta** («Siguiente · en 4 h 30 min»,
  27-12-2026): con el título y la hora, «Reunión de vecinos · 18:30» salía dos veces a un palmo, en
  la cabecera y en la primera fila de los planes, que ya va resaltada. Los dos llevan
  `data-siguiente` y solo uno se ve a cada ancho (los tests lo leen con `:visible`). Un plan **en
  curso** dice «Ahora»; solo ocurre con plan que tiene hora de fin (sin ella `planYaPasado` lo da
  por pasado al empezar). Tampoco se pinta antes de hidratar, por lo mismo que el resto de la tarjeta.
- **Cada plan es una línea en el móvil**: la hora, el título y, **a la derecha**, quién lo tiene
  (rejilla de tres columnas en `TodayEvents`; desde `lg`, dos, con el chip bajo el título como antes).
- **Las filas de la compra y de las tareas miden lo que su botón de marcar, 44 px** (`py-0` en el
  móvil; el relleno de 4 y 12 px las dejaba en 52 y 68): con varias cosas apuntadas cada pixel de
  relleno se multiplica. Los botones de marcar siguen midiendo 44×44 (`e2e/movil.spec.ts`).
- **El `+` abre un sheet** —«¿Qué quieres apuntar?»: un plan o una tarea— y cada
  fila abre **el formulario que ya existe** (calendario, Tareas): apuntar desde Inicio no
  tiene formularios propios. Es un sheet y no un menú flotante porque no se crean overlays propios.
  Va sin entrada de historial, como `MoreMenu`, porque cierra y abre otro sheet en el mismo
  instante. **El formulario del plan es uno solo para crear y para abrir**: dos `EventSheet` en la
  misma página repetirían `#event-title`. **La compra no está en este menú** (28-12-2026): hubo una
  tercera fila, «Algo en Compra», que apuntaba en la lista que la app elegía sola, y no gustaba que el
  `+` de hoy decidiera la lista; la compra se apunta con el `+` de «Listas de casa», que dice en cuál cae.
  **Vive arriba, a la derecha de la cabecera de la tarjeta de hoy** (24-12-2026, «da de alta muchas
  cosas»). Pasó un rato al rótulo de «Esta semana» (para no gastar una fila en el móvil) y volvió: con el
  saludo y el tiempo en una sola línea, el botón ya no cuesta una fila, porque en el móvil le roba su relleno
  a la tarjeta (`-my-2`: la cabecera crece 8 px). **El precio**: son 56 px menos de ancho, y a 390 px el tiempo con
  lluvia (206 px) ya no cabe junto al saludo y baja debajo (sin lluvia sigue en la línea; desde ~430 px, siempre).
  No vive en `TopBar` porque los sheets cuelgan de esta pantalla. Se descartó un `+` flotante (la regla de
  `ViewHeader`: el alta va arriba).
- **El `+` de arriba apunta para hoy, y lo dice** («Apuntar para hoy», a la vista: `BotonAlta` con
  `conTexto`, 27-12-2026). **El día elegido en «Esta semana» tiene su propia acción**, debajo de su
  detalle: «Añadir al martes 29», que abre el formulario del plan directamente con esa fecha. Quien
  había tocado el martes y pulsaba el `+` recibía un formulario para hoy. Con hoy elegido la acción no
  sale (ya está la de arriba). Cerrar el formulario no cambia el día elegido.
- **El formulario del plan, sin filas de sobra** (24-12-2026, «que ocupe una fila no me gusta»). El
  **micro va a la derecha del título** (el botón `icono` de 44 px, que se hizo para ir junto a un campo):
  dictar rellena el título, el día y la hora, así que es de donde se empieza, y suelto era una fila
  entera. El **aviso es una campana al final de la fila de la hora**, no una fila de cinco píldoras
  debajo (etiqueta y dos líneas de opciones, ~130 px): avisar es «a qué hora», y ahí está. Es un
  `select` nativo con la campana pintada encima y `opacity-0`: en el móvil abre el selector del sistema,
  que **no se recorta dentro del sheet** (un menú propio, como el de las vistas, quedaría cortado por
  su scroll), y se lee como «Avisar, combobox». Apagada si no hay aviso; con aviso se tinta del color de
  marca y **debajo, solo entonces, una línea** dice cuánto y a quién le llega. Solo en un plan con hora:
  en todo el día, cumpleaños y vacaciones no hay campana y la fila de la hora vuelve a dos columnas.

**La tarjeta es una sola superficie, y en escritorio, tres columnas.** Planes, tareas y menú eran
tres cajas blancas con borde y sombra dentro de una caja melocotón, dentro de la pantalla: caja
dentro de caja dentro de caja, con 12 px de aire entre cada una en el móvil. Ahora los tres bloques
solo ponen su rótulo y sus filas; el recuadro y las líneas entre ellos son de `HomeView`. En
`lg` se reparten con `grid-flow-col`, **tantas columnas como bloques** y no tres fijas: un día sin
tareas ni menú sigue siendo un solo bloque a todo el ancho, como antes. «Planes de hoy» solo se
ve en escritorio, donde comparte fila con los otros dos; en móvil abre la tarjeta justo bajo el
saludo y se queda para quien escucha. Si ningún bloque tiene nada que decir —un día con solo un
cumpleaños— el recuadro se apaga solo (`empty:hidden`) y no queda una caja blanca vacía.

**La compra se ve sin desplegar** (23-12-2026). Plegada enseñaba solo los nombres de las cestas:
decía *dónde* faltaba algo pero no *qué*, y la pregunta de la puerta del súper —«¿hace falta
leche?»— obligaba a abrirla. Ahora se ven **las tres primeras cosas de la cesta principal** —la
misma a la que apunta el `+`, que se pasa desde `HomeView` y no se recalcula: un empate se rompería
distinto— y el pliegue es un botón **«Ver todas las listas» con un chevron** (24-12-2026; antes decía «Y 10 más ·
Farmacia, Casa», que se leía como una cifra suelta y no como un botón; el enlace del pie a la pantalla de Listas
pasó a «Ir a Listas» para no repetir el texto; **el 28-12-2026 se quitó**: en la cesta se ve lo que falta y
se apunta, y Listas ya está en la barra de abajo). Siguen valiendo la regla de agosto (**ni total por cesta ni el
nombre de la lista repetido**: la principal encabeza sus filas y abierto cada una va
encima de lo suyo) y que el pliegue y el despliegue se toquen en el mismo sitio, **debajo**; antes
el botón estaba arriba y saltaba al abrir. Sin nada que desplegar —todo a la vista y ninguna otra
lista— no hay botón.

**La primera pantalla del móvil sigue enseñando que hay compra debajo** (`e2e/movil.spec.ts`, el
rótulo de «Listas de casa» tiene que quedar sobre la barra de abajo a 390×844). Con la cabecera
nueva ya no cabía, y se recuperó el sitio donde no costaba nada: filas de tareas de 44 px en vez de
52 (el botón ya medía 44), un saludo sin la holgura que tenía y menos aire entre bloques. **Si algo
más entra en la tarjeta, ese test avisará antes que nadie.**

**Las tareas de hoy tienen tope, y la píldora dice desde cuándo.** Seis atrasadas —que no es un
caso raro, es lo que pasa en cuanto una semana se tuerce— empujaban la compra y los planes fuera de
la primera pantalla: lo urgente tapaba lo de hoy. Cuatro y "Y N más". Como `selectTodayTasks`
respeta el orden de `selectTasks` —primero lo atrasado, después por fecha y por prioridad—, cortar
por arriba deja fuera lo menos urgente. Y "Atrasada · 17 jun" en vez de seis "Atrasada" idénticas,
que no dejaban ver cuál llevaba un día y cuál un mes.

**Lo que viene es una semana, no tres listas** (24-12-2026, «una vista del calendario semanal y no una
entrada en la agenda solo»). Justo bajo la tarjeta de hoy, `SemanaDeInicio` pinta **siete días desde hoy**
con las mismas celdas del calendario —`MonthGrid` con la prop `dias`: el número, el tiempo, los puntos de
quién tiene algo y las franjas de ausencia— y debajo **el detalle del día elegido**, que es el mismo
`DayPanel` de Calendario (festivos, ausencias, cumpleaños, planes, tareas). El rótulo del día lleva **un filete
debajo** (24-12-2026, «para saber dónde hay que hacer clic»): separa la fecha y el tiempo de lo que se toca, y vale igual
en el calendario, que usa el mismo panel. Sustituye a «Mañana»,
«Próximos días» y «Próxima semana», tres listas que había que leer enteras para saber cómo estaba la
semana: en una rejilla se ve de un vistazo qué día está cargado y cuál está libre.

- **Arranca en hoy, sin repetir la tarjeta de arriba** (28-12-2026). Arrancó en mañana, porque lo de hoy
  ya está arriba, y mañana salía marcado en la semana sin haberlo tocado nadie: se leía como si fuera hoy
  («¿por qué sale en verde el día siguiente?»). Ahora el marcado es hoy y su detalle (`DayPanel` con
  `sinLoDeHoy`) **no repite** lo que dice la tarjeta —planes, tareas con las atrasadas, cumpleaños— y se
  queda con lo que ella no dice: el tiempo, los festivos y quién falta. Sin nada de eso no pone «Nada
  apuntado», que sería falso. La semana va **siempre** justo debajo de la tarjeta (se fue la regla de que
  «Mañana» subiera de noche, `mananaVaPrimero`). Si el día elegido sale de la ventana (pasa la medianoche
  con la pantalla abierta), vuelve a hoy.
- **El día elegido se lleva al calendario y se conserva al volver** (27-12-2026). El pie del detalle dice
  qué día abre —«Ver el sábado 20 en el calendario»— y lo abre en la vista Día con esa fecha
  (`/calendar?dia=…`, que `CalendarView` lee solo al montar y valida con `fechaDeFuera`); el `+` del
  calendario propone ese día. La elección vive en `sessionStorage` y no en `localStorage`: sobrevive a ir
  y volver, pero abrir la app otro día empieza otra vez en hoy. **Recargar Inicio también vuelve a hoy**
  (28-12-2026): `sessionStorage` sobrevive a la recarga y el día elegido se leía como un fallo. Se mira la
  entrada de navegación del documento (`esRecargaDe`), y solo si lo recargado es Inicio: recargar el
  calendario y volver por la barra no lo pierde. «Ver calendario» de la tarjeta de hoy y la
  barra de navegación siguen abriendo la vista de siempre: no se cambia por dónde se entra normalmente.
- **Son siete días desde hoy, no la semana natural**: un sábado sigue habiendo siete celdas, y la misma
  ventana móvil que el calendario en móvil. Desaparecieron `selectUpcomingEvents`, `partirPlanesProximos`
  y `agruparPlanesPorDia`, que repartían los planes en las tres cajas, y sus tests.
- **Se descartó** dejar la agenda del calendario embebida: era una lista más, y lo que se pedía era la
  vista. Tampoco se pinta antes de hidratar (la ventana sale de la hora del cliente).
- **Las secciones de Inicio comparten estilo**: `HomeSection` ya no admite icono ni color de acento (un
  filo de color y un icono en burbuja por sección eran cinco colores para decir lo mismo que el rótulo),
  y las filas de «Lo demás por hacer» dicen la fecha como Tareas, «18 jun», no «06/18».
- **Lo que ya está arriba no se repite debajo** (27-12-2026). Las tareas del día elegido en la semana
  salen en su detalle y **no** en «Lo demás por hacer»; en su lugar, una línea lo dice («2 del jueves 18
  están arriba, en la semana», `data-en-la-semana`) y el enlace a Tareas sigue llevando a todas. Al
  elegir otro día vuelven a su sitio. La cuenta es de `lib/inicio.ts` (`tareasFueraDelDia`,
  `diaElegidoDeLaSemana`), y por eso el día elegido vive ahora en `HomeView` y no en `SemanaDeInicio`.

**El aviso de los papeles que caducan** es lo único de la casa que se estropea solo y sin avisar:
el DNI vale hasta que un día no vale. El dato estaba (`selectExpiryState`) y el recordatorio diario
ya lo mandaba por push, pero en pantalla había que entrar en Documentos. **No usa `HomeSection`** y
es a propósito: las secciones son el ritmo de lo que se mira a diario, y esto no está casi nunca
—los días normales devuelve `null` y no ocupa nada—; cuando está no se navega, se atiende. Una
tarjeta con rótulo en mayúsculas y "ver todos" al pie prometería una lista que se consulta, y
habría gastado además el quinto color de acento en una paleta de marca que solo tiene cuatro. Con
un solo papel se dice **cuál** y **cuándo** —«"DNI de Carlos" caducó el 20 de agosto»—, que es la
diferencia entre un aviso que se atiende desde la cama y uno que obliga a entrar a ver de qué
habla; con varios ya no cabe y se cuentan. Dos tonos: lo vencido en rojo porque ya está mal, lo que
va a vencer en el amarillo de los avisos, que dice "hay tiempo, pero ponte".

**Se descartó el saludo con el nombre de la familia.** El saludo contextual ya estaba
(`getGreeting`); lo nuevo habría sido el nombre, y hay una familia por sesión, no se confunde con
ninguna y el dato ya vive en el selector de familia. Un nombre que nunca cambia, en el renglón más
caro de la pantalla, deja de leerse a la semana.

**El enlace del pie de cada sección** («Ver calendario», «Ver todas las listas») va en
`primary-strong` y con un chevron: era el único sitio pulsable de la tarjeta y el que peor se leía
—verde de marca sobre blanco, 2,61:1, y encima el texto más pequeño de la pantalla, 12 px—, y en
una tarjeta sin bordes ni fondo propio un texto suelto al pie no se distingue de un rótulo.

### Notas

Lo que hay que tener apuntado en una casa y no es una fecha, una tarea ni un papel: el teléfono del
pediatra, la clave del wifi, la talla de las botas, dónde está el contador de la luz. Es la sección
más pequeña de la app y se queda así.

**Una nota es un título, un texto libre y un emoji.** Sin categorías, sin campos y sin tipos de
nota. Se consideró la variante con tipos —"teléfono" con botón de llamar, "contraseña" con botón
de copiar— y se descartó por dos cosas: obliga a elegir tipo antes de escribir, y no hay respuesta
para el código de la alarma, que es teléfono y contraseña a la vez. Lo que hace falta apuntar en
una casa —"el contador está en el rellano, la llave pequeña del llavero azul"— no cabe en un campo.
También se descartaron carpetas: una familia tiene veinte notas, y para veinte manda el buscador.

**La nota se lee desde el índice**, con sus saltos de línea, hasta seis líneas. Es la diferencia
con `DocCard`, a la que se parece: un documento es un archivo que hay que abrir, una nota **es** su
contenido, y obligar a tocar para ver el teléfono del pediatra convierte en dos gestos lo que tiene
que ser cero. Por eso el texto va a 14 px y en tinta (27-12-2026), no a 12 en gris como una nota al
pie: es lo que se viene a leer.

**La tarjeta no lleva fecha.** Llevaba el `updated_at` al pie y no contestaba nada: una nota no
vence ni llega tarde. Si algún día hace falta decir que una nota está vieja, se dirá cuando lo esté
—«sin tocar desde junio»— y no en todas.

**Y se copia desde la tarjeta** (27-12-2026): «Copiar» y «Editar» son dos botones al pie, y la
tarjeta ya no es un botón entero sino un `article` con el texto seleccionable. Copiar la clave del
wifi pasaba por abrir el formulario, con el riesgo de cambiarla sin querer; leer y copiar es lo que
se hace con una nota casi siempre, y editar casi nunca. Una nota larga (más de seis líneas o 240
caracteres) se abre entera con «Ver entera».

**Fijar es lo único que ordena por encima del tiempo.** Ordenar solo por `updated_at` no vale: la
clave del wifi se consulta todo el año y no se edita nunca, así que cualquier nota escrita ayer la
hundiría. Se marca en el sheet y no en la tarjeta, porque un botón no puede llevar botones dentro
—la misma piedra con la que tropezó `DayCell` al empezar a escribir títulos— y partir la tarjeta
en dos zonas pulsables por un gesto que se hace una vez no sale a cuenta.

**Lo que se escribe se guarda en texto plano**, protegido por la RLS y por nada más. Es una
decisión consciente y tiene su letra pequeña: la CSP lleva `'unsafe-inline'` en los scripts, así
que un XSS en línea llegaría a la sesión y con ella a las notas, y quien tenga el panel de Supabase
o la clave de servicio las lee. Se valoró cifrarlas con una clave derivada de una frase familiar y
se descartó: hay que resolver cómo la comparten cinco personas, qué pasa al entrar desde otro móvil
y qué pasa cuando alguien la olvida —se pierde todo—, y eso es un proyecto, no una sección. Lo que
sí se hace es decirlo donde se lee: el sheet lo avisa bajo el campo de contenido y `/privacidad` lo
repite. **Sirve para la clave del wifi de casa; no es un gestor de contraseñas.**

### Documentos

**Once carpetas, y la regla que las sostiene es que cada papel que hay de verdad en una casa tenga
una que no sea «Otros»**: Salud, Colegio, Personal, Vivienda, Vehículo, Seguros, Finanzas,
Facturas, Mascotas, Viajes y Otros. Eran cuatro y el problema no era que fueran pocas, sino que dos
no querían decir nada —el seguro del coche estaba en «Personal» y la factura de la lavadora habría
acabado en «Otros»—: si medio cajón cae en la misma carpeta por descarte, abrirla es como no abrir
ninguna. La lista viva está en `DOC_CATEGORIES` (`src/lib/constants.ts`) y el `check` de
`documents.category` en `supabase/schema.sql` la copia: si una crece, la otra crece con ella.

**Tocar la tarjeta abre el archivo** (27-12-2026), que es a lo que se viene; la ficha (nombre,
carpeta, caducidad) se edita con su propio botón, «Ficha». Antes la tarjeta abría la ficha y el
archivo estaba un toque más allá, dentro del formulario. El fallo al abrir —en modo demo no hay
archivos— se dice en la propia tarjeta.

**`personal` es identidad**, no el cajón de lo que sobra: DNI, pasaporte, libro de familia,
títulos. La clave no se renombró aunque «Identidad» sea más exacto: hay documentos reales en
producción con ese valor.

**El icono es un emoji, como en toda la app.** Fueron iconos de línea de `lucide`, con un argumento
de tamaño —el chip de la tarjeta llevaba el texto a 10 px, y a esa altura un emoji de color es una
mancha que Android, iOS y Windows dibujan a su manera—, pero eso no explicaba por qué Documentos
tenía que ser la única sección con otro idioma de iconos, y la palabra se fue de la tarjeta, que es
lo que dejaba sin sostén la razón original. Los once salen del **mismo vocabulario que ya ofrecen
los sheets** de listas, notas y partidas (🏥, 🎒, 🏠, 🚗, 🐾, ✈️, 🧾), y **ninguno es posterior a
Unicode 7**: en una lista los elige la familia de un juego curado, pero aquí el catálogo es fijo,
así que un emoji reciente no sale como un icono raro que alguien escogió, sale como un cuadrado
vacío para todo el que tenga el móvil viejo. Por eso `personal` no lleva 🪪, que es más literal y es
de Unicode 14; y lleva 👤 y no 🆔 porque el juego tiene que **caber en la paleta**: el 🆔 se dibuja
como un bloque violeta macizo —el único color saturado de los once— y en una pantalla de salvia y
arena se veía antes que el nombre del documento. El campo vive en `constants.ts` y no en un
componente aparte —`CategoryIcon.tsx` se borró— porque un emoji es texto, y ese archivo lo importa
también el servidor y no podía arrastrar `lucide-react`. Para pintar una categoría suelta está
`DOC_CATEGORY`, la misma lista indexada por clave.

**En la tarjeta va el emoji solo; en la pastilla, con la palabra.** No es una incoherencia: la
tarjeta repetía un nombre que muchas veces se acaba de leer en el filtro de arriba, mientras que un
filtro tiene que decir qué filtra —once carpetas sin nombre obligan a adivinar cuál es Personal y
cuál Seguros—. En la tarjeta el emoji es `role="img"` con el nombre en `aria-label` y en `title`;
en la pastilla es `aria-hidden`, porque el nombre ya está escrito al lado. Y de quién es el
documento pasa por `.etiqueta-persona` + `fondoDePersona`, como en toda la app.
**El nombre llega a dos líneas y la caducidad va la primera de su fila** (27-12-2026): es lo
único de la tarjeta que pide hacer algo, y detrás del tamaño del archivo era lo último que se
leía. La flecha del final es el mismo `ChevronRight` que en «Más» y en los papeles de Inicio.

**La carpeta puesta acota, y el buscador busca dentro** (`selectVisibleDocuments`, 17-09-2026).
Con «Personal» puesto, buscar «seguro» no saca los papeles de Seguros: dice «Sin coincidencias».
Es la **excepción** a «buscando se enseña todo», y se decidió a propósito después de encontrarla:
el código hacía esto y un comentario al lado prometía lo contrario. Lo que la separa del pasado del
calendario o de los meses de Finanzas —donde la búsqueda sí atraviesa— es que aquí **el alcance
está en pantalla**: la pastilla puesta se ve justo encima de los resultados, en verde y con
`aria-pressed`, y soltarla es un toque. Al pasado del calendario no se llega con ningún control, así
que esconderlo sería esconder sin decirlo. Si algún día se cambia, hay que cambiar también lo que
se lee: como hace Finanzas, el resultado tendría que decir dónde ha mirado.

**Como filtro solo salen las carpetas que tienen algo dentro** (`selectDocCategoryFilters`). Que
haya once es bueno para guardar y era malo para mirar: doce pastillas se leían como un muro antes
del primer documento —cuatro filas a 390 px— y la mitad llevaban a una pantalla vacía. Esto **no
contradice** la regla de no esconder contenido: una carpeta vacía no es contenido, es un filtro
muerto, y las once siguen enteras donde hacen falta, que es **al guardar**. Dos detalles que
salieron al escribirlo: **la categoría que estás mirando no desaparece** aunque te quedes sin
papeles dentro, porque quitarle la pastilla dejaría la pantalla vacía sin decir por qué; y **con una
sola carpeta con papeles no sale la tira**, porque «Todos» y esa carpeta enseñan lo mismo — la misma
idea que el buscador de Calendario, Listas (los ítems), Cumpleaños y Finanzas por debajo de `MINIMO_PARA_BUSCAR`
(el de Notas, Tareas y Documentos va siempre). Las descartadas fueron el desplegable
—esconde y cuesta dos toques— y agrupar las once en cuatro grupos grandes, que obliga a inventar y
explicar una jerarquía nueva. Un documento sin categoría se pintaba como «Otros» en su tarjeta pero
el filtro «Otros» no lo encontraba (`d.category === activeFilter` contra `null`): ahora las dos
preguntas pasan por `docCategoryOf`. `e2e/escritorio.spec.ts` comprueba que las pastillas no se
arrastren y `e2e/runtime.spec.ts` que Colegio y Mascotas —sin papeles en la demo— no estén en la
tira y sí en el sheet.

### Ajustes y navegación

**Ajustes se agrupa por para qué entras**: "Tu familia", "Personas", "Preferencias de la casa",
"Cuenta y seguridad" y "Legal", más "Modo demo" cuando toca. Eran once secciones al mismo nivel en
una columna que en móvil no se acababa nunca.

**Sin plegables, y a propósito.** El repositorio ya se dio ese golpe dos veces: el catálogo de las
listas arrancaba plegado y se abrió, y las tareas del día solo se pliegan porque hoy acumula todo
lo atrasado y el recuento se queda a la vista. Ajustes no acumula nada —la lista es de largo fijo—
y se entra con un objetivo concreto, así que un pliegue esconde justo lo que se viene a buscar. El
largo se recortó quitando redundancia: la tarjeta de la familia cede el recuento a "Personas", la
lista de familias solo sale si hay más de una, y las dos acciones normales de la cuenta pasan a ser
filas de una tarjeta en vez de dos tarjetas de una línea.

**En el móvil, Ajustes es un índice.** En escritorio las cinco secciones son pestañas de pie; en
móvil eran esas mismas pestañas en horizontal, cinco pastillas que a 390 px se partían en dos filas
y obligaban a elegir sección antes de saber qué hay dentro. Ahora `/settings` abre un índice de
cinco filas con icono y chevrón, la misma fila que `MoreMenu`, que es de donde se llega — entrar en
Ajustes no cambia de forma a mitad de camino. Son **enlaces de verdad** a `?seccion=…`, así que
entran en el historial y el botón de atrás vuelve al índice. Es una excepción consciente a la regla
de no esconder contenido: no es «lo que se viene a buscar» escondido dentro de un bloque que ya se
está mirando, son cinco sitios distintos con cinco propósitos distintos, y el índice los nombra
todos a la vez antes de entrar en ninguno. La diferencia la hace `esSeccionConocida`: sin
`?seccion=`, escritorio abre Familia —una columna de secciones al lado de un panel vacío no diría
nada— y móvil abre el índice. El `role="tablist"` sigue existiendo **una sola vez**, en la columna
de escritorio; el índice es un `<nav>` de enlaces.

La lista de secciones vive en `src/components/settings/pestanas.ts` y la comparten `pestañaDesdeUrl`
y las pestañas de `SettingsView`, que **no guardan cuál está activa: la dice la URL** y solo la URL,
porque se puede entrar por `?seccion=` sin desmontar la pantalla y con dos fuentes de verdad había
que sincronizarlas a mano. Las pestañas escriben la suya con `replace`, para no llenar el historial
de pasos atrás dentro de la misma pantalla.

Nombrar las secciones obligó a arreglar dos. **Sincronización** estaba vacía para quien no tuviera
Drive conectado, porque conectar se ofrece donde hace falta —al ir a subir— y no en una lista de
ajustes; eso valía cuando a la pestaña se llegaba de paso, y anunciada en el menú una sección vacía
es peor que la tarjeta que se ahorraba, así que ahora dice siempre qué es Drive y ofrece
conectarlo. Y **borrar cuenta vuelve de Legal a Cuenta**: se había ido a Legal para que no se
confundiera con cerrar sesión, que era la fila de justo encima, y cerrar sesión ya no vive ahí.
Sigue siendo una tarjeta aparte, en rojo y con confirmación.

**En móvil se navega por un solo borde: el de abajo.** Hubo también un círculo con la inicial
arriba a la derecha de `TopBar`, y eran dos sitios donde tocar para salir de las cinco pantallas de
siempre, y el de arriba no decía a dónde llevaba. La cabecera de móvil es solo el título, y la
sexta pastilla de la barra es **"Más"** (`MoreMenu`): Notas, Documentos, Ajustes y cerrar sesión.
El menú llevó un rato las cinco secciones de Ajustes sueltas, cada una directa a su pestaña, y no
funcionó: mezcladas con Documentos y con cerrar sesión hacían un menú largo donde no se distinguía
a simple vista "una pantalla de la app" de "una pestaña dentro de otra pantalla". Ajustes es una
fila más; cerrar sesión sí se mudó de verdad y va aparte, porque no es un ajuste de la casa, es
salir de la app. **«Más» se marca activa dentro de las secciones que abre** (27-12-2026, con
`aria-current`): hasta entonces no se marcaba nunca, por ser «por dónde se llega» y no una pantalla, y en
Finanzas o en Ajustes la barra de abajo se quedaba sin ninguna pestaña encendida.

**Documentos y Notas van en "Más"** porque las cinco pastillas de abajo son las cinco pantallas de
todos los días. Documentos es la sección a la que menos se entra —el DNI y el libro de familia se
miran dos veces al año— y era la única cuya etiqueta no cabía a 390 px: se escribía "Docs" abajo y
"Documentos" al lado, y dentro de "Más" se lee entera y las dos navegaciones lo llaman igual. Una
nota se consulta cuando viene alguien o cuando se estropea algo. Con dos secciones ahí, el filtro
de la barra dejó de escribirse a mano: `secciones.ts` marca cuáles con `enMas` y lo leen las dos
barras.

**El título de `TopBar` es el de la pantalla en todas, Inicio incluida.** Inicio decía "Farpi": era
la única donde la barra de arriba hablaba de otra cosa que de dónde estás. El nombre de la app lo
dice la columna de escritorio, y en móvil no hace falta que lo diga nada —quien abre la app sabe
cuál ha abierto—; lo que falta al llegar a una pantalla es saber en cuál estás. "Farpi" se queda
como respaldo de una ruta sin nombre en `titles`.

**En escritorio, el pie de la columna dice quién eres** y lleva a Ajustes y a la salida. Son tres
filas (`AccountFooter`): el nombre con su inicial, que es un letrero y no abre nada; Ajustes; y
cerrar sesión, bajo una línea. Arregla dos cosas del enlace "Ajustes" suelto que había antes: la
app no decía en ninguna pantalla con qué cuenta estabas —en una casa con dos adultos y un móvil
compartido eso importa— y cerrar sesión vivía a cuatro toques, dentro de la pestaña Cuenta de la
pantalla a la que menos se entra. El nombre de la casa **no** sale en la fila: estuvo bajo el de la
persona y confundía las dos cosas —quién eres y en qué casa estás—; se dice en Ajustes → Familia,
que es donde se cambia.

**Un detalle de apilamiento que costó una vuelta**: en móvil el menú cuelga de `TopBar`, que es
`fixed z-50` y **crea contexto de apilamiento**, así que el `z-[60]` del sheet no competía con el
`z-50` de la barra de abajo y esta le tapaba la última sección. El sheet de la cabecera se pinta
con `createPortal` en el `body` —donde vuelve a estar a la altura de los sheets del resto de la
app, que cuelgan de `main`— envuelto en un `lg:hidden`, porque sacarlo del botón lo saca también de
su `lg:hidden` y en escritorio habría dos menús.

**Las rutas de la app van en inglés**: `home`, `calendar`, `tasks`, `lists`, `meals`, `notes`,
`docs`, `birthdays`, `finances`, `settings`. Lo que **no** se toca es el código de dentro
—`cumplesDeLaCasa`, `DIAS_LISTA_CUMPLES`, `useFinanzasState` y los rótulos siguen en español, que
es la convención del proyecto—: lo que está en inglés es el nombre de la ruta y el del componente
de pantalla, no la lógica.

### La portada

**El producto se ve antes de pedir una cuenta.** La primera sección reúne el lema, la
ilustración de la casa, una explicación concreta, «Crear mi familia» y `Ejemplo`. Este
componente muestra una sola captura con su pie. Los botones «Hoy», «Compra» y «Calendario»
indican la selección con `aria-pressed`. En móvil «Ver las pantallas» lleva a «Vista previa»
(`#asi-se-ve`), que en escritorio está al lado del titular. Desde `lg` y hasta 900 px de alto,
el pie aparece entre el selector y la imagen para que se lea al cambiar de vista.

«Ampliar» y la propia captura abren un `BottomSheet` con la imagen seleccionada. La imagen
ampliada mide al menos 480 px de ancho. En pantallas estrechas se desplaza dentro del panel.
Al cerrar con Atrás, si el navegador deja el foco en el cuerpo de la página, `Ejemplo` lo
devuelve al botón que abrió la ampliación.

**El registro sigue en la propia portada.** «Crear mi familia» lleva al ancla `#entrar`, donde
`AuthCard` abre en `signup`. «Entrar» en la cabecera lleva a `/auth/login`, que abre en
`signin` y también recibe invitaciones, confirmaciones y recuperación de contraseña. Ambos usan
`src/components/auth/AuthCard.tsx`; no hay otra implementación ni se cambia la lógica de acceso.
En la portada se monta una sola instancia, para conservar etiquetas e IDs únicos.

El formulario no es `sticky`. Las secciones aprovechan el ancho disponible y los botones de
registro del principio y del final permiten volver a él sin buscarlo. Los controles conservan
un mínimo de 44×44 px, salvo la excepción del correo inline en el texto personal.

La identidad sigue siendo la misma:

- **El texto de Omar se conserva íntegro**. Después del registro se ven la primera frase y
  la autoría. «Leer la historia» despliega el resto. Sus palabras no se reescriben ni se traducen sin él.
- **Tres capturas reales**. Los pies describen lo que se ve, como el pediatra de las 10:30.
  Se importan para que sus URLs cambien al regenerarlas. Inicio usa carga inmediata y prioridad
  alta porque ahora aparece en la primera pantalla.
- **Fraunces** en titulares y texto personal; Nunito en los controles y en la app.
- **Los títulos no llevan punto final**; lo comprueba `e2e/unit/portada-textos.spec.ts`.
- **Seis preguntas desplegables**. Tanto la historia como las respuestas usan `details` y `summary`.

En modo demo `AuthCard` muestra «Modo local activo» en lugar del formulario. La suite ordinaria
comprueba el ancla, las capturas, el orden y el acceso a 1440 y 1023 px. Los controles y el
desbordamiento se han comprobado también con el formulario real desde el build a 390 px, sin
enviar formularios ni escribir en Supabase. Las altas reales siguen en el checklist de producción.

### La portada en otro idioma

Preparada el 28-09-2026, sin traducir. **Los textos de la portada no están en la maqueta**:
viven en `src/components/landing/textos.ts` y `LandingPage` recibe uno de esos objetos
(`PORTADA_ES` por defecto). `TextosPortada` es el contrato, así que una traducción a la que le
falte una frase no compila, y `e2e/unit/portada-textos.spec.ts` le pasa las reglas de la casa
(ni un guion largo, nada vacío). No se usa ninguna librería de i18n a propósito: es una página,
y un objeto tipado hace lo mismo sin dependencia.

Lo que **no** es solo traducir, y va primero: **la app todavía no está entera en inglés**. Se
decidió traducirla también (28-09-2026, sección siguiente), pero hoy solo lo está el primer
tramo: quien se diera de alta desde una portada en inglés entraría en unos sheets en castellano,
y le llegarían en castellano los correos de confirmación. Por eso `/en` no se abre antes de que
la app esté completa: venderla en un idioma y servirla en otro es la clase de sorpresa que la
portada evita en todo lo demás.

Para abrir `/en`, en este orden:

1. **`PORTADA_EN`** en `textos.ts`, con `idioma: 'en'`, y añadida a `IDIOMAS` en el test. La
   **texto de Omar** no se traduce solo: lo escribió él y la versión inglesa la tiene que dar por
   buena él (el porqué, junto a ella en `textos.ts`).
2. **`src/app/en/page.tsx`**, copia de `src/app/page.tsx` que pasa `textos={PORTADA_EN}`, y
   **`/en` en `PUBLIC_ROUTES`** (`src/lib/supabase/middleware.ts`) y en las `RUTAS` de
   `e2e/movil.spec.ts`. Sin lo primero, `/en` redirige al login.
3. **El idioma de la página.** El `<html lang>` lo pone el layout raíz con el idioma de la
   cookie del dispositivo (sección siguiente), no con el de la URL; la portada lo corrige en su
   envoltorio (`lang={t.idioma}`), que es lo que usan los lectores de pantalla. Una portada en
   `/en` puede además escribir la cookie al pulsar «Crear cuenta», para que la app abra ya en
   inglés.
4. **Metaetiquetas**: título, descripción y `openGraph` propios en `en/page.tsx` (con
   `locale: 'en_GB'` o el que toque) y, en las dos páginas, `alternates.languages`
   (`{ es: '/', en: '/en' }`), que es lo que le dice a Google que son la misma. `og.png` lleva
   la captura de Inicio, que está en castellano.
5. **Lo que el diccionario no cubre**, porque lo comparte con `/auth/login`: `AuthCard` (las
   pestañas, los campos y los mensajes de error) y `Garantias`. Necesitan recibir sus textos
   igual que la portada. Y un enlace para cambiar de idioma en la barra.
6. **Fuera de la página**: los papeles (`/privacidad`, `/terminos`, `/borrar-cuenta`), las
   plantillas de correo de Supabase (`scripts/gen-email-templates.py`; son una por proyecto, no
  por idioma) y las capturas de `Ejemplo`, que enseñan la app en castellano.

### La app en otro idioma

Preparada el 28-09-2026, con el castellano por defecto y el inglés como segundo idioma. **Sin
librería de i18n**, por lo mismo que la portada: un objeto tipado hace el trabajo, y una
librería traería rutas por idioma (`/en/home`) que una app privada no necesita.

**Las piezas**, todas en `src/lib/i18n/`:

- **`es.ts` es el diccionario de referencia**, y su forma es el tipo `Diccionario`: `en.ts` no
  compila si le falta o le sobra una frase. Se agrupa por dónde se lee (`secciones`,
  `ajustes`, `validacion`, `errores`…), y lo que lleva número es una función que devuelve la
  frase entera (`adultos: n => …`), nunca un trozo que se pega a otro.
- **El idioma es del dispositivo, no de la cuenta**: la cookie `farpi_idioma` (`idiomas.ts`). Se
  decidió así para no tocar la base de producción. El layout raíz la lee en el servidor
  (`servidor.ts`), la pone en `<html lang>` y la baja a los componentes con `IdiomaProvider`
  (`contexto.tsx`). Leer una cookie en el layout raíz hace dinámicas todas las páginas; no se
  nota, porque el proxy ya pasa por cada una a refrescar la sesión con Supabase.
- **En un componente, `const t = useT()`**. En lo que no es un componente (la frontera de los
  repositorios, el `catch` del store, los validadores) no hay contexto que leer, así que
  `textosDelNavegador()` lee la misma cookie en el momento. Las dos vías dicen siempre lo mismo,
  porque la cookie solo cambia desde el selector, y el selector recarga la página.
- **Los validadores y `mensajeDeError`** reciben los textos como último parámetro, con el
  idioma del dispositivo por defecto: los sheets no pasan nada y los tests prueban cualquier
  idioma.
- **Las fechas**: `localeDeFechas(idioma)` (`fechas.ts`) da el locale de `date-fns`, `enGB`
  para el inglés porque la semana empieza en lunes.
- **El selector** (`LanguageCard`) vive en Ajustes → Cuenta, porque es de este dispositivo y no
  de la casa. **Solo sale si hay entre qué elegir** (`idiomasParaElegir`): los idiomas de
  `IDIOMAS_OFRECIDOS` y, siempre, el que ya está puesto, para que nadie se quede atrapado en uno.

**Qué está traducido**: **todas las pantallas** —Inicio, Calendario, Tareas, Listas, Comidas,
Finanzas (con el importador de extractos), Notas, Documentos, Cumpleaños y Ajustes—, la
navegación (las dos barras, la cabecera, «Más» y el pie de la cuenta), el aviso de guardado, el
arranque, todos los validadores, los errores de Supabase, las etiquetas de la página
(`metadatos`), el acceso (`/auth/login`, callback, `/onboarding`) y las dos de fallo
(`/offline`, `/no-disponible`). Los diccionarios se reparten en un archivo por pantalla, en
`src/lib/i18n/es/` y `en/`.
`e2e/idioma-recorrido.spec.ts` recorre las rutas con la cookie en inglés y exige que no quede
castellano en el DOM (sheets cerrados y atributos incluidos). Su lista `SIN_MIGRAR` está
**vacía**: una pantalla nueva sin diccionario se apunta ahí y se saca al migrarla, para que el
test se lo exija. Lo escrito por la familia (títulos de notas, nombres de documentos, de
personas…) lleva `translate="no"`: no es interfaz, y así tampoco lo toca el traductor del
navegador. El test quita los datos de demo de cada texto **solo como palabra entera**: quitarlos
de en medio partía palabras inglesas («Allowances» pierde su «low»).

**Aun así el inglés no se ofrece** (`IDIOMAS_OFRECIDOS = ['es']`), por lo que viene debajo. Se
prueba escribiendo la cookie `farpi_idioma=en` a mano, y es lo que hace `e2e/idioma.spec.ts`.
Cuando se decida lo de abajo, se añade `'en'` a esa lista y el selector aparece solo.

**Cómo se trae una pantalla nueva**:

1. Sus textos a un bloque nuevo de `es.ts`, **copiados letra a letra**: la suite los busca por
   su texto, y un castellano que cambia de paso es una regresión que pasa por traducción.
2. El mismo bloque en `en.ts` (el tipo avisa de lo que falta), y `useT()` en el componente.
3. Si formatea fechas, `localeDeFechas(useIdioma())` en vez del `es` importado, y el patrón
   (`"d 'de' MMMM"`) al diccionario: el orden de una fecha también es del idioma.
4. `npm run test:unit`: `e2e/unit/i18n.spec.ts` comprueba que las dos traducciones tienen la
   misma forma, que ninguna frase está vacía y que el inglés no es una copia del castellano.

**Lo que no se arregla traduciendo**, y habrá que decidir antes de ofrecer el inglés:

- **El aviso de las siete** (`reminders.ts`) y **los correos de Supabase** se mandan desde el
  servidor sin nadie delante, y el servidor no sabe qué idioma tiene cada móvil. Para eso el
  idioma tendría que vivir en la cuenta (una columna en `family_members`), no en una cookie.
- **Los textos que vienen de la base**: las excepciones de las RPC, que están en castellano y
  pasan tal cual por `mensajeDeError`, y los nombres que se crean por defecto (partidas,
  catálogo). Para traducir los primeros, la RPC tendría que lanzar un código y no una frase.
- **El dinero se escribe a mano** en `finanzas.ts` (`1.234,56 €`), una decisión medida que se
  tomó sin pensar en otros formatos. En inglés sale igual.
- **Lo que se guarda o se compara por su texto**, que traducirlo cambiaría comportamiento: el
  título por defecto de un evento sin título («Vacaciones», «Descanso», «Festivo»,
  `eventTitleOr` en `events.ts`, que `holidayName` compara) y los conceptos de reserva del
  lector del extracto del banco (`CONCEPTOS_COMUNES` en `n43.ts`, que `leerN43` también compara).
  Los conceptos que trae el banco son contenido de la familia y no se traducen.
- **La vista previa de un enlace en inglés.** Las etiquetas del layout raíz (descripción,
  `openGraph`, `twitter`) salen del diccionario con `generateMetadata` desde el 29-09-2026,
  pero WhatsApp y Google entran sin cookie y ven siempre el castellano. Para que un enlace se
  vea en inglés hace falta una dirección propia, `/en`, y una `og.png` en inglés, que la de
  hoy es una captura en castellano. La portada y los papeles legales ponen su propio título,
  en castellano como su contenido.

## Tono de la interfaz

La app habla como se habla en una casa, y desafina en cuanto se cuela el registro de una
herramienta de trabajo. Al escribir textos nuevos:

- **Vosotros, no el usuario.** "Ya tenéis leche", "no lo habíais apuntado nunca".
- **Los vacíos dicen qué pasa, no que no hay datos.** "Sin planes", "No falta nada", "Sin menú
  para hoy" — nunca "No se han encontrado elementos".
- **Y no explican la pantalla.** Un hueco vacío se cuenta con dos palabras o no se cuenta: nada de
  "Apunta lo que hay que hacer en casa: llamar al fontanero…". Lo único que va debajo del título es
  qué se ha buscado.
- **Las etiquetas dicen lo que hace el toque**, con el nombre de la cosa dentro: "Apuntar que hace
  falta Leche", "Ya tenéis Leche, quitar de lo que falta". No "marcar como hecho".
- **Nada de jerga de gestor de proyectos**: ni completado, ni progreso, ni porcentajes. Salvo en
  Tareas, que sí son tareas.
- **Ni de banco**: ni movimientos ni topes. Una casa tiene un día a día y partidas.
- **En el calendario no se nombra la cosa, se dice qué haces.** La palabra "evento" desapareció de
  la interfaz: el sheet se titula «Apuntar en el calendario», el `+` es «Apuntar algo» (en Inicio,
  «Apuntar para hoy», porque ahí apunta para hoy) y el vacío
  de la agenda, «Toca para apuntar algo». La razón es que no hay un sustantivo que valga a la vez
  para el dentista y para la barbacoa: "plan" suena a ocio, "cita" a médico, "aviso" a que alguien
  tiene que enterarse y "recordatorio" ya está cogido por las notificaciones diarias. *Apuntar*
  vale para los cuatro tipos, vacaciones incluidas, y ya era el verbo del botón de guardar de las
  ausencias. En base el tipo se sigue llamando `kind: 'evento'`: es un valor guardado, no un texto.
- **Los ejemplos son de esta casa**: "Ej: Cartilla vacunas Ana", "Ej: Leche entera".
- **Frases cortas y sin signos de admiración**, y ya no hay excepciones: la última era «Lista
  vacía. ¡Añade el primer ítem!», que hoy es «Esta lista está vacía» a secas.

## Decisiones técnicas

- Invitaciones: **magic link** (`inviteUserByEmail` + `/auth/callback?invite_id`).
- Familia activa: sesión Supabase + tabla `family_members`, resuelta en `AppShell` y persistida con
  `family-config`.
- `StoreProvider` migrado a acciones async.
- Tests con `@playwright/test`, **un solo runner** para dos cosas: los unitarios de lógica pura en
  `e2e/unit/` (sin servidor) y los de navegador. Se eligió así para no añadir una dependencia más
  solo por los unitarios. No añadir Jest ni Vitest.
- Tailwind v4, sin `tailwind.config`: los tokens viven en `src/app/globals.css`. Migración a tokens
  de color completada: de 109 apariciones literales a 36, y lo que queda son datos, marca de
  terceros y decorativos de un solo uso.
- **La paleta es la original y se vuelve a ella.** Crema `#FAF7F2`, tinta `#252525`, salvia
  `#8BA888`, terracota `#D8A48F`, amarillo `#E9C46A` y rojo `#D96C6C`. Se probaron dos alternativas
  cálidas —"Cocina de casa" y "Mediterráneo"— y las dos se revirtieron por decisión de producto. Si
  se vuelve a intentar, esto es lo que se aprendió:
  - **Los nombres de token no se tocan, solo los valores.** Así se hizo las dos veces:
    `--farpi-sage` acabó siendo una terracota y `--farpi-terracota` un turquesa. Suena raro y aun
    así es lo correcto: renombrarlos arrastra el bloque `@theme inline` y las utilidades
    `*-farpi-*` que salen de él.
  - **El acento de marca tiene dos papeles**: relleno con blanco encima (`bg-primary text-white`,
    12 sitios) y texto sobre el crema (`text-primary`, 57 usos y mucho de 9-12 px). Un acento
    cálido y bonito rara vez cumple 4,5:1 en los dos, así que o se oscurece el token —y se nota— o
    se acepta AA solo para texto grande y el texto pequeño tira de `primary-strong`. La salvia
    original no cumple en ninguno de los dos (2,61 y 2,44), que es el precio conocido de tener esta
    paleta.
  - **`FAMILY_COLOR` (`src/lib/constants.ts`) es el token `sand` copiado a mano**, porque viaja en
    `style` y no en clases. Cambiar la paleta y olvidarlo no rompe nada: los dos amarillos
    simplemente dejan de ser el mismo y nadie avisa. Igual que el `themeColor` de `layout.tsx`, el
    `theme_color` de `public/manifest.json` y `src/app/icon.svg`.

## Decisiones pendientes

- Si el modo demo será permanente o solo de desarrollo/pruebas.
- Si se publica en Google Play como TWA. Afecta poco al código (assetlinks y package name), pero
  fija el dominio para siempre.
- **Si se sincroniza Google Calendar por usuario.** Lo que hay montado juega a favor: el login con
  Google ya existe sobre Supabase, así que el proyecto en Google Cloud está creado y el baile de
  OAuth hecho, y la sesión trae `provider_token` y `provider_refresh_token`. Dos cosas lo frenan, y
  ninguna es escribir código. Una, que **Supabase no refresca el token del proveedor**: habría que
  hacerlo contra Google, como ya se hace con el de Drive. Y la otra es la que decide: el scope de
  calendario es **sensible**, así que mete la pantalla de consentimiento en la verificación de
  Google —semanas, y no dependen de nosotros—, que es exactamente el proceso que el scope
  `drive.file` de los documentos se eligió para no pisar.
