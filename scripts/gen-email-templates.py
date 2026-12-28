# Genera las plantillas de correo de Supabase desde un esqueleto común.
# Se ejecuta a mano cuando haya que cambiar el diseño de todas a la vez.
import io, os

SALIDA = 'supabase/email-templates'
FUENTE = "'Trebuchet MS',Verdana,sans-serif"

# Los colores son literales de los tokens de `src/app/globals.css`: aquí no hay
# variables CSS que valgan. Como no están enlazados, se quedan atrás solos
# —`#77716A` y `#5C7A59` sobrevivieron aquí meses después de que la app los
# subiera a `#6E6861` y `#597656` por décimas de contraste (15-09-2026)—, así
# que si se toca la paleta hay que volver a pasar por aquí.
#
# El pie iba en `muted-soft` (`#A39B93`) y da 2,56:1 sobre el crema: la propia
# paleta dice que ese token no es color de texto, y en el correo llevaba una
# frase entera. Ahora va en `muted`, como el resto (5,15:1).


# El logo es el icono de la app, `icon-192.png`, servido desde `{{ .SiteURL }}` (28-12-2026). Hasta entonces
# era una celda verde con la letra `F`, porque hay clientes que bloquean las imágenes externas hasta que se
# pulsa «mostrar imágenes» (Outlook de escritorio, correos de empresa). Gmail, el Mail de Apple y los móviles
# las enseñan de entrada. Es PNG porque Gmail no muestra SVG, y va con `alt` vacío porque el nombre ya está
# escrito debajo: bloqueada, deja un hueco en vez de repetir «Farpi».


def esqueleto(preview, titulo, cuerpo, accion, nota):
    """accion: HTML del bloque central (botón + enlace, o código)."""
    return f'''<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF7F2;margin:0;padding:0;">
  <tr>
    <td align="center" style="padding:32px 16px;">
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;">{preview}</div>
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
        <tr>
          <td align="center" style="padding:8px 0 28px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
              <tr>
                <td width="64" height="64" align="center" valign="middle" style="width:64px;height:64px;"><img src="{{{{ .SiteURL }}}}/icon-192.png" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border:0;outline:none;text-decoration:none;"></td>
              </tr>
            </table>
            <div style="font-family:{FUENTE};font-size:20px;font-weight:bold;color:#252525;padding-top:12px;letter-spacing:-0.2px;">Farpi</div>
            <div style="font-family:{FUENTE};font-size:11px;font-weight:bold;color:#6E6861;padding-top:4px;letter-spacing:2px;text-transform:uppercase;">Familia en calma</div>
          </td>
        </tr>
        <tr>
          <td style="background-color:#FFFFFF;border:1px solid #EDE9E3;border-radius:24px;padding:40px 32px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="font-family:{FUENTE};font-size:24px;line-height:32px;font-weight:bold;color:#252525;padding-bottom:16px;">{titulo}</td>
              </tr>
              <tr>
                <td style="font-family:{FUENTE};font-size:15px;line-height:24px;color:#6E6861;padding-bottom:32px;">{cuerpo}</td>
              </tr>
{accion}
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding-top:24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFF8EF;border-radius:16px;">
              <tr>
                <td style="font-family:{FUENTE};font-size:13px;line-height:20px;color:#6E6861;padding:16px 20px;">{nota}</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="font-family:{FUENTE};font-size:12px;line-height:20px;color:#6E6861;padding:28px 16px 8px 16px;">
            Farpi es una app para organizar la casa en familia.<br>Cómo tratamos los datos: <a href="{{{{ .SiteURL }}}}/privacidad" style="color:#597656;">política de privacidad</a>.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
'''


def boton(texto):
    """Botón + enlace copiable. Tabla con bgcolor para que Outlook lo pinte."""
    return f'''              <tr>
                <td align="center" style="padding-bottom:28px;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="center" bgcolor="#597656" style="border-radius:16px;">
                        <a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;padding:16px 40px;font-family:{FUENTE};font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;border-radius:16px;">{texto}</a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="font-family:{FUENTE};font-size:13px;line-height:20px;color:#6E6861;border-top:1px solid #EDE9E3;padding-top:24px;">
                  Si el botón no funciona, copia esta dirección en tu navegador:<br>
                  <a href="{{{{ .ConfirmationURL }}}}" style="color:#597656;word-break:break-all;">{{{{ .ConfirmationURL }}}}</a>
                </td>
              </tr>'''


def codigo():
    """Bloque para el código de un solo uso (reautenticación)."""
    return f'''              <tr>
                <td align="center" style="padding-bottom:28px;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="center" bgcolor="#F5F9F5" style="border-radius:16px;border:1px solid #DDEAD9;padding:20px 40px;font-family:{FUENTE};font-size:32px;font-weight:bold;color:#3D5C3A;letter-spacing:8px;">{{{{ .Token }}}}</td>
                    </tr>
                  </table>
                </td>
              </tr>'''


PLANTILLAS = {
    'confirmacion.html': dict(
        preview='Confirma tu correo y entra en Farpi, el espacio privado de tu familia.',
        titulo='Confirma tu correo',
        cuerpo='Ya casi está. Pulsa el botón para confirmar esta dirección y terminar de crear tu cuenta.',
        accion=boton('Confirmar mi correo'),
        nota='El enlace caduca en unas horas y solo puede usarse una vez. Si tú no has creado ninguna cuenta, puedes ignorar este mensaje sin hacer nada.',
    ),
    'invitacion.html': dict(
        preview='Te han invitado a la familia en Farpi.',
        titulo='Te han invitado a Farpi',
        # Quién dio el correo y qué se ve al entrar (28-12-2026): es el primer contacto con alguien cuyos datos no
        # nos ha dado él. Sin el nombre de quien invita ni el de la familia: para ponerlos habría que guardarlos en la
        # cuenta que se prepara para la persona invitada, y eso está por decidir.
        cuerpo='Una persona que administra una familia en Farpi ha dado tu correo para invitarte a unirte a ella. Si entras, verás lo que esa familia tiene apuntado (calendario, listas, comidas, finanzas y documentos), también lo de antes de que llegaras, y las demás personas verán lo que apuntes tú.',
        accion=boton('Unirme a la familia'),
        nota='El enlace caduca y solo puede usarse una vez. Si no esperabas esta invitación, puedes ignorar este mensaje. Tu correo solo se ha usado para enviártela; si quieres que lo borremos, escribe a cerredax@gmail.com.',
    ),
    'magic-link.html': dict(
        preview='Tu enlace para entrar en Farpi.',
        titulo='Tu enlace para entrar',
        cuerpo='Pulsa el botón y entrarás en Farpi sin necesidad de escribir la contraseña.',
        accion=boton('Entrar en Farpi'),
        nota='El enlace caduca en unos minutos y solo puede usarse una vez. Si no has pedido entrar, puedes ignorar este mensaje sin hacer nada.',
    ),
    'cambio-email.html': dict(
        preview='Confirma tu nueva dirección de correo en Farpi.',
        titulo='Confirma tu nueva dirección',
        cuerpo='Has pedido cambiar el correo de tu cuenta de <strong style="color:#252525;">{{ .Email }}</strong> a <strong style="color:#252525;">{{ .NewEmail }}</strong>. Confírmalo para que el cambio surta efecto.',
        accion=boton('Confirmar el cambio'),
        nota='Hasta que confirmes, tu cuenta seguirá usando la dirección anterior. Si no has pedido este cambio, ignora este mensaje y avisa al resto de la familia.',
    ),
    'recuperar-password.html': dict(
        preview='Restablece la contraseña de tu cuenta de Farpi.',
        titulo='Restablece tu contraseña',
        cuerpo='Pulsa el botón para elegir una contraseña nueva. Si entraste por invitación y aún no tienes ninguna, este es también el sitio para ponerte la primera.',
        accion=boton('Elegir contraseña nueva'),
        nota='El enlace caduca en una hora y solo puede usarse una vez. Si no has pedido cambiarla, ignora este mensaje: tu contraseña actual seguirá funcionando.',
    ),
    'reautenticacion.html': dict(
        preview='Tu código de confirmación de Farpi.',
        titulo='Confirma que eres tú',
        cuerpo='Para completar la operación, escribe este código en la aplicación:',
        accion=codigo(),
        nota='El código caduca en unos minutos. Si no estabas haciendo nada en Farpi, ignora este mensaje y cambia tu contraseña por precaución.',
    ),
}

os.makedirs(SALIDA, exist_ok=True)
for nombre, datos in PLANTILLAS.items():
    ruta = os.path.join(SALIDA, nombre)
    io.open(ruta, 'w', encoding='utf-8', newline='\n').write(esqueleto(**datos))
    print('generada', ruta)
