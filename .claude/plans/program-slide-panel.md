# Program slide panel

En `/control`, el programa en marcha deja de abrirse en una hoja inferior (`ProgramSheet`). La
botonera y el panel del programa comparten el mismo hueco bajo el modelo 3D y se intercambian con un
deslizamiento lateral. Solo web.

Branch: `feat/program-slide-panel`

## Decisiones (usuario, 2026-12-11)

- La hoja inferior puede no ser intuitiva para su padre: el panel entra de lado sustituyendo a la botonera.
- **Dos formas de cambiar:** swipe lateral sobre el hueco, y botón. El botón es la barra actual
  (`ProgramNowBar`), que va dentro de la vista de la botonera; en el panel, "‹ Kontrola" arriba para volver.
- **Al empezar un programa** se desliza solo al panel; al acabar vuelve a la botonera.
- El swipe no empieza sobre un botón: los mandos de giro se mueven mientras se pulsan.

## Tareas

1. `ProgramSheet` → `ProgramPanel` (no modal, ocupa el hueco, botones Saltar/Ezeztatu en una fila,
   `StepModal` en un portal porque el panel está transformado).
2. `page.tsx`: escenario con las dos vistas, swipe, cambio automático.
3. Probado con fake-grill (2026-12-11): entra solo al arrancar, barra, "‹ Kontrola", swipe en los dos sentidos, modal de editar, dos programas (Ezk/Esk) y vuelta a la botonera al acabar. Con el panel a la vista el 3D baja a 240px para que se vean ~4 pasos.
   Falta: probarlo en un móvil real (swipe táctil, `touch-pan-y`).
4. `/docs-sync`.
