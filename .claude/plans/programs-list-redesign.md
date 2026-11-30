# Rediseño de la lista de programas (`/programs/list`)

Rama: `feat/programs-list-redesign` (creada desde `develop`).

## Qué se ha hecho

Rehecho `/programs/list` en `GaztaindiGrill-NextJS` en sintonía con `/control` y `/mode`:

1. **Cabecera y filtros plegables (`page.tsx`, `FiltersBar.tsx`):**
   - Contenedor `max-w-4xl`, `pb-[80px]` (en `px` para librar el `GlobalStatusDock`), título `Programak` con contador y botón **«Iragazi»** que despliega el panel y muestra insignia con el número de filtros activos.
   - Panel cerrado por defecto; al plegarlo con filtros aplicados muestra chips descartables (`×`) + «Garbitu».
   - Filtro de **Egilea** como combobox (`<select>`) con los usuarios activos de la base de datos (`useCurrentUser()`), filtrando por `userId`, con los 4 campos sobre fondo blanco uniforme y grid fluido para `360px` + `20px`.
   - Estados de carga (`Loader2` azul), error y vacío fuera del panel de filtros.
2. **Tarjetas limpias y grid responsive (`ProgramCard.tsx`, `page.tsx`):**
   - Grid `grid-cols-1 md:grid-cols-2`.
   - Tarjetas `bg-white rounded-2xl` (y `bg-blue-50/50 border-blue-200` si el programa está en ejecución).
   - Título + `#id` a la izquierda e iconos discretos (`32×32px`) de editar y borrar arriba a la derecha.
   - Bloque 2×2 sobre el propio fondo de la tarjeta (sin caja gris incrustada) con **Kategoria**, **Modua** (color uniforme sin naranja), **Egilea** y **Erabilerak**.
   - Pie en una fila con `N pauso` a la izquierda y botón compacto `Abiarazi` a la derecha, deshabilitado con `Konexiorik gabe` si no hay conexión o `Okupatuta` si no hay parrilla libre (o badge `Ezkerrekoan` / `Eskuinekoan` si está en marcha). Eliminación actualizando el estado local sin `window.location.reload()`.
3. **Modales (`SelectGrillModal.tsx`, `StepsModal.tsx`, `ProcessingModal.tsx`, `Modal.tsx`):**
   - Eliminada la confirmación doble redundante (`ConfirmExecuteModal.tsx`): `Abiarazi` abre directamente `SelectGrillModal`.
   - `SelectGrillModal` mantiene el 50 % / 50 % izquierda-derecha (`grid-cols-2 gap-2.5` con `size="sm"` y `px-2.5`) incluso a `360px` con fuente `20px`, dejando cada aviso bajo su parrilla.
   - Contenedor de `Modal.tsx` actualizado a `rounded-2xl` y estilos alineados con la paleta slate/blue.
