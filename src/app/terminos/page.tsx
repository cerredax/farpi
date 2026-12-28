import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalShell, LegalSection } from '@/components/legal/LegalShell'
import { CONTACTO_LEGAL, EDAD_MINIMA, TERMS_FECHA, TITULAR } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Términos de servicio — Farpi',
}

const enlace = 'font-semibold text-primary-strong underline underline-offset-2'

/**
 * Los Términos de servicio (reescritos el 28-12-2026). La fecha y la versión salen de `src/lib/legal.ts`, que es
 * también lo que queda apuntado al aceptarlos: si cambia algo relevante aquí, cambia `TERMS_VERSION` y todas las
 * cuentas los vuelven a aceptar al entrar.
 *
 * Están escritos para el caso de hoy —un proyecto personal, gratuito y **sin actividad económica**—. Si un día hay
 * ingresos (de pago, publicidad o cualquier contraprestación), cambian cosas de fondo: la información del artículo 10
 * de la LSSI, el régimen de consumo (información previa, desistimiento, confirmación) y las garantías. Está
 * contado en `docs/architecture.md`, «Textos legales».
 */
export default function TerminosPage() {
  return (
    <LegalShell
      title="Términos de servicio"
      updated={TERMS_FECHA}
      vigor="desde su publicación en esta dirección. Quien ya tenía cuenta los acepta la próxima vez que entra; hasta entonces sigue con la versión anterior."
    >
      <p>
        Estos términos —versión del {TERMS_FECHA}— son el acuerdo entre tú y quien gestiona Farpi para usar la
        aplicación. Se aceptan al crear la
        cuenta o, si entras con Google o por una invitación, en la pantalla que aparece antes de empezar. Navegar por
        esta web sin cuenta no supone aceptarlos.
      </p>

      <LegalSection heading="Quién presta el servicio">
        <p>
          Farpi lo gestiona <strong>{TITULAR}</strong> como proyecto personal, sin ánimo de lucro. Es gratuito, no
          tiene publicidad y no cobra nada por ninguna vía. Para cualquier cuestión sobre estos términos, escribe
          a{' '}
          <a href={`mailto:${CONTACTO_LEGAL}`} className={enlace}>{CONTACTO_LEGAL}</a>.
        </p>
      </LegalSection>

      <LegalSection heading="Qué es Farpi">
        <p>
          Una aplicación para organizar la casa entre las personas de una familia: calendario, tareas, listas,
          comidas, notas, cumpleaños, las cuentas del mes y las fichas de los documentos. Funciona en el navegador y
          como aplicación de Android.
        </p>
        <p>
          Farpi no es un gestor de contraseñas, ni un servicio bancario, ni un asesor financiero, médico o legal. Las
          cuentas del mes son una ayuda para la casa: sus cálculos salen de lo que la familia apunta o importa, y solo
          son tan correctos como esos datos.
        </p>
      </LegalSection>

      <LegalSection heading="Quién puede usarlo">
        <p>
          Para abrir una cuenta tienes que tener <strong>{EDAD_MINIMA} años o más</strong>. Lo confirmas con una
          casilla al registrarte o al entrar por primera vez; no te pedimos ningún documento. Si sabemos que una
          cuenta es de alguien menor de esa edad, podemos cerrarla siguiendo lo que se explica en «Suspensión».
        </p>
        <p>
          La cuenta es personal. Cuida tu contraseña y no la compartas. Si crees que alguien ha entrado en ella,
          cámbiala y escríbenos.
        </p>
        <p>
          Los hijos y otras personas sin cuenta pueden aparecer en Farpi porque los añade un adulto de la familia,
          pero no usan la aplicación por sí mismos.
        </p>
      </LegalSection>

      <LegalSection heading="Familias y quién ve qué">
        <p>
          Todo en Farpi pertenece a una familia. <strong>Las personas con cuenta en una familia ven lo mismo</strong>:
          el calendario, las tareas, las listas, las comidas, las notas, las finanzas (también los importes de las
          nóminas, si se apuntan) y las fichas de los documentos. Quien entra en una familia ve también lo que se
          apuntó antes de que llegara. Asignar algo a una persona no lo oculta a las demás.
        </p>
        <p>
          Cualquier persona de la familia puede añadir, cambiar y borrar lo que hay en ella, también lo que apuntó
          otra. Los <strong>administradores</strong> pueden además invitar a otras personas, ver las invitaciones,
          cambiar roles, quitar a alguien de la familia, cambiar los ajustes de la familia y eliminarla. Una familia
          compartida siempre conserva al menos un administrador.
        </p>
        <p>
          Ninguna persona de otra familia puede ver lo de la tuya. Lo que alguien saque de Farpi —una copia, una
          descarga, una captura o algo enviado con el menú de compartir del móvil— queda fuera de la aplicación y ya
          no depende de ella.
        </p>
      </LegalSection>

      <LegalSection heading="Tu contenido">
        <p>
          Lo que apuntas en Farpi sigue siendo tuyo o de quien tenga derecho sobre ello. Solo nos das el permiso
          necesario para guardarlo, enseñarlo a las personas de tu familia y hacer las copias técnicas que requiere
          el servicio. No lo usamos para nada más.
        </p>
        <p>
          Antes de apuntar datos de otras personas —tus hijos, otros familiares, un médico, un profesor— piensa que
          los verán todas las personas de la familia. Apunta solo lo que necesitéis para organizaros, y no subas
          documentos de terceros que no tengas derecho a guardar y compartir. Cómo tratamos esos datos y qué
          derechos tienen esas personas está en la{' '}
          <Link href="/privacidad" className={enlace}>Política de privacidad</Link>.
        </p>
      </LegalSection>

      <LegalSection heading="Uso aceptable">
        <p>No uses Farpi para:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>nada ilegal, ni para guardar o compartir contenido que infrinja derechos de otras personas;</li>
          <li>acosar o vigilar a nadie, ni para apuntar datos de personas ajenas sin motivo;</li>
          <li>intentar entrar en cuentas o familias que no son tuyas, o en los sistemas que sostienen Farpi;</li>
          <li>enviar invitaciones a quien no conoces o de forma masiva;</li>
          <li>publicar nada: Farpi es para una familia, no un sitio de difusión.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="Documentos y Google Drive">
        <p>
          Los archivos de los documentos no los guarda Farpi: van al <strong>Google Drive de quien los sube</strong>,
          en una carpeta llamada «Farpi». Farpi guarda la ficha (nombre, categoría, caducidad y la referencia del
          archivo) y sirve el archivo a la familia usando el permiso de quien lo subió. Para subir hace falta conectar
          tu Drive; para mirar, no.
        </p>
        <p>Por eso:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Quitar de Farpi</strong> puede hacerlo cualquier persona de la familia. Quita la ficha; el
            archivo sigue en el Drive de quien lo subió.
          </li>
          <li>
            <strong>Eliminar también de mi Google Drive</strong> solo lo puede hacer quien lo subió. Manda el archivo
            a la papelera de su Drive, desde donde puede recuperarlo según las condiciones de Google. Si Google no lo
            permite, no se quita nada y se explica por qué.
          </li>
          <li>
            Si quien subió un documento <strong>sale de la familia</strong> o <strong>desconecta su Drive</strong>,
            la familia deja de poder abrir ese archivo. La ficha se queda y se puede quitar.
          </li>
        </ul>
        <p>Los archivos de tu Drive están sujetos también a las condiciones de Google.</p>
      </LegalSection>

      <LegalSection heading="Avisos, tiempo y otros límites">
        <p>
          Farpi puede sufrir interrupciones o errores. Estos términos respetan tus derechos y las responsabilidades
          que establece la ley.
        </p>
        <p>
          Los avisos al móvil pueden llegar tarde o no llegar: dependen del navegador, del sistema y de servicios de
          terceros. <strong>No uses Farpi como único recordatorio</strong> de una medicación, una cita médica o un
          plazo importante. La previsión del tiempo es orientativa y viene de un servicio externo. Y conviene que
          guardes por tu cuenta lo que no podrías perder.
        </p>
      </LegalSection>

      <LegalSection heading="Suspensión">
        <p>
          Podemos limitar o suspender una cuenta solo por un motivo concreto: que incumpla estos términos de forma
          grave o repetida, que ponga en riesgo la seguridad de Farpi o de otras familias, o que lo exija la ley. La
          medida será proporcionada al motivo. Antes te avisaremos y te diremos por qué, salvo que avisar ponga en
          riesgo a otras personas o una investigación; en ese caso, te lo diremos en cuanto sea posible.
        </p>
        <p>
          Si no estás de acuerdo, escríbenos y lo revisaremos. Mientras tanto, si es viable, te daremos una forma de
          llevarte los datos de tu familia.
        </p>
      </LegalSection>

      <LegalSection heading="Cambios y cierre del servicio">
        <p>
          Si cambiamos estos términos de forma relevante, te lo diremos dentro de Farpi antes de que se apliquen,
          explicando qué cambia, y te pediremos que los aceptes de nuevo al entrar. Si no los aceptas, puedes dejar de
          usar Farpi y borrar tu cuenta. Callarse no cuenta como aceptar. Las versiones anteriores las guardamos y te
          enviamos la que pidas.
        </p>
        <p>
          Si un día Farpi deja de funcionar, avisaremos con tiempo razonable dentro de la aplicación para que cada
          familia pueda descargar su copia.
        </p>
      </LegalSection>

      <LegalSection heading="Precio">
        <p>Farpi es gratuito y no tiene cargos automáticos de ningún tipo.</p>
      </LegalSection>

      <LegalSection heading="Baja">
        <p>
          Puedes dejar de usar Farpi y borrar tu cuenta cuando quieras, desde <strong>Ajustes → Cuenta</strong> o
          escribiéndonos si no puedes entrar. Qué se borra y qué se queda está en{' '}
          <Link href="/borrar-cuenta" className={enlace}>Borrar tu cuenta</Link>.
        </p>
        <p>
          Si eres la única persona administradora de una familia compartida, primero debes nombrar a otra en Ajustes
          → Familia. Si no puedes hacerlo, escríbenos para solicitar una solución.
        </p>
      </LegalSection>

      <LegalSection heading="Ley aplicable">
        <p>
          Estos términos se rigen por la ley española, sin perjuicio de la protección que te den las normas del lugar
          donde vives cuando sean obligatorias. Si surge un problema, escríbenos primero a{' '}
          <a href={`mailto:${CONTACTO_LEGAL}`} className={enlace}>{CONTACTO_LEGAL}</a>; si no se resuelve, puedes
          acudir a los tribunales que correspondan según la ley.
        </p>
      </LegalSection>
    </LegalShell>
  )
}
