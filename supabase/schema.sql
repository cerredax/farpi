-- ============================================================================
-- Farpi — esquema completo de la base de datos
-- ============================================================================
--
-- Este archivo describe la base **tal como está**, no cómo llegó hasta aquí.
-- Aplicándolo sobre un proyecto Supabase vacío queda una base idéntica a la de
-- producción: tablas, restricciones, índices, triggers, funciones, RLS y RPCs.
--
-- Con una diferencia, y está escrita donde toca: la base de la familia tiene tres
-- índices de más que este archivo ya no crea, porque no servían para nada. No se
-- borraron allí —no compensaba tocar producción por eso— y el `drop` de los tres
-- está al final del bloque de índices, por si alguien quiere alinear una base que
-- venga de antes del 15-09-2026. Es la única divergencia conocida.
--
-- Ya no hay Storage. Los archivos de los documentos viven en el Google Drive de
-- quien los sube desde el 27-08-2026; aquí queda la ficha y, en
-- `storage_connections`, el permiso prestado de cada persona.
--
-- Sustituye a las 21 migraciones incrementales (`001…021`) con las que se
-- construyó entre junio y agosto de 2026. Se aplastaron el 26-08-2026, al cerrar
-- el proyecto, porque habían dejado de ayudar: para saber qué valores admitía
-- `events.kind` había que leer tres archivos y seguir dos `drop constraint`, y
-- ese historial ya lo guarda git. Siguen ahí, en el commit anterior a este, si
-- alguna vez hace falta ver el porqué de una decisión concreta.
--
-- **Cómo se aplica**: por el SQL Editor de Supabase, de una vez. No hay CLI de
-- Supabase enlazada al proyecto a propósito, porque local y producción apuntan
-- al mismo sitio y un `db push` distraído escribiría sobre datos reales.
--
-- **Cómo se cambia**: editando este archivo *y* aplicando el trozo suelto en el
-- SQL Editor. Las dos cosas, o el archivo miente. Después, `node
-- scripts/validate-rls.mjs`, que comprueba contra la base de verdad que las
-- policies y las RPCs siguen haciendo lo que dicen, y se anota el resultado en
-- `docs/supabase-validation.md`.
--
-- **El trozo suelto sale de `git diff supabase/schema.sql`, y no se guarda.**
-- Es la regla que cerró el 15-09-2026 y la única que hay: este es el único .sql
-- del repositorio. Entre el 02 y el 05-09-2026 convivieron cinco archivos más
-- —tres `aplicar-*.sql` para pegar en el editor y dos `parche-*.sql` como
-- registro del día— y eran una carpeta de migraciones rehaciéndose por la puerta
-- de atrás, justo lo que se quitó el 26-08-2026. Copiar aquí un `create or
-- replace` que ya está más abajo es mantener dos veces lo mismo, y las dos veces
-- que se hizo salió mal: `aplicar-invitacion-caduca.sql` se quedó un día con la
-- RPC de invitación insegura mientras la base ya tenía la buena, y
-- `aplicar-meses-cerrados.sql` se quedó doce días con el `close_month_copy` de
-- antes de los ajustes de un fijo —el que cierra el mes ignorándolos— debajo de
-- una cabecera que invitaba a reejecutarlo. Nadie lo reejecutó; el daño era
-- silencioso si alguien lo hacía. El delta correcto lo calcula git solo y nunca
-- se desincroniza, porque no existe hasta que se pide.
--
-- Lo de «numerar las migraciones» tampoco vuelve: numerar sin un runner que
-- apunte cuáles se aplicaron es una lista que hay que creerse, y aquí el SQL se
-- pega a mano. Lo único que este archivo no sabe contar son las migraciones de
-- **datos** —un backfill ocurre una vez y no se deriva de la forma—; ha habido
-- una en toda la vida del proyecto (cerrar los meses pasados que ya tenían
-- gastos, 02-09-2026; el porqué, en el commit de ese día). Si algún día aparece la segunda,
-- vivirá suelta en `supabase/datos/` con su fecha y sin arrastrar una convención
-- para todo lo demás.
--
-- Es idempotente donde se puede (`if not exists`, `drop policy if exists`), así
-- que volver a pasarlo entero sobre una base ya montada no rompe nada. Lo que no
-- hace es borrar: no es un `reset`. Y ojo, `create table if not exists` no añade
-- columnas a una tabla que ya existe — para eso está el `alter` a mano.
--
-- ----------------------------------------------------------------------------
-- La regla que lo ordena todo
-- ----------------------------------------------------------------------------
--
-- Un usuario solo ve datos de las familias donde figura en `family_members`. Eso
-- es `my_family_ids()`, y todas las policies de las tablas de contenido son la
-- misma línea: `family_id in (select public.my_family_ids())`.
--
-- Lo que no se puede expresar así va por RPC `security definer`, porque necesita
-- leer o escribir algo que el usuario no alcanza directamente:
-- `create_family_with_admin`, `update_family_member_profile`,
-- `remove_family_member`, `update_family_member_role` y `accept_family_invite`.
--
-- ============================================================================

create extension if not exists "uuid-ossp";

-- ============================================================================
-- 1. Tablas
-- ============================================================================

-- La familia. Todo cuelga de aquí y todo se borra con ella (`on delete cascade`).
create table if not exists public.families (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  -- Franjas de comida visibles en la pantalla de comidas. Ocultar una no borra
  -- sus `meal_plans`: se dejan de pintar, y si se reactiva la franja reaparecen.
  -- El comedor (`school`) no entra por defecto: una casa donde nadie come fuera
  -- tendría una fila vacía que llenar siete veces por semana.
  meal_slots  text[] not null default array['breakfast', 'lunch', 'snack', 'dinner']::text[],
  -- La ciudad cuyo tiempo enseña el calendario. Las tres columnas van juntas o
  -- ninguna (ver `families_tiempo_valido`): un nombre sin coordenadas no se puede
  -- pedir, y unas coordenadas sin nombre no se pueden enseñar en Ajustes. Nulas
  -- por defecto: una familia nueva no tiene ciudad hasta que un admin la elige.
  weather_city text,
  weather_lat  double precision,
  weather_lon  double precision,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- `cardinality` y no `array_length`: con el array vacío `array_length` devuelve
  -- null, un `check` que sale null se considera cumplido y `{}` se colaría — una
  -- familia sin ninguna franja de comida, que es justo lo que esto impide. Se ve
  -- rechazado en `scripts/validate-rls.mjs`, no solo en el razonamiento.
  constraint families_meal_slots_validos check (
    meal_slots <@ array['breakfast', 'lunch', 'school', 'dinner', 'snack']::text[]
    and cardinality(meal_slots) between 1 and 5
  ),
  -- Todo o nada, y dentro de rango. Cada rama comprueba `is not null` antes de
  -- comparar: un `check` que da null se considera cumplido, y sin eso unas
  -- coordenadas nulas se colarían por la segunda rama.
  constraint families_tiempo_valido check (
    (weather_city is null and weather_lat is null and weather_lon is null)
    or (
      weather_city is not null and weather_lat is not null and weather_lon is not null
      and char_length(btrim(weather_city)) between 1 and 80
      and weather_lat between -90 and 90
      and weather_lon between -180 and 180
    )
  )
);

comment on column public.families.meal_slots is
  'Franjas de comida visibles en la pantalla de comidas. Ocultar una no borra sus meal_plans.';
comment on column public.families.weather_city is
  'Nombre de la ciudad del tiempo. Con weather_lat y weather_lon: las tres o ninguna.';

-- Quién entra en la casa. Un usuario de `auth.users` puede estar en varias.
--
-- Ojo con las policies de esta tabla: solo hay `select` e `insert`. Cambiar un
-- rol o echar a alguien pasa por RPC, porque las dos cosas tienen que validar la
-- regla del último admin y una policy no sabe hacer eso.
create table if not exists public.family_members (
  id           uuid primary key default uuid_generate_v4(),
  family_id    uuid not null references public.families(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url   text,
  -- Color de la persona en el calendario y en las listas. Nulo = sin asignar, y
  -- entonces la interfaz le da uno de la paleta por orden.
  color        text,
  role         text not null default 'member' check (role in ('admin', 'member')),
  created_at   timestamptz not null default now(),
  unique(family_id, user_id)
);

-- Los hijos, y también los adultos que no tienen cuenta —una abuela que no usa
-- la app pero a la que se le apuntan descansos—. De ahí `kind`: son personas de
-- la casa a las que se les asignan cosas, no usuarios.
create table if not exists public.children (
  id          uuid primary key default uuid_generate_v4(),
  family_id   uuid not null references public.families(id) on delete cascade,
  name        text not null,
  birth_date  date,
  color       text not null default '#8BA888',
  kind        text not null default 'hijo',
  created_at  timestamptz not null default now(),
  constraint children_kind_valido check (kind in ('hijo', 'adulto'))
);

-- El calendario. Cuatro cosas distintas en una tabla, y es a propósito: comparten
-- policies, asignación e integridad entre familias, así que separarlas serían
-- cuatro veces lo mismo.
--
--   evento      un plan, a una hora, de alguien
--   vacaciones  quién no está disponible, días completos
--   descanso    igual, pero de quien cuida (sobre todo las abuelas)
--   festivo     el día no es de nadie: no hay trabajo ni colegio
--
-- Las tres últimas ocupan días enteros y por eso exigen `all_day` y `end_at`.
create table if not exists public.events (
  id                  uuid primary key default uuid_generate_v4(),
  family_id           uuid not null references public.families(id) on delete cascade,
  -- De quién es. Como mucho uno de los dos, nunca los dos a la vez.
  child_id            uuid references public.children(id) on delete set null,
  member_id           uuid references public.family_members(id) on delete set null,
  title               text not null,
  description         text,
  start_at            timestamptz not null,
  end_at              timestamptz,
  all_day             boolean not null default false,
  color               text,
  kind                text not null default 'evento',
  -- El año en que nació quien cumple, solo en `kind = 'cumple'` y solo si se
  -- sabe: de ahí sale la edad. No se deduce de `start_at` porque la serie anual
  -- arranca en el año en curso, así que la fecha dice el día que se celebra y
  -- no el día que nació.
  birth_year          int,
  -- Cuántos minutos antes de empezar se avisa a la casa (30-09-2026): 15, 30, 60 o
  -- 1440 (un día). Nulo, que es lo normal, es sin aviso. Solo tiene sentido en un
  -- plan con hora: un cumpleaños o unas vacaciones ocupan días enteros, y «30
  -- minutos antes de las 00:00» no es un aviso, es una alarma a las doce de la
  -- noche. Quien lo manda es `/api/cron/event-reminders`, cada cinco minutos.
  remind_before_minutes smallint,
  -- Las repeticiones se materializan como filas sueltas que comparten grupo, en
  -- vez de guardar una regla y calcularla al vuelo: así se puede mover o borrar
  -- una sola ocurrencia sin inventar excepciones.
  recurrence_group_id uuid,
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint events_kind_valido check (kind in ('evento', 'vacaciones', 'descanso', 'festivo', 'cumple')),
  constraint events_vacaciones_con_rango check (kind <> 'vacaciones' or (all_day = true and end_at is not null)),
  constraint events_descanso_con_rango   check (kind <> 'descanso'   or (all_day = true and end_at is not null)),
  constraint events_festivo_con_rango    check (kind <> 'festivo'    or (all_day = true and end_at is not null)),
  -- Un cumpleaños ocupa el día entero y solo ese día: no tiene hora ni dura
  -- hasta el jueves.
  constraint events_cumple_de_un_dia     check (kind <> 'cumple'     or (all_day = true and end_at is null)),
  -- El año solo tiene sentido en un cumpleaños, y solo si es un año posible.
  constraint events_birth_year_valido    check (birth_year is null or (kind = 'cumple' and birth_year between 1900 and 2200)),
  constraint events_aviso_valido         check (
    remind_before_minutes is null
    or (remind_before_minutes in (15, 30, 60, 1440) and kind = 'evento' and all_day = false)
  ),
  constraint events_una_sola_asignacion  check (child_id is null or member_id is null)
);

-- Las listas de casa: la compra, la farmacia, lo que haga falta.
create table if not exists public.lists (
  id          uuid primary key default uuid_generate_v4(),
  family_id   uuid not null references public.families(id) on delete cascade,
  name        text not null,
  emoji       text,
  color       text,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Lo de dentro. `family_id` va repetido aquí además de en `lists` para que la
-- policy no tenga que cruzar tablas; el trigger `trg_list_item_family` se encarga
-- de que los dos digan lo mismo.
create table if not exists public.list_items (
  id            uuid primary key default uuid_generate_v4(),
  list_id       uuid not null references public.lists(id) on delete cascade,
  family_id     uuid not null references public.families(id) on delete cascade,
  text          text not null,
  completed     boolean not null default false,
  completed_at  timestamptz,
  completed_by  uuid references auth.users(id) on delete set null,
  sort_order    integer not null default 0,
  -- Cuántas hacen falta. Entero y no texto libre: en el súper se toca, no se
  -- teclea, y un número admite los botones de más y de menos. Lo que no cabe aquí
  -- —"2 kg", "media docena"— se escribe en el nombre. El tope evita que un dedo
  -- apoyado en el botón deje un número que no cabe en la fila.
  quantity      int not null default 1,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint list_items_quantity_valida check (quantity between 1 and 99)
);

-- Lo que hay que tener apuntado y no es una fecha, una tarea ni un papel: el
-- teléfono del pediatra, la clave del wifi, la talla de las botas del colegio.
-- Nace el 31-08-2026 con la forma más sencilla que sirve: un título, un texto
-- libre y un emoji para reconocerla. Sin categorías y sin campos: una casa tiene
-- veinte notas, no doscientas, y para veinte manda el buscador.
--
-- `pinned` es lo único que ordena por encima del tiempo. La clave del wifi se
-- consulta todo el año y no se toca nunca, así que ordenar solo por
-- `updated_at` la hundiría bajo cualquier nota escrita ayer.
--
-- Ojo con lo que se guarda aquí: es texto plano en la base, protegido por la
-- RLS y por nada más. Sirve para la clave del wifi de casa; no es un gestor de
-- contraseñas y la pantalla lo dice.
create table if not exists public.notes (
  id          uuid primary key default uuid_generate_v4(),
  family_id   uuid not null references public.families(id) on delete cascade,
  title       text not null,
  body        text,
  emoji       text,
  pinned      boolean not null default false,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Finanzas: fijos, partidas, apuntes y presupuestos pedidos fuera
-- ----------------------------------------------------------------------------
--
-- Cuatro tablas para cuatro preguntas distintas, y cada una es una pestaña o un
-- bloque de la pantalla:
--
--   `fixed_entries` → ¿con cuánto contamos y qué está ya comprometido?
--   `budgets`       → ¿me estoy pasando en lo que sí controlo?
--   `expenses`      → ¿qué ha pasado este mes?
--   `quotes`        → ¿cuánto va a costar esto que aún no hemos hecho?
--
-- No se tocan entre ellas salvo `expenses.budget_id`, que es opcional. Comparten
-- pantalla, no modelo.
--
-- **Todo el dinero va en céntimos, en `integer`.** Ni `float`, que redondea
-- mal, ni `numeric`, que llegaría a JavaScript como cadena y habría que
-- convertirlo en cada lectura. Un `integer` aguanta 21 millones de euros en
-- céntimos, muy por encima del tope de un millón que ponen los `check`.

-- El mes tipo: lo que entra y lo que sale todos los meses sin que nadie lo
-- apunte. Las dos nóminas, el alquiler, la luz, la suscripción.
--
-- **No es una plantilla que genere filas cada mes.** Es un dato que vale hasta
-- que se cambie, exactamente igual que la partida de un `budget`: generar los
-- apuntes de septiembre obligaría a abrir septiembre, que es el trabajo
-- administrativo que esta app existe para no pedir. La consecuencia hay que
-- saberla: subir el alquiler de 800 a 850 en marzo hace que enero también diga
-- 850. Se aceptó a cambio de no tener una tabla de vigencias por fila y mes.
--
-- `kind` es lo que separa las dos mitades de la pantalla, y por eso está aquí y
-- no en dos tablas: un ingreso fijo y un gasto fijo tienen exactamente las
-- mismas columnas y se leen en el mismo sitio, uno encima del otro.
--
-- `child_id` y `member_id` son de quién es: quién cobra la nómina, quién paga el
-- recibo. El mismo par excluyente de siempre, con sus mismos triggers. Los dos a
-- null significa «de la casa», que es lo normal en un recibo domiciliado.
--
-- Sin `budget_id`: un fijo es exacto y una partida es para lo que varía. Colgar
-- el alquiler de una partida la llenaría sola sin haber apuntado nada.
create table if not exists public.fixed_entries (
  id           uuid primary key default uuid_generate_v4(),
  family_id    uuid not null references public.families(id) on delete cascade,
  kind         text not null,
  name         text not null,
  emoji        text,
  amount_cents integer not null,
  child_id     uuid references public.children(id) on delete set null,
  member_id    uuid references public.family_members(id) on delete set null,
  sort_order   integer not null default 0,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint fixed_entries_importe_valido check (amount_cents between 1 and 100000000),
  constraint fixed_entries_tipo_valido check (kind in ('ingreso', 'gasto')),
  constraint fixed_entries_una_sola_asignacion check (child_id is null or member_id is null)
);

-- Lo que un fijo costó **en un mes concreto**, cuando no fue lo de siempre.
--
-- **Por qué existe** (05-09-2026). La limpieza son 120 € al mes, pero hay meses
-- de 150 y meses de 90. Hasta hoy había dos salidas y ninguna servía: cambiar el
-- fijo reescribe la referencia y con ella todos los meses abiertos —la casa
-- pierde el «esto suele costar 120»—, y apuntar la diferencia en el día a día
-- mezcla un recibo con la compra y deja el desglose de «Gastos fijos» diciendo lo
-- que no fue.
--
-- **Es un ajuste de un mes y no una vigencia.** Poner 150 en septiembre no toca
-- octubre: octubre vuelve solo a los 120. Se descartó la vigencia —«de aquí en
-- adelante»— porque el caso de la casa es el que da nombre a esto: un mes sale
-- más y el siguiente menos, sin que la referencia cambie nunca. Y porque una
-- vigencia obliga a decidir qué pasa hacia atrás, que es una pregunta que aquí no
-- hay que contestar.
--
-- La referencia sigue viviendo en `fixed_entries.amount_cents` y no se mueve: un
-- mes sin fila aquí vale lo que diga la plantilla. Es la misma forma que tienen
-- las excepciones de la recurrencia en `events`: no se copia lo normal, se guarda
-- solo lo que se sale.
--
-- `on delete cascade` desde el fijo: sin el fijo, un ajuste suyo no significa
-- nada. Los meses ya cerrados no se ven afectados, porque copiaron el importe.
create table if not exists public.fixed_entry_overrides (
  id             uuid primary key default uuid_generate_v4(),
  family_id      uuid not null references public.families(id) on delete cascade,
  fixed_entry_id uuid not null references public.fixed_entries(id) on delete cascade,
  -- `YYYY-MM`, texto y no `date`, por lo mismo que en `month_plans`: un mes no es
  -- un día y guardarlo como el día 1 invita a compararlo con una fecha de gasto.
  month          text not null,
  amount_cents   integer not null,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Un fijo tiene un solo importe en un mes. El `unique` es lo que deja que la
  -- pantalla escriba con un `upsert` sin preguntar antes si ya había ajuste.
  constraint fixed_entry_overrides_uno_por_mes unique (fixed_entry_id, month),
  constraint fixed_entry_overrides_mes_valido check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  constraint fixed_entry_overrides_importe_valido check (amount_cents between 1 and 100000000)
);

-- Cuánto se quiere gastar al mes en algo. La partida es **fija y no por mes**:
-- una fila por categoría, no una por categoría y mes. Poner la de septiembre
-- sería una tarea administrativa cada treinta días, que es justo lo que esta app
-- existe para no pedir; quien quiera cambiarlo lo cambia y vale desde ya.
--
-- Sin color, a propósito: en Farpi el color dice **de quién** es algo, y un
-- presupuesto no es de nadie. Lo que lo distingue de un vistazo es su emoji, como
-- en las listas.
create table if not exists public.budgets (
  id                  uuid primary key default uuid_generate_v4(),
  family_id           uuid not null references public.families(id) on delete cascade,
  name                text not null,
  emoji               text,
  monthly_limit_cents integer not null,
  sort_order          integer not null default 0,
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- Una partida de cero no es una partida, nace incumplida. El
  -- techo de un millón de euros está para que un dedo torpe en el teclado
  -- numérico no deje una barra de progreso que no se puede ni pintar.
  constraint budgets_limite_valido check (monthly_limit_cents between 1 and 100000000)
);

-- Un apunte de la casa: un gasto o un ingreso, con su fecha. Lo que hace que la
-- partida de arriba signifique algo, y lo que se apunta a mano.
--
-- La tabla se sigue llamando `expenses` porque así se llamaba cuando solo había
-- gastos y renombrarla obligaría a migrar la base real a cambio de una palabra.
-- Lo que la parte en dos es `kind`, y el importe **sigue siendo positivo
-- siempre**: un ingreso guardado como gasto negativo haría que «llevamos 180 de
-- 300» dependiera del signo de cada fila, y una casa no lleva libros de
-- contabilidad.
--
-- Un ingreso **no puede colgar de una partida**. Una partida mide lo que se
-- gasta; si un ingreso descontara de ella, una devolución de 40 € «liberaría»
-- 40 € de la compra sin que nadie haya dejado de comprar. Lo impide el `check`
-- de abajo, no la pantalla. Se llama `expenses_ingreso_sin_tope` porque así
-- nació y renombrarlo pediría tocar la base real a cambio de una palabra.
--
-- `budget_id` es opcional y se queda a null si se borra la partida: el gasto
-- pasó de verdad y no se borra porque su categoría desaparezca. La pantalla los
-- junta bajo «Sin partida», que además es el sitio donde se ven los gastos de
-- las cosas que nadie repartió.
--
-- `child_id` y `member_id` son **quién lo pagó**, con la misma forma que en
-- eventos, tareas y documentos: como mucho uno de los dos, y los dos a null
-- significa «de la casa», no «no se sabe». Se reutiliza el par de columnas de
-- siempre para que valga el mismo selector de personas y las mismas reglas de
-- integridad, en vez de inventar un tercer modo de señalar a alguien.
create table if not exists public.expenses (
  id           uuid primary key default uuid_generate_v4(),
  family_id    uuid not null references public.families(id) on delete cascade,
  budget_id    uuid references public.budgets(id) on delete set null,
  child_id     uuid references public.children(id) on delete set null,
  member_id    uuid references public.family_members(id) on delete set null,
  -- `default 'gasto'` para que las filas que ya existían sigan valiendo: cuando
  -- se añadió la columna, todo lo apuntado era gasto.
  kind         text not null default 'gasto',
  amount_cents integer not null,
  date         date not null,
  description  text,
  -- De dónde salió el apunte cuando no lo tecleó nadie: la huella del movimiento
  -- en el extracto del banco. `null` es el caso normal —lo escribió una persona—
  -- y por eso la restricción de unicidad de abajo no le estorba: en Postgres dos
  -- nulos no chocan, así que la casa puede apuntar veinte cafés de 1,50 €.
  import_ref   text,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Un apunte de cero euros no es un apunte. Los negativos tampoco
  -- entran: una devolución se apunta como ingreso, con `kind`, no como un gasto
  -- de signo cambiado.
  constraint expenses_importe_valido check (amount_cents between 1 and 100000000),
  constraint expenses_una_sola_asignacion check (child_id is null or member_id is null),
  constraint expenses_tipo_valido check (kind in ('gasto', 'ingreso')),
  constraint expenses_ingreso_sin_tope check (kind = 'gasto' or budget_id is null),
  -- Un movimiento del banco se apunta **una vez**. Quien importa pide rangos de
  -- fechas que se solapan —«del 1 al 30» y al mes siguiente «del 25 al 25»— y sin
  -- esto los días de en medio entrarían dos veces. Se decide aquí y no solo en la
  -- pantalla porque lo que revisa una persona a las once de la noche no es una
  -- garantía: la base es la única que no se distrae.
  constraint expenses_import_ref_unico unique (family_id, import_ref)
);

-- Lo que te pasa el fontanero, el dentista o la academia. Es la otra mitad de la
-- palabra «presupuesto» y una tabla aparte porque no tiene nada que ver con el
-- gasto del mes: aquí todavía no se ha pagado nada.
--
-- Comparar dos o tres para lo mismo es el 90 % de para qué sirve, y por eso el
-- «para qué» (`title`) y el «quién lo da» (`provider`) son columnas distintas: la
-- pantalla agrupa por título y así los tres de la caldera salen juntos, con el
-- más barato marcado. Sin tabla de trabajos ni de proveedores — dos tablas más
-- para que una casa apunte tres presupuestos al año no sale a cuenta, y el
-- formulario ofrece los títulos que ya existen para que no haya que teclearlos
-- bien dos veces.
create table if not exists public.quotes (
  id           uuid primary key default uuid_generate_v4(),
  family_id    uuid not null references public.families(id) on delete cascade,
  title        text not null,
  provider     text not null,
  amount_cents integer not null,
  status       text not null default 'pedido',
  valid_until  date,
  notes        text,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint quotes_importe_valido check (amount_cents between 1 and 100000000),
  -- Tres estados y no más: se pide, se acepta o se descarta. «Caducado» no es un
  -- estado que nadie tenga que marcar a mano, lo dice `valid_until` comparado con
  -- hoy.
  constraint quotes_estado_valido check (status in ('pedido', 'aceptado', 'descartado'))
);

-- El plan de un mes que ya terminó: la foto de la plantilla el día que se cerró.
--
-- **Por qué existe.** `fixed_entries` y `budgets` son el **mes tipo**: cómo suele
-- ser un mes en esta casa. Son una cifra que vale hasta que se cambie, así que
-- por sí solas no saben contar el pasado: subir el alquiler de 800 a 850 en marzo
-- hacía que enero también dijera 850. Hasta el 02-09-2026 eso era una
-- contrapartida asumida; dejó de serlo en cuanto la pregunta pasó a ser «¿cómo
-- fue enero?» y no solo «¿cómo va este mes?».
--
-- **La regla, entera.** El mes en curso es **espejo** de la plantilla: se cambia
-- un fijo y se ve al momento, que es lo que hace falta cuando te acabas de
-- equivocar al darlo de alta o cuando montas la app a mitad de mes. El mes que
-- termina se queda con una **copia congelada**, y a partir de ahí nada de lo que
-- se toque en la plantilla lo mueve.
--
-- **Nadie cierra nada a mano.** Lo hace la RPC `close_previous_month`, que es
-- idempotente y la llaman dos sitios: el cron diario y la propia app al arrancar
-- si ve que el mes pasado no está cerrado. Un botón de «cerrar el mes» sería
-- exactamente la tarea administrativa que esta app existe para no pedir.
--
-- Son dos tablas y no una porque hace falta distinguir «este mes se cerró y no
-- había nada» de «este mes no se ha cerrado». Con solo las líneas, las dos cosas
-- son cero filas.
create table if not exists public.month_plans (
  family_id uuid not null references public.families(id) on delete cascade,
  -- `YYYY-MM`, texto y no `date`. Un mes no es un día, y guardarlo como el día 1
  -- invita a que alguien lo compare con una fecha de gasto y se lleve un susto
  -- con los husos horarios. Es la misma razón por la que `mesDe()` corta la
  -- cadena en vez de pasar por `Date`.
  month     text not null,
  closed_at timestamptz not null default now(),
  primary key (family_id, month),
  constraint month_plans_mes_valido check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);

-- Cada línea de esa foto: los fijos tal y como estaban y las partidas con su
-- límite. Se copian **el nombre y el emoji**, no solo el importe: si en abril se
-- borra la partida «Coche», enero tiene que seguir diciendo «Coche 150 €» y no un
-- hueco. Por eso `budget_id` es `on delete set null` y no `cascade` — el enlace
-- sirve para casar los gastos con su barra mientras la partida exista, pero la
-- línea vive sin él.
create table if not exists public.month_plan_lines (
  id           uuid primary key default uuid_generate_v4(),
  family_id    uuid not null references public.families(id) on delete cascade,
  month        text not null,
  -- 'ingreso' y 'gasto' son fijos; 'partida' es un límite de gasto al mes.
  line         text not null,
  budget_id    uuid references public.budgets(id) on delete set null,
  name         text not null,
  emoji        text,
  -- El importe del fijo, o el límite de la partida. Siempre positivo: el signo lo
  -- pone `line`, igual que `kind` en `expenses`.
  amount_cents integer not null,
  child_id     uuid references public.children(id) on delete set null,
  member_id    uuid references public.family_members(id) on delete set null,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  constraint month_plan_lines_del_plan foreign key (family_id, month)
    references public.month_plans(family_id, month) on delete cascade,
  constraint month_plan_lines_importe_valido check (amount_cents between 1 and 100000000),
  constraint month_plan_lines_tipo_valido check (line in ('ingreso', 'gasto', 'partida')),
  constraint month_plan_lines_una_sola_asignacion check (child_id is null or member_id is null),
  -- Una partida congelada sin `budget_id` es legítima —la borraron después—, pero
  -- un fijo nunca lleva uno: no cuelga de ninguna partida, igual que en la
  -- plantilla `fixed_entries` no tiene la columna.
  constraint month_plan_lines_fijo_sin_partida check (line = 'partida' or budget_id is null)
);

-- Qué se come. Una comida por familia, día y franja: el `unique` es lo que deja
-- que la pantalla escriba sin preguntar antes si ya había algo.
--
-- `school` es el comedor, y es una franja más y no una marca de `lunch`: a la
-- misma hora los niños comen una cosa fuera y en casa se come otra, y las dos
-- filas tienen que caber el mismo día. De ahí también `second_course` y
-- `dessert`: el menú del comedor viene en tres líneas, y las tres se apuntan
-- por separado en vez de amontonarlas en `name`. Van nulas en casi todas las
-- comidas —una tostada no tiene segundo—, así que son opcionales y `name`
-- sigue siendo el plato único o el primero.
create table if not exists public.meal_plans (
  id          uuid primary key default uuid_generate_v4(),
  family_id   uuid not null references public.families(id) on delete cascade,
  date        date not null,
  slot        text not null check (slot in ('breakfast', 'lunch', 'school', 'dinner', 'snack')),
  name        text not null,
  second_course text,
  dessert     text,
  notes       text,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique(family_id, date, slot)
);

-- Los papeles: DNI, informes médicos, el libro de familia. Aquí queda **solo la
-- ficha**: el archivo vive en el Google Drive de quien lo subió (27-08-2026;
-- antes estaba en el bucket privado `documents`). `size_bytes` y `mime_type`
-- están acotados en la propia tabla y no solo en la app, porque la app no es el
-- único camino hasta la base.
create table if not exists public.documents (
  id            uuid primary key default uuid_generate_v4(),
  family_id     uuid not null references public.families(id) on delete cascade,
  child_id      uuid references public.children(id) on delete set null,
  member_id     uuid references public.family_members(id) on delete set null,
  name          text not null,
  description   text,
  -- Las carpetas del cajón de los papeles. `personal` es identidad (DNI,
  -- pasaporte, libro de familia): lo que antes caía ahí por descarte tiene
  -- ahora su clave. La lista viva está en `DOC_CATEGORIES`; si crece, este
  -- check crece con ella.
  category      text check (category is null or category in (
                  'salud', 'colegio', 'personal', 'vivienda', 'vehiculo',
                  'seguros', 'finanzas', 'facturas', 'mascotas', 'viajes', 'otros'
                )),
  -- Dónde está el archivo para su proveedor: el `fileId` de Drive. El nombre es
  -- herencia del bucket y se queda: renombrar una columna en producción para
  -- ganar precisión de vocabulario no compensa.
  storage_path  text not null,
  -- Quién lo guarda. Hoy solo hay un valor, y aun así la columna existe: es la
  -- que elige implementación en `src/lib/document-storage`. Añadir Dropbox u
  -- OneDrive será un valor más en este check y una clase nueva.
  storage_provider text not null default 'google_drive'
    check (storage_provider in ('google_drive')),
  -- En el Drive de **quién** vive. Es a esta persona a la que se le pide el
  -- token prestado para servírselo al resto de la familia. No es lo mismo que
  -- `created_by` aunque hoy coincidan: uno dice quién dio de alta la ficha y
  -- otro en qué disco están los bytes.
  storage_owner uuid references auth.users(id) on delete set null,
  mime_type     text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes    bigint not null default 0 check (size_bytes >= 0 and size_bytes <= 20971520),
  -- Cuándo caduca, para avisar antes: el pasaporte del niño, la tarjeta sanitaria.
  expires_on    date,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint documents_una_sola_asignacion check (child_id is null or member_id is null)
);

-- El permiso prestado de cada persona sobre su almacenamiento externo. Cuelga
-- del usuario, no de la familia: el Drive es suyo, y si está en dos familias es
-- la misma conexión para las dos.
--
-- **Los dos tokens se guardan cifrados** (AES-256-GCM, `DOCS_TOKEN_KEY`), y esta
-- tabla tiene RLS activada **sin una sola policy**, a propósito: así no entra
-- nadie salvo el service role desde una ruta API. Dar `select` al dueño parece
-- inofensivo y no lo es — la CSP lleva `'unsafe-inline'` en los scripts y por
-- tanto no para un XSS en línea, que con esa policy se llevaría un refresh token
-- y con él acceso permanente al Drive de una persona. La interfaz no lee esto:
-- pregunta a `/api/documents/providers`, que devuelve si hay conexión y con qué
-- correo, y ni un token.
create table if not exists public.storage_connections (
  user_id       uuid not null references auth.users(id) on delete cascade,
  provider      text not null check (provider in ('google_drive')),
  -- La cuenta de Google donde caen los archivos. Solo para poder decir "conectado
  -- como…": con varias cuentas en el mismo navegador es fácil autorizar la que no
  -- era y no enterarse hasta que otro no puede abrir el documento.
  account_email text,
  access_token  text not null,
  refresh_token text not null,
  expires_at    timestamptz not null,
  -- La carpeta "Farpi" dentro de ese Drive, cacheada para no buscarla en cada
  -- subida. Si se borra a mano, se vuelve a crear sola.
  folder_ref    text,
  -- Se marca, no se borra: la interfaz necesita distinguir "nunca conectó" de
  -- "conectó y dejó de valer", que son dos mensajes distintos.
  revoked_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (user_id, provider)
);

-- Cada correo de invitación que Farpi ha mandado, y quién lo pidió (23-09-2026).
-- Es de donde sale el tope de `/api/invite`: diez al día por persona.
--
-- Se contaba sobre `family_invites` y ahí no se puede: quien invita es admin de
-- esa familia, y un admin puede borrar sus invitaciones por PostgREST, cambiarles
-- la fecha o cerrar la familia entera con `delete_family` y llevárselas en
-- cascada. Cualquiera de las tres ponía la cuenta a cero. Por eso esta tabla
-- tiene RLS **sin ninguna policy**, como `storage_connections`: la escribe y la
-- lee solo el service role desde la ruta, y no cuelga de ninguna familia.
--
-- Borrar la cuenta se lleva sus filas, y no es una grieta: una cuenta nueva
-- empieza de cero de todos modos, porque el registro está abierto.
create table if not exists public.invite_sends (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  sent_at    timestamptz not null default now()
);

-- Los avisos de evento que ya se han mandado (30-09-2026). Sin esto, el cron de cada
-- cinco minutos avisaría del mismo dentista doce veces, y con dos ejecuciones
-- solapadas —pasa— dos veces a la vez.
--
-- El cron **reclama** el aviso antes de enviarlo: inserta `(event_id, fire_at)` y
-- solo manda si la fila es nueva. Es la propia clave primaria la que decide quién
-- gana, no un `select` seguido de un `insert`. `fire_at` va en la clave y no solo
-- `event_id` para que mover el evento —o cambiar la antelación— vuelva a avisar:
-- es otro momento, y por tanto otra fila.
--
-- RLS **sin ninguna policy**, como `invite_sends`: la escribe y la lee solo el service
-- role desde la ruta. Una tabla de la que un miembro pudiera borrar filas haría que
-- un aviso ya mandado se mandara otra vez. Se va con el evento (`on delete cascade`).
create table if not exists public.event_reminders_sent (
  event_id uuid not null references public.events(id) on delete cascade,
  fire_at  timestamptz not null,
  sent_at  timestamptz not null default now(),
  primary key (event_id, fire_at)
);

-- Qué versión de los Términos de servicio aceptó cada cuenta, y cuándo (28-12-2026). Es la prueba del alta:
-- la cuenta, la versión exacta (la fecha de `TERMS_VERSION`, en `src/lib/legal.ts`), la hora **del servidor**
-- y por dónde se aceptó —`registro`, el botón «Crear cuenta» con el aviso delante, o `pantalla`, la de
-- aceptar al entrar, que es por donde pasan las altas de Google y de invitación y las cuentas de antes—. Ni IP
-- ni huella del dispositivo: no hacen falta para saber que esa cuenta pulsó ese botón.
--
-- Se escribe **solo por `accept_terms`**, que pone `auth.uid()` y `now()` sin dejar elegirlos, y no tiene
-- policy de `update` ni de `delete`: nadie puede cambiar ni borrar su prueba, ni la de otro. Cada aceptación
-- es una fila nueva y repetir la misma no hace nada (clave primaria + `on conflict do nothing`). Se va con la
-- cuenta: es la prueba de un contrato que se termina al borrarla.
create table if not exists public.terms_acceptances (
  user_id     uuid not null references auth.users(id) on delete cascade,
  version     text not null check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  via         text not null check (via in ('registro', 'pantalla')),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);

-- Los pendientes. Lo atrasado no se marca en rojo y ya: la app lo arrastra a hoy,
-- que es donde hay que verlo.
create table if not exists public.tasks (
  id             uuid primary key default uuid_generate_v4(),
  family_id      uuid not null references public.families(id) on delete cascade,
  title          text not null,
  notes          text,
  priority       text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  due_date       date,
  completed      boolean not null default false,
  completed_at   timestamptz,
  completed_by   uuid references auth.users(id) on delete set null,
  child_id       uuid references public.children(id) on delete set null,
  member_id      uuid references public.family_members(id) on delete set null,
  recurrence     text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  recurrence_end date,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint tasks_una_sola_asignacion check (child_id is null or member_id is null)
);

-- Invitaciones. Van aparte de `family_members` a propósito: invitar a alguien no
-- lo mete en la familia, solo abre la puerta. El miembro nace cuando acepta, en
-- `accept_family_invite`.
create table if not exists public.family_invites (
  id          uuid primary key default uuid_generate_v4(),
  family_id   uuid not null references public.families(id) on delete cascade,
  email       text not null,
  role        text not null default 'member' check (role in ('admin', 'member')),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'cancelled')),
  invited_by  uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);

-- Suscripciones Web Push, una por navegador. Cuelgan del usuario y no de la
-- familia: el aviso llega al teléfono de alguien, no a una casa.
create table if not exists public.push_subscriptions (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  -- Qué avisos recibe **este dispositivo**. Los lee el cron antes de enviar; una
  -- fila nueva nace con todo encendido, que es lo que había antes de poder elegir.
  notify_daily     boolean not null default true,  -- el resumen de las siete
  notify_events    boolean not null default true,  -- el aviso de cada plan
  notify_birthdays boolean not null default true,  -- cumpleaños, hoy y mañana
  -- En la pantalla de bloqueo, «Tienes un recordatorio de Farpi» y nada más
  -- (27-12-2026). Es del dispositivo, como lo demás: el móvil de la cocina lo
  -- quiere y el de bolsillo no.
  hide_content     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ============================================================================
-- 2. Índices
-- ============================================================================
--
-- Todos van por `family_id` delante, porque toda consulta de la app empieza
-- filtrando por familia: es lo que impone la RLS.

-- La excepción, y la más importante de todas: `my_family_ids()` busca por
-- `user_id` y nada más, y esa función se evalúa en **toda** comprobación de RLS
-- de **toda** consulta de la app. El `unique(family_id, user_id)` de la tabla no
-- sirve para esto —un índice btree con la primera columna sin restringir hay que
-- recorrerlo entero—, así que sin esta línea la consulta más frecuente de la base
-- era la única sin índice. Con cuatro filas por familia da igual; es la que peor
-- envejece.
create index if not exists family_members_user_idx on public.family_members(user_id);

create index if not exists events_family_start_idx     on public.events(family_id, start_at);
create index if not exists idx_events_member           on public.events(member_id);
create index if not exists events_recurrence_group_idx on public.events(recurrence_group_id)
  where recurrence_group_id is not null;

-- Estas tres se habían quedado fuera de la regla del párrafo de arriba. La app
-- pide siempre `?family_id=eq.…` —`getKids`, `getLists`, `getListItems`— y
-- `list_items` solo tenía el índice por lista, que sirve para pintar una cesta
-- abierta pero no para traerse las de la casa. Con veinte filas se nota cero; es
-- que la regla estaba escrita y estas no la cumplían.
create index if not exists children_family_idx     on public.children(family_id);
create index if not exists lists_family_idx        on public.lists(family_id);
create index if not exists list_items_family_idx   on public.list_items(family_id);

create index if not exists list_items_list_idx      on public.list_items(list_id, sort_order);
-- Las fijadas primero y luego lo tocado hace menos, que es el orden en que se leen.
create index if not exists notes_family_idx         on public.notes(family_id, pinned desc, updated_at desc);
-- Las comidas no llevan índice propio: el `unique(family_id, date, slot)` de la
-- tabla ya crea uno, y `(family_id, date)` es su prefijo exacto. Ver la nota del
-- final del bloque.

-- Los fijos se leen enteros y siempre juntos: son ocho o diez filas por familia
-- y la pantalla los pinta todos, así que basta con pedirlos ya ordenados.
create index if not exists fixed_entries_family_idx  on public.fixed_entries(family_id, kind, sort_order);
create index if not exists idx_fixed_entries_member  on public.fixed_entries(member_id);
create index if not exists idx_fixed_entries_child   on public.fixed_entries(child_id);
-- Los ajustes de mes se leen igual: enteros y de una vez, para poder resolver
-- cualquier mes sin volver a la base. Son unos pocos por familia y año.
create index if not exists fixed_entry_overrides_family_idx on public.fixed_entry_overrides(family_id, month);

-- El gasto se lee siempre por mes y de lo más reciente a lo más viejo, que es
-- justo este orden. Las partidas, por su orden de la pantalla.
create index if not exists budgets_family_idx        on public.budgets(family_id, sort_order);
create index if not exists expenses_family_date_idx  on public.expenses(family_id, date desc);
create index if not exists idx_expenses_budget       on public.expenses(budget_id);

create index if not exists idx_expenses_member       on public.expenses(member_id);
create index if not exists idx_expenses_child        on public.expenses(child_id);

-- El plan de un mes se lee entero y de golpe, siempre por familia y mes.
create index if not exists month_plan_lines_mes_idx  on public.month_plan_lines(family_id, month, sort_order);
-- Los presupuestos pedidos se agrupan por «para qué es», así que se piden ya
-- juntos por título.
create index if not exists quotes_family_idx         on public.quotes(family_id, title, amount_cents);

create index if not exists documents_family_idx   on public.documents(family_id, created_at desc);
create index if not exists idx_documents_member    on public.documents(member_id);
create index if not exists idx_documents_expires   on public.documents(family_id, expires_on);
-- Para el aviso al quitar a un miembro: "esta persona subió N documentos que
-- dejarán de poder abrirse".
create index if not exists idx_documents_storage_owner on public.documents(storage_owner);

-- El tope de `/api/invite` pregunta «cuántas ha mandado esta persona desde ayer».
create index if not exists invite_sends_user_idx on public.invite_sends(user_id, sent_at desc);

-- Tampoco lleva uno de `(family_id)` a secas: es el prefijo de los dos de abajo.
create index if not exists tasks_due_date_idx  on public.tasks(family_id, due_date);
create index if not exists tasks_completed_idx on public.tasks(family_id, completed);
create index if not exists idx_tasks_child     on public.tasks(child_id);
create index if not exists idx_tasks_member    on public.tasks(member_id);

create index if not exists family_invites_family_idx on public.family_invites(family_id);
-- Una sola invitación pendiente por email y familia. Parcial: si se cancela o se
-- acepta, se puede volver a invitar.
create unique index if not exists family_invites_pending_email_idx
  on public.family_invites(family_id, lower(email))
  where status = 'pending';

create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

-- ── Tres que estuvieron aquí y ya no (15-09-2026) ────────────────────────────
--
-- Un índice btree sirve para cualquier consulta que restrinja **un prefijo** de
-- sus columnas, así que uno de `(a)` sobrando al lado de otro de `(a, b)` no
-- acelera nada: se paga en cada `insert`, `update` y `delete` de esa tabla y no
-- se lee nunca. Había tres así, y salieron al revisar el archivo entero cuando se
-- quedó solo en la carpeta:
--
--   tasks_family_idx          on tasks(family_id)            prefijo de tasks(family_id, due_date)
--                                                            y de tasks(family_id, completed)
--   meal_plans_family_date_idx on meal_plans(family_id, date) prefijo del índice que ya
--                                                            crea unique(family_id, date, slot)
--   idx_events_kind           on events(kind)                no lo usa ninguna consulta: la app
--                                                            lee `events` por family_id o por
--                                                            recurrence_group_id, y el único
--                                                            filtro por `kind` que existe es
--                                                            sobre fixed_entries
--
-- **En la base de la familia siguen estando**: el archivo se limpió, la base no
-- se tocó, porque tres índices de más en una app de veinte filas por tabla no
-- justifican un cambio en producción. Una base nueva nace ya sin ellos. Para
-- alinear una que venga de antes, esto y nada más —no borra datos ni bloquea—:
--
--   drop index if exists public.tasks_family_idx;
--   drop index if exists public.meal_plans_family_date_idx;
--   drop index if exists public.idx_events_kind;

-- ============================================================================
-- 3. Funciones y triggers
-- ============================================================================

-- `updated_at` al día sin que la app tenga que acordarse.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_families_updated_at   on public.families;
drop trigger if exists set_events_updated_at     on public.events;
drop trigger if exists set_lists_updated_at      on public.lists;
drop trigger if exists set_notes_updated_at      on public.notes;
drop trigger if exists set_fixed_entries_updated_at on public.fixed_entries;
drop trigger if exists set_fixed_entry_overrides_updated_at on public.fixed_entry_overrides;
drop trigger if exists set_budgets_updated_at    on public.budgets;
drop trigger if exists set_expenses_updated_at   on public.expenses;
drop trigger if exists set_quotes_updated_at     on public.quotes;
drop trigger if exists set_meal_plans_updated_at on public.meal_plans;
drop trigger if exists set_documents_updated_at  on public.documents;
drop trigger if exists set_tasks_updated_at      on public.tasks;
drop trigger if exists set_storage_connections_updated_at on public.storage_connections;

create trigger set_families_updated_at   before update on public.families   for each row execute function public.set_updated_at();
create trigger set_events_updated_at     before update on public.events     for each row execute function public.set_updated_at();
create trigger set_lists_updated_at      before update on public.lists      for each row execute function public.set_updated_at();
create trigger set_notes_updated_at      before update on public.notes      for each row execute function public.set_updated_at();
create trigger set_fixed_entries_updated_at before update on public.fixed_entries for each row execute function public.set_updated_at();
create trigger set_fixed_entry_overrides_updated_at before update on public.fixed_entry_overrides for each row execute function public.set_updated_at();
create trigger set_budgets_updated_at    before update on public.budgets    for each row execute function public.set_updated_at();
create trigger set_expenses_updated_at   before update on public.expenses   for each row execute function public.set_updated_at();
create trigger set_quotes_updated_at     before update on public.quotes     for each row execute function public.set_updated_at();
create trigger set_meal_plans_updated_at before update on public.meal_plans for each row execute function public.set_updated_at();
create trigger set_documents_updated_at  before update on public.documents  for each row execute function public.set_updated_at();
create trigger set_tasks_updated_at      before update on public.tasks      for each row execute function public.set_updated_at();
create trigger set_storage_connections_updated_at before update on public.storage_connections for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Integridad entre familias
-- ----------------------------------------------------------------------------
--
-- La RLS impide ver datos de otra familia, pero no impide *escribir* un
-- `child_id` o un `member_id` de otra: son claves ajenas válidas, y la policy
-- solo mira `family_id`. Sin estos triggers, un cliente manipulado podría colgar
-- un evento suyo del hijo de otra casa. Van en `security definer` porque tienen
-- que leer filas que el usuario no ve.

create or replace function public.check_list_item_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.lists where id = new.list_id and family_id = new.family_id
  ) then
    raise exception 'list_items: list_id no pertenece a la misma family_id';
  end if;
  return new;
end;
$$;

create or replace function public.check_event_child_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.child_id is not null then
    if not exists (
      select 1 from public.children where id = new.child_id and family_id = new.family_id
    ) then
      raise exception 'events: child_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_event_member_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.member_id is not null then
    if not exists (
      select 1 from public.family_members where id = new.member_id and family_id = new.family_id
    ) then
      raise exception 'events: member_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_document_child_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.child_id is not null then
    if not exists (
      select 1 from public.children where id = new.child_id and family_id = new.family_id
    ) then
      raise exception 'documents: child_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_document_member_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.member_id is not null then
    if not exists (
      select 1 from public.family_members where id = new.member_id and family_id = new.family_id
    ) then
      raise exception 'documents: member_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

-- Ni el dueño del archivo ni su id se pueden reescribir (03-09-2026).
--
-- La policy de `documents` acota `storage_owner` a `auth.uid()` **o a nulo**, y
-- ese "o a nulo" —que está para las fichas de antes de Drive— dejaba una grieta:
-- cualquier miembro podía poner a nulo el dueño de una ficha ajena por
-- PostgREST y, con `storage_path` intacto, el proxy de lectura pasaba a pedir
-- ese archivo con el token de quien mira. No lee nada —`drive.file` solo ve lo
-- que subió la propia app con **ese** token— pero deja el documento inservible
-- para toda la casa, y eso es sabotaje sin que la RLS se entere.
--
-- Se arregla aquí y no en la policy porque una policy no puede comparar con la
-- fila anterior: `with check` solo ve la nueva. Y se cierran las dos columnas y
-- no solo el dueño, porque la pareja es la que dice dónde están los bytes. La
-- familia se cerró después, por la misma razón: es quién puede pedir el préstamo.
--
-- La app nunca las toca al editar (ver `updateDocument` en
-- `src/lib/supabase-repos/documents.ts`, que actualiza nombre, descripción,
-- categoría, asignación y caducidad): mover un archivo de disco es dar de alta
-- otra ficha, no editar esta.
create or replace function public.check_document_storage_inmutable()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.storage_owner is distinct from old.storage_owner then
    -- La única salida, y no es una grieta (04-09-2026). `storage_owner` es
    -- `on delete set null` contra `auth.users`, y Postgres ejecuta esa acción
    -- referencial como un **update** sobre esta tabla: entra por este mismo
    -- trigger. Sin esta salida, borrar la cuenta de quien había subido un papel
    -- en una familia que le sobrevive fallaba entero —la excepción tumbaba el
    -- `delete` de `auth.users`— y Ajustes devolvía un 500 para siempre.
    --
    -- Se distingue por **de dónde sale**, no por quién lo pide: la única forma
    -- de que el dueño anterior ya no exista en `auth.users` es que se acabe de
    -- borrar en esta misma transacción, y eso no lo puede fabricar un miembro
    -- con malas intenciones, que no le puede borrar la cuenta a nadie. El
    -- sabotaje sigue cerrado: poner a nulo el dueño de una ficha ajena cuyo
    -- dueño conserva su cuenta falla igual que antes.
    --
    -- Que la ficha se quede sin dueño es el estado correcto y ya estaba
    -- previsto: es el mismo que el de las fichas de antes del 27-08-2026, y la
    -- policy de `insert` lo admite explícitamente. El archivo ya era ilegible de
    -- todos modos —la conexión de Drive se va en cascada con el usuario— y lo
    -- que la casa quiere conservar (nombre, carpeta, caducidad, de quién es)
    -- sigue en su sitio.
    --
    -- Dentro de este `if`, `new` nulo implica `old` no nulo, así que las dos
    -- condiciones de abajo bastan. Es `security definer` solo para poder leer
    -- `auth.users`, que `authenticated` no ve; no escribe nada.
    --
    -- **La segunda salida, del 28-12-2026: el dueño ya no está en la familia de la ficha.** Al quitar a
    -- alguien, `remove_family_member` deja sin dueño los documentos que subió a **esa** familia, para que
    -- volver a entrar no reactive en silencio un permiso que se retiró al salir (lo mismo hace
    -- `delete_account_families` al salir de las compartidas). Tampoco es una grieta: un miembro solo puede
    -- dejar sin dueño la ficha de alguien que ya no está en la familia, y esa ficha ya no abre nada
    -- (`contextoDeAlmacen` comprueba la pertenencia en cada uso).
    if new.storage_owner is not null
      or (
        exists (select 1 from auth.users where id = old.storage_owner)
        and exists (
          select 1 from public.family_members
          where family_id = old.family_id and user_id = old.storage_owner
        )
      )
    then
      raise exception 'documents: storage_owner no se puede cambiar';
    end if;
  end if;
  if new.storage_path is distinct from old.storage_path then
    raise exception 'documents: storage_path no se puede cambiar';
  end if;
  if new.storage_provider is distinct from old.storage_provider then
    raise exception 'documents: storage_provider no se puede cambiar';
  end if;
  -- Ni la familia (23-09-2026). La policy de `update` solo pide que la familia
  -- **nueva** sea una de las tuyas, así que quien está en dos —la de la casa y
  -- una suya, que se crea gratis— podía llevarse la ficha de un papel ajeno a la
  -- segunda. Desde ahí el proxy de lectura lo seguía sirviendo con el token del
  -- dueño, que ni está en esa familia, y seguía haciéndolo después de que al que
  -- se lo llevó lo echaran de la casa. La app nunca cambia esta columna: un
  -- papel de otra familia es otra subida.
  if new.family_id is distinct from old.family_id then
    raise exception 'documents: family_id no se puede cambiar';
  end if;
  return new;
end;
$$;

create or replace function public.check_task_child_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.child_id is not null then
    if not exists (
      select 1 from public.children where id = new.child_id and family_id = new.family_id
    ) then
      raise exception 'tasks: child_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_task_member_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.member_id is not null then
    if not exists (
      select 1 from public.family_members where id = new.member_id and family_id = new.family_id
    ) then
      raise exception 'tasks: member_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_expense_budget_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.budget_id is not null then
    if not exists (
      select 1 from public.budgets where id = new.budget_id and family_id = new.family_id
    ) then
      raise exception 'expenses: budget_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_expense_child_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.child_id is not null then
    if not exists (
      select 1 from public.children where id = new.child_id and family_id = new.family_id
    ) then
      raise exception 'expenses: child_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_expense_member_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.member_id is not null then
    if not exists (
      select 1 from public.family_members where id = new.member_id and family_id = new.family_id
    ) then
      raise exception 'expenses: member_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_fixed_entry_child_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.child_id is not null then
    if not exists (
      select 1 from public.children where id = new.child_id and family_id = new.family_id
    ) then
      raise exception 'fixed_entries: child_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.check_fixed_entry_member_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.member_id is not null then
    if not exists (
      select 1 from public.family_members where id = new.member_id and family_id = new.family_id
    ) then
      raise exception 'fixed_entries: member_id no pertenece a la misma family_id';
    end if;
  end if;
  return new;
end;
$$;

-- El ajuste lleva `family_id` propio para que su policy sea barata, y eso abre
-- la puerta a que no case con el del fijo. Es la misma cautela que en los pares
-- de arriba: sin ella, colar un `family_id` ajeno en el insert dejaría una fila
-- que la RLS deja leer a quien no toca.
create or replace function public.check_fixed_entry_override_family()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.fixed_entries where id = new.fixed_entry_id and family_id = new.family_id
  ) then
    raise exception 'fixed_entry_overrides: fixed_entry_id no pertenece a la misma family_id';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_list_item_family      on public.list_items;
drop trigger if exists trg_event_child_family    on public.events;
drop trigger if exists trg_event_member_family   on public.events;
drop trigger if exists trg_document_child_family on public.documents;
drop trigger if exists trg_document_member_family on public.documents;
drop trigger if exists trg_document_storage_inmutable on public.documents;
drop trigger if exists trg_task_child_family     on public.tasks;
drop trigger if exists trg_task_member_family    on public.tasks;
drop trigger if exists trg_fixed_entry_child_family  on public.fixed_entries;
drop trigger if exists trg_fixed_entry_member_family on public.fixed_entries;
drop trigger if exists trg_fixed_entry_override_family on public.fixed_entry_overrides;
drop trigger if exists trg_expense_budget_family on public.expenses;
drop trigger if exists trg_expense_child_family  on public.expenses;
drop trigger if exists trg_expense_member_family on public.expenses;

create trigger trg_list_item_family       before insert or update on public.list_items for each row execute function public.check_list_item_family();
create trigger trg_event_child_family     before insert or update on public.events     for each row execute function public.check_event_child_family();
create trigger trg_event_member_family    before insert or update on public.events     for each row execute function public.check_event_member_family();
create trigger trg_document_child_family  before insert or update on public.documents  for each row execute function public.check_document_child_family();
create trigger trg_document_member_family before insert or update on public.documents  for each row execute function public.check_document_member_family();
create trigger trg_document_storage_inmutable before update on public.documents  for each row execute function public.check_document_storage_inmutable();
create trigger trg_task_child_family      before insert or update on public.tasks      for each row execute function public.check_task_child_family();
create trigger trg_task_member_family     before insert or update on public.tasks      for each row execute function public.check_task_member_family();
create trigger trg_fixed_entry_child_family  before insert or update on public.fixed_entries for each row execute function public.check_fixed_entry_child_family();
create trigger trg_fixed_entry_member_family before insert or update on public.fixed_entries for each row execute function public.check_fixed_entry_member_family();
create trigger trg_fixed_entry_override_family before insert or update on public.fixed_entry_overrides for each row execute function public.check_fixed_entry_override_family();
create trigger trg_expense_budget_family  before insert or update on public.expenses  for each row execute function public.check_expense_budget_family();
create trigger trg_expense_child_family   before insert or update on public.expenses  for each row execute function public.check_expense_child_family();
create trigger trg_expense_member_family  before insert or update on public.expenses  for each row execute function public.check_expense_member_family();

-- ============================================================================
-- 4. Row Level Security
-- ============================================================================

-- Las familias del usuario autenticado. Es la pieza central: todas las policies
-- de contenido preguntan por aquí.
--
-- `security definer` porque tiene que leer `family_members` sin pasar por la RLS
-- de esa misma tabla, que la usaría a ella —recursión—. `search_path` fijo para
-- que nadie pueda colar un esquema propio delante de `public`.
create or replace function public.my_family_ids()
returns setof uuid
language sql
security definer
set search_path = public
stable
as $$
  select family_id
  from public.family_members
  where user_id = auth.uid()
$$;

alter table public.families           enable row level security;
alter table public.family_members     enable row level security;
alter table public.children           enable row level security;
alter table public.events             enable row level security;
alter table public.lists              enable row level security;
alter table public.list_items         enable row level security;
alter table public.notes              enable row level security;
alter table public.fixed_entries      enable row level security;
alter table public.fixed_entry_overrides enable row level security;
alter table public.budgets            enable row level security;
alter table public.expenses           enable row level security;
alter table public.quotes             enable row level security;
alter table public.month_plans        enable row level security;
alter table public.month_plan_lines   enable row level security;
alter table public.meal_plans         enable row level security;
alter table public.documents          enable row level security;
alter table public.tasks              enable row level security;
alter table public.family_invites     enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.storage_connections enable row level security;
alter table public.invite_sends       enable row level security;
alter table public.event_reminders_sent enable row level security;
alter table public.terms_acceptances  enable row level security;

-- --- families ---------------------------------------------------------------
--
-- Select para los miembros, update solo para los admin, y **ninguna policy de
-- `delete`**: cerrar una familia va por la RPC `delete_family` (§6), que antes
-- comprueba que quien borra es admin de esa familia y que le queda alguna otra.
drop policy if exists "Miembros ven su familia" on public.families;
create policy "Miembros ven su familia"
  on public.families for select
  using (id in (select public.my_family_ids()));

drop policy if exists "Miembros admin actualizan su familia" on public.families;
create policy "Miembros admin actualizan su familia"
  on public.families for update
  using (
    id in (
      select family_id from public.family_members
      where user_id = auth.uid() and role = 'admin'
    )
  );

-- --- family_members ---------------------------------------------------------
--
-- **Solo `select`.** No hay policy de `insert`, ni de `update`, ni de `delete`, y
-- ninguna de las tres es un olvido: entrar en una familia, cambiar un rol y echar a
-- alguien son las tres cosas que hay que validar antes —la invitación es para ese
-- correo, la familia no se queda sin ningún admin— y eso una policy no sabe hacerlo.
-- Viven en `accept_family_invite`, `update_family_member_role` y
-- `remove_family_member`; el nombre y el color, en `update_family_member_profile`.
--
-- El `insert` se fue el 03-09-2026. Dejaba a un admin meter en su familia una fila
-- con **el `user_id` que quisiera**, sin invitación y sin que la otra persona lo
-- supiera: no le abre los datos de nadie —al contrario, mete al tercero en su casa—
-- pero le hace aparecer una familia ajena en el conmutador, que es justo la puerta
-- que `family_invites` existe para cerrar. Y no hacía falta para nada: nadie inserta
-- aquí por PostgREST. Las dos filas que nacen de verdad las escriben
-- `create_family_with_admin` y `accept_family_invite`, las dos `security definer`,
-- que pasan por encima de la RLS y comprueban lo suyo antes.
drop policy if exists "Miembros ven su familia" on public.family_members;
create policy "Miembros ven su familia"
  on public.family_members for select
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Admin gestiona miembros" on public.family_members;
drop policy if exists "Admin inserta miembros" on public.family_members;

-- --- contenido de la familia ------------------------------------------------
--
-- Casi todas la misma línea. `for all` sin `with check` explícito: Postgres
-- reutiliza la expresión de `using` para comprobar lo que se escribe, que es
-- justo lo que se quiere.
--
-- Dos salen del molde y las dos lo explican donde están: los meses cerrados, que
-- son de solo lectura, y los documentos, que van en cuatro policies porque la
-- regla de `storage_owner` solo vale para el `insert`.
drop policy if exists "Miembros CRUD hijos de su familia" on public.children;
create policy "Miembros CRUD hijos de su familia"
  on public.children for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD eventos de su familia" on public.events;
create policy "Miembros CRUD eventos de su familia"
  on public.events for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD listas de su familia" on public.lists;
create policy "Miembros CRUD listas de su familia"
  on public.lists for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD items de su familia" on public.list_items;
create policy "Miembros CRUD items de su familia"
  on public.list_items for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD notas de su familia" on public.notes;
create policy "Miembros CRUD notas de su familia"
  on public.notes for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD fijos de su familia" on public.fixed_entries;
create policy "Miembros CRUD fijos de su familia"
  on public.fixed_entries for all
  using (family_id in (select public.my_family_ids()));

-- Los ajustes de mes son de la familia como cualquier otro dato suyo. La fila
-- lleva `family_id` propio —no se deduce del fijo— justamente para que la policy
-- sea esta y no un `exists` contra `fixed_entries`, que es lo que la haría cara.
drop policy if exists "Miembros CRUD ajustes de fijos de su familia" on public.fixed_entry_overrides;
create policy "Miembros CRUD ajustes de fijos de su familia"
  on public.fixed_entry_overrides for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD presupuestos de su familia" on public.budgets;
create policy "Miembros CRUD presupuestos de su familia"
  on public.budgets for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD gastos de su familia" on public.expenses;
create policy "Miembros CRUD gastos de su familia"
  on public.expenses for all
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD presupuestos pedidos de su familia" on public.quotes;
create policy "Miembros CRUD presupuestos pedidos de su familia"
  on public.quotes for all
  using (family_id in (select public.my_family_ids()));

-- Los meses cerrados **se leen y no se escriben**. Es la única pareja de tablas
-- de contenido con policy de solo `select`, y es a propósito: lo que hace que un
-- mes cerrado signifique algo es que nadie pueda reescribirlo desde la app, ni
-- por error ni a mano. Quien lo escribe es `close_previous_month`, que es
-- `security definer` y pasa por encima de esto.
drop policy if exists "Miembros leen los meses cerrados de su familia" on public.month_plans;
create policy "Miembros leen los meses cerrados de su familia"
  on public.month_plans for select
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros leen las lineas de los meses cerrados de su familia" on public.month_plan_lines;
create policy "Miembros leen las lineas de los meses cerrados de su familia"
  on public.month_plan_lines for select
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD comidas de su familia" on public.meal_plans;
create policy "Miembros CRUD comidas de su familia"
  on public.meal_plans for all
  using (family_id in (select public.my_family_ids()));

-- Los documentos son la única tabla de contenido con **cuatro policies** en vez de
-- una, y no es simetría rota: es la única cuyas columnas alimentan una decisión
-- que se toma **con el cliente de servicio**. `/api/documents/[id]/file` lee
-- `storage_owner` de la ficha y con él pide prestado el token de esa persona para
-- servir el archivo, sin RLS que le pare. Así que quien escribe esa columna solo
-- puede ponerse a sí mismo: sin eso, cualquier miembro podía escribir ahí el id de
-- otro por PostgREST y hacer que Farpi fuera a buscar un archivo al Drive de un
-- tercero. El scope `drive.file` acota el daño (ese token solo ve lo que subió la
-- propia app), pero acotado no es lo mismo que cerrado.
--
-- **Estuvo en una sola policy `for all` con ese `with check`, y estaba mal**
-- (03-09-2026). Postgres aplica el `with check` a la fila nueva de **cualquier**
-- escritura, `update` incluido, y la fila nueva de un renombrado sigue llevando
-- dentro el `storage_owner` de quien subió el papel. Resultado: nadie podía editar
-- la ficha de un documento ajeno —ni el nombre, ni la carpeta, ni la caducidad—,
-- que es media pantalla de Documentos en una casa donde suben papeles dos personas.
-- La regla que se quería escribir no era «la ficha es de quien la subió», era «la
-- llave prestada solo se presta la de uno», y esas dos cosas se parecen solo si se
-- lee la policy en vez de probarla. Lo encontró la comprobación que se añadió para
-- vigilar justo lo contrario: que el trigger nuevo no rompiera el renombrado.
--
-- Ahora la regla del dueño vive **solo en el `insert`**, que es donde una fila nace
-- diciendo de quién es el disco. Que después no cambie no lo puede decir una policy
-- —`with check` solo ve la fila nueva, nunca la vieja— y lo dice el trigger
-- `trg_document_storage_inmutable`. **Las dos piezas van juntas**: si alguien
-- quitara ese trigger, este `update` sin `with check` de dueño volvería a dejar
-- señalar el Drive de un tercero, esta vez editando en vez de insertando.
--
-- `is null` sigue valiendo en el insert: son las fichas de antes del 27-08-2026,
-- cuando el archivo vivía en el bucket de Farpi y no en el Drive de nadie.
drop policy if exists "Miembros CRUD documentos de su familia" on public.documents;
drop policy if exists "Miembros ven los documentos de su familia" on public.documents;
create policy "Miembros ven los documentos de su familia"
  on public.documents for select
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros suben documentos a su familia" on public.documents;
create policy "Miembros suben documentos a su familia"
  on public.documents for insert
  with check (
    family_id in (select public.my_family_ids())
    and (storage_owner is null or storage_owner = auth.uid())
  );

drop policy if exists "Miembros editan la ficha de su familia" on public.documents;
create policy "Miembros editan la ficha de su familia"
  on public.documents for update
  using (family_id in (select public.my_family_ids()))
  with check (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros borran documentos de su familia" on public.documents;
create policy "Miembros borran documentos de su familia"
  on public.documents for delete
  using (family_id in (select public.my_family_ids()));

drop policy if exists "Miembros CRUD tareas de su familia" on public.tasks;
create policy "Miembros CRUD tareas de su familia"
  on public.tasks for all
  using (family_id in (select public.my_family_ids()));

-- --- family_invites ---------------------------------------------------------
--
-- Todo, solo un admin: ver, crear, cancelar y modificar. Aceptar no está aquí: lo hace
-- `accept_family_invite`, porque quien acepta todavía no es miembro de esa familia y ninguna policy le
-- dejaría tocar la fila.
--
-- **Ver también es solo de admins** desde el 28-12-2026. Cualquier miembro podía leer por PostgREST todas
-- las filas de su familia —las aceptadas y las canceladas incluidas, cada una con el correo de alguien que
-- puede no haber entrado nunca— aunque la interfaz solo enseñara las pendientes, y solo en Ajustes → Familia,
-- que es de quien invita. El correo de un invitado se usa para invitarle, y eso lo hace un admin.
drop policy if exists "Miembros ven invitaciones de su familia" on public.family_invites;
drop policy if exists "Admins ven invitaciones de su familia" on public.family_invites;
create policy "Admins ven invitaciones de su familia"
  on public.family_invites for select
  using (
    family_id in (
      select family_id from public.family_members
      where user_id = auth.uid() and role = 'admin'
    )
  );

drop policy if exists "Admins gestionan invitaciones" on public.family_invites;
create policy "Admins gestionan invitaciones"
  on public.family_invites for insert
  with check (
    family_id in (
      select family_id from public.family_members
      where user_id = auth.uid() and role = 'admin'
    )
  );

drop policy if exists "Admins actualizan invitaciones" on public.family_invites;
create policy "Admins actualizan invitaciones"
  on public.family_invites for update
  using (
    family_id in (
      select family_id from public.family_members
      where user_id = auth.uid() and role = 'admin'
    )
  )
  with check (
    family_id in (
      select family_id from public.family_members
      where user_id = auth.uid() and role = 'admin'
    )
  );

drop policy if exists "Admins cancelan invitaciones" on public.family_invites;
create policy "Admins cancelan invitaciones"
  on public.family_invites for delete
  using (
    family_id in (
      select family_id from public.family_members
      where user_id = auth.uid() and role = 'admin'
    )
  );

-- --- push_subscriptions -----------------------------------------------------
--
-- Por usuario, no por familia.
drop policy if exists "Usuario gestiona sus push" on public.push_subscriptions;
create policy "Usuario gestiona sus push"
  on public.push_subscriptions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- --- storage_connections ----------------------------------------------------
-- Aquí no hay policy, y no es un olvido: con RLS activada y ninguna policy, la
-- tabla queda cerrada para `anon` y `authenticated`, y solo entra el service role
-- desde una ruta API. Es lo contrario de `push_subscriptions` a propósito —una
-- suscripción push es un endpoint del navegador, un refresh token es una llave
-- permanente al Drive de una persona—. Si alguien añade aquí un `select` "para
-- que la interfaz sepa si está conectada", que lea antes el comentario de la
-- tabla: para eso está `/api/documents/providers`.
drop policy if exists "Usuario gestiona sus conexiones" on public.storage_connections;

-- --- terms_acceptances ------------------------------------------------------
-- Leer las tuyas, para saber si falta aceptar la versión vigente. Escribir, solo `accept_terms`; cambiar o
-- borrar, nadie (se van con la cuenta, en cascada).
drop policy if exists "Usuario ve sus aceptaciones" on public.terms_acceptances;
create policy "Usuario ve sus aceptaciones"
  on public.terms_acceptances for select
  using (user_id = auth.uid());

-- `invite_sends` tampoco lleva ninguna, y por la misma clase de razón: es la cuenta
-- del tope de invitaciones, y una tabla de la que alguien puede borrar sus filas
-- no cuenta nada. Solo la toca el service role, desde `/api/invite`.
--
-- `event_reminders_sent` tampoco, por lo mismo: es la memoria de lo ya avisado, y si
-- alguien pudiera borrarla se avisaría dos veces. Solo la toca el service role, desde
-- `/api/cron/event-reminders`.

-- ============================================================================
-- 5. Storage: nada. Los archivos no los guarda Farpi
-- ============================================================================
--
-- Aquí vivía el bucket privado `documents` con sus cuatro policies. Se borró el
-- 27-08-2026, al pasar los archivos al Google Drive de quien los sube: la base se
-- queda con la ficha (`public.documents`) y el papel con su dueño.
--
-- La sección se queda vacía y con nombre para que el hueco se lea como una
-- decisión y no como un descuido. El bucket, sus policies y las diez
-- comprobaciones que tenía en `scripts/validate-rls.mjs` siguen en el historial de
-- git, en el commit que las quitó.
--
-- Quien guarda ahora es `src/lib/document-storage/`, y el permiso prestado de cada
-- persona está en `public.storage_connections`, más arriba.

-- ============================================================================
-- 6. RPCs
-- ============================================================================
--
-- Lo que las policies no pueden expresar. Todas `security definer` con
-- `search_path` fijo, todas comprueban `auth.uid()` lo primero, y las que tocan
-- roles validan la regla del último admin: **una familia siempre tiene al menos
-- un administrador**. La interfaz también lo impide, pero la que manda es esta.

-- Crear familia y quedarse dentro como admin, en una sola operación. No puede
-- ser un `insert` normal: al crear la familia el usuario todavía no es miembro
-- de nada, así que ninguna policy le dejaría meterse a sí mismo.
create or replace function public.create_family_with_admin(family_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_family_id     uuid;
  caller_uid        uuid := auth.uid();
  clean_family_name text;
begin
  if caller_uid is null then
    raise exception 'Acceso denegado: el usuario no está autenticado';
  end if;

  -- Sin haber aceptado los términos no se empieza a usar Farpi (28-12-2026): la interfaz lo pide antes, y
  -- esto cierra la vía directa por la API. Cualquier versión vale aquí; que sea la vigente lo pide la app.
  if not exists (select 1 from public.terms_acceptances where user_id = caller_uid) then
    raise exception 'Antes de crear una familia hay que aceptar los Términos de servicio';
  end if;

  clean_family_name := nullif(trim(coalesce(family_name, '')), '');
  if clean_family_name is null then
    raise exception 'El nombre de la familia no puede estar vacío';
  end if;

  insert into public.families (name)
  values (clean_family_name)
  returning id into new_family_id;

  insert into public.family_members (family_id, user_id, display_name, role)
  values (
    new_family_id,
    caller_uid,
    coalesce(nullif(trim(split_part(auth.jwt() ->> 'email', '@', 1)), ''), 'Admin'),
    'admin'
  );

  return new_family_id;
end;
$$;

grant execute on function public.create_family_with_admin(text) to authenticated;

-- Cerrar una familia y llevarse todo lo suyo. Tampoco puede ser un `delete`
-- normal: `families` no tiene policy de `delete`, y no es un olvido —igual que en
-- `family_members`— porque antes hay dos cosas que comprobar y una policy no sabe
-- hacerlo. Que quien borra sea **admin de esa familia**, y que le quede alguna
-- otra: la app siempre trabaja dentro de una familia, así que quedarse sin
-- ninguna es un estado que no existe. Para dejarlo todo está borrar la cuenta,
-- que sí se lleva las familias donde estabas solo.
--
-- Los archivos de los documentos no se tocan, por lo mismo que en
-- `/api/account/delete`: están en el Google Drive de quien los subió y son suyos.
-- Lo que se va con la familia es la ficha, en cascada.
create or replace function public.delete_family(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_caller_uid  uuid := auth.uid();
  v_otras_count int;
begin
  if v_caller_uid is null then
    raise exception 'Acceso denegado: usuario no autenticado';
  end if;

  -- La fila de la familia, bloqueada hasta el final: es el cerrojo que comparten
  -- todas las operaciones que miran quién es admin (ver `update_family_member_role`).
  perform 1 from public.families where id = p_family_id for update;

  if not exists (
    select 1 from public.family_members
    where family_id = p_family_id and user_id = v_caller_uid and role = 'admin'
  ) then
    raise exception 'Acceso denegado: el usuario no es administrador de esta familia';
  end if;

  select count(*) into v_otras_count
  from public.family_members
  where user_id = v_caller_uid and family_id <> p_family_id;

  if v_otras_count = 0 then
    raise exception 'No se puede eliminar la única familia: crea otra antes o borra tu cuenta';
  end if;

  delete from public.families where id = p_family_id;
end;
$$;

grant execute on function public.delete_family(uuid) to authenticated;

-- Editar nombre y color de un miembro. Uno mismo siempre; a los demás, solo un
-- admin **de esa familia** —ser admin de otra no sirve, y por eso se comprueba
-- contra la familia del miembro editado y no contra las del que llama.
create or replace function public.update_family_member_profile(
  p_member_id    uuid,
  p_display_name text,
  p_color        text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_family_id uuid;
  v_user_id   uuid;
begin
  if auth.uid() is null then
    raise exception 'Acceso denegado: el usuario no está autenticado';
  end if;

  if p_display_name is null or trim(p_display_name) = '' then
    raise exception 'El nombre no puede estar vacío';
  end if;

  select family_id, user_id into v_family_id, v_user_id
  from public.family_members
  where id = p_member_id;

  if v_family_id is null then
    raise exception 'El miembro no existe';
  end if;

  if v_user_id <> auth.uid() and not exists (
    select 1 from public.family_members
    where family_id = v_family_id
      and user_id = auth.uid()
      and role = 'admin'
  ) then
    raise exception 'Acceso denegado: solo un administrador puede editar a otro miembro';
  end if;

  update public.family_members
  set display_name = trim(p_display_name),
      color        = nullif(trim(coalesce(p_color, '')), '')
  where id = p_member_id;
end;
$$;

grant execute on function public.update_family_member_profile(uuid, text, text) to authenticated;

-- Echar a alguien de la familia. Protege al último admin.
--
-- **El recuento de admins va detrás de un cerrojo** (27-12-2026), aquí y en
-- `update_family_member_role`. Sin él, dos admins que se degradan a la vez —o uno
-- que se va mientras el otro se degrada— leían cada uno «queda otro admin» antes
-- de que el cambio del otro estuviera confirmado, y la familia acababa sin
-- ninguno. Con `for update` sobre la fila de la familia la segunda llamada espera a
-- que la primera termine, y como en plpgsql cada consulta toma una foto nueva en
-- READ COMMITTED, el recuento de después del cerrojo ya ve lo que hizo la otra.
-- Es la misma fila que bloquean `delete_family` y `delete_account_families`, así
-- que las cuatro se ponen en fila entre sí.
create or replace function public.remove_family_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_family_id   uuid;
  v_caller_uid  uuid := auth.uid();
  v_admin_count int;
  v_member_uid  uuid;
begin
  if v_caller_uid is null then
    raise exception 'Acceso denegado: usuario no autenticado';
  end if;

  select family_id into v_family_id
  from public.family_members
  where id = p_member_id;

  if v_family_id is null then
    raise exception 'Miembro no encontrado';
  end if;

  perform 1 from public.families where id = v_family_id for update;

  if not exists (
    select 1 from public.family_members
    where family_id = v_family_id and user_id = v_caller_uid and role = 'admin'
  ) then
    raise exception 'Acceso denegado: el usuario no es administrador de esta familia';
  end if;

  if exists (select 1 from public.family_members where id = p_member_id and role = 'admin') then
    select count(*) into v_admin_count
    from public.family_members
    where family_id = v_family_id and role = 'admin' and id != p_member_id;

    if v_admin_count = 0 then
      raise exception 'No se puede eliminar al único administrador de la familia';
    end if;
  end if;

  select user_id into v_member_uid from public.family_members where id = p_member_id;

  delete from public.family_members where id = p_member_id;

  -- Los documentos que subió a **esta** familia se quedan sin dueño (28-12-2026). La ficha sigue —nombre,
  -- carpeta, caducidad—, el archivo no se borra de su Drive, y Farpi ya no puede abrirlo ni borrarlo con su
  -- permiso. Sin esto, volver a invitarle reactivaba en silencio el acceso a todo lo que subió antes de irse.
  -- En sus otras familias no cambia nada.
  if v_member_uid is not null then
    update public.documents set storage_owner = null
    where family_id = v_family_id and storage_owner = v_member_uid;
  end if;
end;
$$;

grant execute on function public.remove_family_member(uuid) to authenticated;

-- Cambiar el rol de un miembro. Protege al último admin al degradar.
create or replace function public.update_family_member_role(p_member_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_family_id   uuid;
  v_caller_uid  uuid := auth.uid();
  v_admin_count int;
begin
  if v_caller_uid is null then
    raise exception 'Acceso denegado: usuario no autenticado';
  end if;

  if p_role not in ('admin', 'member') then
    raise exception 'Rol inválido: debe ser "admin" o "member"';
  end if;

  select family_id into v_family_id
  from public.family_members
  where id = p_member_id;

  if v_family_id is null then
    raise exception 'Miembro no encontrado';
  end if;

  -- El cerrojo de la familia, antes de mirar roles: el porqué, en `remove_family_member`.
  perform 1 from public.families where id = v_family_id for update;

  if not exists (
    select 1 from public.family_members
    where family_id = v_family_id and user_id = v_caller_uid and role = 'admin'
  ) then
    raise exception 'Acceso denegado: el usuario no es administrador de esta familia';
  end if;

  if p_role = 'member' and exists (
    select 1 from public.family_members where id = p_member_id and role = 'admin'
  ) then
    select count(*) into v_admin_count
    from public.family_members
    where family_id = v_family_id and role = 'admin' and id != p_member_id;

    if v_admin_count = 0 then
      raise exception 'No se puede degradar al único administrador de la familia';
    end if;
  end if;

  update public.family_members set role = p_role where id = p_member_id;
end;
$$;

grant execute on function public.update_family_member_role(uuid, text) to authenticated;

-- Lo que el borrado de una cuenta hace en las familias, **en una sola transacción**
-- (27-12-2026). Hasta entonces lo hacía `/api/account/delete` a pedazos con el
-- cliente de servicio: leía, comprobaba y borraba familia a familia, y tenía dos
-- agujeros. Uno de carrera: entre la comprobación del último admin y el borrado,
-- el otro admin podía degradarse y la familia quedaba sin ninguno. Otro de
-- atomicidad: si fallaba la segunda familia, la primera ya no estaba.
--
-- Aquí, en orden:
--   1. Bloquea la fila de cada familia de esa persona, ordenadas por id —el mismo
--      orden siempre, para que dos borrados a la vez no se esperen en círculo—.
--      Es el cerrojo que usan las RPC de roles: mientras dura, nadie degrada a
--      nadie en esas familias, ni entra nadie nuevo (meter una fila que apunta a
--      una familia toma un `for key share` sobre ella, que choca con este).
--   2. Comprueba **todas** antes de tocar nada. Si en una compartida es la única
--      admin, devuelve sus nombres y no borra nada.
--   3. Borra las familias donde está sola, en cascada, y la saca de las
--      compartidas. Salir es borrar su fila de `family_members`, lo mismo que hace
--      `remove_family_member`: lo suyo apuntado para todos se queda.
--
-- La cuenta de `auth.users` la borra después la ruta con la API de admin. Si eso
-- fallara, la persona ya no está en ninguna familia y la cuenta sigue: un
-- reintento vuelve a pasar por aquí, no encuentra nada que hacer y borra solo la
-- cuenta. **Un reintento nunca se lleva nada más**, y en ningún momento queda una
-- familia compartida sin admin, porque la salida es lo que va dentro del cerrojo.
--
-- Solo la llama el cliente de servicio: no lleva `auth.uid()` porque el usuario lo
-- decide la ruta, después de comprobar la sesión. Por eso nadie más la puede
-- ejecutar (ver los `revoke` de abajo, como `close_month`).
create or replace function public.delete_account_families(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_bloqueadas text[];
  v_solas      uuid[];
  v_borradas   int;
  v_dejadas    int;
begin
  if p_user_id is null then
    raise exception 'Falta el usuario';
  end if;

  perform 1 from public.families
  where id in (select family_id from public.family_members where user_id = p_user_id)
  order by id
  for update;

  -- Familias compartidas donde es admin y no hay otro.
  select coalesce(array_agg(f.name order by f.name), '{}') into v_bloqueadas
  from public.family_members m
  join public.families f on f.id = m.family_id
  where m.user_id = p_user_id
    and m.role = 'admin'
    and exists (select 1 from public.family_members o where o.family_id = m.family_id and o.user_id <> p_user_id)
    and not exists (
      select 1 from public.family_members o
      where o.family_id = m.family_id and o.user_id <> p_user_id and o.role = 'admin'
    );

  if cardinality(v_bloqueadas) > 0 then
    return jsonb_build_object('ok', false, 'bloqueadas', to_jsonb(v_bloqueadas));
  end if;

  select coalesce(array_agg(m.family_id), '{}') into v_solas
  from public.family_members m
  where m.user_id = p_user_id
    and not exists (select 1 from public.family_members o where o.family_id = m.family_id and o.user_id <> p_user_id);

  delete from public.families where id = any(v_solas);
  get diagnostics v_borradas = row_count;

  delete from public.family_members where user_id = p_user_id;
  get diagnostics v_dejadas = row_count;

  -- Lo mismo que al quitar a alguien (28-12-2026): sus documentos en las familias que siguen se quedan sin
  -- dueño ya, y no al borrarse `auth.users`, que puede fallar después (`cuenta-pendiente`).
  update public.documents set storage_owner = null where storage_owner = p_user_id;

  -- Y las invitaciones a su correo, en cualquier familia y en cualquier estado: son su dato personal, y una
  -- invitación aceptada ya cumplió su papel. Sin esto el correo de quien se fue seguía en la familia.
  delete from public.family_invites
  where lower(email) = (select lower(email) from auth.users where id = p_user_id);

  return jsonb_build_object('ok', true, 'familias_borradas', v_borradas, 'familias_dejadas', v_dejadas);
end;
$$;

revoke all on function public.delete_account_families(uuid) from public;
revoke all on function public.delete_account_families(uuid) from anon;
revoke all on function public.delete_account_families(uuid) from authenticated;
grant execute on function public.delete_account_families(uuid) to service_role;

-- Aceptar una invitación. Quien la acepta todavía no es miembro, así que no hay
-- policy que pueda dejarle escribir: tiene que ser una RPC. Comprueba que la
-- invitación es para su email, que su cuenta no se creó **después** de que la
-- invitación se escribiera —si no, cualquiera con el id entraría en casa ajena—,
-- que no lleve más de 30 días esperando, y es idempotente si ya era miembro por
-- otra vía.
create or replace function public.accept_family_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite            public.family_invites%rowtype;
  v_caller_uid        uuid := auth.uid();
  v_caller_email      text;
  v_caller_invited_at timestamptz;
  v_caller_created_at timestamptz;
begin
  if v_caller_uid is null then
    raise exception 'Acceso denegado: usuario no autenticado';
  end if;

  select email, invited_at, created_at
    into v_caller_email, v_caller_invited_at, v_caller_created_at
  from auth.users where id = v_caller_uid;

  -- Como `create_family_with_admin`: sin aceptar los términos no se entra en una familia (28-12-2026). La
  -- pantalla de la invitación los pide antes de llamar aquí.
  if not exists (select 1 from public.terms_acceptances where user_id = v_caller_uid) then
    raise exception 'Antes de entrar en una familia hay que aceptar los Términos de servicio';
  end if;

  select * into v_invite from public.family_invites where id = p_invite_id;
  if not found then
    raise exception 'Invitación no encontrada';
  end if;

  if v_invite.status = 'accepted' then
    raise exception 'La invitación ya fue aceptada';
  end if;
  if v_invite.status = 'cancelled' then
    raise exception 'La invitación fue cancelada';
  end if;

  if lower(v_invite.email) != lower(v_caller_email) then
    raise exception 'Acceso denegado: la invitación no pertenece a este usuario';
  end if;

  -- Una invitación no vale para siempre.
  --
  -- El enlace del correo lo caduca Supabase a las pocas horas, pero eso no cierra
  -- la puerta: lo que abre la familia es el `invite_id` de la URL de vuelta, y esa
  -- URL se puede guardar. Quien la tenga apuntada podía entrar en casa un año
  -- después, entrando con su cuenta y volviendo a visitarla. Una invitación es un
  -- «pasa» dicho un día concreto, no una llave.
  --
  -- Treinta días porque el caso real es alguien que tarda en mirar el correo o en
  -- crearse la cuenta, y eso se resuelve en días. Pasado el mes, el admin la
  -- vuelve a mandar, que cuesta un botón.
  --
  -- Va **después** de la comprobación del email a propósito: así solo se entera de
  -- que caducó quien de verdad estaba invitado. A un desconocido con el id en la
  -- mano se le sigue contestando lo mismo que antes y nada más.
  if v_invite.created_at < now() - interval '30 days' then
    raise exception 'La invitación ha caducado. Pide que te la manden otra vez.';
  end if;

  -- Y la cuenta tiene que ser **anterior a la invitación, o haber nacido de
  -- ella** (03-09-2026).
  --
  -- El cotejo del correo de arriba parece suficiente y no lo es: da por hecho
  -- que tener la cuenta prueba tener el correo, y eso lo decide un interruptor
  -- del panel de Supabase. Con "Confirm email" apagado —se apaga en un click
  -- para probar en local, y así se queda— Supabase da por confirmado a quien se
  -- registra, así que quien tuviera a la vista un `invite_id` (viaja en la URL
  -- de vuelta del correo) podía registrarse con el correo de la persona
  -- invitada, sin llegar a leerlo, y entrar en su casa. Mirar
  -- `email_confirmed_at` no arregla nada por lo mismo: apagado el ajuste, esa
  -- columna viene rellena de fábrica.
  --
  -- Lo que sí distingue a quien de verdad estaba invitado es **de dónde sale su
  -- cuenta**: o la creó el propio correo de invitación (`invited_at`), o ya
  -- existía antes de que la invitación se escribiera. Registrarse *después* de
  -- ver el enlace es exactamente el ataque, y no hay caso legítimo que se
  -- parezca: quien se apunta a Farpi por su cuenta y luego recibe la invitación
  -- tiene la cuenta más vieja que ella.
  --
  -- El mensaje es el mismo que el del correo que no cuadra, a propósito: a un
  -- desconocido con el id en la mano se le cuenta lo mismo en los dos casos.
  --
  -- Va **después** de la caducidad y no antes por una razón de prueba: lo único
  -- que sabe envejecer una invitación en `validate-rls.mjs` es el service role
  -- moviéndole el `created_at`, y entonces cualquier cuenta de prueba es más
  -- nueva que ella. Con esta comprobación delante, la de los 30 días se pondría
  -- en verde sin llegar a ejecutarse nunca. Lo que se cuenta de más al ponerla
  -- aquí es que una invitación caducó, a quien además acertó el correo.
  if v_caller_invited_at is null and v_caller_created_at > v_invite.created_at then
    raise exception 'Acceso denegado: la invitación no pertenece a este usuario';
  end if;

  if exists (
    select 1 from public.family_members
    where family_id = v_invite.family_id and user_id = v_caller_uid
  ) then
    update public.family_invites
    set status = 'accepted', accepted_at = now()
    where id = p_invite_id;
    return v_invite.family_id;
  end if;

  insert into public.family_members (family_id, user_id, display_name, role)
  values (
    v_invite.family_id,
    v_caller_uid,
    coalesce(nullif(trim(split_part(v_caller_email, '@', 1)), ''), 'Miembro'),
    v_invite.role
  );

  update public.family_invites
  set status = 'accepted', accepted_at = now()
  where id = p_invite_id;

  return v_invite.family_id;
end;
$$;

grant execute on function public.accept_family_invite(uuid) to authenticated;

-- Aceptar una versión de los Términos de servicio (28-12-2026). Pone la cuenta y la hora él, no quien llama:
-- lo único que se elige es qué versión y desde dónde. Repetirla no hace nada.
create or replace function public.accept_terms(p_version text, p_via text default 'pantalla')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Acceso denegado: usuario no autenticado';
  end if;
  insert into public.terms_acceptances (user_id, version, via)
  values (auth.uid(), p_version, coalesce(p_via, 'pantalla'))
  on conflict (user_id, version) do nothing;
end;
$$;

revoke all on function public.accept_terms(text, text) from public;
revoke all on function public.accept_terms(text, text) from anon;
grant execute on function public.accept_terms(text, text) to authenticated;

-- La aceptación del alta por correo, **en el mismo momento del alta** (28-12-2026). El formulario manda la
-- versión que se enseñaba junto a «Crear cuenta» en los metadatos del `signUp`, y aquí se apunta con la hora
-- del servidor; no se puede hacer después porque hasta confirmar el correo no hay sesión. Las altas sin esa
-- versión —Google, invitación— no apuntan nada y aceptan en pantalla al entrar.
--
-- **No puede tumbar un alta**: si la versión no tiene la forma esperada, no se apunta y ya está.
create or replace function public.record_signup_terms()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_version text := new.raw_user_meta_data ->> 'terms_version';
begin
  if v_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    insert into public.terms_acceptances (user_id, version, via)
    values (new.id, v_version, 'registro')
    on conflict (user_id, version) do nothing;
  end if;
  return new;
exception when others then
  -- Un alta no se cae por esto: sin la fila, la cuenta se crea igual y la pantalla de aceptación
  -- (`PuertaDeTerminos`) se la pide al entrar.
  raise warning 'record_signup_terms: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.record_signup_terms() from public;
revoke all on function public.record_signup_terms() from anon;
revoke all on function public.record_signup_terms() from authenticated;

drop trigger if exists trg_record_signup_terms on auth.users;
create trigger trg_record_signup_terms
  after insert on auth.users
  for each row execute function public.record_signup_terms();

-- Copiar la plantilla a un mes. **Es el único sitio que escribe la foto**, y no
-- comprueba nada más allá del formato: quién puede y qué meses valen lo deciden
-- las tres funciones de abajo, cada una a su manera.
--
-- **Idempotente**, porque la llaman sitios que no se coordinan: el cron diario, la
-- app al arrancar y el botón de cerrar antes de tiempo. El `insert ... on conflict
-- do nothing` resuelve la carrera entre dos móviles de la misma casa el día 1, y
-- el `row_count` de después es lo que evita duplicar las líneas.
--
-- `security definer` porque las dos tablas no tienen policy de escritura para
-- nadie: es justo lo que hace que un mes cerrado se pueda dar por bueno. Y **no
-- comprueba la familia**, así que su `execute` se revoca ahí abajo. Sin ese
-- `revoke` cualquiera podría cerrarle el mes a cualquier familia, porque Postgres
-- concede `execute` a `public` por defecto en cada función nueva.
create or replace function public.close_month_copy(p_family_id uuid, p_month text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_filas       integer;
  v_fin         timestamptz;
  v_copiadas    integer;
  v_candidatas  integer;
begin
  if p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'close_month_copy: el mes tiene que ser YYYY-MM, y llegó %', p_month;
  end if;

  -- El primer instante del mes siguiente, en el calendario de la familia. Es la
  -- frontera de «esto ya existía en ese mes» (03-09-2026, ver abajo).
  v_fin := ((to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month')
            at time zone 'Europe/Madrid');

  insert into public.month_plans (family_id, month)
  values (p_family_id, p_month)
  on conflict (family_id, month) do nothing;

  get diagnostics v_filas = row_count;
  if v_filas = 0 then
    return false;  -- ya estaba cerrado; no se toca nada
  end if;

  -- **Solo se copia lo que ya existía antes de que el mes terminara**
  -- (03-09-2026). Una plantilla puesta después nunca estuvo en ese mes: agosto
  -- se cerró el 1 de septiembre con unas nóminas creadas ese mismo día 1, y
  -- acabó diciendo que entraron 3.130 € que nadie vio. El relleno de meses
  -- pasados del final de este archivo ya llevaba la cautela —solo tocó los meses
  -- con apuntes—; el cierre automático, no.
  --
  -- **Y el importe que se copia es el de ese mes**, no el de la plantilla
  -- (05-09-2026): si la limpieza se ajustó a 150 € en septiembre, septiembre se
  -- cierra con 150. Sin el `coalesce`, cerrar el mes deshacía el ajuste sin
  -- avisar y la foto contaba lo que no pasó, que es justo lo que el cierre
  -- existe para evitar.
  insert into public.month_plan_lines
    (family_id, month, line, name, emoji, amount_cents, child_id, member_id, sort_order)
  select f.family_id, p_month, f.kind, f.name, f.emoji,
         coalesce(o.amount_cents, f.amount_cents),
         f.child_id, f.member_id, f.sort_order
  from public.fixed_entries f
  left join public.fixed_entry_overrides o
    on o.fixed_entry_id = f.id and o.month = p_month
  where f.family_id = p_family_id
    and f.created_at < v_fin;

  get diagnostics v_copiadas = row_count;

  insert into public.month_plan_lines
    (family_id, month, line, budget_id, name, emoji, amount_cents, sort_order)
  select b.family_id, p_month, 'partida', b.id, b.name, b.emoji, b.monthly_limit_cents,
         b.sort_order
  from public.budgets b
  where b.family_id = p_family_id
    and b.created_at < v_fin;

  get diagnostics v_filas = row_count;
  v_copiadas := v_copiadas + v_filas;

  select count(*) into v_candidatas
  from (
    select 1 from public.fixed_entries where family_id = p_family_id
    union all
    select 1 from public.budgets where family_id = p_family_id
  ) t;

  -- Había plantilla, pero nada de ella estuvo en ese mes: mejor sin cerrar. Un
  -- mes sin plan suma cero y la pantalla lo dice («de este mes no se guardó el
  -- plan»); cerrado con una copia vacía diría «mes cerrado» sobre un mes del que
  -- en realidad no se sabe nada.
  if v_copiadas = 0 and v_candidatas > 0 then
    delete from public.month_plans where family_id = p_family_id and month = p_month;
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.close_month_copy(uuid, text) from public;
revoke all on function public.close_month_copy(uuid, text) from anon;
revoke all on function public.close_month_copy(uuid, text) from authenticated;

-- El cierre automático: **solo meses ya terminados**. Es la que llama el cron con
-- el service role, y la que no puede equivocarse nunca porque nadie la está
-- mirando. Cerrar de oficio el mes en curso dejaría a quien monta la app a mitad
-- de mes con una foto vacía; adelantarlo es una decisión que se toma a mano, y
-- para eso está `close_month_now`.
--
-- La zona horaria va escrita aquí y no leída de ninguna parte, igual que en el
-- cron: la familia vive en España y un mes se acaba cuando se acaba en su
-- calendario, no en UTC. En UTC, el 1 de marzo a las 00:30 en Madrid todavía sería
-- febrero y el cierre se saltaría un día.
create or replace function public.close_month(p_family_id uuid, p_month text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_month >= to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM') then
    return false;
  end if;
  return public.close_month_copy(p_family_id, p_month);
end;
$$;

revoke all on function public.close_month(uuid, text) from public;
revoke all on function public.close_month(uuid, text) from anon;
revoke all on function public.close_month(uuid, text) from authenticated;
-- Y devuelta a quien sí la llama por su nombre: el cron, con el service role. El
-- `revoke` de arriba se lleva por delante la concesión implícita a `public`, que
-- es de donde la tenía, así que sin esta línea el cron dejaría de poder cerrar
-- meses y solo se notaría un mes después.
grant execute on function public.close_month(uuid, text) to service_role;

-- El mes que acaba de terminar, para una familia del que llama. Es la que usa la
-- app al arrancar: nadie tiene que saber calcular «el mes pasado» en dos sitios.
--
-- **Solo cierra el mes anterior, nunca más atrás.** Si el cron estuvo caído tres
-- meses, copiar la plantilla de hoy en enero escribiría en enero unos números que
-- puede que en enero no fueran esos. Un mes sin cerrar se ve y se puede arreglar;
-- un mes cerrado con datos inventados, no.
create or replace function public.close_previous_month(p_family_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mes text;
begin
  -- El `is null` no sobra, y va en las cuatro RPCs de meses (23-09-2026): con un
  -- nulo, `not in` da nulo y no verdadero, así que la comprobación de familia se
  -- saltaba sin avisar. Hoy no llegaba a hacer nada —lo que viene detrás no
  -- encuentra ninguna fila con `family_id` nulo—, pero una guarda que deja pasar
  -- lo que no sabe comprobar depende de que lo de detrás siga así.
  if p_family_id is null or p_family_id not in (select public.my_family_ids()) then
    raise exception 'Acceso denegado: no perteneces a esa familia';
  end if;

  v_mes := to_char(
    (date_trunc('month', now() at time zone 'Europe/Madrid') - interval '1 month'),
    'YYYY-MM'
  );

  return public.close_month_copy(p_family_id, v_mes);
end;
$$;

grant execute on function public.close_previous_month(uuid) to authenticated;

-- Cerrar un mes **antes de tiempo**, a mano y a propósito (02-09-2026).
--
-- Existe por un hueco concreto: el mes en curso es espejo de la plantilla, así que
-- no se puede dejar preparado un cambio «para el mes que viene». Subir el alquiler
-- el 20 de septiembre lo mete también en septiembre. Con esto se cierra septiembre
-- el día que se dé por terminado y a partir de ahí la plantilla solo mira a
-- octubre.
--
-- **No es obligatorio y no sustituye a nada.** Si nadie la llama, el mes se cierra
-- solo el día 1 como siempre. Es un atajo, no una tarea.
--
-- Acepta el mes en curso —es su razón de ser— y **rechaza los que aún no han
-- llegado**: congelar noviembre en septiembre guardaría una foto de tres meses
-- antes y nadie se acordaría de que está ahí.
create or replace function public.close_month_now(p_family_id uuid, p_month text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_family_id is null or p_family_id not in (select public.my_family_ids()) then
    raise exception 'Acceso denegado: no perteneces a esa familia';
  end if;
  if p_month > to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM') then
    raise exception 'close_month_now: no se puede cerrar un mes que no ha llegado (%)', p_month;
  end if;
  return public.close_month_copy(p_family_id, p_month);
end;
$$;

grant execute on function public.close_month_now(uuid, text) to authenticated;

-- Deshacer un cierre anticipado, y **solo eso**.
--
-- Es lo que hace que el botón de cerrar antes de tiempo se pueda ofrecer sin
-- miedo: te has adelantado por error y lo devuelves a espejo. **Un mes terminado
-- no se reabre jamás**, que es justo lo que sostiene todo lo demás: si el pasado
-- se pudiera reabrir, no estaría cerrado. Para el mes pasado que se cerró con lo
-- que no vivió está `empty_month`, que lo pone a cero sin devolverlo a espejo.
--
-- Las líneas se van solas con la cabecera por el `on delete cascade`.
create or replace function public.reopen_month(p_family_id uuid, p_month text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_filas integer;
begin
  if p_family_id is null or p_family_id not in (select public.my_family_ids()) then
    raise exception 'Acceso denegado: no perteneces a esa familia';
  end if;
  if p_month <> to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM') then
    raise exception 'reopen_month: solo se puede reabrir el mes en curso, y llegó %', p_month;
  end if;

  delete from public.month_plans where family_id = p_family_id and month = p_month;
  get diagnostics v_filas = row_count;
  return v_filas > 0;
end;
$$;

grant execute on function public.reopen_month(uuid, text) to authenticated;

-- Poner a cero un mes que ya terminó (03-09-2026).
--
-- El caso que la pidió: agosto se cerró de oficio el 1 de septiembre copiando
-- unas nóminas y unos recibos creados ese mismo día 1, así que agosto acabó
-- diciendo que entraron 3.130 € que nadie vio. `close_month_copy` ya no vuelve a
-- hacerlo —solo copia lo que existía antes de que el mes acabara—, pero los meses
-- que ya se guardaron mal no se arreglan solos, y un mes con datos que no vivió no
-- es historia: es ruido.
--
-- **Vacía el plan; no lo borra.** Es la diferencia con `reopen_month` y es lo que
-- la hace estable: sin cabecera, `close_previous_month` vería «falta el mes
-- pasado» en la siguiente carga de la app y lo cerraría otra vez con la plantilla
-- de hoy. Una cabecera sin líneas dice las dos cosas que hay que decir —ese mes
-- está cerrado, y de él no se guardó nada— y no se mueve más.
--
-- **Solo meses terminados.** El mes en curso no se pone a cero: si se cerró antes
-- de tiempo, lo que se quiere es `reopen_month`, que lo devuelve a seguir la
-- plantilla. Y **los apuntes no se tocan**: lo que se vacía es el plan, no el día
-- a día.
--
-- **No tiene vuelta atrás, y hay que decirlo.** Aquí ponía que quien se
-- equivocara la tenía a mano, «`close_month_now` vuelve a copiar la plantilla de
-- hoy en ese mes», y era falso (corregido el 14-09-2026). Esta función deja la
-- cabecera en pie a propósito —ver el párrafo de arriba—, y con la cabecera puesta
-- `close_month_copy` se sale por su `on conflict do nothing` sin escribir nada. Así
-- que después de un `empty_month` no hay ninguna llamada que rellene ese mes: la
-- UI no ofrece nada —un mes pasado con copia vacía falla las tres condiciones de
-- `CierreDelMes`— y la RPC contesta `false`.
--
-- Recuperarlo es cosa del SQL Editor, y son dos caminos según lo que haya pasado:
-- borrar la cabecera y llamar a `close_month_now`, que recopia **solo lo que
-- existía antes de que el mes acabara**, o escribir las líneas a mano, que es lo
-- único que sirve cuando la plantilla es posterior a ese mes.
--
-- Por eso la UI pide confirmación y no promete deshacer. Lo que sí deja de doler
-- desde el 14-09-2026 es la estadística: un mes cerrado y vacío sin apuntes ya no
-- entra en la serie ni en la media del año (ver `serieDeMeses`).
create or replace function public.empty_month(p_family_id uuid, p_month text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_filas integer;
begin
  if p_family_id is null or p_family_id not in (select public.my_family_ids()) then
    raise exception 'Acceso denegado: no perteneces a esa familia';
  end if;
  if p_month >= to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM') then
    raise exception 'empty_month: solo se pone a cero un mes que ya terminó, y llegó %', p_month;
  end if;

  delete from public.month_plan_lines
  where family_id = p_family_id and month = p_month;

  get diagnostics v_filas = row_count;
  return v_filas > 0;
end;
$$;

grant execute on function public.empty_month(uuid, text) to authenticated;

-- ============================================================================
-- Relleno de los meses que ya habían pasado (02-09-2026)
-- ============================================================================
--
-- Se ejecuta **una sola vez**, el día que se aplica todo esto. Cierra con la
-- plantilla de hoy todos los meses terminados que tengan algún apunte, y hoy eso
-- es correcto porque la plantilla no ha cambiado desde que se puso: Finanzas
-- nació el 31-08-2026 y los fijos el 01-09-2026. Hecho un mes más tarde, esta
-- misma sentencia habría escrito números inventados.
--
-- Es idempotente por el `on conflict` de `close_month`, así que volver a lanzarla
-- no duplica nada.
do $$
declare
  r record;
begin
  for r in
    select distinct family_id, to_char(date, 'YYYY-MM') as mes
    from public.expenses
    where to_char(date, 'YYYY-MM') < to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM')
  loop
    perform public.close_month(r.family_id, r.mes);
  end loop;
end;
$$;

-- ============================================================================
-- Fin del esquema.
-- ============================================================================
