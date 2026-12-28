/** Entrar a Farpi: el formulario, la presentación del login, el onboarding y las páginas de apoyo. */
export const acceso = {
  /** `components/auth/AuthCard.tsx`: lo monta el login y también la portada. */
  tarjeta: {
    tituloRegistro: 'Crea tu cuenta',
    tituloEntrar: 'Entra a Farpi',
    subtituloRegistro: 'Privado y pensado para el día a día de una familia.',
    subtituloEntrar: 'Accede a tu espacio familiar privado.',

    modoLocal: 'Modo local activo',
    modoLocalExplicacion: 'Configura Supabase para activar cuentas reales, invitaciones y sincronización.',

    pestanaEntrar: 'Entrar',
    pestanaRegistro: 'Crear cuenta',
    continuarConGoogle: 'Continuar con Google',
    /** El separador entre Google y el correo. */
    o: 'o',

    tuNombre: 'Tu nombre',
    tuNombrePlaceholder: 'Nombre y apellido',
    correo: 'Correo electrónico',
    correoPlaceholder: 'tu@email.com',
    contrasena: 'Contraseña',
    contrasenaPlaceholder: 'Mínimo 8 caracteres',
    minimoOchoCaracteres: 'Mínimo 8 caracteres.',
    mostrarContrasena: 'Mostrar contraseña',
    ocultarContrasena: 'Ocultar contraseña',
    repiteContrasena: 'Repite la contraseña',
    repiteContrasenaPlaceholder: 'Misma contraseña',
    contrasenasNoCoinciden: 'Las contraseñas no coinciden.',

    unMomento: 'Un momento',
    crearCuenta: 'Crear cuenta',
    entrar: 'Entrar',
    recuperarContrasena: 'Recuperar contraseña',

    escribeTuCorreo: 'Escribe tu correo.',
    ayudaRecuperacion: 'Escribe el correo de tu cuenta y te enviaremos un enlace para cambiar la contraseña.',
    enviarEnlace: 'Enviar enlace',
    volverAEntrar: 'Volver a entrar',
    noSeEnvio: 'No se pudo enviar el enlace. Inténtalo de nuevo en unos minutos.',
    escribeTuNombre: 'Escribe tu nombre.',
    revisaTuCorreo: 'Revisa tu correo',
    enlaceDeConfirmacion: (correo: string) => `Hemos enviado un enlace a ${correo}. Ábrelo en este mismo navegador para confirmar tu cuenta y continuar.`,
    enlaceDeRecuperacion: (correo: string) => `Si hay una cuenta con ${correo}, recibirás un enlace. Ábrelo en este mismo navegador.`,

    /** Los errores de Supabase Auth, que llegan en inglés, dichos a nuestra manera. */
    errores: {
      credenciales: 'Correo o contraseña incorrectos.',
      sinConfirmar: 'Confirma tu correo desde el enlace que te hemos enviado.',
      contrasenaCorta: 'La contraseña debe tener al menos 8 caracteres.',
      yaRegistrado: 'Ese correo ya tiene cuenta. Prueba a entrar directamente.',
    },
  },

  /** `components/ui/Garantias.tsx`: lo que pregunta quien llega de fuera. */
  garantias: {
    privado: 'Privado para tu familia',
    gratis: 'Gratis',
    sinAnuncios: 'Sin anuncios',
  },

  /** `app/auth/login/LoginHero.tsx`. El titular es el de la portada, que es el lema de la marca. */
  hero: {
    lemaDeMarca: 'Familia en calma',
    titular: '¿Qué tenemos que saber hoy en casa?',
    /** Va detrás de «Farpi», que se pinta en negrita y no se traduce. */
    parrafo:
      'es el espacio privado de tu familia: todos veis lo mismo sin tener que preguntar, y lo que hay que recordar deja de estar en la cabeza de uno solo.',
  },

  /** `app/auth/callback/page.tsx`: donde aterrizan los enlaces de los correos. */
  callback: {
    invitacionCaducada: 'La invitación ha caducado. Pide que te la manden otra vez.',
    invitacionCancelada: 'La invitación se canceló. Pide que te manden otra.',
    invitacionFallida: 'No se ha podido aceptar la invitación. Pide a quien te invitó que te la mande otra vez.',
    sesionFallida: 'No se ha podido iniciar la sesión desde el enlace.',
    /** El `?code=` solo lo canjea el navegador donde se empezó: abierto en otro, no hay sesión que abrir. */
    sesionFallidaOtroNavegador:
      'Este enlace solo abre la sesión en el navegador donde empezaste. Si acabas de crear tu cuenta, ya está confirmada: entra con tu correo y contraseña. Si estabas recuperando la contraseña, pídela de nuevo desde ese mismo navegador.',
    enlaceCaducado: 'El enlace ha caducado o ya se había usado. Pide uno nuevo para continuar.',
    enlaceInvalido: 'No se ha podido validar el enlace. Pide uno nuevo para continuar.',

    noHasEntrado: 'No has entrado en la familia',
    seguirAFarpi: 'Seguir a Farpi',
    noHemosPodidoAbrir: 'No hemos podido abrir el enlace',
    guardarContrasena: 'Guardar contraseña',
    noSeGuardoContrasena: 'No se pudo cambiar la contraseña. Prueba con otra o pide un enlace nuevo.',
    sesionCambiada: 'La sesión ha cambiado. Pide un enlace nuevo para recuperar tu contraseña.',
    irAIniciarSesion: 'Ir a iniciar sesión',
    vasAEntrarComo: 'Vas a entrar en Farpi como',
    siNoEsTuCorreo: 'Si no es tu correo, no sigas: este enlace es de otra persona.',
    entrando: 'Entrando…',
    entrar: 'Entrar',
    noSoyYo: 'No soy yo',
    entrandoEnFarpi: 'Entrando en Farpi',
    validandoEnlace: 'Validando el enlace…',
  },

  onboarding: {
    titulo: 'Configura tu familia',
    explicacion:
      'Crea el espacio privado de tu casa. Si te han invitado, entra desde el enlace del email para unirte directamente.',
    nombreDeLaFamilia: 'Nombre de la familia',
    placeholder: 'Ej: Familia Garcia',
    creando: 'Creando',
    crearMiFamilia: 'Crear mi familia',
    errorAlCrear: 'No se pudo crear la familia',
  },

  offline: {
    titulo: 'Sin conexión',
    texto: 'No hay internet ahora mismo. Farpi volverá en cuanto recuperes la conexión.',
  },

  noDisponible: {
    titulo: 'Farpi no está disponible',
    texto:
      'El servicio donde se guardan vuestros datos no responde ahora mismo. No se ha perdido nada: en cuanto vuelva, todo estará donde lo dejasteis.',
    reintentar: 'Volver a intentarlo',
  },

  /**
   * Aceptar los Términos de servicio (28-12-2026): el aviso junto a «Crear cuenta» y la pantalla que los pide al
   * entrar —altas de Google y de invitación, cuentas de antes y versiones nuevas—. Los enlaces se abren en otra
   * pestaña para que el formulario no se pierda.
   */
  terminos: {
    /** El aviso del alta, en tres trozos alrededor de los dos enlaces. */
    altaAntes: 'Al crear tu cuenta aceptas los ',
    google: 'Si es tu primera vez, antes de seguir te pediremos que aceptes los ',
    altaEntre: '. Consulta la ',
    altaDespues: ' para saber cómo tratamos tus datos.',
    terminos: 'Términos de servicio',
    privacidad: 'Política de privacidad',
    borrarCuenta: 'Borrar tu cuenta',
    confirmoEdad: (edad: number) => `Tengo ${edad} años o más`,
    faltaEdad: (edad: number) => `Para usar Farpi tienes que tener ${edad} años o más.`,

    titulo: 'Antes de seguir',
    tituloInvitacion: 'Antes de entrar en la familia',
    queEs: 'Farpi es gratuito y sirve para organizar la casa entre las personas de una familia.',
    quienVe:
      'Lo que se apunta en una familia (calendario, tareas, listas, comidas, notas, finanzas y documentos) lo ven todas las personas con cuenta en ella, también lo que se apuntó antes de que llegaran. Asignar algo a alguien no lo oculta a los demás.',
    invitacion:
      'Al entrar verás todo lo que esa familia tiene en Farpi, también lo apuntado antes de que llegaras, y las demás personas verán lo que apuntes tú.',
    condiciones: (fecha: string, edad: number) =>
      `Para usar Farpi tienes que tener ${edad} años o más y aceptar los Términos de servicio (versión del ${fecha}). En la Política de privacidad explicamos qué datos tratamos, quién los ve y cómo ejercer tus derechos.`,
    aceptar: 'Aceptar y seguir',
    aceptando: 'Un momento…',
    noSeGuardo: 'No se pudo guardar la aceptación. Inténtalo de nuevo.',
    siNoQuieres: 'Si no quieres aceptarlos, no hace falta seguir: puedes cerrar sesión o borrar tu cuenta.',
    cerrarSesion: 'Cerrar sesión',
  },
}
