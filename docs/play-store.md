# Publicar Farpi en Google Play

Farpi entra en Google Play como **TWA** (Trusted Web Activity): una app Android mínima que
abre `https://www.farpi.app` a pantalla completa, sin la barra del navegador. No hay otra
base de código: lo que se publica en Vercel es lo que se ve en la app. Esta guía es el
orden en que se hace, y lo que ya está hecho en el repositorio para que funcione.

## Estado del paquete Android y de la ficha (29-12-2026)

- El proyecto Android está en `../farpi-android`, con su historial en GitHub
  (`cerredax/farpi-android`, privado): paquete `farpi.app`, versión 3, destino
  `https://www.farpi.app/home`, SDK objetivo 36 y mínimo 24, delegación de notificaciones con
  la casa en silueta como icono, barras del sistema en los colores de la app y los atajos
  «Lo que falta» y «Calendario» al dejar pulsado el icono.
- El app bundle **3 (3) está enviado a revisión para producción** (29-12-2026). Antes pasó por
  la prueba interna y el propietario lo probó en el móvil con todo bien (paso 8). Falta que
  Google lo apruebe.
- Hasta entonces, en producción sigue el 2 (2), con notas en castellano. La distribución está
  configurada **solo para España**.
- Console ya muestra la última versión de producción **publicada al 100 %**, con la notificación
  «Se ha publicado la actualización de la aplicación». Hay otros cambios listos para enviar a
  revisión; esto no confirma que estén aplicados a la ficha pública.
- La ficha pública de `farpi.app` responde 200 y muestra Farpi; el propietario confirma la
  publicación. La nueva portada ofrece «Descárgala en Google Play» con el enlace directo.
- En la ficha pública del 19-10-2026 se comprobó la declaración de Seguridad de los datos:
  trece tipos de datos, audio compartido para el dictado, cifrado en tránsito y solicitud de
  borrado (19-10-2026). No se ha confirmado la conservación del audio por su proveedor.
- Revisada el 28-12-2026 tras la revisión legal: «Sí» a la eliminación de datos a petición, con
  la URL de borrado parcial, y el audio como **tratado de forma temporal**. El propietario
  confirma que está hecho en Console; yo no he visto la consola ni la ficha pública después.
  Detalle en «Seguridad de los datos (28-12-2026)».
- La ficha recibió las capturas de octubre (19-10-2026). Las 24 imágenes de
  `google-play/capturas/` del 28-12-2026 están listas para sustituirlas en Console.
- `/.well-known/assetlinks.json` responde 200 en producción con la huella que muestra Google
  Play para la firma de la app. La API Digital Asset Links confirma la asociación.

## Lo que ya está en el repositorio

- **`public/manifest.json`** con `id: "/home"` —el mismo que tenían por defecto las PWA
  ya instaladas, porque es su `start_url`, así que no las duplica—, `scope: "/"`, `lang`,
  `categories`, los iconos `any` y `maskable`, las nueve capturas de `public/capturas/` y los
  dos atajos (`shortcuts`), que la app de Play copia al generarse.
- **`/privacidad`**, **`/terminos`** y **`/borrar-cuenta`**, las tres sin sesión
  (`PUBLIC_ROUTES`). La última es la URL de borrado de cuenta que Play exige.
- **`public/.well-known/assetlinks.json`**, con la huella pública de firma de Google Play,
  y **`/.well-known/` fuera del proxy** (`src/proxy.ts`), para que se sirva sin redirigir
  al login. Archivo y asociación con Google comprobados en producción.

## 1. Decisiones que no tienen vuelta atrás

- **Package name: `farpi.app`** (decidido el 28-09-2026). Una vez publicada la app no se
  puede cambiar nunca: otro nombre es otra app, con otra ficha y sin sus usuarios.
- **La clave de subida** que se genera en el paso 2. Con Play App Signing, Google guarda
  la clave que firma de verdad, y la de subida se puede reponer si se pierde. Aun así, se
  guarda **fuera del repositorio**, con su contraseña, en un sitio del que haya copia.

## 2. Generar la app con Bubblewrap

Hace falta Node y, la primera vez, Bubblewrap descarga él mismo el JDK y el SDK de Android.

```bash
npm i -g @bubblewrap/cli
mkdir farpi-android && cd farpi-android     # fuera de este repositorio
bubblewrap init --manifest https://www.farpi.app/manifest.json
```

El asistente pregunta. Lo que hay que contestar:

| Pregunta | Respuesta |
|---|---|
| Domain | `www.farpi.app` (el principal; el ápice redirige) |
| URL path / start URL | `/home` |
| Application name / short name | `Farpi` |
| Application ID (package) | `farpi.app` |
| Display mode | `standalone` |
| Theme / background color | `#8BA888` / `#FAF7F2` (los del manifest) |
| Notificaciones (delegación de notificaciones) | **Sí**: los avisos de las siete son Web Push y dentro de la TWA los muestra Android como de la app |
| Ubicación, Play Billing | No |
| Signing key | Crear una nueva (es la clave de subida del paso 1) |

Comprueba en el `twa-manifest.json` que ha generado que el `packageId` es `farpi.app` y
que las notificaciones están activadas. Después:

```bash
bubblewrap build
```

Deja un `app-release-bundle.aab`, que es lo que se sube a Play.

## 3. Crear la app en Play Console

1. Cuenta de desarrollador (pago único de 25 $).
2. **Crear app** → nombre «Farpi», idioma predeterminado español (España), app gratuita.
3. **Integridad de la app**: dejar activado **Play App Signing** (es el valor por defecto).
4. Subir el `.aab` a la pista de **prueba cerrada** (paso 6).

## 4. `assetlinks.json`: que la app sea de este dominio

Sin este archivo, Android no se cree que la app y la web son la misma cosa y la TWA
enseña la barra del navegador arriba.

1. En Play Console → **Protegida con Play** → **Protección de Play Store** →
   **Gestiona la firma de aplicaciones de Play**, copia la **huella
   SHA-256 del certificado de firma de apps**. La de Google, no la de subida: la app que
   se instala la firma Google.
2. Créalo en `public/.well-known/assetlinks.json`:

   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": {
       "namespace": "android_app",
       "package_name": "farpi.app",
       "sha256_cert_fingerprints": ["AA:BB:…la huella entera…"]
     }
   }]
   ```

   Si también se quiere instalar a mano el `.apk` que genera Bubblewrap para probarlo
   antes de Play, se añade a la lista la huella de la clave de subida, que se lee con
   `keytool -list -v -keystore android.keystore` en la carpeta de Bubblewrap.
3. Commit, push y despliegue. Comprueba que responde **200 con JSON** y sin redirigir:

   ```bash
   curl -i https://www.farpi.app/.well-known/assetlinks.json
   ```

   Y que Google lo acepta:
   `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://www.farpi.app&relation=delegate_permission/common.handle_all_urls`

## 5. La ficha de la tienda

- **Icono** 512×512 y **gráfico destacado** 1024×500: ya cargados en Console.
- **Capturas de la ficha**: `node scripts/gen-capturas-play.mjs` genera ocho por formato en
  `google-play/capturas/telefono/`, `tablet-7/` y `tablet-10/`. Teléfono y tablet de 7 pulgadas:
  1080×1920; tablet de 10 pulgadas en horizontal: 1920×1080. PNG RGB sin transparencia, con
  datos ficticios, reloj fijo y comprobaciones de carga, errores y desbordamiento. El orden
  numerado es Inicio, Calendario, Listas, Tareas, Comidas, Finanzas, Notas y Documentos.
  Hay que subir los PNG de cada carpeta a su sección en la ficha predeterminada, revisar y
  guardar los cambios. No se actualizan automáticamente al desplegar la web ni al subir un AAB.
  Las de la portada (`public/capturas/`) se generan con `node scripts/gen-capturas.mjs`.
  Ambos comandos usan la misma demo. En Windows, `$env:FARPI_CANAL = 'msedge'` permite usar Edge
  instalado en el equipo para las capturas y las pruebas de Playwright.
- **Política de privacidad**: `https://www.farpi.app/privacidad`.
- **Borrado de cuenta**: `https://www.farpi.app/borrar-cuenta`. Si Play pregunta si se
  pueden borrar datos sin borrar la cuenta: sí, cada cosa se borra desde la app.
- **Clasificación de contenido**: el cuestionario de IARC. Sin violencia, sin juego, sin
  contenido generado que se comparta con desconocidos: todo queda dentro de la familia.
- **Público objetivo**: adultos. Para tener cuenta hay que tener 18 años o más (desde el
  28-12-2026 se confirma con una casilla al registrarse o al entrar), aunque la app guarde
  datos de los hijos que meten los padres.
- **Seguridad de los datos**: ver el apartado siguiente. Las categorías de Play no son las
  del RGPD: aquí se responde a lo que pregunta Play, y `/privacidad` cuenta lo demás.

### Seguridad de los datos (28-12-2026)

Lo que quedó declarado tras la revisión legal, comparando `data_safety_farpi.csv` (la exportación
del 17-10-2026 que hay en la raíz) con lo que hace el código. Lo cambió el propietario en Console
el 28-12-2026; el CSV de la raíz **no** se ha vuelto a exportar, así que no refleja los dos cambios.

| Pregunta de Play | Antes | Declarado | Por qué |
|---|---|---|---|
| Eliminación de datos a petición (`PSL_SUPPORT_DATA_DELETION_BY_USER`) | En blanco | **Sí** | Cada cosa se borra desde la app, y la cuenta entera en Ajustes o por correo |
| URL de eliminación de datos (`PSL_DATA_DELETION_URL`) | En blanco | `https://www.farpi.app/borrar-cuenta#borrar-solo-una-parte` | Borrar datos sin borrar la cuenta |
| URL de eliminación de la cuenta | `https://www.farpi.app/borrar-cuenta` | Sin cambio | |
| Audio: ¿se trata de forma temporal? | No | **Sí** | Farpi no recibe audio: lo transcribe el navegador (en Android, Google) y solo se guarda el texto confirmado. Se mantiene «recogido y compartido», opcional, funcionalidad: lo prudente, porque el reconocimiento lo hace Google |
| Métodos de creación de cuenta | Usuario y contraseña, y OAuth | Sin cambio | Google está activo en Supabase Auth (comprobado el 28-12-2026). No hay enlace mágico para entrar: el enlace por correo es solo para recuperar la contraseña |
| Ubicación | No declarada | Sin cambio | La ciudad del tiempo la escribe un administrador; no se lee la ubicación del dispositivo |
| Información financiera | Historial de compras y otra información financiera | Sin cambio | Solo los cuatro últimos dígitos de la cuenta, dentro de la huella de cada apunte importado; está en `/privacidad` |
| Resto de tipos (nombre, correo, IDs, otra información personal, fotos, salud, calendario, archivos, contenido del usuario, ID de dispositivo) | Recogidos, no compartidos, no temporales | Sin cambio | Coinciden con la app. El ID de dispositivo es la suscripción de avisos |
| Cifrado en tránsito | Sí | Sin cambio | HTTPS y HSTS |

**Público objetivo**: tiene que ser solo 18 años o más, la edad mínima de los Términos desde el
28-12-2026. No consta qué hay marcado en Console: comprobarlo.

Si se cambia algo de lo que Farpi trata (un tipo de dato nuevo, un proveedor que recibe datos,
la ubicación del dispositivo), esta tabla y la declaración de Console se revisan a la vez.

Texto propuesto para la ficha, si Play pide una descripción del borrado:

> Puedes borrar tu cuenta desde Ajustes → Cuenta → Borrar mi cuenta, o escribiendo a
> cerredax@gmail.com si no puedes entrar. Se borran tu cuenta, tu pertenencia a cada familia,
> las familias en las que eres la única persona, tus avisos y la conexión con Google Drive.
> En una familia compartida, lo que apuntaste para todos se queda para las demás personas.
> Los archivos de tus documentos siguen en tu Google Drive. Detalle en
> https://www.farpi.app/borrar-cuenta


- **Acceso para revisión**: Play pide una cuenta con la que entrar. Hay que crearla en
  la base real, porque no hay otro entorno; una familia de prueba con datos inventados, y
  borrarla después de la revisión.

## 6. La prueba cerrada

Las cuentas personales de desarrollador creadas después del 13-11-2023 tienen que pasar
una **prueba cerrada con al menos 12 testers inscritos durante 14 días seguidos** antes de
poder pedir producción (comprobado en la ayuda de Play el 28-09-2026). Es lo que más
tarda del proceso:

1. Pista **Prueba cerrada** → lista de testers por correo (cuentas de Google).
2. Cada tester acepta la invitación desde el enlace de inscripción e instala la app.
3. Catorce días sin que ninguno se dé de baja. Después, **Solicitar acceso a producción**.

## 7. Al publicar

- Verificar el enlace a la ficha en la portada (`PLAY_STORE_PUBLICADA` en `src/lib/constants.ts`).
- Actualizar `docs/project-status.md` y `docs/produccion.md`.
- Una versión nueva de la web **no** obliga a subir una versión nueva a Play: la TWA carga
  la web. Solo hace falta un `.aab` nuevo si cambia algo de la parte Android (el icono, el
  nombre, la huella, la versión de Bubblewrap, los atajos).

## 8. Una versión nueva de la app Android

El proyecto vive en `../farpi-android`, con su historial en GitHub (`cerredax/farpi-android`,
privado). `android.keystore` está en `.gitignore` y no debe salir de esa carpeta.

1. Se cambia `twa-manifest.json` y se regenera con `bubblewrap update`, que sube la versión
   (`--skipVersionUpgrade` si la que hay aún no se ha subido a Play). `app/build.gradle` sale
   de ahí: no se edita a mano.
2. Bubblewrap **descarga de `www.farpi.app`** el manifiesto web y los iconos, también los de los
   atajos: lo que cambie en la web tiene que estar desplegado antes del `update`.
3. `manifest-checksum.txt` es el SHA-1 de `twa-manifest.json`. Si no cuadra, `bubblewrap build`
   cree que se ha editado y se ofrece a regenerar; por eso `.gitattributes` fija ese archivo en
   LF. Compilar reescribe `app/src/main/res/xml/shortcuts.xml`, y se commitea tal como queda.
4. `bubblewrap build` pide las dos contraseñas del keystore y deja `app-release-bundle.aab`,
   que es lo que se sube, y `app-release-signed.apk`. El APK lleva la clave de subida, que no
   está en `assetlinks.json` (ahí va la de Google): instalado a mano enseña la barra del
   navegador. Para probar, la prueba interna.
5. Play Console → **Probar y publicar → Pruebas → Prueba interna** → **Crear nueva versión**,
   subir el `.aab` y **Guardar y publicar**. Se instala desde el enlace de tester con la misma
   cuenta de Google del móvil.
6. En el móvil: sin barra del navegador, los atajos abren su pantalla, las barras del sistema
   van en los colores de la app (también en modo oscuro) y el icono de una notificación es la
   casa. Si todo va bien, **Promocionar versión → Producción** con el mismo `.aab`.
