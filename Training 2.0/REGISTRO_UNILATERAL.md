# Training 2.0 · Registro unilateral

## Contrato para probar

Una ronda unilateral agrupa dos registros independientes con el mismo ejercicio, variante y número de ronda. Cada lado tiene identidad propia, carga externa, cantidad (reps o segundos según el ejercicio), esfuerzo opcional y estado. Se puede completar, corregir u omitir un lado sin escribir en el otro. Una ronda con un lado omitido no cuenta como par comparable. El entrenamiento que no requiere registro por lado conserva una sola fila. El catálogo marca el modo de registro explícitamente; el motor no lo deduce del nombre.

La vista de sesión y ZEN muestran el lado activo y lo último registrado para ese mismo lado. La próxima sugerencia lee el historial de ese lado. Cambiar de lado puede iniciar una pausa corta elegida por el usuario; terminar el par inicia el descanso entre rondas. En ejercicios cronometrados el reloj de trabajo y el de descanso son controles distintos. Ejemplo sintético: plancha izquierda 35 s, 10 s de transición, plancha derecha 25 s, 60 s de descanso entre rondas. Las duraciones ilustran el flujo y no son una prescripción fisiológica.

Progreso compara pares del mismo ejercicio, variante, criterio y contexto. Para fuerza, empieza por carga al mismo número de reps o reps a la misma carga; muestra la diferencia y los dos registros de origen. Para plancha compara duración bajo las mismas condiciones y etiqueta el resultado como resistencia. Si cambian simultáneamente carga y reps, se omite un lado, o el contexto no es comparable, muestra ambas lecturas y el motivo. Una sola ronda se describe como diferencia observada. Una posible asimetría persistente necesita evidencia repetida y no dispara una corrección automática.

## Codebuff · contrato y pruebas

Rama `codebuff/training-2-unilateral`, worktree `worktrees/training-2-unilateral-domain`. Base indicada por Sol al integrar R2. Propiedad exclusiva en `Training 2.0` de `src/domain/unilateral.mjs` y `tests/unilateral.test.mjs`.

- Entrega 1. Modelo de ronda y lados con carga externa, reps o segundos, esfuerzo opcional, y transiciones de trabajo, cambio de lado y descanso entre rondas con reloj inyectado. Prueba 12 × 8 izquierda y 10 × 8 derecha, la plancha 35/25 s, omitir un lado, corrección sin duplicados y cambiar el orden de lados. Distingue ejercicio bilateral con dos mancuernas de ejercicio registrado por lado.
- Entrega 2. Comparación pura con evidencia, diferencia en unidades originales y resultado no comparable. Prueba misma carga/más reps, mismas reps/más carga, distinta técnica o equipo, falta de lado, historial repetido y valores de tiempo. El cálculo identifica una observación, jamás prescribe un cambio en esta entrega.
- Ejecuta `node --test tests/unilateral.test.mjs` desde Training 2.0 y `git diff --check`. Devuelve SHA, API y casos. Si una regla requiere un dato nuevo, marca la limitación y entrega lo verificable.

## OpenCode · UI y seguimiento

Dos carriles en worktrees separados sobre el mismo SHA que indique Sol. Trabajan con fixtures sintéticas hasta que llegue el contrato del dominio. La inspección visual de píxeles queda a cargo de Sol; los subagentes devuelven medidas DOM, capturas y su estado exacto.

- **Sesión.** Rama `opencode/training-2-unilateral-sesion`, worktree `worktrees/training-2-unilateral-ui`, puerto 5291. Archivos propios `entrenar.mjs`, `entrenar.css`, `zen.mjs`, `zen.css` y QA focal. Etiquetas «Izquierdo» y «Derecho» junto a inputs propios. Distingue «Cambiar de lado», «Pausa entre lados» y «Descanso entre rondas». Guarda y corrige un lado, continúa en ZEN sin perder valores ni correr dos relojes, vuelve con foco al lado activo y demuestra que una serie bilateral no cambia.
- **Seguimiento.** Rama `opencode/training-2-unilateral-seguimiento`, worktree `worktrees/training-2-unilateral-seguimiento`, puerto 5292. Archivos propios `historial.mjs`, `progreso.mjs`, `seguimiento.css` y QA focal. Dentro de una sesión diaria muestra el par con dos filas ordenadas. En Progreso compara dos lados con unidades, criterio, fecha y acceso a origen. Presenta el caso incompleto con estado explícito. No lo agregues al radar ni al índice global.
- Entrega SHA, pruebas y capturas a 390 × 844 y 1280 × 720 con la misma ronda y estados. Las apps anteriores quedan archivadas. Sol posee el estado compartido, los cambios de rutas y la integración. Sin push ni instaladores.
