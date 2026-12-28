/**
 * Los textos de la portada, fuera del JSX (28-09-2026).
 *
 * Salieron del componente para que la portada se pueda traducir **sin tocar la
 * maqueta**: `LandingPage` recibe uno de estos objetos y pinta lo que diga, y la
 * versión en inglés será otro objeto con la misma forma. `TextosPortada` es el
 * contrato, así que TypeScript no deja compilar una traducción a la que le
 * falte una frase. Qué más hace falta para abrir `/en`, en
 * `docs/architecture.md`, sección «La portada en otro idioma».
 *
 * Aquí solo van **textos**. Qué capturas se enseñan y en qué orden es maqueta y
 * se queda en el componente.
 *
 * Las reglas de siempre siguen valiendo, y alguna la vigila
 * `e2e/unit/portada-textos.spec.ts`: ni un guion largo, se dice «casa» y no
 * «hogar», y **los títulos no llevan punto final**. El nombre de la app se
 * escribe tal cual, «Farpi»: el componente lo reconoce dentro de cualquier frase
 * y lo marca solo.
 *
 * Cada pie describe lo que se ve en su captura. Si al regenerarlas cambia
 * el ejemplo, hay que revisar el pie y el texto alternativo.
 */

type Ejemplo = { titulo: string; texto: string; alt: string }

export type TextosPortada = {
  /**
   * El `lang` de la página. `<html lang="es">` lo fija el layout raíz para toda
   * la app, así que la portada lo repite en su envoltorio: es lo que usa un
   * lector de pantalla para elegir la voz, y lo que hace que `/en` no se lea
   * con pronunciación castellana.
   */
  idioma: string
  /** El nombre accesible del logo de la barra, que lleva a la portada. */
  irAlInicio: string
  titular: string
  entradilla: string
  acciones: { crear: string; entrar: string; ver: string }
  registro: { texto: string; instalacion: string }
  /** El enlace a la ficha de Google Play, cuando ya está publicada. */
  disponiblePlay: string
  /** El texto de Omar, contado como un reportaje: su primera frase en grande y el resto en columna. */
  historia: {
    frase: string
    autor: string
    leer: string
    parrafos: string[]
    /** Va delante del correo de contacto, que el componente pone como enlace. */
    sugerencias: string
  }
  capturas: {
    titulo: string
    vistaPrevia: string
    ampliar: string
    ampliada: string
    inicio: Ejemplo
    listas: Ejemplo
    calendario: Ejemplo
  }
  preguntas: {
    titulo: string
    lista: { pregunta: string; respuesta: string }[]
  }
  pie: {
    autor: string
    privacidad: string
    terminos: string
    borrarCuenta: string
  }
}

export const PORTADA_ES: TextosPortada = {
  idioma: 'es',
  irAlInicio: 'Farpi, inicio',
  // El lema de la marca, aquí en forma de pregunta.
  titular: '¿Qué tenemos que saber hoy en casa?',
  entradilla:
    'Farpi es la app familiar para compartir la agenda, las tareas y la compra. Si apuntas que falta leche, todos lo veis en la lista.',
  acciones: {
    crear: 'Crear mi familia',
    entrar: 'Entrar',
    ver: 'Ver las pantallas',
  },
  registro: {
    texto: 'Después podrás invitar a tu familia por correo.',
    instalacion: 'Puedes usar Farpi en el navegador o instalarla en Android.',
  },
  disponiblePlay: 'Descárgala en Google Play',
  /**
   * El texto de Omar, y el único sitio de la página donde no habla la app.
   *
   * **Lo escribió él.** Las dos versiones anteriores se redactaron a partir de lo
   * que contó y las dos sonaban a folleto, cada una a su manera: la primera
   * demasiado redonda, la segunda demasiado cortada, a frases de tres palabras
   * que piden aplauso. La buena salió cuando la dictó él y la edición se limitó a
   * la ortografía, dos concordancias y partir una frase que se trababa.
   *
   * Así que aquí no se "mejora la redacción". Si algún día hay que cambiar algo,
   * se le pregunta a él y se vuelve a tocar lo mínimo: lo que hace que esto no
   * parezca escrito por una máquina es justo lo que un corrector querría
   * arreglar. **Y lo mismo vale para traducirlo**: la versión en inglés la tiene
   * que dar por buena él, no basta con que esté bien traducida.
   *
   * Hasta el 28-09-2026 se presentaba como una carta —título «Por qué existe
   * Farpi», la frase de las discusiones sacada aparte en grande, fondo cálido y
   * firma—, y a unos amigos les pareció hecha con IA. No eran las palabras: era
   * el disfraz de «carta del fundador», que es lo que sale en cualquier
   * plantilla. Ahora va como un reportaje, sin caja ni firma, y el texto es el
   * mismo. Solo cambian dos cosas: la primera frase se separa para ir en grande,
   * y por eso pierde el punto, que es un título; y la de las discusiones vuelve a
   * su sitio en la lista de párrafos, que es donde la escribió.
   */
  historia: {
    frase: 'Desde que nació mi hija creo que perdí memoria',
    autor: 'Omar García Carballo, septiembre de 2026',
    leer: 'Leer la historia',
    parrafos: [
      'Eso, unido a la cantidad de cosas pequeñas que hay que tener presentes cada día y al cambio que supone un hijo en tu vida, me hizo sentir que necesitaba un poco de organización: que ya no valía lo de antes.',
      'Lo que pretendía era tener un sitio de familia donde los dos viéramos lo mismo sin tener que preguntárnoslo. Así surgió este proyecto personal, que se llama Farpi en honor a un juego de palabras con los apellidos de mi hija.',
      'Esta aplicación está hecha para que no se nos pase nada, y también para evitar discusiones tontas por los despistes.',
      'La publico porque considero que, si a mí me es útil, puede serlo para los demás. Si es de vuestro agrado, bienvenidos sois a uniros. Se trata de hacer el día un poco más fácil, no tiene más.',
    ],
    sugerencias: 'Cualquier sugerencia es bienvenida:',
  },
  capturas: {
    titulo: 'Pantallas de ejemplo de Farpi',
    vistaPrevia: 'Vista previa',
    ampliar: 'Ampliar',
    ampliada: 'Vista ampliada',
    // `alt` empieza por «Pantalla de Inicio»: `e2e/smoke.spec.ts` la busca así.
    inicio: {
      titulo: 'Hoy',
      alt: 'Pantalla de Inicio en Farpi, con las citas, las tareas y las comidas de hoy',
      texto: 'El pediatra a las 10:30, la vitamina de Cris y el menú de hoy, todo a la vista.',
    },
    listas: {
      titulo: 'Compra',
      texto: 'En la compra faltan café y leche. En la farmacia, suero. Cada lista se comparte con la familia.',
      alt: 'Pantalla de Listas en Farpi, con lo que falta en cada lista',
    },
    calendario: {
      titulo: 'Calendario',
      texto: 'El 17 hay dos citas y una tarea. María da la vitamina a Cris. El jueves, Carlos escanea el contrato.',
      alt: 'Pantalla del mes en Farpi, con el 17 de junio marcado y sus planes debajo',
    },
  },
  preguntas: {
    titulo: 'Preguntas frecuentes',
    // Contestan como una persona, y solo a lo que se pregunta de verdad. La mejor
    // fuente son las que le hacen a Omar quienes la ven por primera vez.
    lista: [
      {
        pregunta: '¿Quién ve lo que apuntamos?',
        respuesta:
          // No «nadie más» (28-12-2026): lo guardan proveedores, y quien entra en la familia ve también lo de antes.
          'Las personas con cuenta en vuestra familia, y todas lo mismo, también lo que se apuntó antes de que llegaran. Ninguna otra familia lo ve, y Farpi no es un sitio donde publicar nada. Para funcionar, los datos se guardan en los servidores de los proveedores de Farpi; quiénes son y qué hacen, en la política de privacidad.',
      },
      {
        pregunta: '¿Cuántos podemos ser?',
        respuesta:
          'Los que seáis. Los dos, o los dos y los abuelos. Le mandas un correo a cada uno y quien entra ve y apunta lo mismo que el resto, desde el primer día.',
      },
      {
        pregunta: '¿Hay que instalar algo?',
        respuesta:
          'No. Farpi se abre en el navegador y va igual en el móvil, en la tablet y en el ordenador, con la misma cuenta y lo mismo apuntado en los tres. Si te apetece, en el móvil la añades a la pantalla de inicio y se comporta como una app más.',
      },
      {
        pregunta: '¿Dónde acaban mis documentos?',
        respuesta:
          'En tu propio Google Drive, no en un cajón nuestro. Farpi guarda solo la ficha (qué es, de quién es, cuándo caduca) y se la enseña a tu familia.',
      },
      {
        pregunta: '¿Me avisa de las cosas?',
        respuesta:
          'Solo si tú quieres. Lo enciendes en Ajustes y te llega un aviso al móvil con lo que toca ese día. Si no lo enciendes, Farpi no te dice nada.',
      },
      // Lo que dice tiene que ser lo que hay: la copia es `BackupCard` y el
      // borrado `DeleteAccountCard`, los dos en Ajustes → Cuenta. Quien ya no
      // puede entrar tiene «Borrar la cuenta» en el pie.
      {
        pregunta: '¿Y si un día queremos irnos?',
        respuesta:
          // Era «Os lo lleváis todo» (hasta el 28-12-2026), y los archivos de Documentos no van en la copia.
          'En Ajustes → Cuenta puedes descargar una copia de los datos de tu familia. La copia incluye las fichas de los documentos si eliges esa categoría. Para conservar los archivos, descárgalos por separado antes de perder el acceso. Ahí mismo se borra la cuenta.',
      },
    ],
  },
  pie: {
    autor: 'Un proyecto personal de Omar García Carballo.',
    privacidad: 'Privacidad',
    terminos: 'Términos',
    borrarCuenta: 'Borrar la cuenta',
  },
}
