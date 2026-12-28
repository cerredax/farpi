import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalShell, LegalSection } from '@/components/legal/LegalShell'
import { BORRAR_CUENTA_FECHA, CONTACTO_LEGAL, TITULAR } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Borrar tu cuenta — Farpi',
}

const enlace = 'font-semibold text-primary-strong underline underline-offset-2'

function Correo({ asunto }: { asunto: string }) {
  return (
    <a href={`mailto:${CONTACTO_LEGAL}?subject=${encodeURIComponent(asunto)}`} className={enlace}>
      {CONTACTO_LEGAL}
    </a>
  )
}

/**
 * Cómo se borra una cuenta de Farpi, **sin tener que entrar** (28-09-2026; reescrita el 28-12-2026).
 *
 * Google Play exige un enlace público donde pedir el borrado de la cuenta y de sus datos sin instalar la app. El
 * borrado de verdad sigue en Ajustes → Cuenta; esta página lo explica y da la vía para quien ya no puede entrar, que
 * es escribir. Por eso va en `PUBLIC_ROUTES`, como `/privacidad` y `/terminos`.
 *
 * Lo que dice que se borra tiene que ser lo que hacen `/api/account/delete` y `delete_account_families`: si cambia
 * una cosa, cambia la otra. Los nombres de los botones, los de `ajustes.borrarCuenta` en el diccionario.
 */
export default function BorrarCuentaPage() {
  return (
    <LegalShell title="Borrar tu cuenta" updated={BORRAR_CUENTA_FECHA}>
      <p>
        Puedes borrar tu cuenta de Farpi, la aplicación familiar que gestiona {TITULAR}, cuando quieras: desde la
        propia app o, si no puedes entrar, escribiéndonos. Aquí está cómo, qué se borra, qué se queda y por qué.
      </p>

      <LegalSection heading="Desde la app">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Entra en Farpi y ve a <strong>Ajustes → Cuenta</strong>.</li>
          <li>
            Al final de la pantalla, pulsa <strong>Borrar mi cuenta</strong>. Antes de borrar te enseña qué familias se
            borran enteras, de cuáles sales y qué pasa con tus documentos.
          </li>
          <li>Escribe el correo de la cuenta para confirmar y pulsa el botón <strong>Borrar la cuenta</strong>.</li>
        </ol>
        <p>El borrado se hace en ese momento y no se puede deshacer.</p>
        <p>
          Si eres la única persona administradora de una familia compartida, primero debes nombrar a otra en Ajustes
          → Familia. Si no puedes hacerlo, escríbenos para solicitar una solución a{' '}
          <Correo asunto="Borrar mi cuenta de Farpi" />.
        </p>
        <p>
          Si la app te dice que <strong>ya no estás en ninguna familia, pero la cuenta no se ha podido borrar</strong>,
          vuelve a pulsar Borrar mi cuenta: el segundo intento solo borra la cuenta, no toca nada más. Si vuelve a
          fallar, escríbenos.
        </p>
      </LegalSection>

      <LegalSection heading="Si no puedes entrar">
        <p>
          Escríbenos a <Correo asunto="Borrar mi cuenta de Farpi" /> desde el correo con el que te registraste, con el
          asunto «Borrar mi cuenta de Farpi». Si escribes desde otro correo, te pediremos lo justo para comprobar que
          la cuenta es tuya. Borraremos la cuenta como lo haría la app y te lo confirmaremos en un plazo máximo de
          30 días.
        </p>
        <p>
          Si eres la única persona administradora de una familia compartida, te preguntaremos a quién nombrar antes de
          borrar.
        </p>
      </LegalSection>

      <LegalSection heading="Qué se borra">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Tu cuenta: correo, nombre, contraseña y sesiones.</li>
          <li>Tu pertenencia a cada familia.</li>
          <li>
            Las familias en las que eres la única persona, enteras: todo lo apuntado en ellas y las fichas de sus
            documentos.
          </li>
          <li>Los avisos de todos tus dispositivos.</li>
          <li>
            La conexión con tu Google Drive, y se retira el permiso que diste a Farpi en Google. Ningún archivo se
            borra.
          </li>
          <li>El registro de la aceptación de los Términos y el de las invitaciones que enviaste.</li>
          <li>Las invitaciones que se hicieron a tu correo, en cualquier familia.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="Qué se queda y por qué">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            En una familia <strong>compartida</strong>, lo que apuntaste para todos —un plan, un gasto, una lista, una
            nota— se queda para las demás personas, porque también es suyo. Si algo de eso te identifica y quieres que
            se borre, pídeselo a la familia o escríbenos.
          </li>
          <li>
            Las <strong>fichas de los documentos</strong> que subiste se quedan en esas familias, pero ya no abren su
            archivo. Cualquiera de la familia puede quitarlas.
          </li>
          <li>
            Los <strong>archivos</strong> de esos documentos siguen en tu Google Drive, en la carpeta «Farpi». Son
            tuyos: bórralos desde tu Drive si quieres.
          </li>
          <li>
            Las <strong>invitaciones que enviaste</strong> siguen en su familia con el correo de quien invitaste, porque
            son de la familia.
          </li>
          <li>
            Las <strong>copias</strong> que alguien haya descargado y lo que se haya compartido fuera de Farpi están en
            sus dispositivos: Farpi no puede borrarlas.
          </li>
          <li>
            Los <strong>registros técnicos</strong> de los proveedores se borran según sus propios plazos.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="Antes de borrar">
        <p>
          En <strong>Ajustes → Cuenta</strong> puedes descargar una copia de los datos de tu familia. La copia incluye
          las fichas de los documentos si eliges esa categoría. Para conservar los archivos, descárgalos por separado
          antes de perder el acceso.
        </p>
        <p>
          La copia va cifrada con una clave que eliges, salvo que prefieras guardarla sin cifrar; sin la clave no se
          puede abrir. Hoy no se puede volver a cargar en Farpi.
        </p>
      </LegalSection>

      <LegalSection heading="Borrar solo una parte">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Un plan, una tarea, un gasto, una nota…</strong>: ábrelo y pulsa <strong>Eliminar</strong>.
          </li>
          <li>
            <strong>Un documento</strong>: ábrelo y pulsa Eliminar. <strong>Quitar de Farpi</strong> borra la ficha;
            si lo subiste tú, <strong>Eliminar también de mi Google Drive</strong> manda además el archivo a la
            papelera de tu Drive.
          </li>
          <li>
            <strong>Una familia entera</strong>: Ajustes → Familia, editar la familia y{' '}
            <strong>Eliminar familia</strong>. Solo lo pueden hacer los administradores, y solo se ofrece si perteneces
            a otra familia más.
          </li>
          <li>
            <strong>Salir de una familia</strong>: no hay botón para salir por tu cuenta. Pide a un administrador que te
            quite, o escríbenos.
          </li>
          <li>
            <strong>Los avisos de este dispositivo</strong>: Ajustes → Cuenta, <strong>Desactivar notificaciones</strong>.
          </li>
          <li>
            <strong>La conexión con Google Drive</strong>: Ajustes → Sincronización,{' '}
            <strong>Desconectar Google Drive</strong>. Retira el permiso en Google y no borra ningún archivo.
          </li>
        </ul>
        <p>
          Para borrar algo que no puedes quitar tú, escribe a <Correo asunto="Borrar datos de Farpi" /> indicando qué
          dato es. Más detalle en la <Link href="/privacidad" className={enlace}>Política de privacidad</Link>.
        </p>
      </LegalSection>
    </LegalShell>
  )
}
