# FilaGasto

Un gasto en una lista.

**Qué le das.** Categoría (para el ícono), nombre o comercio, "Categoría › Subcategoría", monto con centavos y moneda, y de dónde llegó.

**Reglas.**
- El monto lleva centavos y su propia moneda: `$ 1.847,50`, `US$ 12,99`.
- El origen (mail del banco, Splitwise, a mano) es un ícono de 14 px en `tenue` bajo el monto. Nunca se muestra como si fuera una categoría.
- Si el gasto no tiene categoría, la segunda línea es "Decime de qué es" y abre la bandeja.
- Alto mínimo 64 px; toda la fila es un botón que abre el formulario.
- Las filas van dentro de una tarjeta `superficie` con `radio-lg`, agrupadas por día.
