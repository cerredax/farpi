import type { Metadata } from 'next'
import { LegalShell, LegalSection } from '@/components/legal/LegalShell'

export const metadata: Metadata = {
  title: 'Política de privacidad — Farpi',
}

const CONTACT = 'cerredax@gmail.com'

export default function PrivacidadPage() {
  return (
    <LegalShell title="Política de privacidad" updated="23 de diciembre de 2026">
      <p>
        En Farpi nos tomamos en serio tu privacidad. Esta política explica qué datos tratamos, para qué y qué
        derechos tienes. Farpi es un espacio familiar privado: no vendemos tus datos ni mostramos anuncios.
      </p>

      <LegalSection heading="Responsable del tratamiento">
        <p>
          Omar García Carballo, como responsable de este proyecto personal y familiar. Para cualquier
          cuestión sobre tus datos, escribe a{' '}
          <a href={`mailto:${CONTACT}`} className="font-semibold text-primary-strong">{CONTACT}</a>.
        </p>
      </LegalSection>

      <LegalSection heading="Qué datos tratamos">
        <p>
          Datos de tu cuenta (correo electrónico y nombre para mostrar) y el contenido que creas en la app:
          familias y miembros, hijos, eventos, tareas, listas, comidas, notas, el dinero de la casa, los
          documentos que subes y, si un administrador la elige, la ciudad del tiempo (su nombre y sus
          coordenadas). De cada
          documento guardamos su ficha (nombre, categoría, fecha de caducidad); <strong>el archivo en sí se
          guarda en el Google Drive de la persona que lo sube</strong>, en una carpeta llamada «Farpi». Solo tu
          familia puede verlo, y siempre a través de la app.
        </p>
        <p>
          Si <strong>invitas</strong> a alguien a tu familia, guardamos su correo electrónico mientras la invitación
          sigue pendiente, para poder enviársela y reconocerla cuando la acepte.
        </p>
        <p>
          Las <strong>notas</strong> son texto libre que escribe la familia y se guardan tal cual en nuestra base
          de datos, accesibles solo para tu familia. Están pensadas para lo que hay que tener a mano en casa
          —teléfonos, la clave del wifi, dónde está cada cosa—. <strong>Farpi no es un gestor de contraseñas</strong>:
          no guardes ahí claves de banca, del correo o de servicios importantes.
        </p>
        <p>
          En el apartado de <strong>Finanzas</strong> se guardan los ingresos y gastos fijos del mes que apunta la
          familia —incluidos, si los ponéis, los <strong>importes de las nóminas</strong> y de quién es cada una—,
          las partidas de gasto, los apuntes del día a día —importe, fecha, una descripción, de qué partida
          sale y qué persona de la familia lo pagó o lo trajo— y los presupuestos que os pasan proveedores de
          fuera, con el nombre del proveedor y su precio. <strong>Farpi no se conecta a ningún banco</strong>: no
          pedimos ni guardamos números completos de cuenta o de tarjeta ni credenciales bancarias. Sí puedes traer el
          extracto que <strong>tú</strong> descargas de tu banca online (el fichero de la Norma 43, el .txt del Sabadell o el Excel del BBVA): se lee{' '}
          <strong>en tu propio móvil</strong>, no se envía a ningún sitio, y de él solo se guardan los apuntes
          que confirmes. De la cuenta solo se conservan sus <strong>cuatro últimos dígitos</strong>, dentro de una
          huella que sirve para no apuntar dos veces el mismo movimiento; ni el número entero de la cuenta ni el de la
          tarjeta se guardan. Como en el resto de la app, lo ven los adultos de esa familia y nadie más.
        </p>
      </LegalSection>

      <LegalSection heading="Quién puede acceder a tus datos">
        <p>
          La información de una familia se comparte con los adultos que forman parte de esa familia dentro de
          Farpi. Esto incluye eventos, tareas, listas, comidas, notas, ingresos y gastos, documentos y datos de
          hijos o adultos sin cuenta
          que se hayan añadido para organizar el día a día. Una persona de otra familia no puede acceder a esos
          datos.
        </p>
      </LegalSection>

      <LegalSection heading="Para qué los usamos">
        <p>
          Únicamente para prestarte el servicio: mostrar y sincronizar la información de tu familia entre
          dispositivos y, si las activas, enviarte recordatorios. No usamos tus datos para publicidad ni los
          cedemos a terceros con fines comerciales.
        </p>
      </LegalSection>

      <LegalSection heading="Base legal">
        <p>
          El tratamiento necesario para usar Farpi se basa en la ejecución del servicio que solicitas. Las
          notificaciones push se basan en tu consentimiento, que puedes retirar cuando quieras desactivándolas
          desde Ajustes o desde tu navegador. Cuando introduces información de menores u otros familiares, eres
          responsable de contar con autorización suficiente para gestionarla en la app.
        </p>
      </LegalSection>

      <LegalSection heading="Dónde se almacenan">
        <p>
          Los datos se alojan en la infraestructura de <strong>Supabase</strong> (base de datos) y la aplicación
          se sirve desde <strong>Vercel</strong>. Los archivos de los documentos se guardan en el{' '}
          <strong>Google Drive</strong> de quien los sube, en su propia cuenta de Google. Los correos
          (confirmación de cuenta e invitaciones) se envían a través de <strong>Gmail</strong> (Google). Estos
          proveedores actúan como encargados del tratamiento.
        </p>
      </LegalSection>

      <LegalSection heading="El tiempo">
        <p>
          Si un administrador elige una ciudad en Ajustes, el calendario enseña su previsión. El servidor de Farpi
          pide esa previsión a <strong>Open-Meteo</strong> enviándole solo las coordenadas de la ciudad elegida,
          nunca tu ubicación, tu IP ni datos de la familia; y al buscar una ciudad, el texto que escribes. Si no
          eliges ciudad, no se envía nada. La previsión es de{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-strong">Open-Meteo.com</a>{' '}
          (licencia CC BY 4.0) y los nombres de las ciudades, de GeoNames.
        </p>
      </LegalSection>

      <LegalSection heading="Dictado por voz">
        <p>
          Al apuntar algo en una lista, o un plan en el calendario, puedes dictarlo con el micrófono. Farpi no graba ni guarda el audio: lo
          transcribe el propio navegador, y en Chrome y Android lo hace el servicio de reconocimiento de voz de{' '}
          <strong>Google</strong>, que recibe el audio mientras hablas. El micrófono solo se activa cuando pulsas el
          botón de dictar, se apaga solo si sales de la app o pasa un minuto, y puedes negar el permiso en el navegador sin perder nada de la app.
        </p>
      </LegalSection>

      <LegalSection heading="Proveedores y transferencias internacionales">
        <p>
          Usamos proveedores técnicos para prestar el servicio: Supabase para la base de datos, Google Drive para
          los archivos de los documentos, Vercel para alojar y ejecutar la aplicación, Gmail (Google) para los
          emails de cuenta e invitaciones y Open-Meteo para el tiempo, si se elige una ciudad. Esos
          proveedores pueden tratar datos fuera del Espacio Económico Europeo. En ese caso, se aplican las
          garantías contractuales y medidas exigidas por la normativa de protección de datos.
        </p>
      </LegalSection>

      <LegalSection heading="Conservación">
        <p>
          Conservamos los datos mientras tu cuenta o tu familia sigan activas en Farpi. Si eliminas tu cuenta, se
          borran los datos asociados a ella, pero parte del contenido familiar compartido puede mantenerse si
          pertenece a una familia donde siguen otros adultos. Las suscripciones push se eliminan al desactivar los
          avisos, al cerrar sesión en ese dispositivo o cuando dejan de ser válidas. También puedes solicitar la
          supresión escribiéndonos; cómo hacerlo, con o sin la app, está en{' '}
          <a href="/borrar-cuenta" className="font-semibold text-primary-strong">Borrar tu cuenta</a>.
        </p>
        <p>
          Los archivos de los documentos son la excepción, porque no están en nuestro disco: al borrar un
          documento intentamos borrar también el archivo del Drive de su dueño, pero si no podemos —porque
          desconectó su cuenta de Google, por ejemplo— la ficha desaparece de Farpi y el archivo se queda en su
          Drive. Lo mismo al eliminar la cuenta: se borra la conexión con Google, no los archivos que subiste.
          Siguen siendo tuyos y puedes borrarlos desde tu Drive cuando quieras.
        </p>
        <p>
          Si eliminas tu cuenta y tu familia continúa, las <strong>fichas</strong> de los documentos que subiste se
          quedan en ella, pero sin archivo que abrir: al desaparecer la conexión con tu Drive, tu familia ya no
          puede verlos desde Farpi. Cualquier adulto de la familia puede borrar esas fichas.
        </p>
      </LegalSection>

      <LegalSection heading="Tus derechos">
        <p>
          Puedes acceder, rectificar, exportar o suprimir tus datos, y oponerte o limitar su tratamiento cuando
          proceda. Dos de ellos no hace falta pedirlos: en <strong>Ajustes</strong> puedes{' '}
          <strong>descargar una copia de todos los datos de tu familia</strong> en un archivo, y borrar tu cuenta.
          Para el resto, escribe a{' '}
          <a href={`mailto:${CONTACT}`} className="font-semibold text-primary-strong">{CONTACT}</a>. Responderemos
          sin dilación indebida y, en general, en el plazo de un mes. Si resides en la UE, también puedes reclamar
          ante tu autoridad de protección de datos; en España, ante la Agencia Española de Protección de Datos
          (<a href="https://www.aepd.es" className="font-semibold text-primary-strong">www.aepd.es</a>).
        </p>
      </LegalSection>

      <LegalSection heading="Datos de menores">
        <p>
          La información sobre hijos (nombre, fecha de nacimiento, documentos, eventos o tareas) la introducen y
          gestionan los adultos de la familia, que son responsables de ese contenido. Farpi no está dirigido a
          menores para crear cuentas propias: está pensado para que los adultos organicen información familiar.
        </p>
      </LegalSection>

      <LegalSection heading="Documentos y datos delicados">
        <p>
          Farpi permite subir documentos familiares. Algunos pueden contener información especialmente delicada,
          por ejemplo datos de salud, colegio o identificación. Sube solo documentos que tengas derecho a guardar
          y compartir con tu familia dentro de la app. No uses Farpi para almacenar información de terceros sin su
          autorización.
        </p>
        <p>
          Para subir documentos hace falta conectar tu Google Drive. Farpi pide el permiso mínimo
          (<code>drive.file</code>): solo puede ver y gestionar los archivos que la propia app crea, nunca el
          resto de tu Drive. Puedes retirar ese permiso cuando quieras desde Ajustes o desde tu cuenta de
          Google; los archivos seguirán siendo tuyos y en tu Drive, pero tu familia dejará de poder abrirlos
          desde Farpi. Los documentos que subas están sujetos también a las condiciones de Google Drive.
        </p>
        <p>
          El uso que Farpi hace de la información recibida de las APIs de Google se ajusta a la{' '}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            className="font-semibold text-primary-strong"
          >
            Google API Services User Data Policy
          </a>
          , incluidos sus requisitos de uso limitado (<em>Limited Use</em>). En concreto: los archivos y los
          permisos de acceso solo se usan para que tu familia pueda ver esos documentos dentro de la app, no se
          transfieren a nadie más, no se usan para publicidad y ninguna persona los lee salvo que tú lo pidas
          para resolver una incidencia o lo exija la ley.
        </p>
      </LegalSection>

      <LegalSection heading="Notificaciones">
        <p>
          Las notificaciones push son opcionales. Si las activas, guardamos la suscripción técnica de tu
          dispositivo (endpoint y claves públicas de la suscripción) para poder enviarte el resumen diario (planes,
          tareas pendientes, cumpleaños y documentos próximos a caducar) y el aviso antes de un evento, si lo
          pides al apuntarlo. Puedes desactivarlas en cualquier momento desde Ajustes.
        </p>
      </LegalSection>

      <LegalSection heading="Cookies y almacenamiento local">
        <p>
          No usamos cookies publicitarias ni analítica de terceros. La app puede usar cookies o almacenamiento
          local estrictamente necesarios para mantener la sesión, recordar preferencias, permitir el modo demo y
          funcionar como PWA instalada.
        </p>
      </LegalSection>

      <LegalSection heading="Seguridad">
        <p>
          Aplicamos medidas técnicas razonables para proteger los datos: autenticación de usuarios, separación por
          familia y reglas de acceso en la base de datos. Los archivos nunca son públicos: los sirve la propia
          app tras comprobar que quien los pide es de la familia, y los permisos de acceso a Google Drive se
          guardan cifrados. Ningún sistema es infalible, por lo que conviene
          conservar copia propia de la información más importante.
        </p>
      </LegalSection>

      <LegalSection heading="Cambios">
        <p>
          Podemos actualizar esta política. Publicaremos aquí la versión vigente con su fecha de actualización.
        </p>
      </LegalSection>
    </LegalShell>
  )
}
