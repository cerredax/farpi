# Estado del proyecto

Última revisión: 2026-12-28.

Este documento cuenta **cómo está** Farpi y **qué falta**. El relato de cada cierre (qué estaba
mal, qué se decidió, qué se descartó) vive en el **cuerpo de su commit** (`git log`), y el porqué
de las decisiones técnicas y de producto, en `docs/architecture.md`. Aquí solo lo que sigue
siendo verdad hoy.

## Resumen

Farpi está en producción (`https://www.farpi.app`), en uso diario por la familia y probada en un
móvil real (Android, 05-08-2026). Supabase está conectado de extremo a extremo: autenticación,
repositorios reales, `StoreProvider` async, onboarding e invitaciones por magic link. Los archivos
de los documentos no los guarda Farpi: viven en el Google Drive de quien los sube, y la familia
los ve igual sin conectar nada. La UI consume la frontera de repositorios y elige implementación
real o mock según `IS_DEMO_MODE`; el modo demo sigue funcionando como fallback y como entorno de
pruebas (e2e).

**Demo interactiva (27-12-2026).** Al abrirla por primera vez o reiniciarla desde
Ajustes, Inicio muestra dos planes, una tarea diaria, el menú y una previsión
simulada para Madrid con lluvia durante la reunión de vecinos. Hay 13 productos
pendientes en seis listas, gastos del mes y un DNI que caduca en 14 días. La
demo guarda los cambios en el navegador. Las pruebas y las capturas conservan
la semana del 17 de junio de 2026.

La base está validada con `node scripts/validate-rls.mjs`: **211/211** (15-10-2026). **Lo que queda
no es código de producto**: pruebas que piden un aparato delante, decisiones sin tomar,
funcionalidades que no existen y los pasos de Google Play. La lista entera, en «Siguiente paso
recomendado».

## Implementado

### Pantallas

- **Inicio**: la tarjeta del día (saludo con el tiempo de hoy, que dice de qué ciudad es y abre el detalle de hoy; cuál es el siguiente plan y cuánto
  falta, cumpleaños, planes, tareas y menú de hoy), el aviso de papeles que caducan y **«Esta semana»**: siete días desde hoy con las
  celdas del calendario (franjas de quién falta, «● 2» planes, «□ 2» tareas y el tiempo) y debajo el detalle del día
  elegido, que **arranca en hoy sin repetir la tarjeta de arriba** (solo el tiempo, los festivos y quién falta) y lo
  dice («Hoy · …», «Mañana · Jueves 18 de junio»), y **el `+` para apuntar un plan o una tarea (la compra, con el `+`
  de su cesta) va arriba, a la derecha de la cabecera de la tarjeta de hoy, con la etiqueta «Apuntar para hoy» a la
  vista**. «Listas de casa» enseña lo que falta, «Ver todo lo que falta» y el `+`, sin enlace a Listas. Bajo el
  detalle del día elegido, **«Añadir al martes 29»** abre el formulario del plan con esa fecha (no sale con hoy elegido), y
  cerrarlo deja el día elegido. En el móvil, bajo la semana, las tareas, la compra y los cumpleaños; en escritorio, la compra con las
  tareas al lado y los cumpleaños debajo. La tarjeta de hoy es una superficie blanca con
  el saludo en pequeño. Los planes
  que ya han pasado se atenúan y el siguiente se distingue por el fondo, el peso del título y
  la hora en verde. Cuando terminan todos los planes con hora, se pliegan en «Ver los planes
  terminados». Los de todo el día siguen visibles. «Tareas de hoy» reúne hasta cuatro tareas
  en filas compactas en móvil, con su dueño, y cada una dice desde cuándo está
  atrasada; lo atrasado se arrastra a hoy. En móvil, si hay más de dos franjas apuntadas, el menú
  adelanta comida y cena cuando las hay y deja desplegar el resto. Tocar
  un plan lo abre en edición. «Listas de casa» enseña **las tres primeras cosas de la cesta
  principal** —la que más tiene pendiente, la misma a la que apunta su `+`— y un botón
  «Ver todas las listas» con chevron; abierto, cada lista con lo suyo. Planes, tareas y menú
  son **una sola superficie con separadores** y, en escritorio, **tres columnas** (por debajo de
  `lg`, apilados). **La cabecera de la app dice la fecha de hoy** («Miércoles, 17 de junio»), donde
  las demás pantallas dicen su nombre; el nombre queda para los lectores de pantalla.
  La barra móvil distingue la sección activa con un fondo tras el icono y `aria-current`.
- **Calendario**: eventos, series (semanales, anuales y cada dos semanas, con o sin fecha de fin),
  vacaciones y descansos como franja, festivos y cumpleaños. Vistas Mes, Semana, Día y Agenda
  (por días o por persona). **El móvil abre en Semana, que empieza hoy** (siete días seguidos, sin
  los pasados); el escritorio abre en Mes, y su semana también empieza hoy. **En la semana del
  móvil caben columnas enteras** (tres desde 346 px de pantalla, con un mínimo de 96 px por columna en el
  móvil y 110 en escritorio; encajadas al desplazar) y encima una tira con los
  siete días marca los que están a la vista y lleva a cualquiera. **Tocar un día —en la tira o en la
  cabecera de su columna— lo elige**: el `+` propone ese día, el formulario dice a cuál va («Se
  apunta el martes 23 de junio · Cambiar el día») y Día abre en él. Elegir un día del
  mes enseña qué hay ese día y ofrece apuntar ahí. **En Día y Semana del móvil, la cabecera del
  calendario (y en Semana la tira de los días) se queda pegada** al bajar por el eje.
  En móvil se pasa de mes o de día con el dedo y aparece «Hoy» cuando lo mirado no contiene hoy.
  - **Hoy es la celda entera en salmón claro** y el mismo salmón en agenda, panel del día y cabecera
    de Día y Semana; el día elegido lleva un aro verde. Lo que ya ha pasado se ve más apagado
    (`eventoYaPasado`, en `lib/events.ts`); vacaciones, descansos y festivos no se apagan.
  - **En móvil, el mes es un mapa limpio**, y la celda entera es un solo botón. De arriba abajo: el número;
    **las franjas de quien falta**, en una fila reservada justo debajo (continua las vacaciones, discontinua
    los descansos, en el color de cada persona con un contorno en tinta; cada ausencia en el mismo carril
    todo su tramo, `franjasDeLosDias` en `lib/ausencias.ts`; caben dos y el resto se cuenta en «+N»); los
    **recuentos** en tinta, «● 2» planes y «□ 2» tareas pendientes (cada cita cuenta, aunque sean dos de la
    misma persona; el cuadrado es pequeño, hueco y sin botón, distinto de la casilla de completar), y **el
    tiempo al pie**. Los números y los recuentos quedan alineados en toda la semana. La etiqueta del día lo
    dice en palabras: «miércoles, 17 de junio, 2 planes, 2 tareas, Carlos de vacaciones, María descansa».
    Por debajo de 360 px la tarjeta del mes va de borde a borde para que la celda mida 44. Debajo, solo el
    panel del día elegido más «Ver todo lo que viene». En escritorio el mes se lleva el ancho (con la
    agenda al lado desde 1400 px), la celda dice la hora de cada cosa y las franjas se distinguen igual.
  - **El detalle del día empieza por quién falta**: una fila por ausencia con el nombre, el tipo y las
    fechas enteras («Carlos · Vacaciones del 15 al 21 de junio»), que abre esa ausencia para editarla
    (`FilaAusencia`). Al tocar un día en el mes, la pantalla se desplaza **lo justo** para que asomen el
    encabezado del detalle y sus primeras filas, sin sacar el mes (`desplazamientoParaVer`).
  - **Semana y Día: una franja por ausencia** en «Todo el día» que cruza sus días con un solo rótulo
    (`tramosDeAusencia`), recta y con flecha si sigue antes o después de lo que se ve, y con el rótulo
    pegado al deslizar la semana del móvil (allí solo el nombre: el tipo lo dicen el icono y la línea). En
    Día dice hasta cuándo («Carlos · Vacaciones hasta el 21 de junio»). Las dos se tocan enteras.
  - **Entrar en Agenda coloca la página en el día elegido** (desde el selector y desde «Ver todo lo que
    viene»): con hoy, arriba del todo; con otro día, su fila bajo la cabecera; un día sin nada lo dice
    («No hay planes ni tareas para este día.») y debajo sigue lo siguiente. Buscando, arriba.
  - **Agenda: bloque «Vacaciones y descansos»** encima de los días, una línea por persona con su
    nombre una vez y cada periodo en una pastilla con solo sus fechas («17–18 jun»); en «Por persona»,
    las mismas pastillas en su grupo (sale también quien solo tiene una ausencia), y el buscador las
    encuentra por el nombre de quien falta, como «Ausencia».
  - «Vacaciones y descansos» va por personas y plegado; «Cumpleaños» también, con número en el
    título. Si no queda nadie disponible, el día lleva una sola franja amarilla.
  - Pulsar un hueco del eje en Día y Semana abre el alta con esa hora; doble clic en el mes o en la
    fecha de la agenda abre el alta de ese día.
  - **En el móvil, el eje de Día y Semana se toca entero**: la hora mide 88 px y ningún plan baja de
    44×44; los que son cortos o van seguidos y no caben uno debajo de otro se reparten el ancho, y
    cada plan de todo el día es un botón de 44 px. Tocar un plan lo edita y tocar justo fuera
    apunta en ese hueco. Desde `lg`, la hora y el suelo de 28 px siguen como estaban.
  - Un plan con hora puede pedir **aviso antes** («30 minutos antes», ver Notificaciones); el
    formulario dice siempre si avisa y a quién («Sin aviso» si no).
  - **La semana del móvil lleva una cabecera pegada** bajo la tira de los días: cada columna con su día,
    el tiempo en corto (dibujo, máxima y gota) y la casilla con cuántas tareas tiene, alineada con su
    columna al deslizar el eje (`translateX` del mismo desplazamiento). Tocar el día lo elige y abre su
    tiempo entero en un sheet. Donde caben los siete por debajo de `lg` (1023 px), la cabecera completa se
    pega ella sola. **En Día, la línea del tiempo con «Por horas» se queda pegada bajo la fecha**, y un día
    solo con tareas las enseña enteras encima del eje vacío.
  - **`/calendar?dia=AAAA-MM-DD` abre la vista Día en esa fecha** (`&porHoras=1`, con las horas
    desplegadas). Lo usa el pie del detalle de «Esta semana» en Inicio, que dice el día que abre («Ver el
    sábado 20 en el calendario»); el día elegido en Inicio se guarda en `sessionStorage` y sigue elegido
    al volver. La entrada normal al calendario abre la vista de siempre.
  - Las tareas del día salen en el calendario con su casilla: **«N tareas» en Día y Semana abre
    las de ese día**, y el alta del calendario ofrece **«Una tarea»**, que abre el formulario de la
    tarea con el día elegido. El buscador de Agenda encuentra también las tareas con fecha
    pendientes («· Plan» / «· Tarea» junto a cada resultado).
  - En Agenda y en el detalle del día, cada cita tiene un área de toque de al menos 44 px
    y el título admite hasta dos líneas en móvil. En Agenda, la fecha y el tiempo van en una
    fila encima de lo que pasa ese día. «Por persona» muestra el mes en la
    primera fecha de cada grupo y cada vez que cambia.
  - Lo que es de «Familia» lleva la etiqueta en neutro —también el rótulo de su grupo en «Por
    persona»— y el color del plan aparte; una tarea de
    prioridad alta lleva una bandera (`MarcaPrioridad`) en Inicio, Tareas y el calendario.
  - `lib/agenda.ts` prepara el tramo de Agenda por fechas locales. Incluye
    el último día entero y los planes que empiezan antes del tramo y siguen dentro de él.
  - El alta desde la cabecera usa una fecha del mes visible. Un plan con las horas en
    blanco y sin aviso se guarda como «Todo el día». Las flechas de Agenda se desactivan
    mientras se busca en todo el calendario.
  - **El tiempo** de una ciudad por familia (Ajustes → Casa, solo un admin; `families.weather_*`),
    de Open-Meteo y siempre a través de `/api/tiempo`. Chip en Agenda, Semana, Día, el panel del
    día y **cada celda del mes**, en una línea: abajo del todo con la máxima en móvil, y a la derecha del número en escritorio con la mínima y la lluvia desde `xl`. 16 días de
    previsión: lo demás no lleva nada. **Hora a hora los cuatro primeros días** (`DIAS_CON_HORAS`): en Día,
    desplegado de entrada bajo «Por horas» (cada hora del eje con su porcentaje de lluvia) y, plegado, las horas de lluvia
    como bandas azules sobre el eje, **una por tramo** con su rótulo, que lleva el porcentaje si es el mismo en
    todo el tramo («16–19 h · 57 %»); si cambia, cada hora en que cambia lleva el suyo (`lluviaDelEje`); en Semana, el porcentaje del día y `16–19 h`
    en la cabecera de cada día (el día solo en su fila, el dibujo con las temperaturas en la siguiente y
    la lluvia debajo, solo si la hay: el 0 % no se dice) **y el de
    cada hora en que llueve (desde el 20 %, con su `%`) dentro de la columna**. La lluvia se dice
    **por tramos** (`tramosDeLluvia`): «de 8 a 9 y de 17 a 19 h», o «intermitente» con más de dos.
    En Inicio, junto al saludo, «🌧️ Madrid · 18°/14°» y debajo «Lluvia posible de 16 a 19 h · hasta
    57 %» (el porcentaje es el más alto de esas horas), con la **fecha de hoy en la cabecera de la app**.
    **El panel del día (Inicio y Mes) recibe las horas del día elegido** y dice lo mismo que Inicio:
    «Lluvia posible de 8 a 9 y de 17 a 19 h · hasta 57 %»; antes decía «sin detalle por horas aún» de un día
    que sí las tenía. Distingue el 0 % («sin lluvia»), que no haya dato y que aún no haya horas (del quinto
    día en adelante), y desde `lg` el panel de hoy enlaza a Ajustes → Casa, donde se cambia la ciudad (en el móvil
    esa línea no sale). **Tocar el tiempo
    de Inicio abre «El tiempo de hoy» en un sheet** (`TiempoDelDiaSheet`, con un chevrón como pista; es el mismo
    que abre tocar un día en la cabecera de la Semana): la ciudad,
    máxima y mínima con su nombre, la lluvia por tramos, **el día hora a hora** en una tira que se desliza (de 7
    a 21 h, en los cuatro primeros días; hoy arranca en la hora en curso), **los planes con hora que caen en un tramo**
    («Reunión de vecinos, a las 18:30, coincide con la lluvia de 17 a 19 h», `planesConLluvia`), «Ver por horas»
    (Día de hoy con las horas desplegadas) y, desde `lg`, Ajustes → Casa; no mueve la página ni cambia el día elegido en
    «Esta semana». **En Inicio, el tiempo tiene su propia fila** bajo el saludo y el `+` (27-12-2026):
    «Madrid · Máx. 18° · Mín. 14°», «Lluvia posible de 16 a 19 h · Hasta 57 %» y, solo si un plan con hora cae
    en un tramo, «Coincide con Reunión de vecinos a las 18:30» (con varios, «Coincide con 2 planes»).
    **En Agenda, un plan que cae en la lluvia dice cuánto y cuándo** bajo su título: «Posible lluvia · 57 % a
    las 18:30» con la probabilidad de la hora en que empieza, o el trozo que cae en ella si la lluvia llega con
    el plan empezado («Posible lluvia de 16 a 18 h · hasta 57 %», `lluviaDelPlan`); solo con las horas del día,
    nunca por el porcentaje del día. **La cabecera compacta de Semana en el móvil** dice «18° · 💧57 %», con el
    signo, junto a la casilla de las tareas, cuyo icono va pegado al borde derecho para que un «100 %» no lo
    pise. En modo demo,
    `CLAVE_TIEMPO_DE_EJEMPLO` en `localStorage` sustituye la previsión de la demo para probar otros casos. El móvil de Inicio es compacto: la
    cabecera de la tarjeta, una fila por plan, la comida y la cena de un solo plato en una línea y filas de
    44 px en la compra y las tareas; a 390×844, con los datos de la demo, la tira de la semana y el rótulo
    «Mañana» entran sin bajar. Sin ciudad o con el
    proveedor caído no se nota. **Probado en modo demo y contra la API real desde la consola (las
    horas también, con una llamada de prueba); sin probar contra Open-Meteo desde la app servida**
    (ver «Para retomar»).
- **Tareas**: recurrencia, prioridad, dueño (un adulto o un hijo), quién la marcó y filtro por
  persona («Compartidas» son las de nadie en concreto, «Todas» todas). **Una tarea es una casilla
  cuadrada** (`CasillaTarea`) en Inicio, Tareas y el calendario: vacía si falta, verde con tic si
  está hecha; la lista de la compra sigue con su círculo y su `+`. Tocar el título edita y tocar la
  casilla marca, en todas partes. **Marcar una tarea con fecha distinta de hoy pide confirmar**
  con su nombre y su fecha, desde cualquier sitio (`pideConfirmarAlMarcar`, `useTareaAMano`). Una
  que se repite dice qué ha pasado con lo que devuelve el repositorio: «Hecha hoy · Próxima vez,
  mañana», con «Deshacer». La tarjeta se lee en un orden fijo: título y bandera de prioridad alta; de quién, cuándo
  vence y si se repite; las notas al final. El vencimiento es solo el campo de fecha; «Hoy» va en el
  salmón de hoy y el rojo queda para lo atrasado. Buscar enseña también las completadas. Una
  tarea que no se guarda no se pierde: el formulario espera y se queda abierto.
- **Listas**: dos vistas bajo el buscador (27-12-2026), **«Por lista»** (las tarjetas) y **«Lo que falta»**
  (`/lists?vista=falta`): lo pendiente de todas las listas agrupado por lista, con las mismas filas
  (`ListItemRow`) y sheets que dentro de una lista y del mismo estado del store. El `+` crea una lista en la
  primera y apunta algo eligiendo la lista en la segunda; buscar en «Lo que falta» busca solo en lo pendiente.
  En Inicio, «Ver todo lo que falta» sustituye al pliegue de la cesta y abre esa vista. Dentro de una lista:
  lo que falta arriba y lo ya comprado debajo como catálogo (se vuelve a pedir con un
  `+`, no con un tic), cada grupo en una sola tarjeta con filetes entre filas. Las unidades se ven
  siempre (también el 1) y sumar una es «+1»; marcar dice el producto («“Pan de molde” ya no falta»)
  con «Deshacer». Las tarjetas del
  índice adelantan hasta tres productos pendientes en dos líneas.
  Se apunta escribiendo **arriba de la lista** (desde el 24-12-2026), con sugerencias del historial debajo del campo; el sheet sirve
  para editar y para apuntar desde Inicio. La fila solo tiene marcar y unidades; mover y borrar
  están en el sheet. **Compartir** lo pendiente con el diálogo del sistema es un botón de la cabecera de Listas, **de todas las listas a la vez** (un solo mensaje, cada lista bajo su nombre), y no de cada lista.
  **Dictado por voz** (`useDictado`, `src/lib/dictado.ts`): un micrófono en la barra de apuntar de
  cada lista, en el sheet de Inicio y en el formulario de un plan. En una lista, los fragmentos
  separados por pausas se reúnen en una sola propuesta. «Leche pan huevos» sale como tres ítems
  **que se enseñan antes de guardar**, aunque la transcripción llegue sin comas. Las expresiones
  «y», «también» y «y también» separan productos, y los nombres compuestos del catálogo se conservan.
  Un nombre nuevo entre productos reconocibles no impide separar los demás. En la revisión se puede corregir la
  propuesta escribiendo un producto por línea. Los productos van a la lista que se dijo
  al final de la frase (si no se dijo ninguna, a la actual). «Dictar compra» en Inicio abre
  directamente el micrófono cuando hay una lista Compra y el navegador admite dictado.
  En la pantalla general, «Dictar productos» busca cada nombre en todos los catálogos
  y propone recuperarlo en su propia lista. Los nombres repetidos en varias listas y
  las coincidencias parciales requieren elegir. Para un producto nuevo se puede elegir su lista u omitirlo.
  Antes de confirmar se ve cuántos productos se añadirán, cuántos siguen sin lista y cuántos se omiten.
  Cuando el micrófono no está disponible, se puede preparar el mismo lote con el teclado.
  La propuesta reutiliza los productos de esa lista, conserva las cantidades y pide elegir
  entre las variantes si la coincidencia es parcial. En el calendario rellena título, día y
  hora —«dentista mañana a las cinco de la tarde»— y **no guarda**: se revisa y se pulsa «Apuntar».
  Usa el reconocimiento del navegador (en Chrome lo transcribe Google, y `/privacidad` lo dice), y
  por eso `Permissions-Policy` abre el micrófono a `self`. Solo en lo que se apunta nuevo; las tareas
  no tienen dictado. **Sin probar en un móvil real ni en la TWA de Google Play**: la suite lo cubre
  con un reconocedor falso (`e2e/dictado.spec.ts`), que prueba todo lo de detrás del micrófono y no
  que el micrófono entienda. El botón es un micro sin texto y el momento se ve en el icono —spinner mientras abre el micrófono
  (hablar ahí pierde el principio), rojo con un punto que late mientras graba, spinner al procesar— y,
  si acaba sin texto, lo dice; en una lista una pausa no corta la grabación. Eso tampoco está probado
  con voz real: `useDictado` expone `fase` a partir de los avisos del navegador (`onaudiostart`, `onspeechstart`…). El micrófono se corta
  si la página pasa a segundo plano y a los 60 s de estar abierto; `/privacidad` lo dice.
- **Comidas**: día y semana, copiar día (que avisa antes de qué franjas sustituye, o en cuántos días
  y cuántos ya tenían menú al repetirlo, `loQueSustituyeLaCopia`), y cinco franjas que se activan por familia en Ajustes
  (apagar una no borra lo apuntado). `Comedor` entra apagado. Comida y comedor llevan primero,
  segundo y postre. En móvil se pasa de semana. En escritorio una semana vacía solo enseña
  «Añadir» el día de hoy. Hoy va en salmón en la rejilla, en la semana del móvil y en el menú en lista.
- **Documentos**: subir, abrir, editar y borrar, con aviso de caducidad. **Tocar la tarjeta abre
  el archivo**; la ficha se edita con su propio botón, «Ficha». Once categorías
  (`DOC_CATEGORIES`, con su emoji); el filtro solo ofrece las que tienen papeles y enseña cuatro
  más «+N más». El sheet espera a que el archivo haya subido y conserva el borrador si falla. Una
  ficha sin dueño lo dice. El archivo sale con su extensión.
- **Notas**: título, texto libre, emoji y fijar arriba; se leen en la tarjeta («Ver entera» si es
  larga) y **se copian desde la tarjeta**, sin abrir el formulario, que se abre con «Editar». No salen en Inicio. Es texto plano protegido solo por la RLS (la
  política de privacidad avisa de que Farpi no es un gestor de contraseñas).
- **Cumpleaños** (`/birthdays`, en «Más»): los doce meses que vienen, repartidos por meses y con
  buscador; junta los de casa (de su fecha de nacimiento) y los apuntados. Cada fila dice el nombre
  entero primero y la fecha y la edad debajo. Las filas se tocan y dicen qué pasará: «Editar» los
  apuntados, «En su ficha ›» los de casa (su fecha está en Ajustes). Editar una serie anual edita la
  serie entera.
- **Finanzas** (`/finances`, en «Más»): cuatro pestañas, **«Este mes», «Estadísticas», «Fijos» y
  «Presupuestos»**, con el dinero en céntimos enteros y siempre positivos (el `kind` separa
  gasto de ingreso). No hay saldos entre adultos ni conexión con ningún banco.
  - **Este mes**: la cuenta (fijos que entran y salen, «para el mes», lo apuntado y cuánto
    queda), las partidas plegadas («quedan 355 €») y el día a día por días, con buscador en todos
    los meses y sugerencias de lo que la casa apunta a menudo. Cada mes enseña lo que valía
    entonces: el mes en curso refleja la plantilla (con el ajuste de ese mes si lo hay) y un mes
    cerrado enseña su copia congelada; una píldora junto a la cuenta dice «En curso» o «Cerrado», y
    las cifras van en `tabular-nums`. La frase de la cifra sigue a la píldora: el mes en curso
    cerrado a mano dice «queda este mes, ya cerrado» (`fraseDelSaldo`). Lo congelado es el plan, no el día a día: en un mes
    cerrado se apunta pero no se editan fijos ni partidas. El cierre lo hacen el cron diario y
    la app al arrancar, y se puede adelantar a mano. Un mes pasado se puede poner a cero, y los
    apuntes de un mes se pueden borrar de una vez.
    El alta empieza por **elegir arriba si es «Un gasto» o «Un ingreso»** y luego el importe, con los atajos habituales antes del concepto opcional.
    Partida, fecha y persona se resumen en un bloque plegable; al editar o apuntar en otro
    mes empieza abierto. No se asigna ninguna partida hasta elegirla o tocar un atajo.
    Pasar a ingreso suelta la partida elegida.
  - **Estadísticas**: siete bloques (tres del año natural, el ritmo del mes, los meses, el
    desglose y cada 100 € que entran), todo SVG a mano, sin librerías.
  - **Fijos**: la plantilla de lo que entra y sale todos los meses, y las partidas. «Entra» es
    azul en los gráficos. El formulario empieza por nombre e importe; tipo, icono y persona
    están en «Más opciones», con sus valores visibles en el resumen. «Guardar y añadir otro»
    permite crear varios seguidos conservando tipo y persona y limpiando nombre, importe e
    icono tras cada guardado correcto. Al editar solo se ofrece guardar el fijo actual.
  - **Presupuestos** (Beta): los que te pasan de fuera, agrupados por para qué son.
  - **Importar el extracto** (`/finances/importar`, Beta): Norma 43, `.txt` del Sabadell o Excel del
    BBVA, leído en el navegador. Nada entra sin confirmarlo; de la cuenta solo se guardan los
    cuatro últimos dígitos.
- **Ajustes**: familia (miembros, invitaciones, hijos y adultos sin cuenta, roles, cerrar una
  familia), casa (franjas de comida y **ciudad del tiempo**), cuenta (los avisos de este dispositivo
  y **su prueba**, idioma, contraseña, copia de seguridad, borrar cuenta), sincronización (Drive) y
  legal. En móvil es un índice de filas, cada una con una línea que dice qué hay dentro; en escritorio,
  pestañas de pie. Sus bloques llevan el rótulo de sección del resto de la app (`CardSection`).
  **Solo ofrece lo que puedes hacer**: lo de administrador no se enseña a un
  `member`. Cerrar sesión deja en la portada.
- **Navegación**: `BottomNav` en móvil con «Más» (Cumpleaños, Notas, Finanzas, Documentos,
  Ajustes y cerrar sesión; la pestaña se marca activa dentro de cualquiera de ellas) y `SideNav`
  desde `lg:`. El `+` de alta vive en `ViewHeader` en las seis
  pantallas de contenido, y es `BotonAlta`, el mismo que llevan Inicio, el calendario y Comidas en
  escritorio.
- Guardar confirma («Guardado»), borrar desde una fila pide un segundo toque, cuatro borrados
  preguntan en un diálogo (lista, partida, persona, familia) y se puede deshacer marcar un ítem y
  eliminar una tarea, una nota o un ítem. Lo que apunta otra persona se ve sin recargar.
- Los formularios esperan al resultado de la escritura y conservan el borrador si falla;
  un doble envío no duplica el alta. También la barra de listas conserva lo escrito, y un
  dictado parcialmente guardado permite reintentar solo los ítems pendientes. Si guardar
  funciona pero falla el refresco, se avisa de que el cambio está guardado y se reintenta
  únicamente la lectura. Abrir el calendario reinicia también la repetición; el refresco
  automático conserva el foco del campo que se está escribiendo.
- Los estados vacíos son el emoji y el título, sin párrafos de manual.

### Portada, acceso y marca

- **Favicon**: la casa blanca con una ventana amarilla sobre verde oscuro. El generador
  `scripts/gen-icons.cjs` produce `src/app/icon.svg` y `src/app/favicon.ico` (16, 32 y 48 px).
  El icono de la aplicación lleva las dos figuras de la familia.
- **`/` pública** (`LandingPage.tsx`): el lema y la ilustración de la casa acompañan al ejemplo
  interactivo (`Ejemplo.tsx`), con «Hoy», «Compra» y «Calendario». En móvil «Ver las pantallas»
  lleva a «Vista previa». Se puede ampliar cada captura tocándola o con «Ampliar».
  «Crear mi familia» lleva al formulario de registro en la misma página,
  con una sola instancia de `AuthCard`. «Entrar» en la cabecera abre `/auth/login`.
  Bajo el registro está el enlace a Google Play. La historia de Omar y las seis preguntas
  se pueden desplegar por separado.
  El enlace directo de registro prioriza el formulario en móvil. Al enviarlo, la tarjeta
  muestra la dirección de confirmación e indica que conviene abrir el enlace en el mismo navegador.
  Los textos viven en `src/components/landing/textos.ts`.
- **Las capturas salen de la app de verdad**: `node scripts/gen-capturas.mjs` las genera contra el
  modo demo con el reloj congelado en el 17-06-2026 (nueve capturas y `public/og.png`; la portada
  usa tres, las otras van a la ficha de Play). Se importan en vez de pedirse por ruta (la caché de
  imágenes de Next no se entera si no). **Pendiente al cerrar la interfaz de la app**:
  renovar las capturas del 17-10-2026 y revisar los pies y los textos alternativos de
  `textos.ts`. Inicio se carga con prioridad alta al estar en la presentación.
- **El texto de Omar lo escribió él**: no se «mejora la redacción» y una traducción la tiene que dar
  por buena él. Va sin caja, sin firma y sin foto.
- **Reglas de contenido**: se dice «casa» y no «hogar» (la marca es «¿Qué tenemos que saber hoy en
  casa?»); los textos no llevan guion largo; los datos de demo son los de una casa (Carlos, María y
  su hija Cris), las listas son de cosas y no de tareas, y lo que crea un test no puede llamarse
  como algo de la demo.
- Páginas públicas `/privacidad`, `/terminos` y `/borrar-cuenta`, actualizadas el 30-09-2026 (las
  fichas de documentos que quedan sin archivo al borrar una cuenta, el correo de las invitaciones,
  los cuatro últimos dígitos del extracto, Gmail como proveedor de correo y los avisos).
- El enlace se ve al compartirlo (`openGraph` y `twitter`, con `metadataBase` de `SITE_URL`).
- El botón «Continuar con Google» usa la paleta de Google al pasar el ratón; es el único azul de
  la app fuera de «hoy» en el calendario y de los gráficos, y va literal a propósito. No se ve en
  modo demo.

### Conexión Supabase y backend

- Auth real (login, registro, recuperar contraseña, cerrar sesión), repositorios reales en
  `src/lib/supabase-repos/` y mock en `src/lib/mock-repos.ts` tras `src/lib/repos/types.ts`;
  onboarding (`create_family_with_admin`), invitaciones por magic link (`/api/invite`, con tope de
  diez en 24 h y caducidad de 30 días) y aceptación automática (`accept_family_invite`). Al abrir
  una invitación hay que pulsar «Entrar» con el correo a la vista.
- **`supabase/schema.sql` es el esquema y lo único que hay**: un solo archivo con la base como
  está, aplicado en el proyecto real. El trozo suelto que se pega en el SQL Editor sale de
  `git diff supabase/schema.sql` y no se guarda. Un backfill de datos, si hiciera falta, iría a
  `supabase/datos/` con su fecha. La base y el archivo divergen en tres índices que se quitaron
  del archivo y no de la base (el `drop` está al final del bloque de índices).
- **Documentos en Google Drive**: subida directa del navegador por sesión reanudable, lectura por
  proxy (`/api/documents/[id]/file`) con el token del dueño, y tokens cifrados (AES-256-GCM) en
  `storage_connections`, con RLS y sin policies. El bucket `documents` se borró.
- **Regla del último admin**: una familia siempre tiene al menos un admin. La validan las RPCs
  `remove_family_member` y `update_family_member_role` y `/api/account/delete`; la UI solo la
  refuerza. `family_members` solo tiene policy de `select`: entrar, cambiar un rol y echar a
  alguien pasan por RPC.
- Adultos sin cuenta (abuelos) viven en `children` con `kind = 'adulto'`.
- **Cuando Supabase no contesta, la app lo dice**: `getUser()` tiene cinco segundos; las páginas
  públicas se sirven, las rutas API dan 503 con JSON y el resto enseña `/no-disponible`.
  **`/api/salud`** mide las dos mitades de Supabase (200 o 503) y está vigilada desde UptimeRobot
  cada cinco minutos, contra el `www`.
- **PWA**: iconos `any` y `maskable`, `manifest.json` (con `id`, `scope`, `lang`, categorías y
  capturas) y `public/sw.js` con fallback `/offline`. Dos cachés (`farpi-paginas-v2` y
  `farpi-estaticos-v2`); cerrar sesión vacía la de páginas; solo se cachean navegaciones que
  salieron bien. Se prueba contra `npm run start`.
- **Notificaciones**: resumen de las siete (planes, tareas pendientes, cumpleaños de hoy y de
  mañana, papeles por caducar) y **aviso de cada evento**, cuyo disparador es un job de `pg_cron`
  en Supabase cada cinco minutos (programado el 30-09-2026; primera ejecución, 200). Los avisos se
  reparan al cargar o recargar la app y se van al cerrar sesión. Inicio ofrece activarlos con un toque
  mientras el navegador no haya preguntado nunca (`ActivarAvisos`). Cada dispositivo elige en Ajustes
  qué recibe (resumen de la mañana, aviso de cada plan, cumpleaños): tres columnas `notify_*` en
  `push_subscriptions` que lee el cron, aplicadas y validadas en producción. El envío consulta
  destinatarios y suscripciones antes de reclamar un aviso, para que una lectura fallida no
  lo consuma. Ajustes permite probar un aviso solo en este dispositivo y distingue si llegó
  pero el sistema rechazó mostrarlo. **La recepción real en el Android del propietario
  sigue pendiente: no vio la prueba aunque el proveedor aceptó los dos envíos.** La versión
  publicada incluye las preferencias, la corrección del cron y la prueba por dispositivo.
  **Resumen de la mañana en el código local**: «Hoy · Miércoles 17» y hasta dos planes con la
  hora delante, separados por puntos medios, seguidos de las tareas. Usa el icono de Farpi
  sin banner. La felicitación conserva la tarta. Detalle en `docs/notificaciones.md`.
- **Cumpleaños en Inicio**: si hoy cumplen varios, una sola tarjeta con una fila por persona; los
  que vienen se agrupan por día. Se tocan para editarlos: el apuntado abre el formulario del
  calendario y el de casa, su ficha.
- **Copia de seguridad** (Ajustes → Cuenta): un JSON con todo lo de la casa, sin los archivos de los
  documentos. No hay restaurar.

### Calidad, accesibilidad y pruebas

- **1597 tests con el runner de Playwright** (único runner): **1099 unitarios** de lógica pura en
  `e2e/unit/` (`npm run test:unit`) y **498 de navegador**, ninguno en `fixme`. Este es el **único**
  sitio con el recuento exacto. Los de navegador son `smoke.spec.ts`, `runtime.spec.ts` (falla ante cualquier
  `console.error`), `guardado.spec.ts`, `dictado.spec.ts`, `buscadores.spec.ts` (el buscador de Notas, Tareas y Documentos, siempre), `lo-que-falta.spec.ts` (la vista de todo lo pendiente en Listas), `inicio.spec.ts` (la tarjeta del día, la semana,
  la compra a la vista y el `+`), `usabilidad.spec.ts` (la revisión de usabilidad: el día elegido, la
  cabecera pegada, la casilla y su confirmación desde Inicio, Tareas y Agenda, «N tareas», «Una
  tarea», el buscador con tareas, el tiempo de hoy en su sheet y el de cada día hora a hora, de Inicio al día del calendario con
  cambio de mes y de año, las cabeceras pegadas de Semana y Día, «Posible lluvia» y los arreglos de las
  demás pantallas), `seguridad.spec.ts` (cerrar sesión en otra pestaña y «Quién puede verlo»), `legal.spec.ts` (la puerta de los Términos, las dos formas de borrar un documento y las tres páginas legales), `calendario-ausencias.spec.ts` (quién falta y cuánto hay cada día en Mes, Semana, Día y Agenda, a 320, 390, 430 y 1440 px), `dia-elegido.spec.ts` (entrar en Agenda con el día elegido y apuntar desde Inicio para hoy o para el día elegido, con cambio de mes y de año, a 390 y 1440 px), `movil.spec.ts` (390×844), `escritorio.spec.ts` (1440 y 1023 px) y el
  recorrido de idioma. `npm run test:e2e` los corre todos levantando el dev server en :3100.
  Validación actual (28-12-2026, con la revisión legal): **1569 correctas y 28 fallidas**, ninguna
  saltada; lint, tipos y build correctos. Las 28 fallan igual sin los cambios del día y dependen de
  la fecha de hoy (Finanzas «a mediados de septiembre», el tiempo, tareas que vencen hoy, la
  caducidad de un documento, la portada según la hora): **hay que fijar el reloj en esos tests**. El worker se ha probado contra el build servido, con push
  sintético, confirmación y fallback sin conexión.
- **Contraste medido y AA**: quedan 6 avisos deliberados (días fuera de mes del calendario y el `·`
  de `Garantias`). Reglas: el verde de marca no es color de texto (`primary-strong`), `faint` y
  `muted-soft` son para decoración, el color de una persona va de fondo y el nombre en tinta
  (`.etiqueta-persona`) y el rojo relleno con texto blanco es `danger-strong`.
- **Ningún control baja de 44×44 px**, también dentro de los sheets (se abren uno a uno en
  `e2e/movil.spec.ts`); el suelo duro es 24 px (WCAG 2.5.8). Única excepción: el correo inline del
  texto de Omar.
  La pasada a 390×844 espera la cabecera y las fuentes antes de comprobar el ancho,
  los sheets cerrados y ambos mínimos de toque en una sola visita por ruta. Se mide la caja, sin
  área ampliada (`area-de-toque` ya no existe), y donde un control tiene vecinos pegados —los
  planes del eje, «Copiar menú», el lápiz de una comida, el nombre de un ítem— se mira además a
  quién llega un toque a un píxel de cada borde.
- **Espaciado del móvil**: 20 px de la barra de arriba a la primera fila, 16 a los lados y 24 entre
  secciones; el calendario va de borde a borde por densidad. Lo mide `e2e/movil.spec.ts` en las
  diez secciones.
- Foco de teclado propio (`:focus-visible` en `primary-strong`), sheets que atrapan y devuelven el
  foco, regiones de aviso siempre en el DOM, errores de escritura en castellano
  (`src/lib/errores.ts`) y ningún botón de guardar nace apagado por un campo vacío.
- Carga inicial con la app apagada (`CargandoFarpi.tsx`).
- Código compartido: constantes, validadores, fechas, selectores, recurrencia, `BottomSheet` con
  `useSheetForm`/`useSheetDelete`, paleta tokenizada en `globals.css` y vistas grandes despiezadas
  en hooks y componentes.
- **La app en otro idioma**: el diccionario está en `src/lib/i18n/` y el idioma es del dispositivo
  (cookie `farpi_idioma`). Traducido: navegación, aviso de guardado, arranque, marco de Ajustes,
  validadores, errores de Supabase, Listas, Comidas, el acceso y las pantallas de fallo. El inglés
  no se ofrece hasta que esté todo (`IDIOMAS_OFRECIDOS`).
- `scripts/validate-rls.mjs`: validación de RLS, RPCs e integridad contra el Supabase real.

### Rendimiento

- **Arranque con sesión**: el store reutiliza la lista de familias ya leída para elegir la
  activa. Las recargas posteriores y los cambios de familia consultan el repositorio.
- **Invalidación por porción en el store**: cada escritura declara qué datos toca y solo se
  recargan esos (`runMutation(accion, ['tasks'])`). Dos escrituras recargan todo a propósito
  (borrar un hijo y echar a un miembro). Sin declarar nada se recarga todo.
- **Coordinación de peticiones** (`src/lib/sincronizacion.ts`): las escrituras mantienen el
  orden de los gestos y el estado de guardado incluye las que esperan turno. Las lecturas
  anteriores a otra lectura o escritura de la misma porción no sustituyen su estado nuevo.
- **Historial paginado**: los repositorios reúnen todas las páginas con orden único y recuento;
  una respuesta limitada por Supabase no se presenta como el historial completo. La lógica
  está en `src/lib/paginacion.ts`, comprobada también con un límite inferior al solicitado.
- **Estadísticas de Finanzas** calcula las series y repartos al mostrar su pestaña. La tabla
  de cifras conserva su estado al cambiar de pestaña dentro de Finanzas.
- **Pendiente a propósito**: los getters no tienen ventana temporal (`expenses` es la tabla que
  más crece, ~1.000 filas al año, y varias cosas necesitan la historia entera) y no hay
  actualización optimista en los dos gestos más frecuentes. **Umbral escrito: revisarlo al pasar
  de ~3.000 apuntes.**

### Seguridad

- RLS por familia con `my_family_ids()` (`security definer`, `search_path` fijo); lo que no se
  hace con policies va por RPC. `documents` tiene cuatro policies y un trigger
  (`trg_document_storage_inmutable`) que impide reescribir `storage_owner`, `storage_path` y
  `family_id`.
- Siete cabeceras de seguridad en `next.config.ts` (CSP con `'unsafe-inline'` en scripts porque Next
  los inyecta, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` y COOP) y
  corte del build si producción arranca en modo demo.
- Rutas API: el motivo del fallo va al log y la respuesta es genérica; 503 sin
  `SUPABASE_SERVICE_ROLE_KEY`; origen propio exigido en las que escriben (`deOtroSitio`);
  `CRON_SECRET` comparado en tiempo constante; `/api/push` solo acepta los cuatro servidores de
  push que existen.
- El tope de invitaciones se cuenta en `invite_sends` (RLS sin policies, solo la service role).
  `?next=` pasa por `safeNextPath`. El callback no muestra el texto que trae un enlace con error.
  Las RPCs de meses rechazan una familia nula.
- **Next.js 16.5.1**; `sharp` 0.35.6 y `source-map-js` 1.3.0 en el lockfile.
  `npm audit --omit=dev` a cero (14-12-2026).
- **Refuerzo del 27-12-2026** (el SQL, aplicado en producción y validado 238/238 el 27-12-2026; falta probarlo con sesión real, ver «Para retomar», 00):
  - La regla del último admin aguanta operaciones simultáneas: las RPC de roles y de cerrar
    familia bloquean la fila de la familia antes de contar.
  - Borrar la cuenta va por la RPC `delete_account_families` (solo service role): todo o nada,
    con cerrojo, y un reintento no se lleva nada más. Antes enseña qué familia se borra entera,
    de cuál sales y qué pasa con los archivos de Drive, y se confirma escribiendo el correo, que
    la ruta vuelve a comprobar. Cerrar una familia nombra la familia en el botón.
  - La copia de seguridad se cifra por defecto en el navegador (PBKDF2-SHA-256 600.000 +
    AES-256-GCM, `src/lib/copia-cifrada.ts`) con una clave que no sale del dispositivo, deja elegir
    categorías y enseña el recuento antes de descargar. Sin cifrar hay que pedirlo.
  - «Ocultar lo que dicen» por dispositivo: los tres avisos y la prueba dicen solo «Tienes un
    recordatorio de Farpi». Tope de 10 dispositivos con avisos por cuenta.
  - Cerrar sesión informa si no se cerró (sin red) y deja reintentar; al salir borra lo de la
    cuenta en el navegador y las demás pestañas recargan. La ficha de un documento dice quién
    puede verlo.
  - CSP estricta (nonce + `strict-dynamic`) preparada para **ensayo** en modo solo informe
    (`CSP_ESTRICTA=ensayo`, apagado por defecto). La que se aplica no ha cambiado.
- **Revisión legal del 28-12-2026** (en local, **sin desplegar**; el SQL sin aplicar ni validar):
  - Quitar a alguien de una familia corta el acceso a sus archivos de Drive **en esa familia**:
    el servidor comprueba la pertenencia del dueño en cada uso y la RPC deja sus fichas sin dueño,
    para que reinvitarle no lo reactive.
  - Borrar un documento son dos acciones: «Quitar de Farpi» (cualquiera, solo la ficha) y
    «Eliminar también de mi Google Drive» (solo quien lo subió, a la papelera). Antes cualquier
    miembro borraba para siempre el archivo del Drive de otro.
  - Las invitaciones solo las ven los administradores (policy y pantalla).
  - Aceptación de los Términos registrada (`terms_acceptances`), con 18 años confirmados por
    casilla: en el alta y, para Google, invitaciones y cuentas antiguas, en una pantalla al entrar.
  - `/terminos`, `/privacidad` y `/borrar-cuenta` reescritas desde el código; la portada ya no dice
    «nadie más» ni «Os lo lleváis todo»; el correo de invitación dice quién dio el correo y enlaza
    la política.
  - Borrar la cuenta retira también el permiso de Drive en Google, quita las invitaciones a su
    correo y deja sin dueño sus fichas en las familias que siguen.
  - Si al cerrar sesión no se confirma la baja de los avisos, se cancela la suscripción del
    navegador: un móvil compartido ya no sigue recibiendo los de la cuenta que salió.
  - El concepto de un apunte importado de un extracto N43 ya no guarda números de cuenta ni de
    tarjeta (como ya pasaba con los otros formatos).
- **Abierto a propósito** (decisiones de producto o no compensan): el registro sigue abierto a
  cualquiera; `/api/invite` distingue por código de respuesta si un correo ya tiene cuenta; borrar
  la cuenta no vuelve a pedir la contraseña (se confirma escribiendo el correo, que **no** verifica
  quién es: lo sabe cualquiera con la sesión abierta). Sin revisar desde el código: los ajustes del
  panel de Supabase que no son públicos y los de Vercel.

### Copia de seguridad: cómo se abre

- **Sin cifrar** (`farpi-<familia>-<fecha>.json`): un JSON legible con `farpi_export: 2`,
  `categorias` (lo elegido; una tabla vacía de una categoría no elegida no significa «no había nada»)
  y `datos`, con las filas de cada tabla y sus ids.
- **Cifrada** (`….cifrada.json`): `node scripts/descifrar-copia.mjs <archivo> > copia.json` pide la
  clave y saca el JSON de arriba (Node 22.18 o posterior). Sin Node, el formato es estándar: PBKDF2
  con SHA-256 y las `kdf.iteraciones` del archivo sobre la clave (UTF-8) y `kdf.sal` (base64, 16
  bytes) da una clave AES-256; con ella, AES-GCM sobre `datos` (base64, la etiqueta de 16 bytes al
  final) con `cifrado.iv` (base64, 12 bytes) y, como datos adicionales, el JSON
  `[formato, version, "PBKDF2", "SHA-256", iteraciones, sal, "AES-GCM", iv]` en ese orden. Sin la
  clave no se abre: no hay copia de ella en ningún sitio.
- **Reponer** sigue siendo a mano: no hay restauración en la app. Con el JSON delante, las filas se
  insertan tabla a tabla con el cliente de servicio respetando el orden de las claves ajenas
  (`families`, `family_members`, `children`, y después el resto). Los archivos de los documentos no
  están en la copia: siguen en el Drive de quien los subió y la ficha lleva `storage_path` para
  volver a encajarlos.

### Validación Supabase

**Pendiente**: el delta de la revisión legal (28-12-2026) y sus comprobaciones nuevas, sin aplicar
ni ejecutar (`docs/supabase-validation.md`, «Pendiente»).

Última pasada: **238/238** (27-12-2026), con el SQL del refuerzo de seguridad aplicado:
`hide_content` (§12 bis), el último admin con dos degradaciones a la vez (§13 bis) y
`delete_account_families` (§13 ter). Las pasadas anteriores, una a una y con
lo que cada comprobación protege, están en `docs/supabase-validation.md`, que es donde vive el
detalle. Local y producción son el **mismo** proyecto Supabase. No se documentan URLs privadas,
claves ni secretos en el repositorio.

## Siguiente paso recomendado

La app está en producción y en uso diario por la familia. **No queda código de producto
pendiente.** Esta es la lista entera y no hay otra; el porqué de cada decisión, en
`docs/architecture.md`.

### Para retomar (lista de trabajo)

En orden. Lo de abajo explica cada punto.

000. **Revisión legal (28-12-2026): desplegar en este orden.** (1) La app. (2) El delta de
   `schema.sql` en el SQL Editor (`git diff`), justo después: al revés, las altas nuevas no
   podrían crear familia. (3) `node scripts/validate-rls.mjs`, con autorización, y anotar el
   recuento en `docs/supabase-validation.md` («Pendiente»). (4) Pegar en Supabase → Auth → Emails
   las plantillas regeneradas (`supabase/email-templates/`): cambia el pie de todas y el texto de
   la invitación. (5) Revisar en Play Console la declaración de seguridad de los datos
   (`docs/play-store.md`, «Seguridad de los datos: discrepancias»). Al entrar, **todas** las cuentas
   verán la pantalla de los Términos una vez. Y quedan decisiones del titular (ver «2. Decisión sin
   tomar»).
00. **Probar el refuerzo de seguridad (27-12-2026) con sesión real.** El SQL está aplicado y
   validado (238/238). Falta, en la app desplegada: borrar una cuenta de prueba
   que esté sola en su familia y otra que sea miembro de una compartida; activar «Ocultar lo que
   dicen» y mandar la prueba; cerrar sesión sin red (modo avión) y ver que lo dice; dos pestañas,
   cerrar en una.
0a. **Ensayar la CSP estricta** (`docs/produccion.md`, «Ensayar la CSP estricta») antes de
   decidir si se aplica.
0. **Resolver la recepción en Android y probar el aviso de cada evento de punta a punta.**
   El job de `pg_cron` responde 200 y el proveedor aceptó la prueba individual para las dos
   suscripciones de la cuenta propietaria, pero el móvil no la mostró. Probar desde Ajustes →
   Cuenta → Recordatorios para comprobar la confirmación de ese dispositivo. Después falta
   confirmar en el móvil un aviso programado: con los avisos activados, apuntar un plan
   que empiece dentro de 20 minutos con «15 minutos antes».
0b. **Probar el tiempo con una ciudad real.** El SQL (las tres columnas `weather_*` de `families`
   y el `check`) ya está aplicado y el arnés de RLS en verde; lo que falta es lo que solo se ve con
   sesión y datos reales. Con `npm run build && npm run start`: elegir una ciudad en Ajustes → Casa
   y mirar que salen los chips (lista en `docs/testing-checklist.md`, «El tiempo»).
0c. **Probar con datos reales lo de la revisión de usabilidad del 27-12-2026**, que solo se ha visto en
   modo demo. Sobre todo **marcar una tarea que se repite contra Supabase**: `toggleTask` devuelve
   ahora `{ completed, due_date }` también en `supabase-repos/tasks.ts`, y de ahí sale «Hecha hoy ·
   Próxima vez, …»; la suite solo pasa por el mock. Y en un móvil de verdad: la cabecera pegada del
   calendario en Safari de iOS y en la TWA, copiar una nota desde la tarjeta (el portapapeles pide
   permiso distinto en iOS) y abrir un documento desde su tarjeta en la TWA. Y con Open-Meteo de verdad,
   un día con dos tramos de lluvia: que el detalle del día los diga igual que Inicio. De la vuelta del
   calendario (27-12-2026): en un móvil real, que la línea discontinua de un descanso se distinga de la
   continua de unas vacaciones (a 4 px de alto, lo que más depende de la densidad de píxeles), que el
   desplazamiento al tocar un día de la última semana sea suave en Safari de iOS y que el rótulo pegado
   de una ausencia siga al dedo con la inercia al deslizar la semana. De la segunda vuelta: que la **cabecera pegada de la semana siga a las
   columnas** con la inercia del dedo en Safari de iOS (se mueve en el evento `scroll`, sin animación
   propia), que el sheet del tiempo de hoy **no mueva la página** al abrirse y cerrarse en iOS, que el
   día elegido en Inicio sobreviva a ir al calendario en la TWA (`sessionStorage`), y que «Posible
   lluvia» y «coincide con la lluvia» digan lo mismo que el eje con las horas reales de Open-Meteo.
   Queda abierto, a 1023 px (tableta): la cabecera de la semana se pega, pero el «2 tareas» sigue en
   la franja de arriba, que no se pega.
1. **Smoke con una cuenta nueva en `www.farpi.app`** (`docs/produccion.md`, §5): registro con un
   correo nuevo, confirmación por email, crear familia, crear un evento, invitar a una segunda
   persona y cerrar sesión. La última pasada entera fue el 15-09-2026. El 19-10-2026 se probó
   solo el principio: el registro con un correo nuevo funciona y el correo de confirmación llega
   con el diseño de Farpi, pero el enlace ya salía como caducado o usado (`otp_expired`) a los
   pocos minutos de enviarlo, sin que nadie lo hubiera abierto a propósito. Sospecha, sin
   comprobar: el filtro de seguridad del buzón lo abrió antes (un correo de empresa). Queda sin
   probar a entrar con esa cuenta, crear familia y evento, e invitar. **La cuenta de prueba
   `omar.garcia+farpismoke1@confia.es` sigue en Supabase de producción** y hay que borrarla desde
   Authentication → Users.
2. **Comprobar el cron de las siete** en los logs de Vercel (`/api/cron/reminders`): uno de los dos
   de cada mañana tiene que decir `fueraDeHora: true` y el otro traer `sent`. Los logs de Vercel
   (Hobby) solo guardan cerca de una hora: hay que mirarlos justo después de las 05:00 o las
   06:00 UTC (`vercel logs --environment production --since 1h --json`). El 19-10-2026 el
   disparador de `pg_cron` de los avisos de eventos respondía 200 cada cinco minutos.
3. **Probar en el móvil que los avisos se reparan solos** (`docs/notificaciones.md`, «Que no haya
   que volver a activarlas»): borrar la fila de `push_subscriptions` y abrir la app, y tiene que
   volver; cerrar sesión, y tiene que irse.
4. **Firewall**: «Limite API» sigue en modo `log` y no ha saltado en las últimas 24 h (19-10-2026:
   1,1 mil peticiones permitidas y pico de 305 por hora en toda la web, frente al tope de 100 por
   minuto y por IP). Falta pasarla a 429, con los comandos de `docs/produccion.md`; es un cambio
   en producción y queda a la espera del visto bueno del propietario.
5. **El botón atrás de Android**: cada `BottomSheet` abierto añade una entrada de historial
   (`lib/historial-sheets.ts`) y «atrás» lo cierra en vez de salir de la app; `e2e/smoke.spec.ts` lo
   cubre en Chromium. Falta probarlo en una TWA real antes de subir a Play. «Más» queda fuera
   a propósito (`historial={false}`): sus filas navegan y chocarían con la ruta nueva.
6. **Google Play**, siguiendo `docs/play-store.md`: Console muestra la última versión de
   producción publicada al 100 % (17-10-2026), con otros cambios listos para enviar a revisión.
   La distribución sigue configurada solo para España.
   La asociación Android de `public/.well-known/assetlinks.json` está publicada y verificada
   por Google. La ficha pública responde 200 y muestra Farpi (19-10-2026), además de la
   confirmación del propietario de que ya está publicada.
   `PLAY_STORE_PUBLICADA = true` activa el enlace a `farpi.app` en Google Play desde la portada.
   **La declaración corregida de Seguridad de los datos ya está publicada**: la ficha pública
   de Google Play muestra los trece tipos preparados en `data_safety_farpi.csv` (19-10-2026).
   Nombre, correo e IDs de usuario figuran con Funcionalidad y Gestión de la cuenta; el resto
   del contenido aparece opcional. Audio está declarado como recogido y compartido para el
   dictado; también aparecen el cifrado en tránsito y la solicitud de borrado.
   `/borrar-cuenta` ya explica también cómo borrar datos sin darse de baja (17-10-2026), así
   que la declaración opcional de borrado parcial ya puede añadirse al export tras desplegar.
   `data_safety_farpi.csv` conserva en la raíz las respuestas importadas y el mismo esquema
   de la plantilla oficial. Omite la declaración opcional de borrado parcial. Para el dictado
   declara de forma conservadora
   audio recogido y compartido con Google, sin asumir tratamiento exclusivamente temporal:
   la conservación del proveedor no está confirmada y Farpi solo guarda la transcripción.
   Las 24 capturas actuales están generadas y comprobadas en `google-play/capturas/`, con
   Inicio, Calendario y Listas primero. Se regeneran con `scripts/gen-capturas-play.mjs`.
   Ya están subidas a la ficha (comprobado en la ficha pública el 19-10-2026), pero **en otro
   orden**: Inicio, Calendario, Comidas, Finanzas, Documentos, Listas, Notas y Tareas. Reordenarlas
   en Console para que Listas sea la tercera.
7. **Tres o más planes a la vez en la semana del móvil.** Cada uno se lleva un tercio de una columna de
   ~107 px: miden 33 de ancho (medido a 390 px con tres de 15:00 a 16:00), por debajo de 44. Con
   dos (el caso de las pruebas) miden 51. Falta decidir qué hacer —agruparlos en un «+2» o mandar
   a la vista Día—; en Día, con la columna entera, miden 107. Tampoco se ha tocado el escritorio: a 1440 px siguen por debajo
   de 44 las pastillas de vista del calendario (28), las franjas y bloques del eje (28-31, el
   suelo de escritorio) y los enlaces de `SideNav` (40).
8. Sin prisa: reglas por comercio al importar (quitarían la Beta), el mes fantasma por la app y una
   sección de ayuda.

### 1. Hay que tener un aparato delante

Es lo único que no ve ninguna herramienta.

- **Safari de iOS**: el teclado, el `100vh` y la safe-area se comportan distinto que en Android.
  Con WebKit de Playwright (iPhone 14, 19-10-2026) pasan los de navegador salvo dos que son del
  arnés (el permiso `clipboard-write` y `TouchEvent` no existen ahí). Los dos de foco que fallaban
  se corrigieron: `BottomSheet` recuerda el último botón pulsado, porque Safari no lo enfoca y el
  foco no volvía al cerrar, y la fecha inválida de `ExpenseSheet` se enfoca a mano. No sustituye a
  un iPhone: teclado, `100vh` y safe-area siguen sin probarse.
- **La PWA instalada**: icono, splash, el notch y la barra de abajo.
- **El flujo de documentos con dos cuentas** (`docs/testing-checklist.md` §8.1): que A suba un
  papel a su Drive y B lo abra sin conectar nada.

### 2. Decisión sin tomar

- **Google Play (TWA)**: el package name es **`farpi.app`**. El paquete Android 2 está generado y
  guardado en Play; abre `/home` de la web y delega notificaciones. La asociación con el dominio
  está publicada. Console muestra producción publicada al 100 % y el propietario confirma
  la ficha pública. El enlace de la portada está activado; quedan los cambios pendientes de
  la ficha por revisar en Console.
- **La portada en inglés**: preparada y sin traducir (`textos.ts` obliga a traducirlos todos).
  Va después de la app en inglés, y el texto de Omar lo tiene que dar por bueno él.
- **La app en inglés**: todas las pantallas están traídas al diccionario y
  `e2e/idioma-recorrido.spec.ts` (con `SIN_MIGRAR` vacío) exige que no quede castellano. Falta
  decidir lo que no es traducir antes de ofrecerlo (`IDIOMAS_OFRECIDOS`): el aviso de las siete y los
  correos no saben el idioma de cada móvil, las RPC lanzan frases en castellano, el dinero se escribe a
  la española y hay títulos por defecto que se guardan o se comparan por su texto
  («Vacaciones», «Festivo»; el detalle, en `docs/architecture.md`).
- **De la revisión legal (28-12-2026)**, del titular:
  - **Datos de salud**: se apuntan (citas, informes, medicamentos) y la demo los enseña. Falta
    decidir con qué base del artículo 9.2 del RGPD los trata Farpi, o dejar de promover ese uso; y
    con ello si hace falta una evaluación de impacto. Hasta entonces la política solo recomienda
    apuntar lo imprescindible.
  - **Transferencias y contratos**: comprobar qué acuerdos de tratamiento (DPA) y garantías hay de
    verdad con Supabase, Vercel y Google (Gmail se usa con una cuenta personal como SMTP) y en qué
    región está cada cosa. La política no afirma garantías: ofrece la información a quien la pida.
  - **Limpieza de invitaciones**: hoy una invitación aceptada, cancelada o caducada se queda con su
    correo mientras exista la familia, y la cuenta que crea `inviteUserByEmail` se queda si nadie
    acepta. Propuesta: anonimizar el correo de las no pendientes pasado un plazo y borrar las
    cuentas sin usar de invitaciones canceladas o caducadas. `invite_sends` tampoco caduca.
  - **El nombre de quien invita en el correo**: haría falta guardarlo en los metadatos de la cuenta
    que se prepara para la persona invitada.
  - **La huella de los apuntes importados** lleva los cuatro últimos dígitos de la cuenta y la
    referencia del banco. Se puede guardar resumida (un hash) sin perder la detección de duplicados,
    pero cambia la huella de lo ya importado.
  - **Salir de una familia por cuenta propia**: no existe; solo un admin quita a alguien.
  - **Delegado de protección de datos**: no está nombrado ni evaluado si hace falta.
- **Del refuerzo de seguridad (27-12-2026)**, tres cosas que son del propietario:
  - **Documentos privados**: hoy toda la familia ve todos. La propuesta (base, API, copia e
    interfaz) está en `docs/architecture.md`, «Documentos privados (propuesta)»; no se ha tocado
    nada de la visibilidad actual.
  - **Cerrar sesión sin red**: ahora se dice que no se cerró y se reintenta. La alternativa es
    ofrecer además «Salir solo de este dispositivo» (`scope: 'local'`, sin red), que borra la
    sesión de aquí pero no la revoca en el servidor hasta que caduca el token (una hora).
  - **Aplicar la CSP estricta**, después del ensayo.

### 3. Funcionalidad que no existe

- **Presupuestos e Importar el extracto** salen como «Beta» (`BetaBadge`); quitar la pastilla es
  darlos por cerrados, y el candidato son las reglas por comercio.
- **Reglas por comercio al importar**: hoy la partida se propone solo si el concepto del banco
  nombra a la partida. Pide una tabla nueva, así que se decide aparte.
- **Una sección de ayuda**, contrapartida de haber vaciado los estados vacíos de manual.
- **Dar salida por la app a un mes fantasma**: hoy un mes cerrado y vacío solo se recupera por el
  SQL Editor. Sería una RPC nueva y, detrás, `validate-rls.mjs` y `supabase-validation.md`.

### 4. Candidatos de la revisión del 30-09-2026

Ninguno está decidido; en este orden de lo que más se nota:

- **Escribir sin conexión**: no hay cola de cambios (lo más caro y lo que menos urge).
- **Modo oscuro**: no hay ni `dark:` ni `prefers-color-scheme`; cambia el diseño de forma amplia y
  obligaría a repetir la medida de contraste.
- **Avisos**: no se avisa de lo que añade otro miembro, ni hay aviso
  por tarea.
- **Deshacer el borrado de una serie** (una ocurrencia o la serie entera): un evento suelto ya se
  puede deshacer, pero `createEvent` no sabe volver a atar una ocurrencia a su grupo.
- **Repetición mensual de eventos**, una serie de verdad sin fin y avisar al editar de que el
  evento es de una serie.
- **Comidas**: pasar los ingredientes a la lista de la compra y copiar una semana entera.
- **Búsqueda global** (cada pantalla tiene la suya, y solo con tres o más elementos).
- **Invitar con un enlace o por WhatsApp** y **restaurar** la copia de seguridad.
- **Finanzas**: la foto del ticket, el día de cargo de un fijo y exportar a CSV.
- **Notas y documentos**: casillas y fotos en una nota; varios archivos por documento y un almacén
  que no sea Drive.
- **Quién hizo una tarea que se repite**: al completarla solo se mueve la fecha.

### 5. Acabados de Finanzas

- **🏛️ y 🏦 se parecen** en la tipografía de Android; están separados en la rejilla para que no se
  comparen de un vistazo, pero el problema sigue ahí.

### Lo que no hay que hacer

- **Telemetría de errores del cliente**: es una app familiar con DNI e informes médicos dentro;
  mandar trazas a un tercero cuesta más de lo que resuelve.
- **Volver a numerar migraciones**: sin un runner que apunte cuáles se aplicaron es una lista que
  hay que creerse, y aquí el SQL se pega a mano. La regla está en `CLAUDE.md`.

## Historial

Los trabajos ya cerrados, con su porqué, están en los cuerpos de los commits (`git log`). No hay un
documento de historial: tenerlo era contar dos veces lo mismo, y la copia era la que se quedaba
vieja.
