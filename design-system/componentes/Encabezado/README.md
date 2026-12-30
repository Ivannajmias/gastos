# Encabezado

La única franja de arriba en Inicio: dice qué período estás viendo y deja cambiarlo.

**Qué le das.** El nombre del período ("Diciembre" y el año, o solo "2026" en la vista Año) y si existe un período siguiente.

**Reglas.**
- El título es un botón: abre el `SelectorPeriodo`. Las flechas pasan al mes (o año) anterior y siguiente; la de "siguiente" se apaga cuando estás en el período actual.
- Es el único control de período. No hay selector Mes/Año ni selector de moneda en el encabezado.
- Nada más va acá: los pendientes van en la `Invitacion`, los dólares debajo del `Total`.
- En Movimientos y Ajustes el encabezado es solo el título de la pantalla en `titulo`; Movimientos suma a la derecha una pastilla chica con el período ("Dic 2026").
