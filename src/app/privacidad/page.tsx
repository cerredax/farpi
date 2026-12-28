import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalShell, LegalSection } from '@/components/legal/LegalShell'
import { CONTACTO_LEGAL, EDAD_MINIMA, PRIVACIDAD_FECHA, TITULAR } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Política de privacidad — Farpi',
}

const enlace = 'font-semibold text-primary-strong underline underline-offset-2'
const externo = { target: '_blank', rel: 'noopener noreferrer', className: enlace } as const

function Correo({ asunto }: { asunto?: string }) {
  const href = `mailto:${CONTACTO_LEGAL}${asunto ? `?subject=${encodeURIComponent(asunto)}` : ''}`
  return <a href={href} className={enlace}>{CONTACTO_LEGAL}</a>
}

/** Un tratamiento: para qué, qué datos, por qué se puede y cuánto dura. Mismo orden en todos. */
function Tratamiento({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-2xl border border-line bg-white px-4 py-3.5">
      <h3 className="text-sm font-bold text-ink">{titulo}</h3>
      <dl className="space-y-1.5">{children}</dl>
    </div>
  )
}

function Dato({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="inline font-semibold text-ink">{k}: </dt>
      <dd className="inline">{children}</dd>
    </div>
  )
}

/**
 * La Política de privacidad (reescrita el 28-12-2026) **desde lo que hace el código**, no desde lo que se quería que
 * hiciera. Cada afirmación tiene detrás un sitio del repositorio: si cambia uno, cambia el otro. Lo que no está
 * acreditado —las garantías concretas de cada transferencia, por ejemplo— no se afirma: se ofrece a quien lo pida.
 *
 * El inventario del navegador está en `src/lib/sesion-local.ts` (lo que se borra al salir) y en las claves `farpi_*`.
 */
export default function PrivacidadPage() {
  return (
    <LegalShell
      title="Política de privacidad"
      updated={PRIVACIDAD_FECHA}
      vigor="desde su publicación en esta dirección."
    >
      <p>
        Esta política explica qué datos trata Farpi, para qué, quién los ve, cuánto tiempo se guardan y cómo ejercer
        tus derechos. Empieza por un resumen; el detalle de cada cosa viene después.
      </p>

      <LegalSection heading="Resumen">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Lo que se apunta en una familia lo ven <strong>todas las personas con cuenta en ella</strong>, también lo
            que se apuntó antes de que llegaran. Ninguna otra familia lo ve.
          </li>
          <li>
            Los archivos de los documentos están en el <strong>Google Drive de quien los sube</strong>; Farpi guarda
            su ficha.
          </li>
          <li>
            Farpi no tiene publicidad, no vende datos, no usa analítica ni cookies de terceros y no se conecta a
            ningún banco.
          </li>
          <li>
            Para funcionar usa proveedores (base de datos, alojamiento, correo y, si las eliges, Google Drive,
            notificaciones y la previsión del tiempo). Están más abajo.
          </li>
          <li>
            Puedes descargar una copia de los datos de tu familia y borrar tu cuenta desde Ajustes, y escribirnos para
            todo lo demás: <Correo />.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="Quién es el responsable">
        <p>
          <strong>{TITULAR}</strong>, que gestiona Farpi como proyecto personal y sin ánimo de lucro, es responsable de
          lo que Farpi hace con los datos: guardarlos, enseñarlos a cada familia, enviar los correos y los avisos.
          Para cualquier cuestión de privacidad, también si no tienes cuenta: <Correo asunto="Privacidad en Farpi" />.
        </p>
        <p>
          Cada familia decide qué apunta y comparte dentro de ella. Eso no le traslada lo que nos toca a nosotros:
          informar a las personas cuyos datos se apuntan y atender sus derechos, como se explica en esta página.
        </p>
      </LegalSection>

      <LegalSection heading="Qué tratamos y para qué">
        <p>
          Cada apartado dice qué datos, para qué, por qué podemos tratarlos (la base jurídica del Reglamento General de
          Protección de Datos, RGPD) y cuánto tiempo se guardan.
        </p>

        <Tratamiento titulo="Tu cuenta">
          <Dato k="Datos">
            correo, nombre para mostrar, contraseña (la guarda el proveedor de autenticación de forma que no se puede
            leer), identificador de la cuenta, fechas de alta y de último acceso, y la sesión abierta en cada
            dispositivo. Si entras con Google, Google nos facilita tu nombre y tu correo.
          </Dato>
          <Dato k="Para qué">abrir la cuenta, entrar, recuperar la contraseña y enviarte los correos de la cuenta.</Dato>
          <Dato k="Base">ejecutar el contrato que aceptas con los Términos (art. 6.1.b RGPD). El correo y el nombre son obligatorios: sin ellos no hay cuenta.</Dato>
          <Dato k="Hasta cuándo">mientras tengas la cuenta. No se borran cuentas por inactividad.</Dato>
        </Tratamiento>

        <Tratamiento titulo="La aceptación de los Términos">
          <Dato k="Datos">la cuenta, la versión aceptada, la fecha y hora del servidor y si se aceptó al registrarse o en la pantalla de aceptación. Ni la IP ni datos del dispositivo.</Dato>
          <Dato k="Para qué">poder demostrar qué versión de los Términos aceptó cada cuenta.</Dato>
          <Dato k="Base">interés legítimo en acreditar el contrato (art. 6.1.f RGPD).</Dato>
          <Dato k="Hasta cuándo">mientras exista la cuenta; se borra con ella.</Dato>
        </Tratamiento>

        <Tratamiento titulo="Lo que apunta la familia">
          <Dato k="Datos">
            las familias y quién está en cada una con qué rol; los hijos y otras personas sin cuenta (nombre, color,
            fecha de nacimiento si se pone); planes del calendario, vacaciones y descansos, tareas, listas, comidas,
            notas, cumpleaños, finanzas y fichas de documentos; y la ciudad del tiempo, si se elige.
          </Dato>
          <Dato k="Para qué">que la familia lo tenga organizado y lo vea igual en todos sus dispositivos.</Dato>
          <Dato k="Base">
            para quien tiene cuenta, el contrato (art. 6.1.b). Para las personas sin cuenta de las que se apuntan
            datos, el interés legítimo de la familia en organizar su casa (art. 6.1.f), con la información y los
            derechos que se explican en «Datos de otras personas».
          </Dato>
          <Dato k="Hasta cuándo">mientras exista la familia y no se borre. Al borrar algo, se borra.</Dato>
        </Tratamiento>

        <Tratamiento titulo="Invitaciones">
          <Dato k="Datos">
            el correo de la persona invitada, quién la invitó, a qué familia y con qué rol, y el estado y las fechas de
            la invitación. Para poder enviar el enlace, el proveedor de autenticación crea una cuenta a nombre de ese
            correo, que se activa al aceptar.
          </Dato>
          <Dato k="Origen">lo facilita un administrador de la familia; la persona invitada no nos lo ha dado.</Dato>
          <Dato k="Para qué">enviar la invitación y reconocerla cuando se acepta.</Dato>
          <Dato k="Base">interés legítimo de la familia en invitar a alguien (art. 6.1.f).</Dato>
          <Dato k="Quién lo ve">los administradores de esa familia.</Dato>
          <Dato k="Hasta cuándo">
            el enlace caduca a los 30 días, pero la invitación —aceptada, cancelada o caducada— se queda guardada con
            su correo mientras exista la familia. Se borra al borrar la familia, si la persona invitada borra su cuenta
            o si nos lo pides. Si una invitación no se acepta, la cuenta creada para ella queda sin usar: escríbenos y
            la borramos.
          </Dato>
        </Tratamiento>

        <Tratamiento titulo="Registro de envíos de invitaciones">
          <Dato k="Datos">qué cuenta envió una invitación y cuándo; no el correo de destino.</Dato>
          <Dato k="Para qué">limitar cuántas invitaciones se envían y evitar abusos.</Dato>
          <Dato k="Base">interés legítimo en proteger el servicio (art. 6.1.f).</Dato>
          <Dato k="Hasta cuándo">mientras exista la cuenta que las envió.</Dato>
        </Tratamiento>

        <Tratamiento titulo="Documentos y Google Drive">
          <Dato k="Datos en Farpi">
            la ficha de cada documento: nombre, categoría, descripción, de quién es, caducidad, tipo y tamaño del
            archivo, quién lo subió y la referencia del archivo en su Drive. Si conectas Drive, el correo de esa cuenta
            de Google y los permisos de acceso, guardados cifrados.
          </Dato>
          <Dato k="Datos en tu Drive">
            el archivo, en una carpeta llamada «Farpi», con una marca interna de a qué familia pertenece.
          </Dato>
          <Dato k="Para qué">que la familia pueda abrir los documentos desde Farpi.</Dato>
          <Dato k="Base">el contrato (art. 6.1.b). Conectar Drive es opcional: sin conectarlo puedes ver los documentos, pero no subir.</Dato>
          <Dato k="Hasta cuándo">la ficha, hasta que alguien la quite; la conexión, hasta que la desconectes o borres la cuenta.</Dato>
        </Tratamiento>

        <Tratamiento titulo="Avisos al móvil">
          <Dato k="Datos">
            de cada dispositivo donde los activas: la dirección de entrega que da el navegador, sus claves, qué avisos
            quieres recibir y si se oculta lo que dicen.
          </Dato>
          <Dato k="Para qué">enviarte el resumen de las 7 de la mañana (planes y tareas del día de la familia, cumpleaños y papeles que caducan) y el aviso antes de un plan.</Dato>
          <Dato k="Base">tu consentimiento (art. 6.1.a), que retiras desactivándolos en Ajustes o en el navegador.</Dato>
          <Dato k="Hasta cuándo">
            hasta que los desactivas o cierras sesión en ese dispositivo. Si al cerrar sesión no hay conexión, se
            cancela la suscripción en el navegador y la nuestra se borra en el siguiente intento de envío.
          </Dato>
        </Tratamiento>

        <Tratamiento titulo="Copia de seguridad">
          <Dato k="Qué es">
            un archivo que generas en tu dispositivo desde Ajustes → Cuenta con los datos de tu familia: siempre la
            familia, sus personas y las invitaciones que tu cuenta puede ver, y las categorías que elijas. Va cifrado
            con una clave tuya, salvo que elijas lo contrario; si pierdes la clave, nadie puede abrirlo. No incluye los
            archivos de los documentos, y hoy no se puede volver a cargar en Farpi.
          </Dato>
          <Dato k="Quién lo guarda">tú, donde lo descargues. Farpi no se queda con una copia.</Dato>
        </Tratamiento>

        <Tratamiento titulo="Datos técnicos">
          <Dato k="Datos">
            los registros que generan el alojamiento y la base de datos al atender cada petición (por ejemplo, la
            dirección IP, el navegador y la hora) y los mensajes de error del servidor.
          </Dato>
          <Dato k="Para qué">que el servicio funcione, sea seguro y se puedan resolver fallos.</Dato>
          <Dato k="Base">interés legítimo en la seguridad y el funcionamiento del servicio (art. 6.1.f).</Dato>
          <Dato k="Hasta cuándo">lo que fijen las condiciones de cada proveedor para sus registros.</Dato>
        </Tratamiento>
      </LegalSection>

      <LegalSection heading="Quién ve los datos">
        <p>
          Todas las personas con cuenta en una familia ven lo mismo: el calendario, las tareas, las listas, las comidas,
          las notas, las finanzas —también los importes de las nóminas, si se apuntan— y las fichas de los documentos,
          y pueden abrir sus archivos. Quien entra en una familia ve también lo apuntado antes. Asignar algo a una
          persona no lo oculta a las demás. Los correos de las invitaciones solo los ven los administradores.
        </p>
        <p>
          Además, los proveedores de la sección siguiente tratan los datos para prestar el servicio. Nadie de otra
          familia puede verlos. Lo que alguien saque de Farpi —una copia, una descarga, una captura, algo compartido
          con el menú del móvil— queda fuera de la aplicación.
        </p>
      </LegalSection>

      <LegalSection heading="Proveedores">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>Supabase</strong>: base de datos y cuentas. Guarda todo lo que no es un archivo.</li>
          <li><strong>Vercel</strong>: aloja y ejecuta la aplicación.</li>
          <li>
            <strong>Google</strong>: envía los correos de la cuenta y de las invitaciones (Gmail); guarda los archivos
            de los documentos en el Drive de quien los sube, si lo conecta; y permite entrar con una cuenta de Google,
            si eliges esa opción.
          </li>
          <li>
            <strong>El servicio de notificaciones de tu navegador</strong> (Google en Chrome y Android, Mozilla en
            Firefox, Apple en Safari, Microsoft en Edge), si activas los avisos.
          </li>
          <li>
            <strong>Open-Meteo</strong>: la previsión del tiempo, si un administrador elige una ciudad.
          </li>
        </ul>
        <p>
          Supabase, Vercel y Google son empresas con sede en Estados Unidos y pueden tratar datos fuera del Espacio
          Económico Europeo. Si quieres saber qué garantías se aplican a cada transferencia, o tener copia de ellas,
          escríbenos.
        </p>
      </LegalSection>

      <LegalSection heading="Documentos y Google Drive">
        <p>
          Para subir hace falta conectar tu Google Drive desde Ajustes → Sincronización. Farpi pide el permiso{' '}
          <code>drive.file</code>, que solo le deja ver y gestionar los archivos que la propia app crea, no el resto
          de tu Drive. Entrar con Google y conectar Drive son cosas distintas: puedes hacer una sin la otra.
        </p>
        <p>
          Al subir, el archivo va directo de tu dispositivo a tu Drive. Al abrirlo, quien sea de la familia lo pide a
          Farpi, que comprueba que puede verlo y lo trae de tu Drive con tu permiso. Una misma conexión sirve para
          todas las familias en las que estés.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>Quitar de Farpi</strong> un documento (cualquiera de la familia): se borra la ficha; el archivo sigue en el Drive de quien lo subió.</li>
          <li><strong>Eliminar también de mi Google Drive</strong> (solo quien lo subió): el archivo va a la papelera de su Drive y se borra la ficha.</li>
          <li><strong>Salir de una familia</strong>: esa familia deja de poder abrir tus archivos; las fichas se quedan y se pueden quitar.</li>
          <li><strong>Desconectar Drive</strong>: se borra la conexión y se retira el permiso en Google. Ningún archivo se borra.</li>
          <li><strong>Borrar la cuenta</strong>: igual que desconectar. Los archivos se quedan en tu Drive.</li>
        </ul>
        <p>
          También puedes retirar el permiso desde tu cuenta de Google, en{' '}
          <a href="https://myaccount.google.com/connections" {...externo}>Terceros con acceso a tu cuenta</a>.
        </p>
        <p>
          El uso que Farpi hace de la información recibida de las APIs de Google se ajusta a la{' '}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" {...externo}>
            Google API Services User Data Policy
          </a>
          , incluidos sus requisitos de uso limitado (<em>Limited Use</em>): los archivos y los permisos solo se usan
          para que tu familia vea esos documentos en Farpi, no se transfieren a nadie más, no se usan para publicidad y
          ninguna persona los lee salvo que tú lo pidas para resolver una incidencia o lo exija la ley.
        </p>
      </LegalSection>

      <LegalSection heading="Finanzas y extractos del banco">
        <p>
          Farpi no se conecta a ningún banco ni pide credenciales bancarias. Puedes importar el extracto que descargas
          de tu banca (Norma 43, el .txt del Sabadell o el Excel del BBVA): se lee <strong>en tu dispositivo</strong>,
          no se envía entero a ningún sitio, y de él solo se guardan los apuntes que confirmas.
        </p>
        <p>
          De cada apunte importado se guarda el importe, la fecha, el concepto y una huella para no apuntarlo dos
          veces. La huella contiene la fecha, el importe, el tipo de movimiento, la referencia del banco o el orden del
          movimiento y los <strong>cuatro últimos dígitos de la cuenta</strong>: no es anónima. Del concepto se quitan
          los números largos —de cuenta, de tarjeta—, pero conviene revisarlo antes de confirmar: lo que se guarda lo
          ve toda la familia.
        </p>
      </LegalSection>

      <LegalSection heading="Dictado por voz">
        <p>
          En algunas pantallas puedes dictar en lugar de escribir; escribir sigue siendo siempre posible. El micrófono
          solo se abre al pulsar el botón y con el permiso del navegador. Farpi no graba ni recibe el audio: lo
          transcribe el propio navegador, que puede enviarlo a su proveedor (en Chrome y Android, Google) según sus
          condiciones. Lo que Farpi guarda es solo el texto que tú confirmas. El dictado se para a los 60 segundos, y
          si cambias de pestaña se descarta lo dictado.
        </p>
      </LegalSection>

      <LegalSection heading="Avisos al móvil">
        <p>
          Son opcionales y se activan en cada dispositivo. El resumen de la mañana y el aviso antes de un plan llegan a
          todas las personas de la familia que los tengan activados, y su texto —el título de un plan, el nombre de
          quien cumple años— puede verse en la pantalla bloqueada. Con <strong>Ocultar lo que dicen</strong> solo se lee
          «Tienes un recordatorio de Farpi». El aviso pasa por el servicio de notificaciones de tu navegador.
        </p>
      </LegalSection>

      <LegalSection heading="El tiempo">
        <p>
          Si un administrador elige una ciudad, el servidor de Farpi pide su previsión a{' '}
          <a href="https://open-meteo.com/" {...externo}>Open-Meteo.com</a> con las coordenadas de la ciudad,
          redondeadas. Al buscar una ciudad, envía el texto escrito y el idioma. Las peticiones salen del servidor de
          Farpi: Open-Meteo no ve la dirección IP de tu dispositivo ni datos de la familia. Si no se elige ciudad, no se
          envía nada. Los datos del tiempo son de Open-Meteo, con{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/deed.es" {...externo}>licencia CC BY 4.0</a>, y los nombres
          de las ciudades, de GeoNames.
        </p>
      </LegalSection>

      <LegalSection heading="Datos de otras personas">
        <p>
          En Farpi se apuntan datos de personas que no tienen cuenta: hijos, abuelos, quien cumple años, un profesor o
          un médico en una cita. Los apunta alguien de la familia, y los ven las personas con cuenta en ella. Se usan
          solo para organizar la casa y se guardan mientras no se borren.
        </p>
        <p>
          Esas personas tienen los mismos derechos que se explican abajo, y pueden ejercerlos escribiéndonos aunque no
          tengan cuenta; en el caso de un menor, quien tenga su representación. Para cumplir con ellas, pedimos a cada
          familia que apunte solo lo necesario y les cuente que usa Farpi.
        </p>
        <p>
          Farpi no pide datos de salud, pero lo que se escribe puede revelarlos: una cita médica, un informe, un
          medicamento en la lista de la compra. Apunta solo lo imprescindible, y no subas informes médicos de otras
          personas sin su permiso.
        </p>
      </LegalSection>

      <LegalSection heading="Edad">
        <p>
          Para tener cuenta hay que tener {EDAD_MINIMA} años o más. Los menores aparecen en Farpi solo porque los
          añade un adulto de su familia.
        </p>
      </LegalSection>

      <LegalSection heading="Cookies y almacenamiento del navegador">
        <p>
          Farpi solo guarda en el navegador lo necesario para funcionar: no hay cookies de publicidad ni de analítica,
          y por eso no te pedimos consentimiento para ellas.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>Sesión</strong> (cookie <code>sb-…-auth-token</code>): mantenerte dentro. Hasta 400 días, o hasta cerrar sesión.</li>
          <li><strong>Autorización de Drive</strong> (cookie <code>farpi_drive_state</code>): proteger la conexión con Google mientras se hace. 10 minutos.</li>
          <li><strong>Idioma</strong> (cookie <code>farpi_idioma</code>): el idioma de este dispositivo, si se cambia. Un año.</li>
          <li><strong>Familia activa</strong> (<code>farpi_active_family</code>): cuál abrir. Se borra al cerrar sesión.</li>
          <li><strong>Borrador de un documento y día elegido en Inicio</strong>: no perder lo que estabas haciendo. Se borran al cerrar la pestaña o la sesión.</li>
          <li><strong>Preferencias de avisos</strong> (<code>farpi_avisos_apagados</code>, <code>farpi_oferta_avisos_descartada</code>): no volver a ofrecerte lo que ya rechazaste. Hasta que borres los datos del navegador.</li>
          <li><strong>Páginas y archivos de la app</strong> (cachés <code>farpi-paginas</code> y <code>farpi-estaticos</code>): que abra sin conexión. Las páginas se borran al cerrar sesión.</li>
          <li><strong>Modo demo</strong> (<code>farpi_store_v1</code>, <code>farpi_demo_terminos</code>): solo en la versión de prueba, sin cuenta.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="Seguridad">
        <p>
          Cada familia está separada de las demás por reglas en la propia base de datos, la conexión va cifrada, los
          archivos no son públicos —Farpi comprueba quién los pide antes de servirlos— y los permisos de Google Drive se
          guardan cifrados. Ningún sistema es infalible: guarda por tu cuenta lo que no podrías perder.
        </p>
        <p>
          Si una brecha de seguridad afecta a tus datos, la comunicaremos a la Agencia Española de Protección de Datos
          cuando la ley lo exija, y a ti si supone un riesgo alto para tus derechos.
        </p>
      </LegalSection>

      <LegalSection heading="Tus derechos">
        <p>
          Puedes pedir acceso a tus datos, que se corrijan, que se borren, que se limite su uso, oponerte a un
          tratamiento basado en interés legítimo, recibirlos en un formato reutilizable y retirar un consentimiento.
          Algunas cosas las puedes hacer tú: en Ajustes corriges tu nombre, desactivas los avisos, desconectas Drive,
          descargas la copia de tu familia y borras tu cuenta. Esa copia es de la familia, no un informe de tus datos
          personales: si quieres saber qué datos tuyos tratamos, pídelo.
        </p>
        <p>
          Para todo lo demás, escribe a <Correo asunto="Derechos de privacidad en Farpi" />, también si no tienes
          cuenta o actúas en nombre de otra persona. Si hace falta, te pediremos lo justo para comprobar quién eres.
          Contestamos en un mes como máximo; si la petición es compleja, ese plazo puede ampliarse dos meses más, y te
          lo diremos dentro del primero. Si no estás conforme, puedes reclamar ante la{' '}
          <a href="https://www.aepd.es" {...externo}>Agencia Española de Protección de Datos</a>.
        </p>
        <p>
          Cómo borrar la cuenta, y qué se borra y qué se queda, está en{' '}
          <Link href="/borrar-cuenta" className={enlace}>Borrar tu cuenta</Link>.
        </p>
      </LegalSection>

      <LegalSection heading="Cambios">
        <p>
          Si esta política cambia, publicaremos aquí la nueva versión con su fecha, y si el cambio es relevante te lo
          diremos dentro de Farpi. Un tratamiento nuevo que necesite tu consentimiento no empezará sin pedírtelo.
        </p>
      </LegalSection>
    </LegalShell>
  )
}
