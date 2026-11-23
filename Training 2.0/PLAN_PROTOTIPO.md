# Training 2.0 · Prototipo navegable

> **Orden vigente:** [acabado visual y contenido](ACABADO_VISUAL.md). La interfaz funcional quedó aprobada en `6149667`. Este documento conserva el plan del primer prototipo.

## Decisiones de producto

Objetivo de la demo de portafolio. La app usa lo que se registra para ayudar a decidir la siguiente serie y adaptar la semana al equipo disponible. Escritorio Windows y móvil Android son los destinos del producto. Esta entrega se prueba en navegador de escritorio y con tamaños móviles. Los datos de demostración viven en memoria. El proyecto parte con historial vacío para uso real.

Identidad grafito y cobre. Usa las dos capturas de Symmetry para entender la secuencia anterior, editar, completar. Crea la distribución, las ilustraciones y el estilo de Training 2.0. Usa recursos propios que existan y valida su procedencia antes de incorporarlos. Las guías de Antropometría conservan la revisión por medida. Cuando una ilustración no esté aprobada, usa texto o un estado honesto de guía pendiente.

## Base y archivos

Todos los carriles parten del mismo SHA de la rama `codex/training-2-prototipo`, indicado en la orden de Sol. Cada carril tiene un worktree dedicado debajo de `C:/Users/andyh/Documents/Projects/FreeBody/worktrees/`. La base y las pruebas de cada agente deben referirse a su worktree. Solo se modifica el código nuevo en `Training 2.0`. El árbol de las aplicaciones anteriores sirve como referencia para seleccionar los motores reutilizables.

Ejecuta `node preview.mjs 5270` desde `Training 2.0`. Asigna a cada carril su puerto. La revisión conectada usa el servidor local con Node 26. Las vistas se sirven con el adaptador de carga de Freebuff. Los ocho módulos de vista exportan `render(root, { state, navigate, update })`. `navigate(id)` cambia el hash y `update(edit)` aplica la función al estado y vuelve a renderizar. Para un campo editable que deba retener el foco se puede usar `update(edit, { redraw: false })`. El estado inicial y sus IDs están en `src/state/demo.mjs`. Sol posee la entrada, el shell, el estado compartido, el CSS global y la integración. Usa los tokens ya definidos en `src/shell.css` y limita cada stylesheet a sus vistas. Reporta cualquier campo compartido adicional que necesites.

## OpenCode · Tres carriles de interfaz independientes

### UI1 · Inicio, Rutinas y Equipamiento

- Rama `opencode/training-2-organizacion`, worktree `training-2-ui-organizacion`, servidor 5271.
- Propiedad. `src/views/inicio.mjs`, `rutinas.mjs`, `equipo.mjs` y `organizacion.css` en esa carpeta. Sus comprobaciones locales pueden escribirse en `qa/organizacion.mjs`.
- Inicio muestra saludo, fecha y cinco bloques. Rutina de hoy con empezar/continuar, selección rápida de equipo, récords, evolución con unidad y referencia, y calendario de racha. Una sola pantalla y la acción principal visible a 1280 × 720 y 390 × 844. En esos tamaños, el documento de Inicio debe caber en el viewport sin scroll. Si el usuario pide detalle, usa la ruta correspondiente o un panel. A 320 × 844 verifica ausencia de desborde horizontal y acceso al CTA.
- Rutinas muestra los tres días de la semana sintética con una plantilla semanal y una vista efectiva. Equipo permite elegir Casa o Fuera de casa. Al confirmar el borrador, ofrece «Solo hoy», «Desde hoy» y «Cancelar». El primer alcance altera el día de demo y el segundo los días pendientes desde hoy. Cancelar conserva el estado preexistente. En una sesión activa, la vista previa separa lo registrado del resto. No reescribir series registradas.
- Demuestra Casa → Fuera de casa → Solo hoy → revisar el viernes; repite con Desde hoy. Press de suelo con mancuernas puede mostrar flexiones como alternativa de demo. Si falta una alternativa compatible para dominadas, muestra la falta de alternativa. Guarda la selección efectiva en el estado demo compartido.

### UI2 · Sesión activa

- Rama `opencode/training-2-sesion`, worktree `training-2-ui-sesion`, servidor 5272.
- Propiedad. `src/views/entrenar.mjs`, `entrenar.css` y `qa/entrenar.mjs`.
- Cada fila muestra número, anterior, carga y repeticiones editables y un botón de completar con nombre accesible. Marca las series registradas con un estado que se entienda también sin color. Los controles del registro están antes que la demostración técnica en móvil. Usa lupa o botón «¿Por qué?» como detalle opcional. En la superficie principal, compara valores y destaca solo los parámetros que cambian con una flecha y la unidad.
- Tras guardar, los datos de esa fila quedan como se registraron. La siguiente fila puede tener una vista previa de carga, repeticiones y descanso. Editar la vista previa conserva el foco y guardar dos veces la misma fila no duplica registros. Carga nula se lee «Peso corporal». Esfuerzo opcional se deja desconocido si faltó.
- Flujo sintético. Anterior 20 kg por mancuerna × 10 y 75 s. Registra una serie y muestra un caso de cambio de descanso 75 → 105 s; demuestra conservando peso o bajándolo en los estados de ejemplo. Estas cifras son de demostración. Si se propone añadir o quitar una serie, presenta «Aceptar» y «Mantener el plan», con impacto temporal y series restantes. La cantidad solo cambia tras aceptar. Rechazar deja el plan igual. Al cerrar la sesión, usa el historial compartido.
- Demuestra a 390 × 844 y 1440 × 900 el ciclo completar, editar la siguiente, aceptar o rechazar una modificación de series y volver al entrenamiento con el foco visible.

### UI3 · Historial, Progreso, Antropometría y Ajustes

- Rama `opencode/training-2-seguimiento`, worktree `training-2-ui-seguimiento`, servidor 5273.
- Propiedad. `src/views/historial.mjs`, `progreso.mjs`, `medidas.mjs`, `ajustes.mjs`, `seguimiento.css` y `qa/seguimiento.mjs`.
- Historial abre una serie de origen y conserva ejercicio y periodo al volver. Progreso muestra una comparación comprensible de 17,5 → 20 kg por mancuerna, ambas con 10 repeticiones, fechas y enlace de origen. Estado vacío sin curva de ceros.
- Antropometría presenta desde esta ronda las cuatro pestañas Perímetros, Pliegues, Anchuras y Composición. Prototipa un recorrido real dentro de la demo: seleccionar cintura, ver su guía revisada, registrar un valor editable y comparar 86 → 84,5 cm manteniendo unidad y método. Usa el 2D propio si está identificado el archivo y su uso; si no, usa selección equivalente por lista y entrega el resto. Figuras y métodos pendientes deben figurar como pendientes de validación. En Ajustes, ofrece unidades de demo y muestra la explicación del coach como opcional.
- Verifica navegación, lectura y ausencia de desborde a 390 × 844 y 1440 × 900. Si no puedes inspeccionar píxeles, entrega capturas y distingue comprobación DOM de revisión visual.

Cada subagente entrega su SHA, comandos, capturas y un límite si lo hay. OpenCode consolida el estado en su reporte. Los carriles pueden usar valores de demostración aunque el adaptador del motor siga en pruebas.

## Codebuff (Freebuff) · Dos tareas de lógica en una sesión

- Rama `codebuff/training-2-reglas`, worktree `training-2-reglas`. Propiedad. `src/domain/next-set.ts`, `src/domain/plan-equipment.mjs`, `tests/next-set.test.ts` y `tests/plan-equipment.test.mjs`. Los únicos módulos que se importan del proyecto anterior son motores o utilidades puras necesarias para esos motores. No conectar el store de la app anterior. Entrega commits separados y avanza a la segunda tarea si la primera exige una decisión.
1. **Vista previa de la serie.** Adapta `proposeNextSet` para devolver por separado valores editables, cambios y evidencia. Usa peso previo, repeticiones, descanso registrado e intensidad opcional. Conserva el rango y los límites del equipo. Distingue peso corporal, 0 kg de lastre y dato sin registrar. El motor existente se puede probar para carga; documenta qué decisiones de repeticiones y descanso propone de verdad. Una regla adicional no validada queda parametrizada como demostración. Para el cambio del número de series devuelve una propuesta que requiere confirmación y el delta de tiempo basado en trabajo y descanso aplicables. Prueba mantener, subir, bajar, esfuerzo ausente y rechazo de cambio de series. No crear un cliente LLM en esta ronda.
2. **Proyección de rutina y equipo.** Calcula la semana efectiva, a partir de la plantilla y el perfil base, con `solo-hoy` y `desde-hoy`. Un cambio temporal vence al cambiar el día civil local. Un cambio sostenido rige desde ese día hasta otra modificación. Cambia solo la proyección de trabajo pendiente, preserva sesiones finalizadas y series registradas, y deja identificado un ejercicio sin sustituto compatible. Verifica con los tres días de demo y los dos perfiles. Devuelve funciones puras y tipos de entrada y salida.

Ejecuta `node --test tests/plan-equipment.test.mjs` desde `Training 2.0`. Para el adaptador TypeScript, usa Vitest del monorepo con el config de `fitness-ecosystem` y la raíz fijada a `Training 2.0`. Anota el comando exacto y la salida. Ejecuta `git diff --check`. Las pruebas del nuevo adaptador deben distinguir resultados del motor de los valores sintéticos. Sol decide cómo se conecta al navegador después de revisar los contratos.

## Cierre de esta ronda

Sol une las vistas y comprueba Inicio sin scroll, Entrenar con la siguiente serie editable, confirmación de cambios de series y semana antes/después del cambio de equipo. Después revisa Progreso, Historial, Antropometría y Ajustes en la misma navegación. Con el recorrido aprobado se aborda almacenamiento real y empaquetado para Windows y Android. Esta ronda entrega commits locales y capturas de navegador. Los instaladores y el APK corresponden a una fase posterior.

## Revisión visual en Work

Usa una sola versión integrada para anotar todas las vistas. Para cada comentario conserva la pantalla, el tamaño, el elemento y el resultado deseado. Una corrección visual necesita una captura antes y después en el mismo estado y tamaño. Los cambios de gusto se discuten como decisiones visuales. Las fallas de legibilidad, orden o interacción se corrigen y se vuelven a probar en escritorio y móvil. Un resultado verde en DOM no sustituye la inspección visual.
