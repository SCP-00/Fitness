# Paridad BodyLab → TrainingLab (T05.1)

**Avance local de T05.2.** Desde `60e09d3`, Progreso permite comparar medidas y notas de dos instantáneas originales del mismo perfil. Pruebas en `test_archived_snapshots.test.ts` y `archived-snapshots.spec.ts`. La matriz de abajo conserva el diagnóstico de T05.1. Sigue pendiente la creación de instantáneas y la visualización de sus evaluaciones originales.

- **Base:** `c16d595` (rama `codex/traininglab-unificado`), worktree `buffy/t05-1-bodylab-parity`.
- **Fecha:** 2026-11-21.
- **Alcance:** solo lectura y documentación. No cambia interfaz, fórmulas, esquema ni mapa de fuerza.
- **Fuentes leídas:** la matriz de conservación T00.1 de `PLAN_MAESTRO_TRAININGLAB.md`; las ocho pantallas de `bodylab/apps/web/src/pages/`; `bodylab/apps/web/src/lib/db.ts`, `traininglab-export.ts`, `types.ts`, `features/progress/SnapshotComparison.tsx`; y del lado TrainingLab `lib/db.ts`, `lib/adapter.ts`, `lib/archived-measurements.ts`, `lib/waist.ts`, `lib/bodylab-migration*.ts`, `lib/backup.ts`, `features/stats/condition.ts`, `features/stats/goals.ts`, `screens/ProgressScreen.tsx`, `screens/SettingsScreen.tsx`, las pruebas de `tests/training/` y los E2E de `bodylab/apps/web/e2e-traininglab/`.

Este documento responde cuatro preguntas por capacidad: **dónde vive el dato original, dónde se consulta o edita en TrainingLab, qué prueba lo demuestra y qué falta**. Al final separa lo que solo sobrevive en el archivo privado de lo que ya se puede usar en Progreso, y propone **una sola tarjeta** ejecutable.

## 1. Las ocho pantallas, capacidad por capacidad

Estados: **Cubierta** = el dato se consulta o edita en TrainingLab con prueba; **Parcial** = hay destino, pero solo para una parte del dato o en modo lectura; **Sin destino** = el dato se conserva o se pierde, y TrainingLab no lo muestra ni lo edita.

### Inicio (`Overview.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Peso, IMC*, cobertura de 6 medidas clave y última sesión | `profile` + `measurements` (IndexedDB `bodylab`) | Progreso: `ConditionCard` (peso, WHtR, FFMI) y `ArchivedMeasurementsCard` | `test_condition.test.ts`; `e2e-traininglab/archived-measurements.spec.ts` | IMC explícito, cobertura de medidas clave y «última sesión de medición» como tarjeta |
| Cambios recientes con dirección y delta | `measurements` (dos últimas por tipo) | `ArchivedMeasurementsCard` muestra el historial por tipo; solo calcula cambio para peso con unidad y método iguales | `e2e-traininglab/archived-measurements.spec.ts` | Delta por cualquier medida (la copia no identifica punto anatómico ni lado) |
| Aviso de medidas faltantes y atajo «Medir ahora» | `measurements` + catálogo | — | — | Sin destino: TrainingLab no propone completar el assessment |
| Panel analítico del inicio y acceso a guardar instantánea | `snapshots` + `assessment` | Progreso concentra el análisis del entrenamiento | `test_body_map.test.ts` | Acceso a instantáneas: no existe visor ni creación |

### Medir (`Measure.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Sesión guiada de 10 medidas con protocolo visual | `measurements`; catálogo de 31 protocolos en `bodylab/core/measurements` | Progreso → `WaistCard` para cintura; el catálogo de protocolos ya es compartido y reexportado | `test_measurement_protocols.test.ts` (10 casos); `e2e-traininglab/waist.spec.ts` | Captura de las otras medidas; reutilizar el panel de protocolo en TrainingLab |
| Fecha, hora, condición (mañana/entreno/noche/otro) y notas de sesión | `measurements` + `snapshots` (notas) | `WaistCard` guarda día y punto anatómico, sin condición ni notas | `test_waist_import.test.ts`; `e2e-traininglab/waist.spec.ts` | Condición y notas de sesión |
| Valor anterior y delta mientras se mide | `measurements` | `WaistCard` compara el mismo punto dentro del periodo visible | `test_waist_import.test.ts` («compara solo el punto elegido») | Delta para el resto de medidas |
| Borrador autoguardado y reanudación (`bodylab-draft-session`) | `localStorage` del origen BodyLab | — | — | Sin destino; el borrador no viaja en `.bodylab` (se declara `omitted`) |
| Instantánea automática al guardar la sesión | `snapshots` | — | — | Sin destino |

### Historial (`Measurements.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Catálogo de 31 medidas en 6 pestañas (contorno, longitud, composición, simetría, condición) | `measurements` + `MEASUREMENT_TYPES` | `ArchivedMeasurementsCard` lista solo los tipos presentes en la copia, por perfil | `test_measurement_protocols.test.ts`; `e2e-traininglab/archived-measurements.spec.ts` | Catálogo navegable completo y pestañas |
| Añadir, corregir y borrar una medida | `measurements` | Solo cintura: incorporar una medida archivada eligiendo punto anatómico, y corregir conservando historial | `test_waist_import.test.ts`; `e2e-traininglab/waist.spec.ts` (registra, corrige y recarga) | Alta/edición/borrado del resto; el archivo es de solo lectura |
| Comparar lados y simetría bilateral | `measurements` (pares) + `SymmetryPanel` | — | — | Sin destino; `test_symmetry_import.test.ts` cubre otro dato (CSV de entrenamiento Symmetry) |
| Composición derivada (Navy) y condición (Cooper 12 min, FC en reposo) | `measurements` + `core/composition`, `core/conditioning` | `ConditionCard` clasifica los valores que trae el enlace con las mismas tablas del core | `test_condition.test.ts` | Captura de esos valores y cálculo dentro de TrainingLab |
| Historial filtrable por periodo y tipo | `measurements` | `ArchivedMeasurementsCard`: perfil, tipo y periodo (7/30/90 días) | `e2e-traininglab/archived-measurements.spec.ts` | Nada esencial; solo el etiquetado de punto anatómico |

### Cuerpo (`BodyView.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Mapa 2D muscular con leyenda de color | `profile` + `measurements` → `assessment` recalculado al vuelo | `BodyMap` en Progreso, pintado con el volumen registrado (ESE) y con lentes de objetivo | `test_body_map.test.ts`, `test_body_map_regions.test.ts` | El mapa existe, pero su fuente es el entrenamiento, no las medidas |
| Detalle por músculo y lista lateral | `assessment` por segmento | Lista por familia con índice y tendencia (`FamilyRow`) | `test_anatomy_focus.test.ts` | Panel de detalle por músculo |
| Panel de simetría bilateral | `measurements` por lado | — | — | Sin destino |

### Progreso (`Progress.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Línea temporal de medidas y valores actuales | `measurements` | Tendencia de series/día y KPIs de entrenamiento; el historial de medidas vive en otra tarjeta | `test_body_map.test.ts` | Serie temporal de medidas |
| Comparación A/B de instantáneas (qué cambió, aumentos y descensos) | `snapshots` (cada uno congela medidas, parámetros y assessment) | — | — | **Sin destino. Es la tarjeta propuesta en la sección 4** |
| Panel de condición con bandas publicadas | `conditioning` del enlace + peso/talla/cintura/%grasa | `ConditionCard` (cardio, composición, proporción, músculo) con fuente y límites visibles | `test_condition.test.ts` | Nada esencial |
| Objetivos por familia y presets | `selectedReference` + `assessment` | Lente de objetivo con tres fuentes: medidas importadas, objetivos propios y proporción áurea | `test_body_map.test.ts`; `test_training_generator.test.ts` | Perfiles de referencia con nombre y fuente (ver Referencias) |

### Referencias (`References.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Elegir perfil de referencia (McCallum, Venus, WHtR) | `BUILT_IN_REFERENCES` + `selectedReference` | Lente de objetivo: `measures`, `targets`, `golden` (ratios en `features/stats/goals.ts`) y banda WHtR de `ConditionCard` | `test_body_map.test.ts`; `test_condition.test.ts` | Perfiles seleccionables con nombre propio |
| Fórmula, población y fuente visibles | Ficha por referencia | `ConditionCard` muestra `source` y `bounds`; los ratios áureos viven en tabla comentada | `test_condition.test.ts` | Superficie de Referencias con fórmula y población por perfil |
| Las instantáneas no se recalculan al cambiar de referencia | `referenceProfileId` dentro de cada `snapshot` | No aplica: TrainingLab no recalcula instantáneas porque no las muestra | `test_legacy_import.test.ts` (conserva el registro tal cual) | Depende de la tarjeta de instantáneas |

### Datos (`ExportImport.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Exportar `.bodylab` (ZIP), JSON y CSV | Los seis almacenes de BodyLab | TrainingLab exporta su backup v1 y la copia privada; no reexporta el archivo de BodyLab ni CSV | `test_backup.test.ts`, `test_autobackup.test.ts` | Reexportar el archivo privado y CSV de medidas |
| Exportar el enlace para TrainingLab (v1/v2) | `traininglab-export.ts` | El enlace se lee en Ajustes → Datos de BodyLab; v1 se acepta sin mapa de condición | `test_legacy_import.test.ts` (v1 y v2); `e2e-traininglab/legacy-migration.spec.ts` | Nada esencial en la lectura |
| Importar con validación y recibo | Todos los almacenes | Vista previa por colección con nuevos/ya guardados/conflictos, `omitted`, y escritura transaccional que aborta si la vista previa cambió | `test_legacy_import.test.ts` (12 casos); `test_backup.test.ts`; `e2e-traininglab/legacy-migration.spec.ts` | Nada esencial; los conflictos conservan la versión guardada |
| Restablecer onboarding y zona de peligro | `localStorage` + stores | — | — | Sin equivalente (TrainingLab no tiene onboarding); decidir si hace falta |

### Configuración (`Settings.tsx`)

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Perfil editable: nombre, fecha de nacimiento (edad derivada), sexo, talla, peso, unidades | `profile` | Ajustes muestra el perfil importado en **solo lectura** (talla, peso, edad, sexo); declara que BodyLab es el dueño | Sin prueba dedicada; ver `SettingsScreen.tsx` §perfil | Edición local o edición del perfil de BodyLab desde TrainingLab |
| Idioma de la interfaz | `meta` de BodyLab | Ajustes de TrainingLab (es/en) | `test_traininglab_i18n.test.ts`, `test_traininglab_i18n_coverage.test.ts` | Nada esencial |
| Unidades de visualización | `profile.units` + `unitsLive` | Preferencia de unidad de registro/visualización en Ajustes | `test_traininglab_i18n.test.ts` (superficie); typecheck | Nada esencial |
| Actualizaciones y abrir en móvil por LAN | `lib/updater.ts`, `MobileTestingCard` | Carril propio de TrainingLab (`release`, `serve-lan`) | Fuera de `tests/training` | No es paridad: cada producto conserva su entrega |

### Plataformas

| Capacidad | Dato original | TrainingLab | Prueba | Falta |
| --- | --- | --- | --- | --- |
| Tauri, web, LAN y Pages | Origen por app | TrainingLab desktop (Tauri) y servidor LAN propio; BodyLab web sigue disponible durante la transición | CI y E2E del repositorio; instalador en escritorio | Safari de iPhone físico, WebView2 instalado y arranque en frío medido (T00/T08) |

## 2. Registros: archivo privado frente a Progreso

El archivo privado es `meta/bodylab-private-archive` (`BODYLAB_ARCHIVE_KEY`), escrito por `mergeBodyLabArchive` y viaja en el backup v1 y en la copia automática privada. «Usable en Progreso» significa que hoy se **lee y muestra** ahí, no que se pueda editar.

| Colección | Dónde vive el original | En el archivo privado | Uso hoy en Progreso | Prueba |
| --- | --- | --- | --- | --- |
| `profiles` | `profile` (BodyLab IndexedDB) | Sí | Solo lectura: Ajustes y `ConditionCard` (vía enlace) | `test_legacy_import.test.ts`; `test_condition.test.ts` |
| `measurements` | `measurements` | Sí | `ArchivedMeasurementsCard` (perfil, tipo, periodo, historial); cintura convertible en medición gestionada | `test_waist_import.test.ts`; `e2e-traininglab/archived-measurements.spec.ts` |
| `snapshots` | `snapshots` | Sí | **No**: solo aparece su recuento en la vista previa de importación | `test_legacy_import.test.ts` (conservación); sin prueba de lectura |
| `exerciseSets` | `exerciseSets` | Sí | Sí, mediante importación explícita a las series de TrainingLab, con procedencia e idempotencia | `test_bodylab_sets_import.test.ts`; `e2e-traininglab/bodylab-sets.spec.ts` |
| `maxEfforts` | `maxEfforts` | Sí | **No se lee el registro original**; los récords se derivan de las series y de `personalRecords` del enlace | `test_records_and_sounds.test.ts` (récords derivados) |
| `metadata` | `meta` (documento `app`) | Sí | Solo recuento en la vista previa | `test_legacy_import.test.ts` |
| `localPreferences` | tema/onboarding/borrador | Sí, cuando el origen lo aporta | No | `test_legacy_import.test.ts` (`omitted`) |
| Series y sesiones de TrainingLab | `sets`, `sessions` | No aplica | Fuente principal de Progreso | `test_session_history.test.ts`; `test_set_edit.test.ts` |
| Cintura gestionada | `meta/waist-measurements` | No aplica (dato propio) | `WaistCard` | `test_waist_import.test.ts`; `e2e-traininglab/waist.spec.ts` |
| Ajustes, salud, payload y ledger | `meta` de TrainingLab | No aplica | Ajustes, tarjetas de salud, plan y auditoría MCP | `test_backup.test.ts`; `test_mcp_actions.test.ts` |
| Historial compartido LAN | SQLite del servidor | No aplica | Servidor LAN | `test_lan_store.test.ts` |

Conclusión de esta tabla: **medidas, series y perfil ya se leen**; **instantáneas, esfuerzos máximos y metadatos se conservan pero no se usan**. El archivo es la garantía de que nada se pierde, no todavía una función de producto.

## 3. Qué pruebas sostienen la paridad hoy

- **Archivos históricos:** `test_legacy_import.test.ts` (12 casos) cubre JSON `{format:"bodylab"}`, envoltorio `bodylab-backup`, ZIP stored y DEFLATE, `omitted`, idempotencia, conflicto por valor cambiado y enlace v1/v2. `e2e-traininglab/legacy-migration.spec.ts` repite el recorrido en Chromium y conserva un enlace v1 tras recargar.
- **Series:** `test_bodylab_sets_import.test.ts` (3 casos) prueba conservación, procedencia, idempotencia, duplicados plausibles y series distintas con los mismos valores y fechas. `e2e-traininglab/bodylab-sets.spec.ts` verifica que no se duplica el historial.
- **Medidas:** `test_waist_import.test.ts` (3 casos) conserva ids, unidades y fechas, convierte pulgadas sin redondear, descarta métodos/unidades/fechas inválidas y compara solo el punto anatómico elegido. `e2e-traininglab/archived-measurements.spec.ts` comprueba perfil seleccionado, cambio de peso solo con unidad y método iguales, y `waist.spec.ts` registra, corrige y recarga.
- **Protocolos:** `test_measurement_protocols.test.ts` (10 casos) exige protocolo para cada medida canónica, dibujo dentro de la figura, límites y unidades, y que una cifra derivada nunca se etiquete como medida.
- **Condición y mapa:** `test_condition.test.ts`, `test_body_map.test.ts`, `test_body_map_regions.test.ts` y `test_anatomy_focus.test.ts` sostienen las bandas y el mapa actuales, con fuente visible y sin percentiles inventados.
- **Copia:** `test_backup.test.ts` y `test_autobackup.test.ts` cubren ida y vuelta, rechazo de versiones futuras, filas inutilizables descartadas y unión por id; `test_legacy_import.test.ts` confirma que el archivo privado entra en la copia.

Ninguna de estas pruebas demuestra captura de medidas distintas de la cintura, ni lectura de instantáneas, ni edición del perfil: esas son las ausencias reales.

## 4. Tarjeta propuesta

Se elige **instantáneas** porque es la única colección completa que hoy se conserva sin ninguna lectura, su forma ya está congelada en el archivo (medidas, parámetros, notas y assessment), y leerla **no exige esquema nuevo, ni fórmulas, ni tocar el mapa de fuerza**. Es el paso que convierte «no se perdió» en «se puede usar».

```markdown
### [x] T05.2 — Comparar instantáneas archivadas de BodyLab en Progreso
- Responsable / revisor: por asignar (carril de datos) / Codex.
- Estado: integrada en la rama local de paridad
- Depende de: T05.1 (este documento).
- Leer primero: `bodylab/apps/web/src/lib/types.ts` (`BodySnapshot`),
  `bodylab/apps/web/src/features/progress/SnapshotComparison.tsx`,
  `traininglab/apps/desktop/src/lib/archived-measurements.ts`,
  `traininglab/apps/desktop/src/lib/bodylab-migration-db.ts`,
  `traininglab/apps/desktop/src/features/stats/ArchivedMeasurementsCard.tsx`.
- Archivos que puede modificar: `traininglab/apps/desktop/src/lib/archived-snapshots.ts`
  (nuevo), `traininglab/apps/desktop/src/features/stats/ArchivedSnapshotsCard.tsx` (nuevo),
  `tests/training/test_archived_snapshots.test.ts` (nuevo),
  `bodylab/apps/web/e2e-traininglab/archived-snapshots.spec.ts` (nuevo) y una sola
  línea de montaje en `traininglab/apps/desktop/src/screens/ProgressScreen.tsx`,
  junto a `ArchivedMeasurementsCard`.
- Entrada de ejemplo → salida esperada:
  Archivo privado con dos instantáneas de fechas fijas y UUID fijos:
  A = 2026-09-01, peso 82.4 kg, cintura 86 cm, pecho 102 cm;
  B = 2026-11-15, peso 79.8 kg, cintura 84 cm (sin pecho), notas «tras descanso».
  Se espera: dos opciones seleccionables con fecha y notas; al elegir A → B,
  tres filas — peso −2.6 kg, cintura −2 cm y pecho «102 → —» sin delta —,
  ordenadas por tipo, sin recalcular el assessment y con la etiqueta
  «archivo original». Con una sola instantánea, un estado que explica que hacen
  falta dos y **cero** peticiones de red.
- Criterio de aceptación y comando:
  `readArchivedSnapshots(rows)` descarta filas sin `id`/`profileId`/`timestamp`
  válido o con medidas no finitas, y ordena por fecha descendente;
  `compareArchivedSnapshots(a, b)` solo calcula `delta` cuando la medida existe
  en ambas y comparte unidad (si no, deja `from`/`to` y `delta: null`), nunca
  infiere lados ni puntos anatómicos y no modifica el archivo.
  Desde `fitness-ecosystem`:
  `pnpm exec vitest run tests/training/test_archived_snapshots.test.ts` verde
  (mínimo: dos instantáneas, medida ausente en B, unidades distintas, fila
  inválida descartada, orden estable y mismo resultado al repetir la llamada)
  y `pnpm --filter traininglab-desktop typecheck` exit 0. Desde
  `bodylab/apps/web`, `pnpm exec playwright test -c playwright.traininglab.config.ts archived-snapshots.spec.ts`
  muestra la tarjeta a 1440 × 900 y 390 × 844 con los datos sintéticos.
- Presupuesto de tiempo, tokens o imágenes: una tarjeta pequeña, sin dependencias
  nuevas, sin capturas generadas.
- Resultado, commit y evidencia:
- Bloqueo o punto exacto de reanudación:
```

**Lo que esta tarjeta no hace:** no crea instantáneas nuevas, no recalcula `assessmentResults`, no convierte instantáneas en medidas gestionadas, no toca `maxEfforts` ni la exportación del archivo. Cada una de esas cosas merece su propia tarjeta y su propia prueba.

## 5. Límites de esta ronda

- No se abrió la aplicación ni se generaron capturas: todas las afirmaciones salen del código y de las pruebas citadas.
- No se ejecutó la suite completa; esta entrega es documental y no cambia comportamiento.
- Quedan fuera, por depender de otros carriles: edición de medidas distintas de la cintura, perfiles de referencia con nombre, panel de simetría, borrador de sesión de medición y reexportación del archivo privado.
- La paridad completa de BodyLab y la prueba con Qwen real siguen pendientes según `PLAN_MAESTRO_TRAININGLAB.md`; este documento solo fija qué falta y en qué orden comprobarlo.
