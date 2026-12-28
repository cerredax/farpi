# Plantillas de correo

Los correos que envía Supabase Auth. Se pegan **a mano** en el dashboard: Supabase no las lee de este repositorio, aquí están para versionarlas y no perderlas.

## Dónde se pegan

Authentication → **Emails** → pestaña *Templates* → elige la plantilla → rellena *Subject heading* y pega el fichero en *Message body*.

| Plantilla de Supabase | Fichero | Asunto |
|---|---|---|
| Confirm signup | `confirmacion.html` | `Confirma tu correo para entrar en Farpi` |
| Invite user | `invitacion.html` | `Te han invitado a Farpi` |
| Magic Link | `magic-link.html` | `Tu enlace para entrar en Farpi` |
| Change Email Address | `cambio-email.html` | `Confirma tu nueva dirección de correo` |
| Reset Password | `recuperar-password.html` | `Restablece tu contraseña de Farpi` |
| Reauthentication | `reautenticacion.html` | `Tu código de Farpi: {{ .Token }}` |

En el asunto también se pueden usar variables, y en el de reautenticación compensa: se lee el código sin abrir el mensaje.

## Cómo están escritas

Con **tablas y estilos en línea**, que es lo único que soportan todos los clientes de correo: nada de flexbox, grid ni hojas de estilo externas. Parece HTML antiguo porque es lo que funciona en todas partes. Los colores son los tokens de `src/app/globals.css`, copiados como literales porque aquí no hay variables CSS que valgan. Copiados quiere decir **sin enlazar**: si se toca la paleta hay que volver a pasar por aquí, o se quedan atrás sin que nada avise. Y la regla de la paleta vale igual en el correo: `muted-soft` no es color de texto (el pie iba en él, a 2,56:1, hasta el 15-09-2026).

Detalles que conviene no romper al editarlas:

- **El logo es el icono de la app**, `{{ .SiteURL }}/icon-192.png`, desde el 28-12-2026. PNG y no `app-icon.svg`, porque Gmail no muestra SVG. Va con `alt` vacío: «Farpi» ya está escrito debajo, así que en un cliente que bloquea las imágenes externas (Outlook de escritorio, correos de empresa) queda un hueco en vez del nombre repetido. Gmail, el Mail de Apple y los móviles las enseñan de entrada. **En la vista previa del panel de Supabase no se ve**: la variable se rellena al enviar, no ahí. Antes fue una celda verde con la letra `F`, y antes del 15-09-2026 una `N`, de Nido.
- **El botón es una tabla con `bgcolor`**, no un `<div>` con fondo. Es lo que hace que también se vea en Outlook.
- **El enlace aparece dos veces**: en el botón y como texto copiable. Hay clientes y filtros corporativos que desactivan los botones.
- **El primer `<div>` oculto** es el texto de vista previa que se lee en la bandeja de entrada, antes de abrir el mensaje.
- La fuente es `Trebuchet MS` con alternativas: Nunito, la de la app, no está disponible en los clientes de correo.

## Variables

Supabase ofrece `{{ .ConfirmationURL }}`, `{{ .Token }}`, `{{ .TokenHash }}`, `{{ .Email }}`, `{{ .SiteURL }}` y `{{ .NewEmail }}`. De esas, aquí se usan cinco: `{{ .ConfirmationURL }}` en las cinco plantillas con botón de acción, `{{ .Token }}` en la de reautenticación, `{{ .Email }}` y `{{ .NewEmail }}` en el cambio de dirección, que enseña las dos direcciones para que se vea de dónde a dónde va el cambio, y `{{ .SiteURL }}` en el pie de todas, para enlazar la política de privacidad, y en el logo (desde el 28-12-2026; el pie decía «Solo vosotros veis vuestros datos», que no era exacto). Ninguna plantilla escribe un dominio a pelo: el enlace siempre sale de la variable, así que un cambio de dominio no obliga a volver por aquí.

`reautenticacion.html` muestra el código de un solo uso en lugar de un botón de acción. Conserva el enlace a la política de privacidad del pie.

## Ver una plantilla antes de subirla

Sustituye las variables por valores de ejemplo y abre el fichero en el navegador. Conviene mirarla en móvil: la mayoría de estos correos se abren desde el teléfono.

Las seis se generan desde un esqueleto común, `scripts/gen-email-templates.py`. Si hay que cambiar el diseño de todas a la vez —o la paleta—, se edita el generador y se vuelve a ejecutar (`python scripts/gen-email-templates.py`), en lugar de tocar los seis ficheros a mano.

Y al revés también: **estos seis `.html` son su salida y no se editan sueltos**, o la siguiente pasada del generador se lleva por delante el arreglo sin avisar. Es la misma trampa que costó los cinco `.sql` sueltos de `supabase/` el 15-09-2026: dos copias de lo mismo y ninguna manera de saber cuál vale. Para comprobar que no ha pasado, se regenera en otra carpeta y se comparan los seis ficheros; el 28-12-2026 se compararon las seis salidas del generador en memoria con los archivos del repositorio y coincidieron.
