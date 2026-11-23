# Training 2.0 · órdenes para cerrar el candidato

## OpenCode · termina tus tres frentes existentes

Base `1d4bf9324c2a78fa38caa364958b81a50f9b91cf`. Las tres sesiones ya están activas. Conserva sus cambios y sus pruebas en curso. La propiedad y la lista de archivos son las del [plan de acabado](ACABADO_VISUAL.md). Sol integra las ramas, conecta los datos de Freebuff y revisa las capturas.

| Frente | Rama y worktree | Puerto | Entrega que debe quedar demostrada |
| --- | --- | --- | --- |
| O1 | `opencode/training-2-acabado-organizacion` · `training-2-acabado-organizacion` | 5301 | Inicio sin scroll a 1280 × 720 y 390 × 844. Ajustes actualiza el saludo. Catálogo de plantillas aplicable. Equipo prueba Solo hoy, Desde hoy y Cancelar con el viernes como control. |
| O2 | `opencode/training-2-acabado-sesion` · `training-2-acabado-sesion` | 5302 | Referencias locales exactas por variante y sus créditos. Sugerencias junto al campo, esfuerzo legible y corrección sin duplicados. Registra ambos lados con relojes separados y comprueba ZEN lateral en PC, debajo de la serie activa en móvil. |
| O3 | `opencode/training-2-acabado-seguimiento` · `training-2-acabado-seguimiento` | 5303 | Historial por día y retorno al mismo origen; gráfica de Progreso con escala, fechas y unidades; registrar y corregir cintura con coma decimal y repetir con otra medida respaldada. La guía se muestra solo si fue revisada y coincide con la variante. |

Desde `Training 2.0`, ejecuta el QA del carril (`node qa/acabado-organizacion.mjs`, `node qa/acabado-sesion.mjs` o `node qa/acabado-seguimiento.mjs`, según corresponda) con `node preview.mjs PUERTO`. Comprueba 320 px sin desborde y entrega capturas antes/después del mismo estado a 1440 × 900 y 390 × 844. O2 comprueba además las tres filas y el control de descanso a 1868 × 939. Ejecuta `git diff --check 1d4bf93 HEAD` y devuelve SHA, archivos, resultados, capturas y carencias de contenido.

Si falta una referencia, informa el ID y continúa el recorrido con la alternativa de la vista. Cada frente cierra en su propio commit local. El estado, dominio, shell y archivos de Freebuff quedan fuera de propiedad. Si hay algo que Sol deba conectar después, devuelve los IDs, campos y punto de conexión.

## Freebuff / Codebuff · dos entregas independientes en una sesión

Base `6289213087c5c88b34d45365e65435f26b6a2ff9`. Rama `codebuff/training-2-acabado-integracion`, worktree `worktrees/training-2-acabado-integracion`. El worktree está preparado. Los tres módulos ya entregados están incorporados. OpenCode es dueño de las vistas y sus recursos.

1. **Adaptar el registro real a exposición.** Propiedad `Training 2.0/src/domain/exposure-records.mjs` y `Training 2.0/tests/exposure-records.test.mjs`. Implementa una función pura `exposureSetsFromState(state)` que devuelve el input de `muscleExposure`. Lee bilateral de `state.history` y `state.session.recorded`. Lee unilateral de `state.session.unilateral.rounds` y resuelve `side.recordKey` en `records`; el `round.key` distingue ejercicio, variante y ronda, y cada lado conserva su identidad. Consulta las vistas actuales para replicar su semántica de lectura, sin importar las vistas en el dominio. Respeta ID real y día de realización; para una fila actual sin día, usa `state.today`, nunca la fecha de corrección. Si faltan IDs, documenta y prueba el criterio de estabilidad. Conserva esfuerzo explícito o nulo, excluye filas de referencia unilateral marcadas como `history`, reporta omisiones como tales y evita duplicar una serie corregida o ya materializada en Historial cuando exista el mismo ID. Mantén las filas de ejemplo que sí representan historial en el prototipo.

   Fixture: una bilateral guardada y corregida, una ronda de plancha con dos esfuerzos distintos, otra con un lado omitido, una fila de referencia fuera de las rondas y un registro fuera del periodo. Ejecuta el adaptador y `muscleExposure` juntos. Comprueba cobertura, recuento por lado y que el último estado de la serie prevalece por ID.
2. **QA de compatibilidad de catálogos.** Propiedad `Training 2.0/tests/catalog-integration.test.mjs` exclusivamente. Prueba datos reales, no otro catálogo de ejemplo. Cruza `ACTIVE_GYM_IDS` con `createDemoState().gearCatalog`, y prueba que un artículo con `engineSupport: "none"` se pueda presentar como ficha sin que por sí solo satisfaga el requisito de un ejercicio o habilite una sustitución. Valida el contrato de las cuatro medidas prioritarias y la distinción perímetro de hombros/anchura biacromial. Comprueba que las estimaciones de composición no cuenten como medidas directas y que una guía pendiente no anuncie imagen lista. Si detectas un hueco en el módulo actual, entrega el caso reproducible a Sol y completa las pruebas independientes. No cambies la política de planificación en esta tarjeta.

Desde `Training 2.0`: `node --test tests/exposure-records.test.mjs tests/catalog-integration.test.mjs tests/equipment-catalog.test.mjs tests/measurement-catalog.test.mjs tests/muscle-exposure.test.mjs tests/plan-equipment.test.mjs tests/unilateral.test.mjs src/state/demo.test.mjs`. Dos commits locales y `git diff --check 6289213 HEAD`. Entrega firmas, SHAs, pruebas y discrepancias. Sin vistas, estado compartido, ramas ajenas, migraciones ni instaladores.

## Sol · cierre

Integra los tres SHAs de OpenCode y los dos de Freebuff después de verificar su propiedad. Conecta los módulos a las vistas, revisa píxeles de la versión combinada, ejecuta recorridos cruzados y abre ese candidato en Work para anotaciones. La vista previa actual conserva el funcionamiento aprobado mientras se hacen estos encargos.
