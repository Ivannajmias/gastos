# Cómo instalar la app de gastos

Esta guía es para dejar la app andando en tu celular. Lleva unos 15 minutos y se hace una sola vez.

> **Antes de compartir esta guía** hay que completar el enlace `ENLACE-DE-LA-PLANILLA`, que todavía no existe.
> Al final está cómo conseguirlo (sección "Para quien prepara la plantilla").

## Qué vas a tener

- Una app en tu celular con tus gastos, ordenados por categoría.
- Los gastos de tu banco (Itaú y Santander) entran solos, leyendo los avisos que el banco te manda por mail.
- Podés cargar gastos a mano en cualquier momento, también sin conexión.

## Quién puede ver tus gastos

**Solo vos.** Tus gastos se guardan en tu celular y en una planilla de tu propio Google Drive.
No hay ningún servidor en el medio que los reciba.

Una aclaración honesta: la app la publica quien te pasó esta guía, y una app publicada se actualiza sola.
Hoy no manda tus datos a ningún lado, y su código es público para quien quiera comprobarlo, pero estás confiando en esa persona.

## Qué necesitás

- Tu cuenta de Gmail, la misma donde te llegan los avisos del banco.
- Una computadora para los pasos 1 a 3. Desde el celular son muy incómodos.
- Tu celular para los pasos 4 y 5.

---

## Paso 1: copiá la planilla a tu Drive

1. En la computadora, abrí este enlace con tu cuenta de Gmail: `ENLACE-DE-LA-PLANILLA`
2. Google te pregunta si querés hacer una copia. Tocá **Hacer una copia**.
3. Se abre una planilla nueva, que ya es tuya. Dejala abierta.

## Paso 2: publicá la conexión con la app

Este paso crea la dirección por la que tu app le pide los gastos a tu planilla.

1. En la planilla, arriba, entrá a **Extensiones > Apps Script**. Se abre otra pestaña.
2. Arriba a la derecha, tocá el botón azul **Implementar** y elegí **Nueva implementación**.
3. Al lado de "Seleccionar tipo" tocá el engranaje y elegí **Aplicación web**.
4. Completá así:
   - **Ejecutar como:** Yo
   - **Quién tiene acceso:** Cualquier usuario
5. Tocá **Implementar**.
6. Google te pide autorizar. Seguí el recuadro "Aviso de app no verificada" de más abajo.
7. Al terminar aparece una dirección que termina en `/exec`. Tocá **Copiar** y después **Listo**.
8. Cerrá esa pestaña y volvé a la planilla.

"Cualquier usuario" suena raro, pero no significa que cualquiera vea tus gastos: la dirección es
larguísima y, además, sin tu código secreto (paso 3) la planilla no responde nada.

### Aviso de "app no verificada"

Google muestra una pantalla que dice **"Google no ha verificado esta aplicación"**. Es normal y esperado:
aparece con cualquier programa casero que no pasó por una revisión de Google, que es un trámite pensado para empresas.
En este caso el programa es tuyo: vive en tu planilla y corre con tu cuenta.

1. Elegí tu cuenta de Gmail.
2. En la pantalla de aviso tocá **Configuración avanzada** (abajo a la izquierda).
3. Tocá **Ir a Gastos (no seguro)**.
4. Revisá los permisos y tocá **Permitir**.

Los permisos que pide, y para qué:

| Permiso | Para qué |
| --- | --- |
| Ver tus mensajes de Gmail | Leer los avisos del banco. Es solo lectura: no puede mandar, borrar ni modificar mails. |
| Ver y editar esta planilla | Guardar ahí tus gastos. Solo esta planilla, no el resto de tu Drive. |
| Ejecutarse cuando no estás | Revisar si hay avisos nuevos cada minuto. |
| Conectarse a un servicio externo | Solo si conectás Splitwise o activás las notificaciones. |
| Mostrar ventanas en la planilla | El menú "Gastos" y el código de vinculación. |

## Paso 3: configurá la planilla

1. Recargá la planilla (F5). Arriba aparece un menú nuevo: **Gastos**. Puede tardar unos segundos.
2. Entrá a **Gastos > Configurar**.
3. Si te vuelve a pedir autorización, repetí lo del recuadro de arriba y después volvé a tocar **Gastos > Configurar**.
4. Te pide una dirección: pegá la que copiaste en el paso 2 (la que termina en `/exec`). Si la perdiste, está en **Extensiones > Apps Script > Implementar > Administrar implementaciones**.
5. Aparece una ventana con un **código de vinculación** largo, que empieza con `GASTOS1.`. Tocá **Copiar**.
6. Mandate ese código a vos misma para tenerlo en el celular. Por ejemplo, un mail a tu propia dirección.

**Ese código es tu llave.** Quien lo tenga puede leer tus gastos. No lo compartas ni lo publiques.
Si lo perdés, lo volvés a ver en **Gastos > Ver código de vinculación**.

## Paso 4: instalá la app en el celular

### iPhone

1. Abrí **Safari** (tiene que ser Safari) y entrá a: https://gastos-ivan.pages.dev/
2. Tocá el botón **Compartir** (el cuadrado con la flecha hacia arriba).
3. Bajá y elegí **Agregar a inicio**. Confirmá con **Agregar**.
4. Cerrá Safari. De ahora en más, abrí la app **siempre desde el ícono "Gastos"** de la pantalla de inicio.

### Android

1. Abrí **Chrome** y entrá a: https://gastos-ivan.pages.dev/
2. Tocá los tres puntitos de arriba a la derecha y elegí **Instalar app** (o **Agregar a pantalla principal**).
3. Abrí la app desde el ícono "Gastos".

## Paso 5: vinculá la app con tu planilla

1. En el celular, copiá el código que te mandaste en el paso 3.
2. Abrí la app **desde el ícono** (en iPhone esto es importante: si pegás el código en Safari, la app instalada no se entera).
3. Entrá a **Ajustes**, abajo a la derecha.
4. En **Conexiones**, pegá el código y tocá **Vincular**.

Listo. La primera vez trae los gastos de los últimos dos meses. Después, cada vez que abrís la app trae lo nuevo.

---

## Extras opcionales

Todo esto se activa desde **Ajustes > Conexiones**, en la app.

### Notificaciones

Tocá **Avisarme** y aceptá el permiso. Te llega un aviso al celular cuando entra un gasto que la app no sabe de qué categoría es.
El aviso llega un minuto o dos después del mail del banco y dice cuánto gastaste y dónde. En iPhone necesita iOS 16.4 o más nuevo.

### Anotar gastos con Siri o con un botón (iPhone)

Sirve para lo que pagás en efectivo. Se arma una sola vez con **Atajos**, la app de Apple que ya viene en el iPhone. Los nombres de los botones pueden cambiar un poco según la versión.

1. En la planilla, abrí **Gastos > Ver datos para el atajo**. Vas a necesitar la dirección y la clave.
2. En el iPhone, abrí **Atajos**, tocá **+** y ponele de nombre **Nuevo gasto**.
3. Agregá la acción **Solicitar entrada**. Tipo: **Número**. Pregunta: `¿Cuánto?`
4. Agregá otra **Solicitar entrada**. Tipo: **Texto**. Pregunta: `¿En qué?`
5. Agregá **Obtener contenido de URL** y pegá la dirección. Desplegá las opciones y elegí método **POST** y cuerpo **JSON**. Sumá estos cuatro campos, todos de tipo **Texto**:

   | Clave | Texto |
   | --- | --- |
   | `accion` | `anotar` |
   | `clave` | la clave del atajo |
   | `monto` | la respuesta de "¿Cuánto?" |
   | `detalle` | la respuesta de "¿En qué?" |

6. Agregá **Mostrar resultado** con el contenido de la URL.
7. Probalo con el botón de reproducir. La primera vez pide permiso para conectarse: aceptá. Tiene que decir "Anotado".
8. Para tener el botón a mano, en las opciones del atajo tocá **Agregar a pantalla de inicio**.

Con Siri, decí **"Oye Siri, Nuevo gasto"** y contestá las dos preguntas. Si fue en dólares, terminá el detalle con "en dólares": "libro en dólares".

El gasto aparece en la app la próxima vez que la abras. Necesita internet: si no dice "Anotado", cargalo desde la app.

**No compartas el atajo con tu clave adentro:** quien la tenga puede agregarte gastos, aunque no verlos.

### Splitwise

Si compartís gastos en Splitwise, la app cuenta solo tu parte.

1. En la computadora entrá a `https://secure.splitwise.com/apps` e iniciá sesión.
2. Tocá **Register your application**. Poné cualquier nombre y descripción, y en las direcciones que pide, `https://example.com`.
3. Aceptá y, en la página siguiente, tocá **Create API key**. Copiá la clave.
4. En la app, pegala en **Splitwise** y tocá **Conectar Splitwise**.

### Si los avisos del banco te llegan a otro Gmail

Entrá a ese otro Gmail desde la computadora y reenviá los avisos al Gmail que usaste en esta guía:

1. Engranaje > **Ver todos los ajustes** > **Reenvío y correo POP/IMAP** > **Añadir una dirección de reenvío**. Poné tu Gmail principal y confirmá el mail que te llega ahí.
2. Pestaña **Filtros y direcciones bloqueadas** > **Crear un filtro**. En "De" escribí `santander.com.uy` (o `itau.com.uy`) y tocá **Crear filtro**.
3. Tildá **Reenviar a**, elegí tu Gmail principal y tocá **Crear filtro**.

---

## Si algo no anda

| Qué pasa | Qué hacer |
| --- | --- |
| No aparece el menú "Gastos" | Recargá la planilla y esperá unos segundos. |
| "Ese código no es válido" | Copialo de nuevo, entero, desde Gastos > Ver código de vinculación. |
| "No pude conectarme con tu planilla" | Revisá la conexión. Si sigue, repetí el paso 2 y fijate que diga "Cualquier usuario". |
| No llegan los gastos del banco | Fijate que el banco te esté mandando avisos por mail a ese Gmail. En la planilla, probá Gastos > Leer mails ahora. |
| Hay "mails que no pude leer" | Son avisos del banco con un formato que la app no conoce. Quedan anotados en la hoja "Revisar" de tu planilla; si alguno era un gasto, cargalo a mano con el botón +. |
| Cambié de celular | Instalá la app (paso 4) y vinculala (paso 5). Al vincular recupera sola todo lo que tenías. |

**Importante:** no borres la planilla ni sus hojas "Gastos", "Revisar" y "Copia". Ahí está la copia de seguridad de todo.

---

## Para quien prepara la plantilla

Esto se hace una sola vez, en la computadora, y necesita Node instalado.

1. En la carpeta del proyecto, generá el programa de la planilla: `npm run build:script`
2. Creá una planilla nueva en Google Sheets y poné de nombre "Gastos".
3. **Extensiones > Apps Script**. Poné "Gastos" como nombre del proyecto. Reemplazá todo el contenido de `Código.gs` por el de `apps-script/dist/Codigo.js`.
4. En **Configuración del proyecto** (engranaje) tildá **Mostrar el archivo de manifiesto "appsscript.json"**. Volvé al editor y reemplazá ese archivo por `apps-script/dist/appsscript.json`. Guardá.
5. Compartí la planilla como **Cualquier persona con el enlace: lector**.
6. `ENLACE-DE-LA-PLANILLA` es la dirección de la planilla cambiando el final `/edit…` por `/copy`.
7. La app está publicada en Cloudflare Pages (se publica con `npm run publicar`): https://gastos-ivan.pages.dev/

No configures esa planilla plantilla con tus propios datos: usá una copia para vos, igual que el resto.
Cada copia genera su propio código secreto, así que la plantilla no comparte nada con nadie.
