# Design system de Gastos

El rediseño de la app, como archivos: `tokens.json` (la fuente), `tokens.css` (las mismas variables, listas para importar), `iconos/` y `componentes/` (una guía y una maqueta estática por componente; abrí cualquier `preview.html` en el navegador).

Todavía no está aplicado en `src/`: `src/estilos.css` sigue con los valores anteriores. Los tokens que ya existían conservan su nombre (`--fondo`, `--acento`, `--serie-0`…), así que se puede migrar de a poco.

Gastos es una app para el celular que le muestra a cada persona en qué se le va la plata. Los gastos llegan solos (avisos del banco por mail, Splitwise) o se cargan a mano. Este sistema es el rediseño: parte de los colores y medidas del código y cambia la jerarquía, la forma de mostrar el reparto y la tipografía de las cifras.

## Principios

1. **Primero el número.** Al abrir, lo primero que se lee es el total del período (estilo `total`), directo sobre `fondo`. Nada de controles ni avisos antes.
2. **Un control por decisión.** El período se elige en un solo lugar: el título del `Encabezado` ("Diciembre 2026"), que abre el `SelectorPeriodo` con el año y los doce meses. No hay selector Mes/Año. La moneda tampoco tiene selector: los dólares son una línea secundaria que cambia la vista.
3. **Invitar, no retar.** Los pendientes son una fila `acento-suave` debajo del total, nunca una alerta amarilla o roja.
4. **Se ve y se lee.** Cada gráfico muestra sus valores en números, y una categoría nunca depende solo del color: siempre lleva su emoji y, cuando entra, su nombre.
5. **Todo con el pulgar.** Nada tocable mide menos de 44 px; las acciones principales van abajo.

## Voz y textos

- Español rioplatense, con voseo: "Tocá", "Gastaste", "Decime de qué es", "Cerrás diciembre en…".
- La app habla en primera persona cuando hace algo por vos: "Lo que no sepa, te lo pregunto", "Me quedo con uno solo".
- Títulos de sección como preguntas cortas: "¿En qué se fue?", "¿Qué cambió contra 2025?".
- Botones que dicen lo que pasa: "Es el mismo", "Son distintos", "Ahora no", "Guardar". Nunca "Aceptar".
- Mayúscula solo al principio de la frase. Sin signos de exclamación, salvo al terminar la bandeja ("¡Listo, todo ordenado!").
- Los errores y avisos no culpan: "Hay 3 gastos para ordenar", no "Faltan categorías".

## Plata y números

- Pesos uruguayos `$` y dólares `US$`. **Nunca se suman entre sí**: cada total es de una sola moneda.
- Punto para miles, coma para decimales, espacio duro después del símbolo: `$ 1.250,00`.
- Redondeado en resúmenes (`$ 58.430`), con centavos en el detalle y en el formulario (`$ 1.847,50`).
- Porcentajes con espacio: `12 %`.
- Las cifras llevan `font-variant-numeric: tabular-nums` cuando se alinean en columna.

## Color

- Fondo `fondo`; tarjetas, hojas y barra de pestañas en `superficie`; zonas hundidas (campos, chips, rieles) en `superficie-2`.
- Texto `texto`; secundario `tenue` (solo sobre `fondo`, `superficie` y `superficie-2`).
- `acento` es el verde agua de la marca. Se usa poco: botón principal, el "+", la línea y la barra del período elegido, el foco. Encima va `sobre-acento`.
- No hay degradés. La tarjeta verde con degradé del diseño anterior no se usa.
- **Categorías:** cada una tiene un `serie-N` (0 a 11). Como relleno de teselas, chips e íconos se mezcla con `superficie` (`color-mix(in srgb, var(--serie-N) 36%, var(--superficie))` en teselas, 26 % en íconos) y lleva `texto` encima. El color pleno `serie-N` solo va en marcas de gráficos (barras, el mes pico).
- **Comparaciones:** gastar más es `sube` sobre `sube-suave` (ámbar); gastar menos es `baja` sobre `baja-suave`. Siempre con ▲ o ▼ y la frase.
- `peligro` solo para borrar y para errores.
- `borde` separa; `borde-fuerte` marca lo que se toca (campos, chips sin elegir) y las barras que no están elegidas.
- Dos temas con los mismos nombres: Claro y Oscuro. El oscuro es el más usado.

## Tipografía

- Cifras grandes y títulos en la familia `display` (Bricolage Grotesque, de Google Fonts, pesos 600 a 800). Todo lo demás en `sans`, la tipografía del sistema, como en el código.
- `total` (56 px) para el total del período, uno por pantalla. `monto` (40 px) para el monto de un gasto en una hoja. `titulo` (22 px) para títulos de pantalla, hoja y sección principal.
- `subtitulo` para secciones secundarias; `cuerpo` y `cuerpo-fuerte` para texto y controles (16 px, así iOS no hace zoom en los campos); `detalle` para segundas líneas; `etiqueta` para rótulos de 12 px.
- La jerarquía de Inicio sale de acá: `total` > `titulo` ("¿En qué se fue?") > `subtitulo` ("Para tener en cuenta").

## Forma y espacio

- Margen lateral de pantalla `esp-4`; entre secciones `esp-5`.
- Controles `radio-sm`; tarjetas chicas y teselas `radio-md`; tarjetas grandes e invitaciones `radio-lg`; hojas `radio-hoja` arriba; pastillas, chips y círculos `radio-pleno`.
- Las tarjetas se separan del fondo con un borde `borde` de 1 px, sin sombra. La única sombra es `sombra-flotante`, del botón "+".
- Foco: contorno de 2 px en `acento`, a 2 px del elemento.

## Gráficos

- **Total del mes:** línea acumulada día a día. Mes actual: línea llena de 3 px en `acento` con un punto en hoy. Mes anterior: línea punteada en `tenue`. Debajo, una leyenda con los dos valores en números.
- **Mosaico:** el reparto por categoría (ver el componente `Mosaico`). Reemplaza a la dona.
- **Año:** doce barras, una por mes, con el valor en miles escrito debajo de cada una; el mes elegido en `acento`, el resto en `borde-fuerte`; una línea punteada marca el promedio.
- **Cambios contra el año anterior:** una barra por categoría que sale de un eje: a la derecha en `sube` si gastaste más, a la izquierda en `baja` si gastaste menos, con ▲ o ▼ y el monto.
- Ningún valor se lee solo por el color: cada marca tiene su número, su emoji o su texto al lado, y una etiqueta para lector de pantalla.

## Íconos y emoji

- Los emoji son **solo** la identidad de las categorías: los elige la persona y van siempre con el color de la categoría (componente `IconoCategoria`). No se usan como decoración ni en botones.
- Los íconos de la interfaz (pestañas, flechas, cerrar, buscar, origen del gasto) son de trazo: 24 px, línea de 2 px, puntas redondeadas, color `currentColor`.
- Los íconos están en Iconos, con un nombre que dice para qué son (`origen-banco`, `pendientes`, `guardar-copia`).
- El ícono de la app está en Logos (`icono.svg` y sus versiones PNG).

## Qué no hacer

- No apilar controles ni avisos arriba del total.
- No mostrar el medio de pago o el origen como si fuera una categoría.
- No usar `tenue` sobre teselas o chips teñidos: ahí todo el texto es `texto`.
- No agregar un segundo `total` ni un segundo botón principal en la misma pantalla.

