/** Listas: la pantalla de todas, una lista abierta y sus sheets. */
export const listas = {
  /** Lo que se dice de un ítem en su fila, en la lista y en la búsqueda que cruza todas. */
  fila: {
    apuntarQueHaceFalta: (texto: string) => `Apuntar que hace falta ${texto}`,
    yaTeneis: (texto: string) => `Ya tenéis ${texto}, quitar de lo que falta`,
    quitarUnidad: (texto: string) => `Quitar una unidad de ${texto}`,
    anadirUnidad: (texto: string) => `Añadir una unidad de ${texto}`,
    abrirLista: (nombre: string) => `Abrir ${nombre}`,
  },

  vista: {
    // Corto a propósito: en un móvil de 390 px, junto a tres botones (dictar, compartir y el `+`), hasta
    // «Buscar en 19 ítems…» se cortaba a media palabra. Que busca en todas lo dice el `aria-label`.
    buscarEnTodas: 'Buscar…',
    buscarEnTodasAria: 'Buscar ítems en todas las listas',
    nuevaLista: 'Nueva lista',
    compartir: 'Compartir lo que falta de todas las listas',
    compartirTitulo: 'Lo que falta',
    sinCoincidencias: 'Sin coincidencias',
    ningunItem: (busqueda: string) => `Ningún ítem coincide con «${busqueda}»`,
    resultados: (n: number) => (n === 1 ? '1 resultado' : `${n} resultados`),
    sinListas: 'Sin listas todavía',
    /**
     * Las dos vistas (27-12-2026): las tarjetas de cada lista, o todo lo que falta de una vez, agrupado por lista.
     * El selector va bajo el buscador, con el estilo de las pastillas de la agenda.
     */
    comoVer: 'Cómo ver las listas',
    porLista: 'Por lista',
    loQueFalta: 'Lo que falta',
    /** El `+` en «Lo que falta»: apunta algo y deja elegir en qué lista. En «Por lista» sigue siendo `nuevaLista`. */
    apuntarQueFalta: 'Apuntar algo que falta',
    buscarEnLoQueFalta: 'Buscar en lo que falta…',
    buscarEnLoQueFaltaAria: 'Buscar en lo que falta de todas las listas',
    /** Buscando en «Lo que falta»: dice que solo se mira lo pendiente (lo de siempre está en cada lista). */
    soloEnLoQueFalta: (n: number) => (n === 1 ? 'Solo en lo que falta: 1 resultado' : `Solo en lo que falta: ${n} resultados`),
    ningunoFalta: (busqueda: string) => `Nada de lo que falta coincide con «${busqueda}»`,
    noFaltaNada: 'No falta nada en casa',
    apuntarAlgo: 'Apuntar algo',
    /** La cabecera de cada grupo de «Lo que falta» abre su lista (y su «Lo de siempre»). */
    abrirLista: (nombre: string, n: number) => `Abrir la lista ${nombre}, ${n === 1 ? 'falta 1 cosa' : `faltan ${n} cosas`}`,
  },

  /** La tarjeta de una lista: lo que falta adelantado, o que está al día. */
  tarjeta: {
    alDia: 'Al día',
    /** `cosas` llega ya unido: «leche, pan, huevos…». */
    haceFalta: (cosas: string) => `Hace falta: ${cosas}`,
  },

  detalle: {
    volver: 'Volver a las listas',
    editarLista: (nombre: string) => `Editar la lista ${nombre}`,
    buscarEn: (n: number) => (n === 1 ? 'Buscar en 1 ítem…' : `Buscar en ${n} ítems…`),
    buscarAria: 'Buscar ítems en la lista',
    vacia: 'Esta lista está vacía',
    sinCoincidencias: 'Sin coincidencias',
    ningunItem: (busqueda: string) => `Ningún ítem coincide con «${busqueda}»`,
    haceFaltaAhora: 'Hace falta ahora',
    noFaltaNada: 'No falta nada de esta lista',
    loDeSiempre: 'Lo de siempre',
    ocultarLoDeSiempre: 'Ocultar lo de siempre',
    verLoDeSiempre: 'Ver lo de siempre',
    coincidencias: 'Coincidencias',
    apuntarAlgo: 'Apuntar algo…',
    apuntarAlgoEn: (nombre: string) => `Apuntar algo en ${nombre}`,
    apuntarEn: (nombre: string) => `Apuntar en ${nombre}`,
  },

  itemSheet: {
    anadirItem: 'Añadir ítem',
    editarItem: 'Editar ítem',
    anadir: 'Añadir',
    guardar: 'Guardar',
    eliminarItem: 'Eliminar ítem',
    confirmar: 'Confirmar',
    item: 'Ítem',
    ejemplo: 'Ej: Leche entera',
    coincidencias: 'Coincidencias',
    losQueMasApuntais: 'Los que más apuntáis',
    moverAOtraLista: 'Mover a otra lista',
    /** Apuntando desde «Lo que falta», donde no hay una lista abierta: a cuál va. */
    enQueLista: '¿En qué lista?',
  },

  /** Lo dictado, antes de guardarlo: qué se va a añadir y a qué lista. */
  dictado: {
    dictarCompra: 'Dictar compra',
    dictarProductos: 'Dictar productos',
    buscarEnTodas: 'Di los productos como al hablar: «Leche, pan y también huevos». Para los nuevos, puedes elegir una lista.',
    productoEnLista: (producto: string, lista: string) => `${producto} en ${lista}`,
    omitirProducto: 'Omitir este producto',
    listaParaNuevo: (producto: string) => `Lista para «${producto}»`,
    elegirLista: 'Elige una lista',
    totalPorAnadir: (n: number) => n === 1 ? '1 se añadirá' : `${n} se añadirán`,
    sinLista: (n: number) => `${n} sin lista`,
    omitidos: (n: number) => n === 1 ? '1 omitido' : `${n} omitidos`,
    productos: 'Productos',
    ejemploProductos: 'Ej. leche, pan y huevos',
    revisarProductos: 'Revisar productos',
    corregirProductos: 'Corregir lo dictado',
    productoPorLinea: 'Escribe un producto por línea',
    aplicarCorreccion: 'Aplicar corrección',
    escribirProductos: 'Escribe varios productos juntos o usa el micrófono del teclado.',
    revisar: (lista: string) => `Revisa lo dictado para «${lista}»`,
    listaNoDisponible: 'La lista ya no está disponible.',
    todoPendiente: (lista: string) => `Ya está todo pendiente en «${lista}».`,
    elegirPara: (texto: string) => `Producto para «${texto}»`,
    elegirProducto: 'Elige un producto',
    productosDeLaLista: 'Otros productos de la lista',
    anadirComoNuevo: (texto: string) => `Añadir «${texto}» como nuevo`,
    vuelveAHacerFalta: 'Vuelve a «Hace falta»',
    yaPendiente: 'Ya estaba pendiente',
    nuevo: 'Nuevo',
    confirmar: 'Confirmar',
    listo: 'Listo',
    seAnadiran: (n: number, lista: string | null) =>
      lista ? `Se añadirán ${n} a «${lista}»:` : `Se añadirán ${n}:`,
    anadirN: (n: number) => `Añadir ${n}`,
    descartar: 'Descartar',
  },

  listSheet: {
    eliminarLista: 'Eliminar lista',
    nuevaLista: 'Nueva lista',
    editarLista: 'Editar lista',
    siEliminar: 'Sí, eliminar la lista',
    crearLista: 'Crear lista',
    guardar: 'Guardar',
    /** La frase va partida por el nombre, que sale en negrita: antes, el nombre y después. */
    seBorraLaLista: 'Se borra la lista ',
    nombreEntreComillas: (nombre: string) => `«${nombre}»`,
    noSePuedeDeshacer: '. No se puede deshacer.',
    conElla: (n: number) =>
      n === 1
        ? 'Con ella se va el ítem que tiene apuntado, tanto lo que hace falta ahora como lo de siempre.'
        : `Con ella se van sus ${n} ítems, tanto lo que hace falta ahora como lo de siempre.`,
    nombre: 'Nombre',
    ejemplo: 'Ej: Compra del fin de semana',
    icono: 'Icono',
  },

  moverItem: {
    mover: (texto: string) => `Mover «${texto}»`,
    moverItem: 'Mover ítem',
    cancelar: 'Cancelar',
    sinDestino: 'No hay otra lista a la que moverlo. Crea una desde la pantalla de listas.',
  },
}
