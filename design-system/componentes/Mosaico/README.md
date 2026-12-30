# Mosaico

Cómo se reparte la plata: una tesela por categoría, con el área proporcional al monto.

**Cuándo.** En Inicio, debajo del `Total`, en lugar de la dona y la lista de barras.

**Qué le das.** Una lista de categorías con monto y, si hay, el cambio contra el período anterior. El mosaico las ordena de mayor a menor y calcula el tamaño.

**Reglas.**
- Cada tesela lleva el emoji de la categoría, el monto y el % del total; el nombre aparece cuando entra (desde 96 px de ancho). El color solo acompaña: el fondo es el `serie-N` de la categoría mezclado al 36 % con `superficie`, y el texto siempre es `texto`.
- Las categorías que pesan menos del 6 % se juntan en una tesela "Otras N" sobre `superficie-2`. Al tocarla se abre la lista de esas categorías.
- Cada tesela es un botón: al tocarla se marca con un contorno de 3 px en `texto` y abre sus subcategorías y "Ver estos gastos".
- Separación entre teselas: 6 px. Esquinas: `radio-md`.
- Debajo va siempre "Ver como lista", para quien prefiere leer los números en filas.
