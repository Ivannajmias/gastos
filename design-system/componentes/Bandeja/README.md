# Bandeja

Hoja para decir de qué es un gasto que la app no supo ordenar.

**Cuándo.** Se abre desde la `Invitacion` de Inicio o desde "Decime de qué es" en una `FilaGasto`. Muestra un gasto por vez.

**Qué le das.** El gasto (monto con centavos, comercio, fecha y de dónde llegó), las categorías y cuántos pendientes quedan.

**Reglas.**
- Arriba, el paso: "1 de 3 · tocá una y listo".
- Las categorías son botones grandes (mínimo 52 px de alto) en 2 columnas, teñidos con su color, con emoji y nombre. Un toque elige y pasa al siguiente.
- "Recordar … para la próxima" viene marcado.
- "No sé, saltar por ahora" es un botón de texto: saltar no es un error.
- Los posibles repetidos entran en la misma fila de pendientes (ver `Repetido`). Al terminar: "¡Listo, todo ordenado!" con el resumen de lo que se ordenó.
