# FormularioGasto

Hoja para cargar o editar un gasto.

**Orden.** Monto (`Campo` de monto) y `Moneda`; "¿De qué es?" con un `Chip` por categoría y, si la categoría tiene, sus subcategorías debajo; "¿Cuándo?" con Hoy, Ayer y Otro día; Nota; de dónde llegó; Guardar.

**Reglas.**
- Si la persona cambia la categoría de un gasto que llegó solo, aparece adentro una tarjeta `acento-suave`: "¿Recordar que “LO DE PEPE” es Comida › Restaurantes?" con "Sí, recordar" y "Solo esta vez". No se ofrece para transferencias.
- "Guardar" es el único botón principal, a todo el ancho. "Borrar este gasto" va debajo, como texto en `peligro`, y solo al editar.
- El origen (mail del banco, Splitwise, a mano) se muestra como una línea informativa, nunca como categoría.
