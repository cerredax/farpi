import type { acceso as es } from '../es/acceso'

export const acceso: typeof es = {
  tarjeta: {
    tituloRegistro: 'Create your account',
    tituloEntrar: 'Sign in to Farpi',
    subtituloRegistro: 'Private, and made for a family’s everyday life.',
    subtituloEntrar: 'Open your family’s private space.',

    modoLocal: 'Local mode on',
    modoLocalExplicacion: 'Set up Supabase to turn on real accounts, invitations and sync.',

    pestanaEntrar: 'Sign in',
    pestanaRegistro: 'Sign up',
    continuarConGoogle: 'Continue with Google',
    o: 'or',

    tuNombre: 'Your name',
    tuNombrePlaceholder: 'First and last name',
    correo: 'Email',
    correoPlaceholder: 'you@email.com',
    contrasena: 'Password',
    contrasenaPlaceholder: 'At least 8 characters',
    minimoOchoCaracteres: 'At least 8 characters.',
    mostrarContrasena: 'Show password',
    ocultarContrasena: 'Hide password',
    repiteContrasena: 'Repeat the password',
    repiteContrasenaPlaceholder: 'Same password',
    contrasenasNoCoinciden: 'The passwords do not match.',

    unMomento: 'One moment',
    crearCuenta: 'Create account',
    entrar: 'Sign in',
    recuperarContrasena: 'Forgot your password?',

    escribeTuCorreo: 'Enter your email.',
    ayudaRecuperacion: 'Enter the email for your account and we’ll send you a link to reset your password.',
    enviarEnlace: 'Send link',
    volverAEntrar: 'Back to sign in',
    noSeEnvio: 'We could not send the link. Try again in a few minutes.',
    escribeTuNombre: 'Enter your name.',
    revisaTuCorreo: 'Check your email',
    enlaceDeConfirmacion: (correo: string) => `We sent a link to ${correo}. Open it in this same browser to confirm your account and continue.`,
    enlaceDeRecuperacion: (correo: string) => `If there is an account for ${correo}, you’ll receive a link. Open it in this same browser.`,

    errores: {
      credenciales: 'Wrong email or password.',
      sinConfirmar: 'Confirm your email with the link we sent you.',
      contrasenaCorta: 'The password must be at least 8 characters long.',
      yaRegistrado: 'That email already has an account. Try signing in instead.',
    },
  },

  garantias: {
    privado: 'Private to your family',
    gratis: 'Free',
    sinAnuncios: 'No ads',
  },

  hero: {
    lemaDeMarca: 'Family life, calmly',
    // El mismo lema que `metadatos.lema`, como titular y en pregunta, como en la portada.
    titular: 'What do we need to know at home today?',
    parrafo:
      'is your family’s private space: everyone sees the same thing without having to ask, and what needs remembering stops living in one person’s head.',
  },

  callback: {
    invitacionCaducada: 'The invitation has expired. Ask for a new one.',
    invitacionCancelada: 'The invitation was cancelled. Ask for a new one.',
    invitacionFallida: 'The invitation could not be accepted. Ask whoever invited you to send it again.',
    sesionFallida: 'Could not sign you in from the link.',
    sesionFallidaOtroNavegador:
      'This link only signs you in on the browser where you started. If you just created your account, it is already confirmed: sign in with your email and password. If you were resetting your password, request it again from that same browser.',
    enlaceCaducado: 'The link has expired or was already used. Ask for a new one to continue.',
    enlaceInvalido: 'The link could not be validated. Ask for a new one to continue.',

    noHasEntrado: 'You have not joined the family',
    seguirAFarpi: 'Continue to Farpi',
    noHemosPodidoAbrir: 'We could not open the link',
    guardarContrasena: 'Save password',
    noSeGuardoContrasena: 'We could not change your password. Try a different one or request a new link.',
    sesionCambiada: 'Your session has changed. Request a new link to reset your password.',
    irAIniciarSesion: 'Go to sign in',
    vasAEntrarComo: 'You are about to sign in to Farpi as',
    siNoEsTuCorreo: 'If this is not your email, stop here: this link belongs to someone else.',
    entrando: 'Signing in…',
    entrar: 'Sign in',
    noSoyYo: 'That is not me',
    entrandoEnFarpi: 'Signing in to Farpi',
    validandoEnlace: 'Checking the link…',
  },

  onboarding: {
    titulo: 'Set up your family',
    explicacion:
      'Create your household’s private space. If you have been invited, open the link in the email to join directly.',
    nombreDeLaFamilia: 'Family name',
    placeholder: 'E.g. The Garcias',
    creando: 'Creating',
    crearMiFamilia: 'Create my family',
    errorAlCrear: 'Could not create the family',
  },

  offline: {
    titulo: 'Offline',
    texto: 'There is no internet right now. Farpi will be back as soon as you are connected again.',
  },

  noDisponible: {
    titulo: 'Farpi is unavailable',
    texto:
      'The service where your data is stored is not responding right now. Nothing has been lost: as soon as it is back, everything will be where you left it.',
    reintentar: 'Try again',
  },

  terminos: {
    altaAntes: 'By creating your account you accept the ',
    google: 'If this is your first visit, we’ll ask you to accept the ',
    altaEntre: '. Read the ',
    altaDespues: ' to learn how we handle your data.',
    terminos: 'Terms of service',
    privacidad: 'Privacy policy',
    borrarCuenta: 'Delete your account',
    confirmoEdad: (edad: number) => `I am ${edad} or older`,
    faltaEdad: (edad: number) => `You must be ${edad} or older to use Farpi.`,

    titulo: 'Before you continue',
    tituloInvitacion: 'Before you join the family',
    queEs: 'Farpi is free and helps the people in a family organise their home.',
    quienVe:
      'Whatever is added to a family (calendar, tasks, lists, meals, notes, finances and documents) is seen by everyone with an account in it, including what was added before they joined. Assigning something to someone does not hide it from the others.',
    invitacion:
      'Once you join you will see everything that family has in Farpi, including what was added before you arrived, and the others will see what you add.',
    condiciones: (fecha: string, edad: number) =>
      `To use Farpi you must be ${edad} or older and accept the Terms of service (version of ${fecha}). The Privacy policy explains what data we handle, who sees it and how to exercise your rights.`,
    aceptar: 'Accept and continue',
    aceptando: 'One moment…',
    noSeGuardo: 'Your acceptance could not be saved. Please try again.',
    siNoQuieres: 'If you do not want to accept them, you do not have to continue: you can sign out or delete your account.',
    cerrarSesion: 'Sign out',
  },
}
