/** Ajustes: el marco (pestañas, bloques, avisos de administrador) y lo que va dentro de cada pestaña. */
export const ajustes = {
  pestanas: {
    familia: 'Familia',
    casa: 'Casa',
    cuenta: 'Cuenta',
    sincronizacion: 'Sincronización',
    legal: 'Legal',
  },
  /** Lo que hay dentro de cada sección, bajo su nombre en el índice del móvil:
   * «Casa» no dice que ahí se elige la ciudad del tiempo, ni «Cuenta» que ahí se
   * prueban los avisos. */
  pestanasDetalle: {
    familia: 'Nombre, personas e invitaciones',
    casa: 'Franjas de comida y ciudad del tiempo',
    cuenta: 'Avisos y su prueba, idioma y copia',
    sincronizacion: 'Google Drive para los documentos',
    legal: 'Privacidad y condiciones',
  },
  seccionesDeAjustes: 'Secciones de ajustes',

  tuFamilia: 'Tu familia',
  soloAdminNombre: 'El nombre de la casa lo cambia un administrador.',
  /** La marca de la familia que se está mirando, en la lista de familias. */
  activa: 'activa',
  nombreDeLaFamilia: 'Nombre de la familia',
  crear: 'Crear',
  cancelar: 'Cancelar',
  nuevaFamilia: '+ Nueva familia',

  personas: 'Personas',
  adultos: (n: number) => (n === 1 ? '1 adulto' : `${n} adultos`),
  hijos: (n: number) => (n === 1 ? '1 hijo' : `${n} hijos`),
  invitaciones: (n: number) => (n === 1 ? '1 invitación' : `${n} invitaciones`),
  adultosConCuenta: 'Adultos con cuenta',
  soloAdminPersonas:
    'Invitar a alguien y cambiar quién es administrador son cosa de un administrador. Tu nombre y tu color sí los cambias tú.',
  adultosSinCuenta: 'Adultos sin cuenta',
  grupoHijos: 'Hijos',

  preferenciasDeLaCasa: 'Preferencias de la casa',
  franjasDeComida: 'Franjas de comida',
  soloAdminFranjas: 'Las franjas las decide un administrador, porque son las de toda la casa.',

  notificaciones: 'Notificaciones',

  idioma: {
    titulo: 'Idioma',
    /** Por qué cada uno elige el suyo: la cookie es de este móvil, no de la familia. */
    explicacion: 'Solo cambia en este dispositivo: cada persona de la casa elige el suyo.',
  },

  privacidad: 'Política de privacidad',
  terminos: 'Términos de servicio',
  paginaBorrarCuenta: 'Borrar tu cuenta',

  modoDemo: 'Modo demo',
  datosDePrueba: 'Los datos son de prueba y viven en este navegador.',
  confirmarReinicio: 'Confirmar reinicio',
  reiniciarDemo: 'Reiniciar datos de demo',

  /** La tarjeta de la familia y su sheet (renombrarla y cerrarla). */
  familia: {
    editar: 'Editar familia',
    eliminar: 'Eliminar familia',
    /** Nombra la familia: la acción y su destino en el mismo botón. */
    confirmarEliminar: (nombre: string) => `Sí, borrar «${nombre}» con todo`,
    guardar: 'Guardar',
    nombre: 'Nombre',
    nombreEjemplo: 'Ej: Familia de Omar, Sofía y Cris',
    /** La pregunta de borrar parte en tres: antes del nombre, el nombre en negrita y lo de después. */
    seBorra: 'Se borra ',
    nombreEntreComillas: (nombre: string) => `«${nombre}»`,
    conTodoLoSuyo: (contenido: string) => ` con todo lo suyo: ${contenido}.`,
    queEstaVacia: ', que está vacía.',
    /** Lo que se lleva por delante cerrarla (`selectFamilySummary`): cada parte entera y la «y» que cierra la lista. */
    resumen: {
      personas: (n: number) => (n === 1 ? '1 persona' : `${n} personas`),
      eventos: (n: number) => (n === 1 ? '1 evento' : `${n} eventos`),
      tareas: (n: number) => (n === 1 ? '1 tarea' : `${n} tareas`),
      listas: (n: number) => (n === 1 ? '1 lista' : `${n} listas`),
      comidas: (n: number) => (n === 1 ? '1 comida' : `${n} comidas`),
      documentos: (n: number) => (n === 1 ? '1 documento' : `${n} documentos`),
      y: 'y',
    },
    noSePuedeDeshacer: 'No se puede deshacer.',
    archivosEnDrive: 'Los archivos siguen en el Google Drive de quien los subió: lo que se borra aquí es su ficha.',
    unicaFamilia:
      'Esta es tu única familia, así que no se puede eliminar: Farpi siempre trabaja dentro de una. Crea otra antes, o borra tu cuenta para dejarlo todo.',
  },

  /** Los adultos con cuenta: la lista, las invitaciones y el sheet de invitar o editar. */
  miembros: {
    administrador: 'Administrador',
    miembro: 'Miembro',
    editarA: (nombre: string) => `Editar ${nombre}`,
    caducada: 'Caducada',
    pendiente: 'Pendiente',
    yaNoSePuedeAceptar: 'Ya no se puede aceptar: vuelve a invitar',
    invitacionEnviada: 'Invitación enviada',
    cancelarInvitacionA: (email: string) => `Cancelar invitación a ${email}`,
    invitarPersona: 'Invitar persona',

    quitarMiembro: 'Quitar miembro',
    editarMiembro: 'Editar miembro',
    confirmarQuitar: 'Sí, quitar de la familia',
    enviando: 'Enviando…',
    enviarInvitacion: 'Enviar invitación',
    guardar: 'Guardar',
    emailInvalido: 'Introduce un email válido.',
    nombreVacio: 'El nombre no puede estar vacío.',
    alMenosUnAdmin: 'La familia debe tener al menos un administrador.',
    noSeCambioElRol: 'No se pudo cambiar el rol.',
    /** Detrás del nombre en negrita. */
    dejaDeTenerAcceso:
      ' deja de tener acceso a esta familia. Su cuenta no se toca: puedes volver a invitarla cuando quieras.',
    loAsignadoAntes: 'Lo que tuviera asignado ',
    noSeBorra: 'no se borra',
    loAsignadoDespues: ': se queda en su sitio, sin nadie asignado.',
    /** Los documentos que subió, en tres trozos: antes de la negrita, la negrita y lo de después. */
    documentosAntes: (n: number) =>
      n === 1
        ? 'El documento que subió está en su Google Drive, así que '
        : `Los ${n} documentos que subió están en su Google Drive, así que `,
    documentosFuerte: 'dejarán de abrirse en Farpi',
    documentosDespues: '. La ficha se queda en Documentos y el archivo no se borra de su Drive, pero desde aquí ya no se puede abrir.',
    email: 'Email',
    emailEjemplo: 'correo@ejemplo.com',
    enModoDemo: 'En modo demo, la invitación no se envía. El email queda guardado como referencia.',
    nombre: 'Nombre',
    nombreVisible: 'Nombre visible',
    color: 'Color',
    colorExplicacion: 'Identifica a esta persona en el calendario y en los documentos.',
    rol: 'Rol',
    rolExplicacion: 'Los administradores gestionan miembros, invitaciones y ajustes de la familia.',
  },

  /** Hijos y adultos sin cuenta: la lista y su sheet. Lo que cambia según cuál es, por `hijo` y `adulto`. */
  personasSinCuenta: {
    edadEnMeses: (n: number) => (n === 1 ? '1 mes' : `${n} meses`),
    edadEnAnos: (n: number) => (n === 1 ? '1 año' : `${n} años`),
    formatoFecha: 'd MMM yyyy',
    hijo: {
      vacio: 'Aún no hay hijos',
      anadir: 'Añadir hijo',
      editar: 'Editar hijo',
      eliminar: 'Eliminar hijo',
      confirmar: 'Sí, eliminar al hijo',
      placeholder: 'Nombre del niño o niña',
      sinNombre: 'Nombre del hijo',
    },
    adulto: {
      vacio: 'Aún no hay adultos sin cuenta',
      anadir: 'Añadir adulto',
      editar: 'Editar adulto',
      eliminar: 'Eliminar adulto',
      confirmar: 'Sí, eliminar al adulto',
      placeholder: 'Abuela, tío, canguro…',
      sinNombre: 'Nombre del adulto',
    },
    eliminar: 'Eliminar',
    guardarCambios: 'Guardar cambios',
    /** Detrás del nombre en negrita. */
    dejaDeEstar: ' deja de estar en la familia y de poder elegirse al asignar nada.',
    loAsignadoAntes: 'Lo que tuviera asignado (eventos, tareas, documentos y apuntes de Finanzas) ',
    noSeBorra: 'no se borra',
    loAsignadoDespues: ': se queda en su sitio, sin nadie asignado.',
    explicacionAdulto:
      'No entra en la app ni recibe invitación: sirve para asignarle eventos, tareas y documentos. Para dar acceso a alguien, invítalo por correo desde Adultos.',
    nombre: 'Nombre',
    fechaDeNacimiento: 'Fecha de nacimiento',
    color: 'Color',
  },

  franjas: {
    quitarNoBorra: 'Quitar una no borra lo apuntado en ella: vuelve si la activas.',
    alMenosUna: 'Tiene que quedar al menos una franja',
  },

  /** La ciudad del tiempo, en la pestaña Casa (`TiempoCard`). */
  tiempo: {
    titulo: 'Tiempo',
    explicacion: 'El calendario enseña el tiempo de esta ciudad en los próximos días.',
    sinCiudad: 'Sin ciudad: el calendario no enseña el tiempo.',
    laCiudad: 'Ciudad elegida',
    cambiar: 'Cambiar ciudad',
    quitar: 'Quitar ciudad',
    campo: 'Ciudad',
    escribe: 'Escribe una ciudad',
    buscar: 'Buscar',
    buscando: 'Buscando…',
    sinResultados: 'No encontramos esa ciudad. Prueba con otro nombre.',
    noSePudoBuscar: 'No se pudo buscar ahora mismo. Inténtalo de nuevo en un rato.',
    soloAdmin: 'La ciudad del tiempo la decide un administrador, porque es la de toda la casa.',
    /** Quién pone el dato: la licencia lo pide. «Open-Meteo.com» va en medio, como enlace. */
    datosAntes: 'Previsión de ',
    datosDespues: ' (licencia CC BY 4.0). Las ciudades, de GeoNames.',
  },

  /** La tarjeta de avisos y los errores de `lib/push.ts` al activarlos. */
  recordatorios: {
    titulo: 'Recordatorios',
    explicacion: 'Avisos de eventos y tareas de la familia en este dispositivo.',
    /** Las instrucciones del iPhone, partidas por los dos nombres de botón de Safari. */
    iosAntes: 'Para recibir avisos en el iPhone, añade Farpi a la pantalla de inicio: toca ',
    iosCompartir: 'Compartir',
    iosEntre: ' y luego ',
    iosAnadirAInicio: 'Añadir a pantalla de inicio',
    iosDespues: '. Abre la app desde ahí y vuelve a estos ajustes.',
    noAdmite: 'Tu navegador no admite notificaciones.',
    proximamente: 'Estarán disponibles próximamente.',
    bloqueadas: 'Has bloqueado las notificaciones. Actívalas desde los ajustes del navegador para este sitio.',
    guardando: 'Guardando…',
    desactivar: 'Desactivar notificaciones',
    activar: 'Activar notificaciones',
    noSeCambio: 'No se pudo cambiar la configuración.',
    noConfiguradas: 'Las notificaciones aún no están configuradas.',
    permisoDenegado: 'Permiso de notificaciones denegado.',
    sinServiceWorker: 'No se pudo preparar el aviso en este dispositivo. Recarga la página y vuelve a intentarlo.',
    estadoActivo: 'Activados en este dispositivo.',
    estadoInactivo: 'Ahora mismo este dispositivo no recibe ningún aviso.',
    cadaDispositivo: 'Cada dispositivo tiene los suyos: lo que elijas aquí no cambia los demás.',
    queAvisar: 'Qué quieres recibir',
    resumen: 'Resumen de cada mañana',
    resumenDetalle: 'A las 7: los planes y tareas de hoy de la familia y los papeles que caducan.',
    eventos: 'Antes de cada plan',
    eventosDetalle: 'Solo los planes en los que se pidió «Avisar».',
    cumples: 'Cumpleaños',
    cumplesDetalle: 'El día antes y el mismo día, en el resumen de la mañana.',
    ocultar: 'Ocultar lo que dicen',
    ocultarDetalle: 'En la pantalla de bloqueo solo se leerá «Tienes un recordatorio de Farpi». También en la prueba.',
    noSeGuardo: 'No se pudo guardar el cambio. Inténtalo de nuevo.',
    probar: 'Probar en este dispositivo',
    probando: 'Esperando el aviso…',
    pruebaDetalle: 'Envía una prueba solo a este dispositivo para comprobar si llegan los avisos.',
    pruebaRecibida: 'Farpi ha recibido la prueba y ha pedido mostrarla. Si no la ves, revisa los permisos de notificaciones del móvil y el modo No molestar.',
    pruebaNoMostrada: 'La prueba ha llegado, pero el dispositivo no pudo mostrarla. Revisa los permisos de notificaciones de Farpi en los ajustes del móvil.',
    pruebaSinConfirmar: 'No hemos podido confirmar la recepción. Comprueba tu conexión y los permisos de notificaciones del móvil. También puedes desactivar y volver a activar los avisos aquí.',
    noSeProbo: 'No se pudo enviar la prueba. Inténtalo de nuevo.',
    activarAntesDeProbar: 'Activa los avisos en este dispositivo antes de probarlos.',
  },

  /** Google Drive, la pestaña Sincronización. */
  almacen: {
    titulo: 'Google Drive',
    sinConectar:
      'Los documentos que subas se guardan en tu propio Drive, no en Farpi. La familia los ve igual sin conectar nada: conectar hace falta para subir, no para mirar.',
    conectar: 'Conectar Google Drive',
    revocada:
      'La conexión ya no vale. Los documentos que subiste siguen en tu Drive, pero la familia no puede abrirlos hasta que vuelvas a dar permiso.',
    seGuardanEn: (email: string) => `Los documentos que subes se guardan en ${email}.`,
    seGuardanEnTuDrive: 'Los documentos que subes se guardan en tu Google Drive.',
    volverAConectar: 'Volver a conectar',
    confirmarDesconectar: 'Confirmar: los demás dejarán de ver tus documentos',
    desconectar: 'Desconectar Google Drive',
    noSeBorraNada:
      'No se borra ningún archivo de tu Drive. Los documentos que subiste dejarán de poder abrirse en Farpi hasta que vuelvas a conectarlo.',
    noSeDesconecto: 'No se pudo desconectar.',
  },

  copia: {
    titulo: 'Copia de seguridad',
    explicacion:
      'Un archivo con todo lo de la familia: personas, calendario, tareas, listas, comidas y las fichas de los documentos.',
    preparar: 'Preparar una copia',
    cifradaPorDefecto: 'Se cifra con una clave que eliges tú, salvo que pidas lo contrario.',
    queLleva: 'Qué lleva',
    siempre: 'La familia, sus personas y las invitaciones van siempre.',
    categorias: {
      calendario: 'Calendario',
      tareas: 'Tareas',
      listas: 'Listas',
      comidas: 'Comidas',
      notas: 'Notas',
      finanzas: 'Finanzas',
      documentos: 'Fichas de los documentos',
    },
    fichasNoArchivos: 'Van las fichas de los documentos, no los archivos: esos siguen en el Google Drive de quien los subió.',
    soloPersonas: 'Solo la familia y sus personas.',
    comoGuardarla: 'Cómo se guarda',
    cifrada: 'Cifrada con una clave (recomendado)',
    cifradaDetalle:
      'Solo se abre con la clave que pongas aquí. No es tu contraseña de Farpi, no se guarda en ningún sitio y no sale de este dispositivo: si la olvidas, nadie puede abrir la copia.',
    sinCifrarOpcion: 'Sin cifrar',
    sinCifrarDetalle:
      'Un archivo legible tal cual. Se guarda en la carpeta de descargas de este dispositivo, y cualquiera que llegue a él, o a la nube donde se sincronice esa carpeta, lee los datos de la familia.',
    clave: 'Clave de la copia',
    repetirClave: 'Repite la clave',
    claveMinimo: (n: number) => `Mínimo ${n} caracteres. Mejor una frase que una palabra.`,
    claveCorta: (n: number) => `La clave tiene que tener al menos ${n} caracteres.`,
    claveNoCoincide: 'Las dos claves no coinciden.',
    apuntala: 'Apúntala donde guardes las contraseñas: hará falta para abrir la copia.',
    descargarCifrada: 'Descargar la copia cifrada',
    descargarSinCifrar: 'Descargar sin cifrar',
    cifrando: 'Cifrando…',
    descargada: 'Copia descargada.',
    noSePreparo: 'No se pudo preparar la copia.',
    /** El recuento de debajo del botón (`resumenDeExportacion`): cada parte, entera. */
    resumen: {
      personas: (n: number) => (n === 1 ? '1 persona' : `${n} personas`),
      eventos: (n: number) => (n === 1 ? '1 evento' : `${n} eventos`),
      tareas: (n: number) => (n === 1 ? '1 tarea' : `${n} tareas`),
      articulos: (n: number) => (n === 1 ? '1 artículo' : `${n} artículos`),
      comidas: (n: number) => (n === 1 ? '1 comida' : `${n} comidas`),
      notas: (n: number) => (n === 1 ? '1 nota' : `${n} notas`),
      apuntes: (n: number) => (n === 1 ? '1 apunte' : `${n} apuntes`),
      documentos: (n: number) => (n === 1 ? '1 documento' : `${n} documentos`),
    },
  },

  contrasena: {
    nueva: 'Nueva contraseña',
    minimo: (n: number) => `Mínimo ${n} caracteres`,
    demasiadoCorta: (n: number) => `La contraseña debe tener al menos ${n} caracteres.`,
    guardando: 'Guardando…',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    cambiar: 'Cambiar contraseña',
    actualizada: 'Contraseña actualizada.',
  },

  borrarCuenta: {
    titulo: 'Borrar cuenta',
    explicacion:
      'Elimina tu cuenta y tus datos. Las familias donde eres el único miembro se borran por completo. Si eres el único administrador de una familia compartida, tendrás que nombrar a otro administrador antes.',
    borrando: 'Borrando…',
    /** El botón final nombra la cuenta: la acción y a quién afecta, en la misma línea. */
    confirmar: (cuenta: string) => `Borrar la cuenta ${cuenta}`,
    boton: 'Borrar mi cuenta',
    noSeBorro: 'No se pudo borrar la cuenta.',
    noEsCerrarSesion: 'Si solo quieres salir de este dispositivo, no es aquí: cierra sesión desde el menú de tu cuenta.',
    cargando: 'Mirando qué se borra…',
    noSeCargo: 'No se pudo saber qué se borra. Inténtalo de nuevo.',
    /** La vista previa parte la frase en dos para poner la cuenta en negrita. */
    seBorraLaCuenta: 'Se borra la cuenta ',
    noSePuedeDeshacer: 'No se puede deshacer.',
    familiaSeBorra: 'Se borra entera, con todo lo suyo: ',
    familiaVacia: 'Se borra. Está vacía.',
    familiaSales: (n: number) =>
      `Sales de ella. ${n === 1 ? 'Se queda 1 persona' : `Se quedan ${n} personas`} y lo que apuntaste para todos.`,
    familiaBloqueada: 'Eres la única persona administradora. Nombra a otra en Ajustes → Familia antes de borrar la cuenta.',
    bloqueada: 'Todavía no se puede borrar.',
    driveConDocumentos: (n: number) =>
      `${n === 1 ? 'Un documento que subiste tiene' : `${n} documentos que subiste tienen`} el archivo en tu Google Drive: el archivo se queda allí y deja de abrirse desde Farpi.`,
    driveSinDocumentos: 'Si conectaste Google Drive, la conexión se corta. No se borra ningún archivo de tu Drive.',
    escribeLaCuenta: 'Para confirmar, escribe el correo de la cuenta',
    noCoincide: 'Lo escrito no coincide con el correo de la cuenta.',
    cancelar: 'Cancelar',
    cuentaPendiente: 'Ya no estás en ninguna familia, pero la cuenta no se ha podido borrar. Vuelve a intentarlo: no se borrará nada más.',
  },

  instalar: 'Instalar Farpi en el dispositivo',

  /** Lo que contestan `/api/invite`, `/api/account/delete` y `/api/push`, y se lee en pantalla. */
  servidor: {
    faltanParametrosInvitacion: 'Faltan parámetros: familyId y email son obligatorios',
    correoSinForma: 'Ese correo no tiene forma de correo',
    soloAdminsInvitan: 'Solo los administradores pueden invitar miembros',
    noSeCreoInvitacion: 'No se pudo crear la invitación',
    demasiadasInvitaciones: 'Has mandado muchas invitaciones hoy. Prueba de nuevo mañana.',
    invitacionDuplicada: 'Ya existe una invitación pendiente para ese email',
    faltaDominio: 'La invitación no se puede enviar: falta configurar el dominio de la app.',
    errorEnviandoEmail: 'Error al enviar el email de invitación',
    /** Sin punto final: es el de la ruta, distinto del de la tarjeta. */
    noSeBorroCuenta: 'No se pudo borrar la cuenta',
    nombraOtroAdmin: 'Antes de borrar tu cuenta, nombra administrador a otra persona de la familia.',
    noSeConsultoSuscripcion: 'No se pudo consultar la suscripción',
    suscripcionInvalida: 'Suscripción inválida',
    noSeGuardoSuscripcion: 'No se pudo guardar la suscripción',
    faltaEndpoint: 'Falta endpoint',
    noSeBorroSuscripcion: 'No se pudo borrar la suscripción',
  },
}
