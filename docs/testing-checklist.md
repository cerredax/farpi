# Checklist de pruebas manuales

Ejecutar en modo demo, sin Supabase configurado, en móvil o DevTools con ancho aproximado de 390 px.

## 0. Validación técnica

Regresiones de guardado: `e2e/guardado.spec.ts` comprueba borradores tras fallos, reintentos sin
duplicados, persistencia, foco durante el refresco y reinicio de la repetición. El dictado
parcial se comprueba en `e2e/dictado.spec.ts`. Las pruebas unitarias de `sincronizacion`,
`paginacion` y `envio-avisos` cubren concurrencia, historial completo y fallos antes de reclamar
recordatorios, sin tocar la base real ni enviar notificaciones.

`e2e/unit/prueba-avisos.spec.ts` comprueba que la prueba de Ajustes solo alcanza una
suscripción de la propia cuenta y que la confirmación llega del worker después de pedir
mostrar el aviso. En un Android real, con el build publicado:

- [ ] En el resumen de la mañana se ve «Hoy ·» seguido del día y la fecha, con el
      icono de la casa. Las horas preceden a las citas y al desplegar el aviso no
      aparece un banner. Al tocarlo se abre Inicio.
- [ ] Ajustes → Cuenta → Recordatorios → **Probar en este dispositivo**: llega un aviso y
      la pantalla confirma la recepción; ningún otro dispositivo recibe esa prueba.
- [ ] Si Farpi confirma recepción pero no aparece el aviso, revisar los permisos de
      notificaciones de Android y No molestar. La confirmación no acredita visibilidad.
- [ ] Si el proveedor acepta pero el worker no confirma, la pantalla informa que no se ha
      podido verificar la recepción; no presenta el envío como una entrega correcta.

- [ ] `npm run lint` termina sin errores y sin warnings relevantes.
- [ ] `npm run build` termina correctamente.
- [ ] `npm run test:unit` — los tests de lógica pura, sin servidor (~2 s).
- [ ] `npm run test:e2e` — la suite entera: los unitarios más los de navegador.
- [ ] No hay archivos temporales afectando a lint.

## 1. Login demo

- [ ] `/auth/login` muestra modo demo.
- [ ] Entrar en demo redirige a `/home`.
- [ ] Inicio carga sin errores.

## 2. Navegación

> Lo de esta lista que se puede comprobar sin teléfono ya está automatizado:
> `e2e/movil.spec.ts` abre cada ruta una vez a 390×844 y comprueba el ancho,
> que los sheets cerrados queden por debajo de la pantalla y los mínimos
> de toque de 24×24 y 44×44 px. Los sheets abiertos se comprueban aparte.
> Lo que queda aquí es lo que hay que mirar con el móvil en la mano.

- [ ] La barra de abajo muestra seis pastillas: Inicio, Calendario, Listas, Tareas,
      Comidas y «Más». Documentos ya no es una de ellas (28-08-2026) y Notas nunca lo
      fue (31-08-2026): están dentro de «Más», con su nombre entero. En la barra lateral
      de escritorio no hay «Más»: salen las nueve secciones seguidas —esas cinco más
      Finanzas, Notas, Cumpleaños y Documentos—, que es la lista entera de `SECCIONES`.
- [ ] La ruta activa se resalta correctamente. **«Más» se marca activa dentro de las
      secciones que abre** (Finanzas, Notas, Cumpleaños, Documentos y Ajustes, desde el
      27-12-2026): sin ella, en esas pantallas la barra no decía dónde estabas.
- [ ] «Más» abre Finanzas, Notas, Cumpleaños y Documentos —en ese orden—, luego Ajustes
      y, en su propia tarjeta, cerrar sesión. Cumpleaños va **encima** de Documentos a
      propósito: la última fila es el sitio de lo que menos se usa.
- [ ] La cabecera de móvil no lleva ningún icono a la derecha: ni rueda de Ajustes
      (26-08-2026) ni círculo de cuenta (28-08-2026). Solo el título.
- [ ] La barra de abajo no tapa contenido.
- [ ] **En inglés** (28-09-2026): con la cookie `farpi_idioma=en` escrita a mano en las
      herramientas del navegador, las cinco etiquetas de la barra y «More» caben a 390 px
      sin partirse, y en Ajustes → Account sale el selector para volver a Castellano.
      Que el `lang`, los nombres y la vuelta funcionan ya lo mira `e2e/idioma.spec.ts`; el
      ancho de las etiquetas en un móvil de verdad, no.

## 3. Inicio

- [ ] Muestra fecha actual.
- [ ] Muestra eventos de hoy.
- [ ] Muestra comidas de hoy.
- [ ] Muestra tareas pendientes.
- [ ] Muestra listas pendientes.
- [ ] Permite marcar tareas desde Inicio.
- [ ] Permite marcar ítems de lista desde Inicio.
- [ ] Muestra próximos eventos ordenados.
- [ ] En "Esta semana", cada evento lleva el punto de color de quien lo tiene; los de toda la familia, el amarillo.
- [ ] Un ítem de lista con más de una unidad enseña «×3» detrás del nombre. Con una sola
      no se escribe nada, que «×1» es decir lo que ya dice la fila.
- [ ] **Ni las vacaciones, ni los descansos, ni los festivos salen aquí**, ni en "hoy" ni
      en "esta semana". No son planes: dicen quién no está o que el día no es de nadie, y
      su sitio es el calendario. Apunta un festivo para hoy y comprueba que no aparece.
- [ ] **Cumpleaños.** Ponle a un hijo la fecha de nacimiento de hoy (cambiando el año) en
      Ajustes: el cumpleaños abre la tarjeta de hoy, con la tarta y su color, y dice los
      años que cumple. Ponle a otra persona una fecha dentro de la semana que viene: sale
      en el bloque «Cumpleaños», y el de hoy **no** se repite ahí. Con una fecha a dos
      meses vista, el bloque no aparece (la ventana es de catorce días).
- [ ] **Cumpleaños de fuera de casa.** En el calendario, `+` → "Cumpleaños": no pide hora,
      ni de quién es, ni cada cuánto se repite. Pregunta el día y **el año de nacimiento en una sola fila**
      (24-12-2026: la etiqueta dice «Año de nacimiento», sin «(opcional)», para que no se parta a 390 px).
      Pon "Abuela Carmen", el día de hoy y 1949: el botón dice "Apuntar cumpleaños". En Inicio sale arriba
      con la edad, y **no** aparece además en la lista de planes de hoy. Apunta otro sin año de
      nacimiento: dice "Hoy es el cumple de X", sin edad. Los dos se ven en el calendario y se pueden abrir
      para corregirlos (editar la abuela de la demo, 22 de junio, conserva «cumple 68 años»); al eliminar,
      ofrece borrar solo ese año o la serie entera. **Las filas del bloque «Cumpleaños» del calendario
      miden 44 px** y el texto va a 12 px.
- [ ] Abajo del todo, el enlace a Ajustes (solo en móvil; en escritorio está en la barra
      lateral).
- [ ] **La fecha en la cabecera** (23-12-2026): la barra de arriba de Inicio dice «Miércoles, 17 de
      junio» (el de hoy) donde las demás pantallas dicen su nombre, **en gris y algo más pequeña que
      ellas** (no en el verde de marca), y la tarjeta ya no la repite. Al
      abrir la app no parpadea un «Inicio» que luego cambie. En escritorio igual.
- [ ] **Cabecera de la tarjeta** (24-12-2026). **Una sola línea**: el saludo y, a su derecha, el
      tiempo de hoy (`🌧️ 🌡18°/14° · 💧57 % · 16–19 h`), también en el móvil y también con «Buenas
      noches». Sin ciudad, solo el saludo. En escritorio, la línea `Siguiente: Dentista · 17:15 · en
      2 h 15 min` va a continuación, como siempre. **El `+` no está aquí**, sino en el rótulo de
      «Esta semana».
- [ ] **«Siguiente» en el móvil** (24-12-2026): no hay línea de «Siguiente» en la cabecera; el plan
      resaltado (el próximo) dice debajo de su título `Siguiente · en 2 h 15 min`. Con un plan en
      marcha dice `Ahora` en su fila. Con todos los planes terminados no sale nada.
- [ ] **Filas compactas en el móvil** (24-12-2026): cada plan es una sola línea, con quien lo tiene
      (si alguien) **a la derecha** del título; las cosas de la compra y las tareas de «Lo demás por
      hacer» miden lo mismo que su círculo (unos 44 px), sin relleno de más. Con 10 cosas apuntadas
      y la lista desplegada la pantalla sigue siendo manejable. En escritorio nada ha cambiado: el
      chip sigue bajo el título y las filas conservan su aire.
- [ ] **El `+` de la cabecera de la tarjeta de hoy** (arriba a la derecha, en la línea del saludo; no en «Esta semana») abre «¿Qué quieres apuntar?» con un plan y una tarea, **sin la
      compra** (se apunta con el `+` de «Listas de casa»). Cada fila abre su formulario sin salir de Inicio y lo guardado aparece en la
      tarjeta: el plan de hoy (y pasa a ser el siguiente si es el próximo), la tarea con fecha de
      hoy en «Tareas de hoy». «Listas de casa» no lleva «Ir a Listas». El botón atrás del móvil cierra el formulario y no saca de Inicio.
- [ ] **«Esta semana» arranca en hoy**: hoy marcado, y su detalle sin los planes, las tareas ni los cumpleaños
      de la tarjeta de arriba (sí el tiempo, un festivo o quien falte). A 390 px no sale la línea «El tiempo de…,
      la ciudad de la casa · Se cambia en Ajustes → Casa», ni ahí ni en el sheet del tiempo de hoy; en escritorio, sí.
- [ ] **La semana de Inicio** (24-12-2026). Justo bajo la tarjeta del día, «Esta semana»: siete días
      desde hoy con su número, el tiempo y los puntos de quién tiene algo, y debajo el detalle de
      **mañana** (a cualquier hora). Tocar otro día cambia el detalle; un plan se abre en edición.
      No hay cajas «Mañana», «Próximos días» ni «Próxima semana». A 390 px la tira no desborda y las
      celdas miden 44 px. El rótulo del día elegido lleva un filete debajo que lo separa de lo que se toca.
- [ ] **Un día sin planes ni tareas en escritorio**: la columna dice «Planes de hoy», el mensaje va centrado con el
      corazón grande y «Apuntar un plan» abre el formulario. En el móvil, una sola fila y sin enlace.
- [ ] **La tarjeta de hoy es blanca y compacta.** Saludo en pequeño con el tiempo a su lado si hay
      ciudad, sin casita ni saludo grande. «Lo demás por hacer» dice «18 jun», no «06/18».
- [ ] **La compra se ve sin desplegar.** Salen las tres primeras cosas de la cesta principal, con su
      check, y un botón «Ver todas las listas ⌄» que las abre todas. Marcar una sin
      abrir nada la quita. Con pocas cosas y una sola lista, no hay pliegue.
- [ ] **Una sola superficie.** Planes, tareas y menú comparten recuadro con líneas entre ellos, sin
      cajas dentro de cajas. En escritorio van en tres columnas del mismo ancho; a 1023 px, apilados.

## 4. Calendario

> Rehecho entero el 25 y el 26 de agosto de 2026. Lo que había aquí antes describía la
> pantalla vieja —una tira de siete días, un selector `Agenda | Mes`, las puntas del mes
> en blanco— y mandaba comprobar justo lo contrario de lo que hay.
>
> Automatizado en `e2e/escritorio.spec.ts`: las tres vistas de escritorio, que un título
> escrito en la celda del mes abre su evento, la franja de una ausencia y el nombre de un
> festivo (con y sin nombre propio). Lo de aquí es lo que hay que mirar con los ojos.

### El formulario de un plan

- [ ] **Notas y Listas, igual** (24-12-2026): en Notas, **fijar es una chincheta a la derecha del
      título** (se rellena y se pone verde si está fijada; la nota fijada sube arriba del todo). En
      Listas, **dictar productos es un micro en la fila del buscador y el `+`**, sin texto; sigue
      abriendo el dictado.
- [ ] **Sin filas de sobra** (24-12-2026): el **micro está a la derecha del título**, no en una fila propia
      (solo al crear un plan, y solo si el navegador sabe dictar), y el **aviso es una campana al final de
      la fila de la hora**. Tocar la campana abre el selector del sistema con «Sin aviso» y las cuatro
      antelaciones; con una elegida, la campana se pone verde y **debajo sale una línea** (`30 minutos
      antes · Le llega a quien…`). Con «todo el día», o siendo un cumpleaños, no hay campana. Mirarlo en
      un móvil real, **sobre todo en iPhone**, donde el selector es el del sistema; y que el campo de la
      hora no quede estrecho con la campana al lado.

### Las vistas

- [ ] En móvil hay cuatro pestañas: **Agenda, Día, Semana y Mes**. En escritorio, tres:
      **Día, Semana y Mes** (la agenda no está: para eso está el mes con sus títulos).
- [ ] **El escritorio abre en Mes y el móvil en Semana.** La semana, en los dos, **empieza hoy**: un
      miércoles, la primera columna es el miércoles y no hay lunes ni martes; un domingo siguen
      siendo siete días. Las flechas pasan de siete en siete, «Hoy» aparece al irse de ahí y
      vuelve a empezar hoy, y al entrar en Semana desde el mes arranca en el día elegido.
      Apuntar algo para dentro de tres semanas la lleva hasta ese día. En escritorio, igual (24-12-2026).
- [ ] **El selector de vista del móvil está en la cabecera de la app**, a la derecha de «Calendario»
      (24-12-2026), y no en la fila del mes: ahí caben el título entero («24 – 30 jun»), las flechas,
      «Hoy» y el `+`. Abre Agenda, Día, Semana y Mes sin recortarse. En escritorio siguen siendo
      tres pastillas en la fila del mes.
- [ ] Cambiar de vista en el móvil no cambia la del escritorio, ni al revés: son dos
      estados separados. Se comprueba estrechando y ensanchando la ventana.
- [ ] La cabecera dice dónde estás según la vista: el mes en Mes, el día entero en Día
      («Miércoles, 26 de agosto») y el tramo en Semana («24 – 30 de agosto»; si
      el tramo cruza de mes, el extremo de la izquierda lleva también el suyo).
- [ ] Las flechas recorren lo que se está viendo: meses en Mes, semanas en Semana y días
      en Día.
- [ ] El `+` de la cabecera crea un evento para el día elegido.
- [ ] **En móvil las franjas del eje (Día y Semana) miden 88 px como mínimo** (media hora, 44),
      así que el día no entra entero y la página se desliza hacia abajo hasta la noche. En
      escritorio sí entra entero (28 px). Pulsar una franja de otro día apunta en ese día y a esa
      hora, sin correr la semana.
- [ ] **En móvil, cada plan del eje se toca entero**: ninguno baja de 44×44, dos que no caben uno
      debajo de otro se reparten el ancho y los de todo el día son botones de 44 px. Tocar el
      borde de un plan lo edita; tocar un píxel fuera apunta en ese hueco. *Automatizado en
      `e2e/movil.spec.ts` (un cuarto de hora, seguidos, a la vez y de todo el día). Sin resolver:
      tres o más a la vez en la semana quedan por debajo de 44 de ancho.*

### La rejilla del mes

- [ ] **Las puntas se pintan, rellenas en gris y con el número tenue.** Si el mes empieza
      en martes, el lunes de esa fila es el 31 del anterior y se ve, para que la semana no
      quede cortada. No son botones y no enseñan nada de lo que pasa ese día.
- [ ] Los fines de semana y los festivos llevan **trama diagonal**, la misma para los dos:
      dicen lo mismo, que ese día no se trabaja.
- [ ] En escritorio la rejilla se ve como una rejilla, con sus líneas. En móvil no hay
      líneas: es la misma cuadrícula sin el dibujo.
- [ ] En escritorio, los títulos de los eventos se escriben dentro de la celda y **se
      pueden pulsar** para abrirlos. En móvil, en su lugar van los recuentos: «● 2» planes y
      «□ 2» tareas pendientes, en tinta, y el tiempo al pie de la celda.
- [ ] **El caso de referencia, en un teléfono de verdad** (27-12-2026): Carlos de vacaciones del 15
      al 21 de junio y María descansa el 17 y el 18 (en la suite, `e2e/calendario-ausencias.spec.ts`).
      El 17 enseña dos líneas bajo el número, **continua** la de Carlos y **discontinua** la de María,
      «● 2», «□ 2» y el tiempo, sin pisarse; las líneas se distinguen a simple vista, también con el
      brillo bajo. Lo que hay que mirar con el aparato es eso: a 4 px de alto, la discontinua es lo que
      más depende de la pantalla.
- [ ] Al tocar un día de la **última semana** del mes, la pantalla baja lo justo para que se vea el
      encabezado del detalle y sus primeras filas, y el mes no desaparece. Con «Reducir movimiento»
      activado, el salto es seco.
- [ ] Con VoiceOver o TalkBack, el día se lee «miércoles, 17 de junio, 2 planes, 2 tareas, Carlos de
      vacaciones, María descansa» y el tiempo.
- [ ] Un festivo escribe su nombre en la celda **solo si tiene uno propio** («Hispanidad»).
      Un festivo sin título no escribe «FESTIVO»: eso ya lo dice la trama.

### Vacaciones y descansos

- [ ] Se ven como una **línea justo debajo del número**, continua si son vacaciones y discontinua
      si es un descanso, redondeada solo en los extremos del tramo y sin cortes entre días. El
      color dice de quién es; la forma, qué es.
- [ ] **Cada una va a la misma altura todo su tramo**, aunque otro día entre o salga otra ausencia.
- [ ] Como mucho dos por celda; la tercera se cuenta en «+1» y el detalle del día las dice todas.
- [ ] En el detalle del día salen **las primeras**, una fila por ausencia con el nombre y las fechas
      enteras («Carlos · Vacaciones del 15 al 21 de junio»), y tocar la fila abre esa ausencia.
- [ ] El bloque «Vacaciones y descansos» dice el nombre de la persona y su estado:
      «de vacaciones hasta el 28 ago», «descansa hoy», «descansa del 3 al 4 sep».
- [ ] **El título no lleva número.** Contaba apuntes y no cosas que preparar.
- [ ] Con **dos o más ausencias de la misma persona**, cada una va en su pastilla y se
      dice entera —icono y verbo incluidos—, sin puntos volados sueltos entre ellas.
- [ ] **Todo se puede tocar** (24-12-2026): el título que pliega el bloque y cada pastilla miden
      44 px de alto, con el texto a 12 px, y el nombre de la persona queda a la altura de su primera
      pastilla. Lo mismo vale para el título de «Cumpleaños», que comparte componente.
- [ ] Una ausencia **que ya terminó** dice su rango («de vacaciones del 8 al 12 jun»), no
      «hasta el 12 jun»: eso es solo para la que está ocurriendo ahora. Míralo apuntando
      unas vacaciones que acabaran la semana pasada.
- [ ] Una ausencia de varios días sale **una vez** en el bloque, no una por día, y en la agenda
      va en su bloque «Vacaciones y descansos», no repetida en cada día: una línea por persona y
      una pastilla por periodo, con solo las fechas.
- [ ] Se editan desde ese bloque, desde el detalle del día, desde su franja en Semana y Día y
      desde la agenda.
- [ ] En **Semana** es una sola franja con un solo rótulo; si empezó antes o sigue después, ese
      lado va recto y con flecha. En el móvil, al deslizar la semana, el nombre sigue a la vista.
      En **Día** dice hasta cuándo («Carlos · Vacaciones hasta el 21 de junio»).
- [ ] El bloque solo anuncia ausencias del tramo que se está pintando: mirando agosto no
      aparece un descanso de septiembre.

### Día y Semana (el eje de horas)

- [ ] **Tocar el martes 23 en la Semana lo elige** (aro verde): el `+` propone el 23 y lo dice («Se apunta
      el martes 23 de junio»), y Día abre en el 23. Automatizado en `e2e/usabilidad.spec.ts`.
- [ ] **La cabecera del calendario (y en Semana la tira de los días) sigue a la vista** al bajar, a las 09:40
      y por la tarde. Automatizado en Chromium; **falta en Safari de iOS y en la TWA**, donde `sticky` y
      la barra del navegador se comportan distinto.
- [ ] «N tareas» en Día y Semana abre las de ese día; «Una tarea» en el alta abre la tarea con el día elegido.
- [ ] **Con dos tramos de lluvia** (8–9 y 17–19), Inicio, su detalle, el panel del mes y la línea de Día dicen los
      dos, y ninguno «sin detalle por horas aún»; ese aviso solo sale del cuarto día en adelante. Una banda
      con el mismo porcentaje en todas sus horas lo dice una vez («16–19 h · 57 %»). Automatizado en
      `e2e/usabilidad.spec.ts` y `e2e/tiempo.spec.ts` con una previsión de ejemplo; **falta con Open-Meteo real**.
- [ ] En el mes del móvil, la tarea es una casilla vacía y el plan un círculo; se distinguen sin mirar el color.
      **Mirarlo en un móvil real**: a 11 px depende de la densidad de la pantalla.

- [ ] **El día entra entero sin cortarse**: el alto de la hora se calcula para que quepa.
- [ ] El eje cubre de siete de la mañana a diez de la noche como mínimo, y se estira si
      hay algo antes o después.
- [ ] Lo que se solapa se reparte en columnas, sin taparse.
- [ ] Cada bloque dice el título y, debajo, la hora y de quién es. **También cuando el
      evento no tiene hora de fin**, que es el caso más común.
- [ ] La raya de la hora actual cruza el eje sin tachar los títulos.
- [ ] **Cada hora tiene su raya y se ve** (24-12-2026): en Día y en Semana, una línea fina pero
      visible entre hora y hora, que **sigue por el canal de la izquierda** con la etiqueta de la
      hora encima. En Día, el tiempo de cada hora queda en medio de su franja, entre dos rayas, y
      se entiende de un vistazo cuál es de cuál. A 390 px y en escritorio. La raya no tacha el texto
      de los planes de una hora (si se nota demasiado en uno, avisar).
- [ ] **En el móvil, la semana (y el día) se abre en la hora actual** (23-12-2026): a las 14:00 la
      página baja y la raya queda a media pantalla; a las 18:00 o más tarde, al final del eje con
      la raya a la vista y no detrás de la barra de abajo; por la mañana no se mueve. Mientras
      miras el calendario, el minuto que pasa no te devuelve a la raya. Comprobarlo con un móvil
      real, sobre todo en iPhone (Safari no tiene anclaje de scroll).
- [ ] Las ausencias y los festivos van arriba, fuera del eje: no ocupan horas.

### El tiempo

Automatizado en modo demo (`e2e/tiempo.spec.ts`, a 390 px) y la lectura de Open-Meteo con un
`fetch` simulado (`e2e/unit/tiempo.spec.ts`). **Lo que solo se ve con datos reales y sesión**:

- [ ] Con el SQL de `schema.sql` aplicado, Ajustes → Casa → Tiempo: buscar «Logroño», elegir
      la que sale con «Provincia de La Rioja, España» y que se guarde. Recargar y que siga.
- [ ] **Los dibujos se ven bien en tu móvil** (24-12-2026): mirar uno de niebla (sale `☁️`, no un
      cuadrado) y los de lluvia, nieve y tormenta en Android/iOS reales. Solo se han visto en un Windows
      11; si alguno sale raro, avisar. **En Agenda, el día y el tiempo van en una fila**: `17 MIÉ ☀️ 18/14°`
      (máxima y mínima), centrada en vertical con la hora y el título del evento; los títulos empiezan en el
      mismo sitio en todas las filas y los largos siguen cabiendo en dos líneas.
- [ ] En el calendario salen los chips en Agenda, Semana, Día, el panel del día **y en cada celda
      del mes** (en el móvil el dibujo y `máx/mín°` **abajo del todo**; en escritorio el número a la
      izquierda y el tiempo a su derecha, en la misma fila). Dejar el ratón sobre uno (escritorio) dice el
      estado con palabras. **La celda del mes no crece** ni tapa los puntos del día.
- [ ] **El tiempo en el mes, en una línea** (24-12-2026). **Móvil**: abajo del todo de cada celda,
      bajo los puntos, el dibujo y `máx/mín°` (`18/14°`); **sin porcentaje de lluvia** (está en el
      detalle del día al tocarlo). **Escritorio**: el número a la izquierda y, a su derecha en la misma
      fila, el dibujo y las temperaturas (`18/14°`; solo la máxima por debajo de 1280 px) y, desde 1280 px,
      la lluvia con su gota (`💧57`; el signo desde 1536 px; entre 1400 y 1439 px no se pinta). En los
      días con 20 % o más. Sin gota ni número en los días secos. Los números de todas las filas siguen
      alineados, con o sin tiempo, y no toca el número del día, los puntos ni los títulos. Mirar a mano a
      1280, 1440 y 1920 px que el tiempo no pisa el número en un día de lluvia.
- [ ] **La lluvia hora a hora en Semana** (23-12-2026): en los cuatro primeros días, una gota con el
      porcentaje en la esquina de arriba a la derecha de cada franja **en que llueve (20 % o más)**;
      las horas secas no llevan nada. En el móvil y en escritorio. Tocar donde hay un número abre el
      alta de esa hora. En Día no se repite (ahí va en el canal con todas las horas).
- [ ] **«Todo el día» se lee entero** en el eje de Semana y de Día (con algo sin hora en el día),
      sin «odo el día» y alineado a la derecha con las horas. A 390 px y en escritorio.
- [ ] **Hora a hora, hoy y los tres días siguientes**: la vista Día abre con «Por horas» desplegado y, bajo cada hora del eje, el
      dibujo, la temperatura y **el porcentaje de lluvia de las horas que tienen alguno** (en negrita y
      de marca donde llueve, apagado donde no); **una hora con 0 % no lleva gota ni número**, y su
      temperatura sigue en la misma vertical que las demás; en Semana, bajo cada uno de esos cuatro días, el
      porcentaje del día (`57 %`, también uno bajo, nunca `0 %`) y, si llueve, `16–19 h`, en la misma línea. El
      quinto día ya no lleva horas: el canal vuelve a su ancho de siempre y el porcentaje solo
      sale desde el 20 %. Contrastar un par de horas con otra aplicación del tiempo y comprobar
      que ningún `100 %` se corta por el borde de la pantalla.
- [ ] **El tiempo de hoy en su sheet** (27-12-2026), en un móvil de verdad: en Inicio, elegir el sábado
      en «Esta semana», bajar un poco y tocar el tiempo de la cabecera. Se abre «El tiempo de hoy» con la
      ciudad, «Máxima · Mínima», la lluvia por tramos y, si un plan con hora cae en un tramo, «…, a las
      18:30, coincide con la lluvia de 17 a 19 h». Al cerrarlo, **la página no se ha movido** y el sábado
      sigue elegido. «Ver por horas» abre Día de hoy con las horas desplegadas. *Automatizado en
      `e2e/usabilidad.spec.ts`, en modo demo; falta en Safari de iOS y en la TWA.*
- [ ] **Del detalle de la semana al calendario**: el pie dice «Ver el sábado 20 en el calendario» y abre
      Día en el 20; el `+` propone el 20; volver a Inicio por la barra deja el sábado elegido. Probar un
      día del mes siguiente y, a final de año, uno de enero. *Automatizado (también mes y año).*
- [ ] **Las cabeceras pegadas del calendario**, en Safari de iOS y en la TWA: en Semana, bajar a la tarde
      y deslizar el eje con inercia; el día, su tiempo corto y la casilla de tareas siguen **encima de su
      columna**, sin ir a saltos. Tocar un día abre su tiempo entero. En Día, «Por horas» sigue junto a la
      fecha al bajar. *La alineación está automatizada en Chromium; la inercia de iOS no.*
- [ ] **En un móvil de 360 o 375 px, la Semana enseña tres días enteros**, no dos. *Automatizado en
      `e2e/semana-movil.spec.ts`; falta mirarlo en un teléfono de verdad.*
- [ ] **El tiempo de un día, hora a hora**: tocar el jueves en la cabecera de la Semana abre su sheet con
      una tira de 7 a 21 h (hora, dibujo, grados y la lluvia si la hay; en azul desde el 40 %) que se desliza
      con el dedo. Hoy arranca en la hora en curso; del quinto día en adelante no hay tira. Probar el deslizamiento
      en Safari de iOS y en la TWA. *Automatizado en Chromium (`e2e/usabilidad.spec.ts`).*
- [ ] **«Posible lluvia» en Agenda**, con Open-Meteo de verdad: solo en los planes cuya hora pisa un
      tramo de las bandas de Día, nunca en un día sin horas (del cuarto en adelante).
: en cada columna, **el día y el número
      solos en su fila**; debajo, a la izquierda, **el dibujo y, a su derecha, las temperaturas, en la
      misma fila** (`⛅ 🌡18°/14°`), y debajo la lluvia (`57 % · 16–19 h`) **solo si la hay**: un día
      con 0 % no lleva gota ni número. En el móvil y en escritorio. Mirar a mano un día de invierno
      (`-5°/-8°`): la fila no se sale de su columna. **En Día**, la línea de arriba tampoco dice «0 % de
      lluvia» en un día seco, y **el canal de horas** alinea en vertical los dibujos, las temperaturas
      y las gotas, aunque unas horas digan `3 %` y otras `100 %`.
- [ ] **Se leen sin acercarse el móvil**: el dibujo grande, la máxima en tinta y negrita, la
      mínima más suave y, si va a llover, el porcentaje debajo (con horas, también el bajo; el 0 %, no). La fila de los días de la semana
      no empuja las horas fuera de la pantalla de forma rara.
- [ ] **Qué icono lleva cada número** (23-12-2026): la lluvia, una gota en todas partes (horas de
      Día, cabecera de Semana, línea de Día y celda del mes); la temperatura, un termómetro solo en
      la cabecera de Semana y en la línea de Día. Con un estado largo (`Chubascos de nieve`) la
      línea de Día se parte en dos y no se queda recortada.
- [ ] **Una cuenta que no es administrador** ve la ciudad sin botones y con el aviso.
- [ ] Una ciudad de otra zona horaria (Canarias): las fechas de los chips casan con los días.
- [ ] Sin conexión (modo avión) el calendario se pinta igual, sin chips y sin error.
- [ ] `GET /api/tiempo?lat=…&lon=…` con unas coordenadas que no son las de tu familia contesta
      403; sin sesión, la página de login (ver `pedirApi`); sin parámetros, 400.

### Lo de siempre

- [ ] Se puede crear, editar y borrar un evento; el borrado pide doble confirmación.
- [ ] Los eventos de los hijos usan su color.
- [ ] Un evento de todo el día no se desplaza de día.
- [ ] **Al editar unas vacaciones, la fecha de inicio no retrocede un día.** Falló solo
      contra Supabase, nunca en modo demo, así que esto hay que mirarlo con datos reales.
- [ ] En la agenda salen también las tareas que vencen, y se pueden marcar allí.
- [ ] Una tarea vencida antes de hoy aparece en el día de hoy marcada como «Atrasada».
- [ ] El buscador vive en la pestaña **Agenda** y solo aparece a partir de unos cuantos
      eventos (`MINIMO_PARA_BUSCAR`). Encuentra los pasados, no solo los del tramo
      pintado, y al vaciarlo se vuelve al día en el que estabas.
- [ ] Al apuntar un evento, el tipo se elige en un desplegable: Evento, Vacaciones,
      Descanso o Festivo. Los tres últimos ocupan días completos y piden fecha final; solo
      el evento exige título.

## 5. Tareas

- [ ] Se puede crear tarea.
- [ ] Se puede editar tarea.
- [ ] Se puede completar y descompletar.
- [ ] Se puede borrar con doble confirmación.
- [ ] Las prioridades se distinguen visualmente.
- [ ] **Prioridad y repetición son dos desplegables en una sola fila** (24-12-2026) en el formulario de la tarea, de
      44 px y sin desbordar a 390 px. Por defecto «Media» y «No se repite»; al elegir una repetición sale «Termina el»,
      y al volver a «No se repite» se va. En un móvil real, que el selector nativo se abre y se cierra bien.
- [ ] **Una tarea es una casilla cuadrada** en Inicio, Tareas y el calendario (vacía si falta, verde con tic
      si está hecha); tocar el título edita y tocar la casilla marca. Automatizado en `e2e/usabilidad.spec.ts`.
- [ ] Marcar una tarea con fecha distinta de hoy (la de mañana) pregunta **con su nombre y su fecha**
      desde Inicio, Tareas y la agenda; «Cancelar» la deja y confirmar la marca. Automatizado.
- [ ] Marcar «Dar la vitamina a Cris» (se repite cada día) dice «Hecha hoy · Próxima vez, mañana», y
      Deshacer devuelve la fecha. Automatizado en demo; **falta con datos reales** (`supabase-repos/tasks.ts`
      devuelve el resultado desde el 27-12-2026 y la suite no pasa por ahí).
- [ ] Al marcar una tarea sale el aviso "Hecho · Deshacer" y se va solo a los 6 s.
- [ ] Deshacer devuelve la tarea: la normal se desmarca y la que se repite recupera su fecha.
- [ ] Se puede asignar una tarea a un adulto o a un hijo, y el nombre sale en la lista.
- [ ] **El buscador de tareas está siempre** (también con ninguna tarea; 24-12-2026), dice `Buscar…` y filtra por título y notas. **Tareas, Listas, Notas, Documentos y Cumpleaños no llevan cuenta** («0 tareas de la familia», «6 listas de la familia»), ni en el móvil ni en escritorio:
      solo buscador (en Cumpleaños, desde tres) y el `+` a la derecha.

## 6. Listas

- [ ] Se muestran listas iniciales.
- [ ] Se puede crear lista.
- [ ] Se puede editar lista.
- [x] Se puede borrar lista: **pregunta en el propio sheet** y dice cuántos ítems se lleva
      —que se van con ella—; cancelar devuelve el formulario con el nombre puesto
      (automatizado en `e2e/runtime.spec.ts`: «borrar una lista pregunta cuánto se lleva
      por delante»).
- [ ] Se puede abrir detalle.
- [ ] **Se apunta desde la barra de arriba** (24-12-2026, entre la cabecera y la lista): escribir y pulsar Intro (o el `+`) lo mete en
      la lista, y el campo se queda vacío y con el foco para lo siguiente. Apunta tres
      cosas seguidas sin levantar las manos del teclado.
- [ ] Mientras se escribe salen las **coincidencias del historial** de toda la familia;
      con el campo vacío, no sale ninguna.
- [ ] Con el campo vacío, pulsar el `+` no apunta nada y el navegador dice que falta.
- [ ] **«Añadir a <lista>» lleva el micro en la fila del ítem**, a la derecha del campo (no debajo de las
      sugerencias), y solo si el navegador sabe dictar; al editar un ítem no hay micro.
- [ ] **Compartir es de todas las listas** (24-12-2026): en Listas, un botón en la fila del buscador, el micro y el `+`
      manda **lo que falta de todas** en un solo mensaje, cada lista bajo su nombre y separadas por una línea en
      blanco; las que están al día no salen. Dentro de una lista **ya no hay** botón de compartir. Solo aparece
      si el navegador sabe compartir (móvil) y hay algo pendiente. En un móvil real: que el chat que se elige
      recibe el texto bien.
- [ ] Se puede editar ítem tocando su nombre (el sheet ya solo edita, no crea).
- [ ] Marcar un ítem lo baja al catálogo ("Apuntar de lo de siempre"), que sale abierto al entrar en la lista y se puede plegar a mano.
- [ ] En el catálogo el botón es un `+`, no un tic: vuelve a apuntar que hace falta.
- [ ] Se puede mover un ítem a otra lista; la lista en la que ya está no se ofrece.
- [ ] **Las unidades se cambian desde la propia fila**, con los botones de más y de menos,
      sin abrir nada: en el súper se toca con una mano.
- [ ] Un ítem nuevo arranca en 1, y en 1 no se escribe el número ni se ofrece el menos.
- [ ] El tope es 99: el botón de más se desactiva ahí.
- [ ] Lo que no cabe en un número («2 kg», «media docena») se sigue escribiendo en el
      nombre, que es donde tiene sentido leerlo.
- [ ] Se puede borrar ítem.

### 6.1 «Lo que falta» y la lluvia de hoy (27-12-2026)

> Automatizado en `e2e/lo-que-falta.spec.ts` (las 13 cosas en 6 listas de la demo, marcar y
> «Deshacer», unidades, renombrar, mover, el `+` de cada vista, la búsqueda, recarga y «atrás»,
> nombres largos y repetidos, sin listas y sin nada pendiente) y en `e2e/usabilidad.spec.ts`
> («la lluvia y los planes de hoy»). Lo de aquí es lo que solo dice un teléfono de verdad.

- [ ] En el súper, con una mano: marcar en «Lo que falta» y que el aviso de «Deshacer» no tape
      la fila siguiente.
- [ ] «Ver todo lo que falta» desde Inicio y el gesto de atrás de Android (o deslizar en iOS)
      vuelve a Inicio, no a «Por lista».
- [ ] La PWA instalada abre `/lists?vista=falta` tras cerrarla y volver (la vista sigue).
- [ ] La fila del tiempo de Inicio con una ciudad real de nombre largo y con el texto grande
      del sistema: la hora de «Coincide con…» no se corta.
- [ ] La cabecera de Semana con «18° · 💧57 %» en un móvil de 360 px: no pisa la casilla de
      las tareas, ni con un «100 %». *Automatizado a 360 y 375 px en `e2e/semana-movil.spec.ts`.*

## 7. Comidas

- [ ] Vista Hoy funciona.
- [ ] Vista Semana funciona. **En escritorio arranca hoy** (siete días desde hoy, no lunes-domingo), las
      flechas pasan de siete en siete y «Hoy» solo sale estando en otra semana (en el móvil, «Volver a hoy»).
      Las flechas son las mismas en los dos (`PasoDeSemana`): 44 px y sin pastilla gris, también en escritorio
      (lo mide `escritorio.spec.ts`).
- [ ] **Inicio**: el saludo va en verde de marca y negrita; con ciudad elegida, desde `sm` dice la ciudad a su lado.
- [ ] Se puede crear comida. **Sin teclear nada, «Los que más repetís» es un desplegable** (veinte platos como máximo, sin
      chips a la vista) y elegir uno rellena «Plato»; al escribir, vuelve el catálogo en chips (`Ya lo habéis hecho (N)`).
- [ ] **En escritorio, el menú también sale en lista**: a la derecha de la rejilla a 1440 px, debajo a 1280. Platos
      enteros, «Sin menú» en los días vacíos, y tocar una comida la edita.
- [ ] Se puede editar comida.
- [ ] Se puede borrar comida.
- [ ] Fecha por defecto usa fecha local.
- [ ] No se crean duplicados por familia, fecha y slot.
- [ ] Si un slot ya existe, el comportamiento de actualización queda claro.
- [ ] Ajustes → Comidas: apagar una franja la quita de la semana, de "Hoy", del menú de
      Inicio y del formulario. Encenderla otra vez devuelve lo que hubiera apuntado en ella.
- [ ] La última franja encendida no se puede apagar y la fila lo explica.
- [ ] Con varios móviles: el cambio se ve en el otro al recargar (es de la familia, no del
      dispositivo).
- [ ] Con una cuenta que no es admin de la familia, el interruptor da error al guardar (el
      mismo límite que renombrar la familia).
- [ ] Ajustes → Comidas: `Comedor` aparece **apagado** en una familia nueva, y encenderlo
      añade su fila justo detrás de `Comida`.
- [ ] Comedor y comida piden primero, segundo y postre; desayuno, merienda y cena, un
      plato solo. Automatizado en `e2e/runtime.spec.ts`, que además comprueba que cambiar
      a una franja sin platos vacía el segundo y el postre.
- [ ] Un día con comedor **y** comida en casa enseña las dos filas, no una.
- [ ] Los tres platos se leen en la tarjeta de la semana (escritorio), en la lista de hoy,
      en la fila de Inicio y en el sheet de copiar día.
- [ ] Copiar un día se lleva los tres platos, no solo el primero.

## 8. Documentos

- [ ] Se muestran documentos mock.
- [ ] Se puede crear documento mock.
- [ ] Se puede editar documento.
- [ ] Se puede borrar documento.
- [ ] Se puede asociar documento a familia o hijo.
- [ ] Filtros por categoría funcionan.
- [ ] **Solo se ofrecen las categorías que tienen algún documento**: guarda el primer
      papel de Mascotas y comprueba que la pastilla aparece; bórralo y comprueba que se va.
- [ ] Con documentos de una sola categoría no sale la tira de filtros: no filtraría nada.
- [ ] Si borras el último documento de la categoría que estás mirando, su pastilla sigue
      ahí (si no, la pantalla se queda vacía sin decir por qué).
- [ ] Las once categorías siguen estando **al guardar un documento**, tengan papeles o no.
- [ ] La fila de filtros se reparte en varias líneas y no se arrastra, ni en móvil ni en escritorio.
- [ ] Cada categoría enseña su icono en el filtro, en el chip de la tarjeta y en el sheet.
- [ ] El buscador filtra por nombre y descripción, y manda sobre la categoría abierta.
- [ ] Un documento con caducidad la enseña en su tarjeta: ámbar dentro de 30 días, rojo si ya pasó.
- [ ] Solo se aceptan PDF, JPG y PNG.
- [ ] Archivo inválido muestra error.
- [ ] Archivo mayor de 20 MB muestra error.
- [ ] Queda claro que en demo no se sube contenido real.
- [ ] En demo, el sheet **no** ofrece "Conectar Google Drive" (no hay a qué conectarse).

### 8.1 Google Drive — solo con credenciales reales

> Estado (27-08-2026): desplegado y en uso. Conectar y subir funcionan. **Sin
> comprobar todavía**: abrir desde una segunda cuenta sin Drive conectado, y subir un
> archivo de 10-15 MB. Son los dos puntos marcados en negrita más abajo.

Esto no lo cubre Playwright y no puede: la suite corre en modo demo forzado y sin
credenciales, así que el viaje a Google no se puede automatizar. Es la parte que hay
que recorrer a mano, y **contra el build servido** (`npm run build && npm run start`),
no contra `npm run dev`: la CSP no sirve lo mismo en los dos.

Hace falta un segundo usuario en la misma familia para probar lo que importa de
verdad, que es que el otro vea el documento sin conectar nada.

- [ ] Sin Drive conectado, el sheet de crear enseña "Conectar Google Drive" en el
      hueco del selector de archivo, y el botón de guardar está apagado.
- [ ] Al conectar, Google pide permiso **solo** para "ver y gestionar los archivos
      de Drive que abras o crees con esta app" (eso es `drive.file`). Si pide más,
      parar: el scope está mal.
- [ ] Al volver, `/docs` dice que se conectó y el sheet ya deja elegir archivo.
- [ ] Subir un PDF pequeño: aparece en la lista y en el Drive del que sube, dentro
      de una carpeta llamada **Farpi**.
- [ ] **Subir uno grande, de 10-15 MB.** Es la comprobación que justifica que la
      subida vaya directa del navegador a Google: por el servidor no cabría.
- [ ] Abrirlo desde **la otra cuenta** de la familia, que no tiene Drive conectado:
      se abre igual y en ningún momento se le pide nada.
- [ ] La otra cuenta borra el documento: solo le sale **«Quitar de Farpi»**. Desaparece de la
      lista y el archivo **sigue** en el Drive del dueño.
- [ ] El dueño borra uno suyo con **«Eliminar también de mi Google Drive»**: desaparece de la
      lista y el archivo está en la **papelera** de su Drive, no borrado para siempre.
- [ ] Una llamada directa a `DELETE /api/documents/<id>?archivo=1` desde la cuenta que no es
      dueña devuelve 403 y no toca nada.
- [ ] Quitar de la familia a quien subió un documento: la familia ya no puede abrirlo («ya no
      está en la familia») y la ficha se puede quitar. Volver a invitarle **no** lo reactiva.
- [ ] En Ajustes → Cuenta y seguridad, la tarjeta de Google Drive dice con qué correo
      está conectado. A la otra cuenta, que no ha conectado nada, **no le sale**.
- [ ] Desconectar desde Ajustes. Los archivos siguen en el Drive del dueño.
- [ ] Con la conexión deshecha, la otra cuenta intenta abrir un documento: el aviso
      **nombra al dueño** y dice que tiene que volver a conectar. Que no diga solo
      "no se pudo abrir": así no se sabe a quién avisar.
- [ ] Volver a conectar: los mismos documentos se abren otra vez, sin resubir nada.
- [ ] Borrar a mano el archivo desde el Drive del dueño: el aviso es **distinto**
      («ya no está en el Drive de…»), no el de reconectar.
- [ ] En Ajustes, al abrir a un miembro que ha subido documentos, sale el aviso con
      el recuento antes de poder quitarlo de la familia.
- [ ] Con `npm run start`, recorrer las rutas escuchando `securitypolicyviolation`:
      la subida a `www.googleapis.com` no debe disparar ninguna.

## 8b. Notas

- [ ] Se muestran las cuatro notas mock, y las dos fijadas (Wifi y Teléfonos) van arriba.
- [ ] El cuerpo se lee **desde la tarjeta**, con sus saltos de línea, sin abrir nada.
- [ ] Se puede crear, editar y borrar una nota, y aparece sin recargar.
- [ ] Una nota sin contenido vale; una sin título, no (el botón se queda apagado).
- [ ] El buscador encuentra por título y por cuerpo, sin tildes y sin mayúsculas.
- [ ] Marcar «Arriba del todo» la sube; desmarcarla la devuelve a su sitio por fecha.
- [ ] Una nota muy larga se corta a seis líneas en la tarjeta y se lee entera al abrirla.
- [ ] En escritorio las tarjetas van en rejilla (dos desde `lg`, tres desde `xl`) y una
      nota corta no se estira hasta el alto de la más larga de su fila.

## 8c. Finanzas

Los datos de demo están sembrados en junio de 2026, así que el mes en curso arranca sin
apuntes: para ver los sembrados hay que ir hacia atrás con la flecha. **Los fijos sí
se ven desde el primer momento**, en cualquier mes, porque no dependen de él.

**Fijos**

El alta consecutiva, la edición, los fallos y reintentos, el doble envío, la persistencia,
el idioma y los controles a 390 px están automatizados en `e2e/fijos.spec.ts`.

- [ ] Se ven dos bloques —«Entra al mes» y «Sale al mes»— con las dos nóminas y los
      cuatro recibos de demo, cada uno con su total, y abajo «Para el mes».
- [ ] Añadir un gasto fijo baja «Para el mes» y, al volver a «Este mes», baja también
      «queda», sin recargar.
- [ ] El título indica si es un ingreso o gasto nuevo y solo aparecen nombre e importe.
      «Más opciones» muestra el tipo, icono y persona actuales y permite cambiarlos al abrir.
- [ ] «Guardar y añadir otro» mantiene el formulario abierto, confirma qué se guardó y deja
      nombre, importe e icono limpios, con el foco en nombre. Conserva tipo y persona. Si falla
      el guardado, mantiene todos los campos para reintentar sin duplicar.
- [ ] Guardar con el botón principal o con Enter cierra el formulario. Al editar no aparece
      «Guardar y añadir otro» y cambiar solo el importe conserva icono y persona.
- [ ] Los iconos de gasto son **23** (14-09-2026), en filas de 8, 8 y 7: 🔌 para
      suministros, 📶 para el teléfono, 🧹 para limpieza, 🔁 para suscripciones, y 🏛️ y ⚽
      nuevos. No están 💡, 💧, 🔥, 📱, 🌐 ni 💳. 🧹 sale también en las partidas.
- [ ] Un fijo **que ya tenga uno de los seis retirados** sigue enseñándolo en su fila; al
      abrirlo para editarlo el selector no marca ninguno, y guardar sin tocar el icono lo
      deja como estaba. Es lo esperado, no un fallo.
- [ ] Cambiar de «Entra» a «Sale» dentro del sheet cambia los iconos que se ofrecen y el
      texto del botón, y el fijo salta de bloque al guardarlo.
- [ ] Un fijo con persona pinta su punto de color y su nombre; sin persona no pinta nada.
- [ ] El sheet **no pide fecha ni mes**, explica que los meses cerrados conservan sus
      importes y remite a «Este mes» para ajustar un único mes.
- [ ] Un mes cerrado conserva sus fijos y «Para el mes» aunque cambie después el importe
      habitual en «Fijos»; el mes abierto refleja el cambio.
- [ ] Borrar todos los fijos deja «Este mes» enseñando lo gastado (no «queda»), con el pie
      que invita a ponerlos; volver a poner uno devuelve la cuenta completa.

**El mes**

- [ ] Arriba se lee la cuenta entera: ingresos fijos, gastos fijos, «Para el mes», lo
      apuntado y **cuánto queda**. Los números cuadran con los de la pestaña Fijos.
- [ ] Gastar más de lo que hay deja «queda» en rojo y con la etiqueta «de más este mes»,
      y el importe se enseña **en positivo** (no «−120 € de más»).
- [ ] La pestaña se llama **«Fijos»** y tiene tres bloques: entra, sale y se reparte
      en. Las partidas se crean y se editan ahí.
- [ ] El botón de alta está **arriba a la derecha**, como en el resto de la app, y no
      flotando abajo. Crea lo de la pestaña que se esté mirando.
- [ ] Las cuatro pestañas **se ven enteras a 390 px, sin arrastrar** (14-09-2026): son
      una barra segmentada que ocupa el ancho. Si alguna se sale o queda recortada, se ha
      tocado el reparto. En escritorio la barra **no se estira**: se queda a su tamaño.
- [ ] Se llaman **«Este mes», «Evolución», «Fijos» y «Presupuestos»** (14-09-2026) y la
      barra es un **segmentado**: canal gris, la activa como una tarjeta blanca con
      sombra. Los cuatro rótulos van **en tinta** — si los tres apagados salen en gris se
      ha vuelto a meter `muted` sobre `surface`, que no llega a 4,5:1.
- [ ] **Las partidas salen plegadas** (14-09-2026), con su número en el título, y debajo
      se ve el día a día sin bajar. Se abren tocando el título, siguen abiertas al cambiar
      de mes y vuelven a plegarse al salir de Finanzas y entrar otra vez.
- [ ] **Todos los importes llevan sus dos decimales** (14-09-2026): «400,00 €», no
      «400 €». Se mira en columna —la cuenta del mes, las partidas, el día a día—, que es
      donde se nota. Las dos excepciones a propósito: los rótulos de dentro de los
      gráficos de Evolución, redondeados al euro, y «Como mucho 1.000.000 €» del validador.
- [ ] La ruta es **`/finances`** (14-09-2026), y **`/finanzas` sigue funcionando**: entrar
      por la vieja lleva a la nueva con un 308. Se comprueba contra `npm run start`, no
      contra el dev server.
- [ ] **El día a día va por días**, con el rótulo de cada uno y lo que se fue ese día, y
      «Hoy» y «Ayer» por su nombre. La fila **no repite** la fecha del rótulo.
- [ ] **Buscar** (a partir de tres apuntes, arriba junto al `+`): escribir algo del mes de
      junio estando en septiembre lo encuentra igual, la respuesta empieza por la cifra y
      lo encontrado sale agrupado por su mes. Mientras se busca, la cuenta del mes y las
      partidas no están; al vaciar el campo vuelven.
- [ ] Buscar el **nombre de una partida** («coche») encuentra sus gastos aunque no lo
      lleven escrito.
- [ ] Apuntar dos veces lo mismo hace que a la tercera salga en **«Lo de siempre»**, y
      tocarlo escribe el texto **y elige su partida**. Lo que no cambia es lo que viene
      puesto en un apunte nuevo: «Sin partida».
- [ ] Un presupuesto **aceptado** ofrece «Apuntar el gasto»: abre el apunte con el importe
      y el trabajo escritos, y al guardarlo lleva al mes en el que ha caído. Sin aceptar,
      el enlace no está.

**Estadísticas** (fue «Resumen», «Cómo vamos» y, unas horas, «Evolución»)

- [ ] Los bloques van **de lo ancho a lo estrecho** (14-09-2026): primero los del año
      —las cifras, en qué se va, lo que más se repite—, luego «Cómo van los meses», y al
      final los del mes que se esté mirando. Si alternan escalas, se ha movido alguno.
- [ ] **La cabecera del año** abre la pestaña con tres cifras, no con un gráfico, y dice
      **sobre cuántos meses** está hecha la media. Lo que queda tiene que ser lo que ha
      entrado menos lo que ha salido, al céntimo.
- [ ] **«En qué se va» del año** suma todos los meses: el alquiler de ahí es la suma de
      los de cada mes, no el de uno. Y su total cuadra con «ha salido» de la cabecera.
- [ ] **«Lo que más se repite»** solo sale si hay algún concepto apuntado dos veces o más
      —en la demo no hay ninguno, así que el bloque no está, y es correcto—. Ordena por lo
      que suma, no por veces.
- [ ] **La línea de «Queda»** cruza el gráfico de los meses con un punto por mes, en
      tinta, y la leyenda dice las tres series. Si algún mes está en rojo, aparece la línea
      del cero y el punto cae por debajo.
- [ ] **Un mes cerrado y vacío no sale** (14-09-2026): ni barra a cero en «Cómo van los
      meses» ni un mes de más en el «Sobre N meses» de la cabecera. Se comprueba mirando
      que N es igual al número de barras del gráfico. Si ese mes tiene apuntes, **sí sale**
      —con lo apuntado—, que es lo que evita esconder gastos reales.

- [ ] **La letra se lee**: el texto de Finanzas va a 13 px, no a 11. Si algo se ve
      diminuto es que se ha colado un `text-[11px]` nuevo.

- [ ] La pestaña se llama **«Evolución»** y tiene hasta **cuatro bloques**, en este
      orden: cómo va el mes, cómo van los meses, en qué se va y de cada 100 € que entran.
- [ ] **«Cómo va el mes»** solo sale mirando el mes en curso: dice «A día N llevas X. A
      estas alturas sueles llevar Y», dibuja dos líneas —la de este mes cortada en hoy,
      con su punto, y la de siempre en gris punteado— y lleva leyenda, que es el único
      gráfico de la app que la necesita porque es el único con dos series.
      Yendo a un mes pasado, **el bloque desaparece**.
- [ ] **«De cada 100 € que entran»**: en septiembre, «Entran 3.130 € y se queda el 70 %»,
      la barra en dos trozos y debajo «Gastos fijos 935,90 € · 30 %» y «Queda 2.194,10 €
      · 70 %». Los trozos de gasto se distinguen por **claridad**, no por tono.
- [ ] «Cómo van los meses» enseña jun, jul, ago y sep, **mires el mes que mires**: la
      serie no sigue al selector. El mes que se está mirando va en negrita.
- [ ] «Ver los números» abre la tabla, y junio dice 3.250 € / −1.162,35 € / 2.087,65 €.
- [ ] Encima de las barras se lee la media de lo que queda al mes. Hay **dos barras por
      mes** —lo que entra en verde y lo que sale en salmón— con **lo que quedó escrito
      encima** de cada par, su leyenda debajo y el mes que se mira sobre un fondo crema.
- [ ] **Las barras se ven verdes**, no negras: si salen negras es que algún `var()` del
      SVG se armó con una plantilla y Tailwind se comió la variable (03-09-2026).
- [ ] Con todos los meses en positivo **no queda medio dibujo en blanco** bajo la línea
      del cero.
- [ ] **Ningún bloque lleva pie**: «de dónde sale» se fue el 03-09-2026 porque repetía
      el desglose de la tarjeta de «Este mes».
- [ ] «En qué se va» y el desglose **sí** siguen al mes que se mira, y lo dicen en el
      título. Arriba se lee «Se han ido 291,45 €».
- [ ] «En qué se va» enseña un **anillo** y debajo la lista. Los trozos van de mayor a
      menor y el anillo los pinta del mismo tono **cada vez más claro**: si alguno sale de
      otro color, se le ha vuelto a dar identidad propia a una partida.
- [ ] **Los gastos fijos están dentro** (04-09-2026). En junio: Alquiler 760 € (65 %),
      Casa, Compra, Coche, Luz y gas, Internet y **Sin partida**, y arriba «Se han ido
      1.162,35 €». Si dice 291,45 €, los fijos han vuelto a quedarse fuera.
- [ ] En septiembre, sin nada apuntado, **tampoco está vacío**: salen los cuatro recibos
      y «Se han ido 935,90 €».
- [ ] Cada fila dice **cuánto ha cambiado** en su propio renglón y con palabras: «24 % más
      que en junio». Apuntando 100 € en la Compra de julio sale eso mismo, porque en junio
      fueron 80,55 €. En junio **no sale ninguna variación**: mayo no existe, y `null` no
      es «+100 %». **Nunca hay dos porcentajes seguidos en una fila.**
- [ ] Si alguna partida se pasa más veces de las que no, al pie se lee «X se pasó 3 de
      los últimos 4 meses». Con un solo mes no se dice nada, por muy pasado que esté.
- [ ] Todas las barras son del mismo color: si alguna sale de otro, algo ha vuelto a
      darle identidad a una partida.
- [ ] **«Ingresos fijos» y «Gastos fijos» salen plegados** y al tocarlos enseñan sus líneas
      con emoji, nombre e importe, con el mismo signo que el total y sumando exactamente
      lo que este dice. Los dos van por su lado, y los apuntados **no** se abren: sus
      líneas son «El día a día», que está más abajo en la misma pantalla.
- [ ] Las líneas son las **de ese mes**: en septiembre salen los cuatro recibos —con el
      seguro del coche—, y en junio solo tres, con el alquiler a 760 € y sin seguro. Si
      junio enseña los de hoy, se ha vuelto a leer la plantilla viva.
- [ ] **Ajustar un fijo en un mes** (05-09-2026): en el mes en curso, tocar «Alquiler»
      dentro del desglose abre «Alquiler en septiembre» con 780 escrito. Poner 800 y
      guardar baja la cuenta a **−955,90 €** y la fila pasa a decir **«suele ser −780 €»**.
      En «Fijos» el alquiler **sigue en 780 €**: si ha subido a 800, se ha vuelto a
      editar la referencia desde el mes.
- [ ] Volver a abrirlo y pulsar **«Volver a los 780 €»** deja la cuenta en −935,90 € y
      quita el «suele ser». Y el ajuste es **de su mes**: el mes siguiente no lo hereda.
- [ ] Desde ese mismo sheet, **«Cambiar cuánto es cada mes»** abre el sheet del fijo con
      780 escrito; guardarlo con 900 sí mueve la referencia y todos los meses abiertos.
- [ ] En un mes **cerrado** no se toca nada: las líneas se leen y no abren ningún sheet.
- [ ] Se ven las partidas de demo (Compra, Coche, Casa) con su límite, también las que no
      tienen ni un gasto ese mes.
- [ ] Apuntar un gasto mueve la barra y el «Quedan X» de su partida, y la cuenta de
      arriba, sin recargar.
- [ ] **Tocar una partida la abre** y enseña sus líneas —fecha, concepto, quién y
      cuánto—, que suman exactamente lo que dice su cifra. Tocar una línea abre ese
      apunte; «Editar partida» abre la partida. Una partida sin gastos se abre y
      dice «nada apuntado en esta partida».
- [ ] El importe entiende `24,90`, `24.90`, `1.234,56` y `24,90 €`, y se guarda exacto:
      la fila y la partida dicen el mismo número.
- [ ] Un importe imposible (`gratis`, `0`, dos millones) no deja guardar y el mensaje
      distingue «no se entiende» de «como mucho un millón».
- [ ] El formulario empieza por importe y permite guardar sin concepto ni partida. Los
      atajos habituales aparecen antes del concepto, sin escoger ninguno al abrir. Elegir
      uno rellena concepto y partida y lleva el foco al importe (`e2e/apuntes.spec.ts`).
- [ ] El resumen de partida, fecha y persona se puede abrir y volver a plegar conservando
      lo elegido. Al editar o apuntar en otro mes empieza abierto; reabrir un alta limpia los
      campos. Una fecha vacía despliega los detalles para corregirla sin perder el borrador.
- [ ] Pasarse de la partida lo dice **con palabras** («Te has pasado por 40 €»), no solo con
      el rojo, y la barra no se sale de la tarjeta.
- [ ] Un gasto sin partida se puede apuntar y no cuenta para ninguna. **Debajo de la
      lista ya no hay nota** que lo diga (04-09-2026): sale como «Sin partida» en «en qué
      se va», que es donde el dato sirve para algo.
- [ ] Elegir quién lo pagó pinta su punto de color y su nombre en la fila, y suma en el
      reparto de arriba. Sin elegir a nadie sale como «De casa».
- [ ] Borrar una partida **no borra sus apuntes**: siguen en la lista, sin categoría.
      Lo avisa el diálogo de confirmación (08-09-2026), no la letra pequeña del
      formulario, que se fue con él.
- [ ] Las flechas cambian de mes y el mes vacío lo dice. **No hay ningún «Volver a este
      mes»** (03-09-2026): se vuelve con la flecha, que es por donde se vino.
- [ ] Un apunte nuevo mirando un mes pasado nace el día 1 de ese mes, no hoy.

**Ingresos apuntados**

- [ ] Elegir «Apuntar un ingreso» en el sheet **hace desaparecer** el campo de la partida (no lo deja
      apagado), y el botón pasa a decir «Apuntar ingreso».
- [ ] El ingreso sale en la lista con un `+` delante y en verde, y **no** mueve ninguna
      barra de partida.
- [ ] Sube «queda» y aparece como línea propia («Ingresos apuntados») en la cuenta de
      arriba; **no** aparece en el reparto de quién pagó.
- [ ] Editar un gasto que tenía partida y pasarlo a ingreso la suelta: al volver a
      abrirlo sigue como ingreso y sin partida, y la barra de aquella partida ha bajado.

**Los meses cerrados** (02-09-2026). En demo, junio y julio vienen ya cerrados con otras
cifras —en junio el alquiler eran 760 € y la compra 350— y agosto lo cierra la app sola al
arrancar. Es lo que hace que se pueda ver la diferencia sin esperar un mes.

- [ ] Ir tres meses atrás (junio): la tarjeta dice **«Mes cerrado»** y los fijos son los de
      entonces (−870,90 €), no los de hoy (−935,90 €).
- [ ] La partida de la compra en junio se mide contra **350 €**, no contra los 400 de hoy.
- [ ] Cambiar el alquiler en «Fijos» mueve **este mes al momento** y **no toca** junio.
- [ ] En un mes cerrado **sí se puede apuntar** —el botón está—, y lo apuntado cae en ese
      mes sin mover sus fijos congelados. Lo que no se puede es crear ni editar partidas:
      no hay enlace de «Nueva partida», y una partida se abre —enseña sus líneas— pero
      dentro no ofrece «Editar partida».
- [ ] En un mes **pasado que nunca se cerró** tampoco hay «Nueva partida» (03-09-2026):
      crearla no le pondría nada a ese mes, nace en la plantilla de hoy.
- [ ] En el mes en curso, «+ Nueva partida» **abre el sheet ahí mismo** y no salta a «Lo
      fijo» (03-09-2026). Al crearla se ve en la lista de partidas sin cambiar de
      pestaña, y también está en «Fijos», porque una partida es de la plantilla.
- [ ] En el mes en curso, «Cerrar mes» abre un **diálogo** (03-09-2026) que dice qué se
      guarda y que el día 1 se cierra solo; «Cancelar» y la ✕ no hacen nada. Tras
      confirmarlo, cambiar el alquiler en «Fijos» ya no mueve este mes.
- [ ] Los tres **parecen botones** (04-09-2026): fondo, borde y su icono, no texto verde
      centrado. No van a todo lo ancho. **«Cerrar mes» va en ámbar** y los otros dos en
      crema: el rojo es solo del diálogo de «Poner el mes a cero», que es el que borra.
- [ ] **Debajo de esos botones no hay letra pequeña**: lo que explicaban vive ahora en
      el diálogo.
- [ ] Los tres botones del mes —cerrar, deshacer, poner a cero— están **debajo de la
      tarjeta del mes**, no al final de la pantalla.
- [ ] En un mes pasado cerrado sale **«Poner el mes a cero»**: su diálogo avisa de que
      lo apuntado no se toca y su botón va en rojo. Después el
      mes dice «de este mes no se guardó ningún fijo ni ninguna partida», los apuntes que
      tuviera siguen ahí y **al recargar sigue a cero** (no lo vuelve a cerrar la app).
- [ ] Un mes que aún no ha llegado y **vacío** sale a cero y sin partidas. «Ver las
      cuentas de octubre» abre la previsión, que habla en condicional («quedaría ese
      mes»); al cambiar de mes vuelve a estar cerrada.
- [ ] Y sale «Reabrir mes», que deshace el cierre. En un mes que ya terminó **no aparece
      ninguno de los dos botones**.
- [ ] Agosto sale como cerrado aunque no esté sembrado: lo cierra la app al abrirse.

**Apuntar lo que va a llegar** (04-09-2026)

- [ ] En el mes que viene **hay `+`** y se puede apuntar un gasto. Al guardarlo, la
      tarjeta deja de decir «aún no ha empezado» y pasa a «apuntado para ese mes» con el
      importe; el día a día lo enseña. Lo que sigue sin salir es «Cerrar mes».
- [ ] Con las cuentas pedidas, ese gasto **entra en lo que quedaría** (2.194,10 − lo
      apuntado) y su partida, si tiene, mueve la barra.
- [ ] El hueco del día a día en ese mes **invita**: «Nada apuntado todavía» y «Apunta lo
      que ya sabes que va a llegar: el seguro, la matrícula, el IBI».

**El selector de mes** (04-09-2026)

- [ ] Arriba de la tarjeta hay **dos flechas y el nombre del mes**, y el nombre **se toca
      y despliega la lista**. Las dos cosas, como en el calendario.
- [ ] Las flechas **no se mueven de sitio** al cambiar de mes, por largo que sea el
      nombre: se puede dar cinco veces seguidas sin volver a buscarlas.
- [ ] La lista se cierra tocando fuera y con Escape, y tocando una flecha con la lista
      abierta **no se dispara la flecha**.
- [ ] En la lista, el mes de hoy lleva un **«hoy»** escrito y el que se mira va en verde.
      «Septiembre 2026 hoy» **cabe en un renglón**.
- [ ] La lista llega por detrás hasta junio (el mes más viejo con datos de la demo) y
      **no más**, y por delante hasta tres meses después del de hoy.
- [ ] Apuntando un gasto con fecha de dentro de seis meses (editando la fecha en el
      sheet), ese mes **aparece en la lista**: ninguno con algo se queda inalcanzable.
- [ ] **Las flechas sí pasan de ahí**: desde el último de la lista, la flecha sigue
      llevando al siguiente. Son «el de al lado», no la lista.
- [ ] Borrar una partida y mirar un mes cerrado que la tenía: **sigue saliendo con su
      nombre y su límite**, y sus gastos pasan a contarse en «sin partida».

**Presupuestos pedidos**

- [ ] Los tres de «Cambiar la caldera» salen juntos, de más barato a más caro, y el de
      Clima Ruiz lleva «Más barato».
- [ ] Aceptar uno deja el grupo en «Decidido» y retira la marca del más barato.
- [ ] Descartar uno lo deja en gris y deja de poder ser el más barato.
- [ ] Apuntar otro con el mismo título —escrito con otras mayúsculas o tildes— cae en el
      mismo grupo, y el título ya usado se ofrece bajo el campo.
- [ ] Un precio con fecha pasada dice «Caducó el…» y **no** se esconde.
- [ ] **El alta**: «Cuánto» y «Cómo está» (un desplegable: Pedido, Aceptado, Descartado) van en la misma fila; «El precio
      vale hasta» va debajo, solo. Lo elegido en «Cómo está» se guarda.

## 8d. Cumpleaños

> La pantalla `/birthdays`, que vive dentro de «Más». Los repartos por meses y la
> ventana de doce meses están cubiertos por unitarios en `e2e/unit/birthdays.spec.ts`;
> lo de aquí es lo que hay que ver con la app delante.

- [ ] La cabecera dice «N cumpleaños en los próximos doce meses». La ventana son
      **364 días** (`DIAS_LISTA_CUMPLES`): alguien que cumplió hace un mes no sale, y el
      mismo nombre no aparece dos veces.
- [ ] Van **repartidos por meses**, con el mes de título. El año solo se escribe cuando
      no es el de hoy: en septiembre, «Septiembre» es este y «Septiembre 2027» el de
      dentro de un año.
- [ ] Cada fila dice **cuándo, quién y qué edad**: «Hoy», «Mañana» o «Jue 4 sep» a la
      izquierda, el nombre en tinta y «cumple 8 años» a la derecha. De quien no se sabe
      el año de nacimiento no se escribe edad.
- [ ] **Ni pastilla de color ni punto** delante del nombre (14-09-2026): en una columna
      donde todas las filas son una persona, el color no distingue nada y casi todos
      salen iguales. El color de cada uno sigue donde sirve, en Inicio y en la agenda.
- [ ] **Los dos orígenes se ven igual.** Ponle a un hijo la fecha de nacimiento en
      Ajustes y apunta el de la abuela con el `+`: las dos filas se leen igual, sin decir
      de dónde sale cada una.
- [ ] **Pero llevan a sitios distintos.** La del cumpleaños apuntado abre aquí mismo el
      sheet del calendario; la de quien es de la casa lleva a Ajustes
      (`?seccion=familia`), que es donde vive la fecha de nacimiento. Esta segunda es un
      **enlace de verdad**: se puede abrir en otra pestaña.
- [ ] El `+` dice «Apuntar un cumpleaños» y solo sirve para **los de fuera**. A quien
      vive en casa no se le apunta: se le pone la fecha de nacimiento en su ficha.
- [ ] Editar cambia **el cumpleaños de este año**, como en el calendario. Borrar sí
      pregunta por la serie entera.
- [ ] **El buscador aparece a partir de tres** cumpleaños (`MINIMO_PARA_BUSCAR`). Busca
      solo por nombre y **sin tildes**; buscando se siguen viendo los meses, porque lo
      que se quiere saber de un nombre es cuándo cae.
- [ ] Con un término que no está: «Sin coincidencias», con el texto buscado. Sin ningún
      cumpleaños en toda la ventana: la tarta y «Sin cumpleaños».
- [ ] Las filas se tocan cómodas: 44 px de alto, no 40.

## 9. Ajustes - familias

> Automatizado en `e2e/escritorio.spec.ts`: que a 1440 px las secciones sean la columna
> de la izquierda, a la altura del contenido y pegadas al bajar, y que a 1023 px esa
> columna **no** se cuele y mande el índice de secciones, que es lo que hay por debajo
> de `lg` desde el 09-09-2026.

- [ ] Con las cinco secciones (fuera de modo demo) la fila de móvil envuelve a dos
      líneas y no se arrastra; la activa se lee en verde clarito y las demás, en gris.
- [ ] Se puede editar nombre de familia.
- [ ] Se puede crear nueva familia.
- [ ] Nueva familia crea adulto admin inicial.
- [ ] Se puede cambiar familia activa.
- [ ] Recargar conserva familia activa.
- [ ] Datos de una familia no aparecen en otra.
- [x] Se puede eliminar una familia creada de más (automatizado en `e2e/smoke.spec.ts`:
      se crea, se borra y la app salta sola a la que queda). El sheet **pregunta**: dice
      lo que se lleva por delante, y cancelar devuelve el formulario.
- [ ] Con una sola familia, el sheet no ofrece eliminar y explica por qué.
- [ ] Con credenciales reales: quien no es admin de esa familia no puede cerrarla.

## 10. Ajustes - miembros e invitaciones

- [ ] Miembros e invitaciones aparecen separados.
- [ ] Se puede invitar por email.
- [ ] Al abrir el enlace de invitación sin sesión, sale «Vas a entrar en Farpi como» con el
      correo invitado, y solo se entra al pulsar «Entrar». «No soy yo» lleva al login.
- [ ] La undécima invitación del mismo día da el aviso de «muchas invitaciones hoy», también
      después de cancelar o borrar las anteriores.
- [ ] Se puede cancelar invitación.
- [ ] Se puede editar miembro.
- [ ] Se puede quitar miembro.
- [ ] Revisar regla de último admin antes de producción.

## 11. Ajustes - hijos y otros adultos

Los dos bloques son la misma tabla (`children`, con `kind`), así que lo de abajo se
comprueba en los dos.

- [ ] Se puede añadir hijo.
- [ ] Fecha de nacimiento puede quedar vacía si el modelo lo permite.
- [ ] Se puede editar hijo.
- [ ] Se puede borrar hijo: la píldora «Eliminar» de la cabecera **pregunta** en el sheet
      —y desaparece mientras pregunta— y el diálogo dice que lo suyo no se borra.
- [ ] Al borrar hijo, eventos relacionados pasan a sin hijo.
- [ ] Al borrar hijo, documentos relacionados pasan a sin hijo.

Y de los adultos sin cuenta, que es lo que la 018 añadió. El alta y que salgan en
«asignar a» están automatizados en `e2e/runtime.spec.ts` («un adulto sin cuenta se da
de alta en Ajustes y se puede asignar»); el resto, a mano:

- [ ] «Adultos sin cuenta» sale entre «Adultos con cuenta» e «Hijos», dentro del bloque
      «Personas» y con su propio botón. El vacío dice «Aún no hay adultos sin cuenta».
- [ ] Se puede añadir un adulto sin correo, con nombre y color.
- [ ] El sheet avisa de que no entra en la app ni recibe invitación.
- [ ] Sale en «asignar a» con los adultos, no al final con los hijos.
- [ ] No aparece en la lista de Hijos ni cuenta como hijo en la tarjeta de la familia.
- [ ] Se puede editar y borrar, y al borrarlo lo suyo queda sin asignar.
- [ ] Un adulto sin cuenta no recibe invitación ni puede iniciar sesión.

## 11.1 Copia de seguridad

Lo automatiza `e2e/runtime.spec.ts`, que descarga las dos (cifrada y sin cifrar), descifra
la cifrada y comprueba que una clave equivocada no la abre; el cifrado tiene sus unitarios en
`e2e/unit/copia-cifrada.spec.ts`. Lo que queda a mano es el navegador de verdad, porque las
descargas de un blob son de las cosas que cada uno hace a su manera:

- [ ] En Ajustes → Cuenta, «Preparar una copia» abre el sheet con todo marcado y **cifrada**
      elegida.
- [ ] El resumen cambia al desmarcar una categoría, y no se puede descargar con la clave
      corta o sin repetir igual.
- [ ] La cifrada se llama `….cifrada.json` y abierta con un editor no se lee nada.
- [ ] `node scripts/descifrar-copia.mjs <archivo>` la abre con la clave, y con otra dice
      «La clave no es correcta o el archivo se ha modificado.».
- [ ] La sin cifrar avisa antes de descargar, y el recuento cuadra con lo que hay en la app.
- [ ] **En el iPhone, con Farpi instalado como PWA.** Es el caso que más falla: las
      descargas de blob dentro de una app instalada no se comportan como en Safari. Y el
      cifrado con 600.000 vueltas tiene que tardar poco en un móvil normal (medirlo).
- [ ] Abrir la sin cifrar y comprobar que **no** aparece `refresh_token`,
      `access_token`, `storage_connections` ni `endpoint`.

## 11.2 Acciones que no tienen vuelta atrás (con credenciales reales, en una cuenta de prueba)

El modo demo no enseña la tarjeta de borrar la cuenta ni la de avisos, así que esto solo se
puede mirar contra Supabase, **con una cuenta y una familia creadas para la prueba**, nunca
con la de la familia real.

- [ ] Borrar la cuenta enseña antes qué pasa con cada familia (se borra, sales, o bloquea),
      cuántos documentos hay en tu Drive y que no se puede deshacer.
- [ ] Siendo el único admin de una familia con más gente, no deja seguir y dice por qué.
- [ ] El botón no hace nada hasta escribir el correo de la cuenta; con otro, «no coincide».
- [ ] Tras borrar, la sesión se cierra y el correo ya no entra.
- [ ] Cerrar una familia nombra la familia en el botón de confirmar.
- [ ] «Ocultar lo que dicen» en los avisos: la prueba llega como «Tienes un recordatorio de
      Farpi», sin emoji, y tocarla abre la app. Al apagarlo vuelve a decir lo que hay.
- [ ] Cerrar sesión sin red (modo avión): dice que la sesión sigue abierta y deja reintentar;
      con red vuelve, cierra y lleva a la portada.
- [ ] Con dos pestañas abiertas, cerrar sesión en una manda la otra a la portada.
- [ ] Tras cerrar sesión, `caches.keys()` no tiene `farpi-paginas-*` con contenido y en
      `localStorage` no queda `farpi_active_family`.
- [ ] Cerrar sesión **sin red** con avisos activados: al volver la red, ese móvil ya no recibe el
      resumen de la mañana de esa cuenta.
- [ ] Borrar la cuenta con Drive conectado: en «Terceros con acceso a tu cuenta» de Google ya no
      aparece Farpi.

## 11.3 Términos y alta (28-12-2026)

La puerta se ve en la demo (la suite lo hace con `farpi_demo_terminos`); el alta y la
invitación solo con credenciales reales, en una cuenta de prueba.

- [ ] Registrarse con correo: el aviso enlaza Términos y Privacidad (se abren en otra pestaña y
      el formulario sigue relleno), la casilla de 18 años sale sin marcar y sin ella no se crea
      la cuenta. Creada, entrar **no** vuelve a pedir los Términos.
- [ ] Entrar con Google por primera vez: sale la pantalla de los Términos antes de la app.
- [ ] Una cuenta de antes del cambio: sale la pantalla una vez, y después ya no.
- [ ] Abrir una invitación con una cuenta nueva: antes de entrar sale «Antes de entrar en la
      familia», sin el nombre de la familia; al aceptar se entra en ella.
- [ ] En la pantalla, «Cerrar sesión» saca a la portada y «Borrar tu cuenta» abre la página.
- [ ] Un miembro que no es admin no ve la lista de invitaciones de Ajustes → Familia.
- [ ] Las tres páginas legales se abren sin sesión, a 390 px, con el índice funcionando.

## 12. Reset demo

- [ ] Reset pide confirmación.
- [ ] Tras confirmar, vuelve estado inicial.
- [ ] No quedan sheets abiertos ni estados raros.

## 12b. Portada pública (`/`)

> Automatizado: `e2e/smoke.spec.ts` comprueba que los botones están y que las capturas
> cargan de verdad (una imagen rota no da error en el navegador);
> `e2e/escritorio.spec.ts`, que a 1440 px la captura va a la derecha del titular y que
> a 1023 px pasa debajo, con acceso al registro en ambos casos; y
> `e2e/unit/portada-textos.spec.ts`, que ningún texto lleva guion largo ni «hogar» y que
> los títulos van sin punto. Lo de aquí es lo que hay que mirar con ojos.

- [ ] **Entrar funciona desde la portada**. El botón de la cabecera abre `/auth/login`.
      En el formulario de la portada, la pestaña «Entrar» permite acceder con correo y
      contraseña, y con Google.
- [ ] **Entrar vuelve a donde ibas** (27-12-2026): sin sesión, abrir `/lists?vista=falta`;
      el login lleva `?next=` y, al entrar con contraseña y con Google, se llega a «Lo que
      falta», no a Inicio. Con la sesión ya abierta, `/auth/login?next=%2Flists` lleva a
      Listas. La redirección del proxy está comprobada sin sesión contra un servidor local, y
      las reglas, en `e2e/unit/validators.spec.ts` («la vuelta tras entrar»). Entrar de verdad
      no se puede probar en la suite.
- [ ] La pestaña "Crear cuenta" crece a cuatro campos sin romper la columna.
- [ ] **El formulario, con credenciales reales**, porque la suite no lo ve: en modo demo
      `AuthCard` pinta "Modo local activo" y `e2e/movil.spec.ts` mide ese cartel. Las dos
      pestañas, el ojo de la contraseña y "Recuperar contraseña" miden 44 px o más (el ojo
      era un icono de 15×15 hasta el 28-09-2026), y el botón de Entrar **se pulsa con el
      formulario vacío** y dice qué falta: el navegador lo del campo vacío y la
      contraseña corta, la tarjeta el nombre en blanco y las contraseñas distintas. Se
      mide sin enviar nada: ninguno de esos casos llega a Supabase.
- [ ] En móvil «Crear mi familia» lleva al título «Crea tu cuenta» y a los primeros
      campos del formulario. Comprobar que se puede llegar al botón con el teclado abierto.
- [ ] Los titulares y el texto de Omar salen en **Fraunces** (una serifa), y el resto en
      Nunito. Si salen en Georgia o en la letra del sistema, la fuente no ha cargado.
- [ ] En una pestaña clara y otra oscura se distingue la ventana amarilla de la casa
      del favicon a 16 px. Revisar también el icono a 32 px.
- [ ] «Ver las pantallas» lleva a «Vista previa» en móvil. Al alternar entre Hoy, Compra y
      Calendario se ve la captura elegida y el pie que la describe. En un portátil de
      1366 × 768 px se lee el pie sin bajar.
- [ ] Tocar la captura o «Ampliar» abre la vista elegida. En móvil se puede recorrer
      la imagen en ambos ejes sin desplazar la portada. Al cerrar con la X, Escape o
      Atrás se conserva la selección y el foco vuelve al botón que abrió el panel.
- [ ] El pie lleva **Privacidad, Términos y Borrar la cuenta**, y el tercero abre
      `/borrar-cuenta` sin sesión.
- [ ] **Al cerrar la interfaz de la app**, actualizar las capturas con
      `node scripts/gen-capturas.mjs` y comprobar los pies y los textos alternativos
      de `textos.ts` contra las nuevas imágenes.
- [ ] «Descárgala en Google Play» abre la ficha de Farpi desde el pie de `#entrar`.
- [ ] **Cómo se ve el enlace al compartirlo.** Mandarse `https://www.farpi.app` por
      WhatsApp o Telegram y comprobar que sale la imagen grande con el titular. Si se
      toca el titular o `og.png`, hay que volver a mirarlo: esas plataformas cachean la
      previsualización durante días.

## 13. Responsive

- [ ] Sheets caben en móvil pequeño.
- [ ] Sheets tienen scroll interno.
- [ ] Botones principales son accesibles.
- [ ] El teclado no tapa campos críticos.

### Escritorio, desde 1024 px

> Automatizado en `e2e/escritorio.spec.ts`: la barra lateral a 1440 px, los siete días de
> Comidas sin arrastrar la rejilla, y que a 1023 px siga mandando la barra de abajo. Lo de
> aquí necesita un monitor de verdad.

- [ ] La barra lateral se ve entera sin scroll propio en una pantalla de portátil.
- [ ] La sección donde estás se distingue de un vistazo en la barra lateral.
- [ ] Al abrir un sheet, el velo cubre también la barra lateral.
- [ ] La cabecera de arriba no se solapa con la barra lateral.
- [ ] En Comidas, las siete columnas se leen sin apretarse demasiado a 1024 px justos.
- [ ] En un monitor grande (2560 px) la rejilla de Comidas no queda desproporcionada.
- [ ] En Tareas, dos columnas de pendientes y el recuento arriba ocupando el ancho.
- [ ] En Listas, el índice en rejilla; al abrir una lista, más ancha pero aún en columna.
- [ ] En Documentos, la rejilla de tarjetas y los filtros sin arrastrar y sin ninguno
      colgando solo en una segunda línea.
- [ ] En el calendario, las vistas Día y Semana enseñan el día entero sin cortarlo, y la
      rejilla del mes se ve con sus líneas.
- [ ] Ajustes se pone de pie (02-09-2026): las cinco secciones son una columna de 13 rem
      a la izquierda, con su icono, y el contenido ocupa el resto hasta `lg:max-w-5xl`.
      La columna queda **pegada** al bajar (`lg:sticky lg:top-6`) y la sección activa se
      marca como en la barra lateral: fondo verde muy claro y letra verde oscura, no
      verde macizo. Por debajo de `lg` no se ve esa columna, sino el índice de móvil.

## 14. Persistencia

- [ ] Crear datos y recargar mantiene cambios.
- [ ] Cambiar de familia conserva datos por familia.
- [ ] Reset limpia `localStorage` correctamente.

## 15. Supabase aislado

> Esta lista está **automatizada** en `scripts/validate-rls.mjs`, que la recorre con
> sesiones de usuario reales y crea y borra sus propios usuarios y familias de
> prueba. Ejecutarlo (`node scripts/validate-rls.mjs`) es más fiable que ir a mano, y
> es lo que pide `CLAUDE.md` después de tocar el esquema, una policy o una RPC. La
> última pasada fue de **206/206** (30-09-2026).
> Lo de abajo queda como referencia de qué cubre.

- [ ] `supabase/schema.sql` aplicado (sustituye a las 21 migraciones desde el 26-08-2026).
- [ ] Tablas, índices y triggers existen.
- [ ] RLS está activado en tablas privadas.
- [ ] RPC `create_family_with_admin` crea familia y miembro admin.
- [ ] RPC `update_family_member_profile`: uno mismo edita su nombre y color; un admin edita a otro de su familia; alguien de fuera no puede.
- [ ] Quitar a un miembro **pregunta** en el sheet: dice que pierde el acceso, que su
      cuenta no se toca y que lo suyo queda sin asignar. Si subió documentos, el diálogo
      cuenta cuántos y avisa de que dejarán de abrirse (ese aviso ya no vive en el
      formulario).
- [ ] RPC `remove_family_member` no permite borrar al último admin.
- [ ] RPC `update_family_member_role` no permite degradar al último admin.
- [ ] RPC `accept_family_invite` acepta una invitación pendiente del email autenticado.
- [ ] Usuario A no puede leer datos de familia B.
- [ ] Usuario B no puede leer datos de familia A.
- [ ] Miembro no admin no puede gestionar miembros ni invitaciones.
- [ ] Trigger rechaza `list_item` con `family_id` y `list_id` de familias distintas.
- [ ] Trigger rechaza `event` con `child_id` de otra familia.
- [ ] Trigger rechaza `document` con `child_id` de otra familia.
- [ ] Trigger rechaza `task` con `child_id` de otra familia.
- [ ] Trigger rechaza `task` con `member_id` de otra familia.
- [ ] `events.kind` solo acepta `evento`, `vacaciones`, `descanso` y `festivo`, y los tres
      últimos exigen día completo y fecha final.
- [ ] `list_items.quantity` solo acepta de 1 a 99.
- [x] ~~Bucket `documents`~~: **borrado el 27-08-2026**. No hay Storage que comprobar;
      los archivos viven en el Google Drive de quien los sube y los sirve Farpi por
      `/api/documents/[id]/file`. Lo que lo cubre ahora son las dos comprobaciones de
      aquí abajo.
- [ ] **`storage_connections`: nadie la lee por PostgREST, ni su propia fila.** Es la
      comprobación que no puede fallar: dentro hay tokens de Google Drive, y la CSP
      no para un XSS en línea.
- [ ] `documents.storage_provider` solo acepta `google_drive`, y por defecto es eso.
- [ ] Resultados documentados en `docs/supabase-validation.md`.
