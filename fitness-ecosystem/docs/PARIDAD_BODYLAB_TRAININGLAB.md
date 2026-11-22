# Paridad BodyLab → TrainingLab (T05.1)

**Avance local.** T05.2 compara dos instantáneas en Progreso desde `60e09d3`. Sigue pendiente crear instantáneas y mostrar sus evaluaciones originales. T05.3 muestra los máximos archivados en Historial desde `81950f8`. T05.4 registra y conserva el peso corporal desde `a2cc366` (sección 5). T05.6 devuelve al usuario un `.bodylab` que BodyLab vuelve a abrir, con el aviso de importación actualizado en `0cad2ec` (sección 7).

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
| Exportar `.bodylab` (ZIP), JSON y CSV | Los seis almacenes de BodyLab | TrainingLab exporta su backup, la copia privada y un ZIP compatible con BodyLab | `test_backup.test.ts`, `test_autobackup.test.ts`, `bodylab-reexport.spec.ts` | Exportar medidas a CSV |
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
| `snapshots` | `snapshots` | Sí | `ArchivedSnapshotsCard` (dos instantáneas del mismo perfil, con motivos cuando falta un dato comparable) | `test_archived_snapshots.test.ts`; `e2e-traininglab/archived-snapshots.spec.ts` |
| `exerciseSets` | `exerciseSets` | Sí | Sí, mediante importación explícita a las series de TrainingLab, con procedencia e idempotencia | `test_bodylab_sets_import.test.ts`; `e2e-traininglab/bodylab-sets.spec.ts` |
| `maxEfforts` | `maxEfforts` | Sí | **Historial → Máximos de BodyLab**. Se muestran los campos del resumen archivado por separado de los récords derivados de TrainingLab. | `test_archived_max_efforts.test.ts` y `archived-max-efforts.spec.ts` |
| `metadata` | `meta` (documento `app`) | Sí | Solo recuento en la vista previa | `test_legacy_import.test.ts` |
| `localPreferences` | tema/onboarding/borrador | Sí, cuando el origen lo aporta | No | `test_legacy_import.test.ts` (`omitted`) |
| Series y sesiones de TrainingLab | `sets`, `sessions` | No aplica | Fuente principal de Progreso | `test_session_history.test.ts`; `test_set_edit.test.ts` |
| Cintura gestionada | `meta/waist-measurements` | No aplica (dato propio) | `WaistCard` | `test_waist_import.test.ts`; `e2e-traininglab/waist.spec.ts` |
| Ajustes, salud, payload y ledger | `meta` de TrainingLab | No aplica | Ajustes, tarjetas de salud, plan y auditoría MCP | `test_backup.test.ts`; `test_mcp_actions.test.ts` |
| Historial compartido LAN | SQLite del servidor | No aplica | Servidor LAN | `test_lan_store.test.ts` |

Conclusión de esta tabla: **medidas, series, perfil y pares de instantáneas ya se leen**; los **esfuerzos máximos** tienen lector pero aún no destino, y **metadatos** se conservan sin uso. El archivo es la garantía de que nada se pierde, no todavía una función de producto completa.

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

## 5. Tarjeta T05.4 — Peso corporal

Esta es la única tarjeta activa de T05.4. El borrador alternativo conservado en `b337daf` aportó la trazabilidad por `sourceId`. La implementación usa un registro privado propio y la copia se amplía en la misma entrega. Así también se pueden recuperar los pesos introducidos en TrainingLab y las correcciones hechas después de importar.

### Cómo lo registra BodyLab hoy (leído en el código)

- **El peso es una medida, no un campo del perfil.** La sesión guiada abre con el peso como primer paso (`bodylab/apps/web/src/pages/Measure.tsx`, `GUIDED_MEASUREMENTS`), convierte lo tecleado a canónico con `toCanonical` (lb → kg, dos decimales en `bodylab/apps/web/src/lib/constants.ts`) y lo guarda con `addMeasurement` (`bodylab/apps/web/src/pages/Measure.tsx` → `handleSave`).
- **La fila resultante** (`bodylab/apps/web/src/lib/store.tsx:388`): `{ id: crypto.randomUUID(), profileId, type: "weight", value, unit: "kg", timestamp: new Date().toISOString(), method: "manual", confidence: "high", notes? }`. El archivo privado de TrainingLab ya la conserva tal cual (`lib/archived-measurements.ts`), y `ArchivedMeasurementsCard` ya la muestra como historial de solo lectura.
- **Dos defectos que la tarjeta no debe heredar.** (1) `timestamp` es el instante de guardado: la fecha y la hora elegidas en la sesión se descartan, así que un peso de ayer queda fechado hoy. (2) `Profile.weight` **no** se actualiza al pesar y `createSnapshot` congela `bodyParameters.weight` desde el perfil (`bodylab/apps/web/src/lib/store.tsx:409`), de modo que una instantánea puede llevar un peso de perfil viejo aunque su lista de medidas tenga el nuevo; el enlace v2 sí toma la última medida (`bodylab/apps/web/src/lib/traininglab-export.ts:288`). BodyLab está congelado: se documenta, no se toca.
- **Rango publicado:** `weight: { min: 30, max: 250 }` kg (`bodylab/core/measurements/src/model.ts:26`), repetido en `MEASUREMENT_TYPES` (`bodylab/apps/web/src/lib/constants.ts:116`). El alta rápida lo aplica (`getRange`, `bodylab/apps/web/src/pages/Measurements.tsx:83` y `:702`); **la sesión guiada no lo comprueba**. Por eso el lector tiene que validar: una errata de 780 kg no puede convertirse en «tu peso».
- **El peso no tiene punto anatómico ni lado.** Cada fila conserva el día de medición. Las filas archivadas conservan además su método, que sigue visible al consultar el original.

### Qué tiene TrainingLab hoy

- `weightKgOf` (`traininglab/apps/desktop/src/features/stats/condition.ts:104`) toma la última medida `weight` del **payload importado** y, si no hay, `profile.weight`. TrainingLab nunca registra un peso propio; toda la cadena de condición (WHtR, FFMI, IMC implícito) depende de una importación.
- El único antecedente de medida propia es la **cintura**: `lib/waist.ts` (modelo y validación), `lib/waist-db.ts` (clave `private-waist-measurements`, upsert por `id`, import idempotente), `features/stats/WaistCard.tsx` (alta, corrección, incorporación desde el archivo), `lib/backup.ts`, `lib/backup-db.ts` y `lib/private-autobackup.ts`. Es el molde exacto que pide esta tarjeta.

### Módulos que se reutilizan (sin reescribir nada)

| Necesidad | Módulo existente | Uso en la tarjeta |
|---|---|---|
| Rango y unidad | `@fitness/bodylab-measurements` → `MEASUREMENT_RANGES.weight` | 30–250 kg, el mismo número que publica BodyLab |
| Día local | `traininglab/.../lib/day.ts` → `localDayKey`, `localDayStart`, `todayKey` | Fecha de la medida y rechazo de fechas futuras |
| Coma decimal | `traininglab/.../lib/parse-num.ts` → `parseNumberInput` | Entrada de «78,4» sin truncar a 78 |
| Unidades | `traininglab/.../lib/units.ts` → `toKg`, `fromKg`, `formatWeight` (`LB_PER_KG` exacto) | Guardar kg; mostrar lb si el ajuste lo pide |
| Persistencia y corrección | patrón `lib/waist-db.ts` | Clave nueva `private-weight-measurements` en `meta`: guardar reemplaza por `id`, importar no pisa |
| Archivo | `lib/archived-measurements.ts` (ya entregado) | Filtrar `type === "weight"`; convertir lb → kg una sola vez y conservar el original |
| Copia y restauración | `lib/backup.ts`, `lib/backup-db.ts`, `lib/private-autobackup.ts` y sus puntos de entrada en el proveedor | `weightMeasurements` en copia manual y automática privada, unión por `id` en la propia transacción |
| Consumo | `features/stats/condition.ts` → `weightKgOf` | Se mantiene el consumidor actual hasta verificar la comparación de fechas y la procedencia en una tarjeta de integración |

### Contrato de copia y procedencia

- **Unidad y fecha.** La fila gestionada guarda `id`, día local elegido y `kg` a la precisión de la conversión. La coma decimal se interpreta en la frontera de entrada. El redondeo se aplica al presentar. Si se incorpora una fila del archivo, conserva el mismo identificador y un `sourceId` explícito para encontrar el original. Editar la fila gestionada mantiene ID y procedencia. El archivo conserva valor, unidad, método, perfil y timestamp originales. Como BodyLab guardó el instante de alta en vez del día elegido, `archivedWeightCandidates` deriva `day` de ese timestamp local y conserva además `archivedTimestamp`; la interfaz informa de esta limitación y permite corregir la fecha antes de incorporar el peso.
- **Compatibilidad.** Leer v1 y v2 en ambos formatos. Emitir v2 cuando se incluyan filas de peso y mantener v1 para copias sin peso. Así una versión anterior detecta la copia nueva en vez de aceptarla omitiendo el peso. Las unidades archivadas admiten `kg`, `lb` y `lbs`; la conversión usa el factor exacto y conserva el literal original. Probar restauración de copias v1 y v2, detección de una copia solo con peso y recuperación del último valor corregido, incluso cuando el número de filas no cambió.
- **Reimportación.** Ante un ID repetido conserva la fila local, incluida cualquier corrección. Si el archivo repite un ID, toma la primera fila válida. Si el array contiene una fila inválida, conserva el resto de la copia e informa del descarte por separado del recuento de series. Los pesos se guardan en el almacén privado y se excluyen de LAN, MCP y prompts del coach.
- **Entrada en producto.** Montar la tarjeta cuando exista restauración manual y automática verificada. Para incorporar más adelante el peso a las métricas, comparar el día local con el de la última medida enlazada. Mantener la procedencia visible y probar que una medida local retroactiva no desplaza una enlazada más reciente. El peso del perfil queda como respaldo si faltan medidas fechadas.

### Entrada de ejemplo → salida esperada

Fila propia (la que escribe la tarjeta):

```json
{ "id": "w-2026-11-22", "day": "2026-11-22", "kg": 78.4 }
```

Se espera: se guarda; `formatWeight(78.4, "lb")` muestra `172.8 lb`; corregirla con el mismo `id` y `kg: 78.1` deja **una** fila. Fijar el reloj de la prueba a partir del día de la fixture para que el registro no sea futuro.

Fila del archivo privado de BodyLab:

```json
{ "id": "a1", "profileId": "p1", "type": "weight", "value": 176.4,
  "unit": "lb", "timestamp": "2026-11-20T07:12:00.000Z",
  "method": "manual", "confidence": "high" }
```

Se espera un candidato con `id: "a1"`, `sourceId: "a1"`, `day: "2026-11-20"`, `archivedTimestamp: "2026-11-20T07:12:00.000Z"` y `kg: toKg(176.4, "lb")` (aprox. `80.013694068`). Se muestra como `80,01 kg` con dos decimales, se permite confirmar/corregir el día derivado y el archivo conserva `176,4 lb` y su timestamp. Una fila de `0.5 kg` queda fuera del rango 30–250 kg.

```markdown
### [x] T05.4 — Registrar, corregir y restaurar el peso corporal en Progreso
- Responsable / revisor: carril de datos (Freebuff) / Codex.
- Estado: implementado y verificado localmente en `a2cc366`; instalador TrainingLab generado. La instalación manual por el dueño sigue pendiente.
- Depende de: T05.1 (este documento); reutiliza el patrón de cintura ya integrado.
- Leer primero: `traininglab/apps/desktop/src/lib/waist.ts`, `lib/waist-db.ts`,
  `features/stats/WaistCard.tsx`, `lib/archived-measurements.ts`,
  `lib/backup.ts`, `lib/backup-db.ts`, `lib/private-autobackup.ts`,
  `features/stats/condition.ts`, `bodylab/core/measurements/src/model.ts`
  (`MEASUREMENT_RANGES`) y `bodylab/apps/web/src/lib/units.ts`.
- Primer tramo, Freebuff/Codebuff: modelo puro `lib/weight.ts` y
  `tests/training/test_weight_measurements.test.ts`. Entregar firma, SHA y
  pruebas de modelo antes de editar almacenamiento o contratos compartidos.
- Integración, Codex: IndexedDB, copias manual y privada, orquestación del
  proveedor, UI y pruebas de restauración y navegador. Reusar el patrón
  de cintura. La reimportación preserva correcciones explícitas.
- Entrada de ejemplo → salida esperada: las dos filas de arriba.
- Criterio de aceptación y comando:
  `isWeightMeasurement` acepta 30 y 250 kg y rechaza 29.9, 250.1, `"78,4"`,
  un día imposible y un `id` vacío; `archivedWeightCandidates` convierte lb/lbs
  una vez, descarta unidades desconocidas y valores fuera de rango, y no
  filtra por `method` (un peso no tiene punto anatómico); `upsertWeightMeasurement`
  reemplaza por `id` y `importWeightMeasurements` conserva el local ante un `id`
  repetido; `buildBackup` → `JSON.stringify` → `parseBackup` → restore
  devuelve las mismas filas, una segunda restauración no duplica y **una fila
  inválida se descarta sin invalidar la copia** (la misma regla que el lector
  de `maxEfforts`), aunque la copia no traiga el campo y siga restaurando;
  La vista usa la fecha elegida y conserva su fuente. La selección del peso
  para métricas se prueba aparte. Desde `fitness-ecosystem`:
  `pnpm exec vitest run tests/training/test_weight_measurements.test.ts tests/training/test_backup.test.ts tests/training/test_private_backup_version.test.ts`
  verde, `pnpm --filter traininglab-desktop typecheck` exit 0 y E2E de peso
  a 1440 × 900 y 390 × 844.
- Presupuesto de tiempo, tokens o imágenes: una tarjeta pequeña, sin
  dependencias nuevas, sin capturas ni recursos generados.
- Resultado, commit y evidencia: implementación `a2cc366`; CI local, E2E a 1440 × 900 y 390 × 844, audit:css, lint y ambos builds Tauri verificados. TrainingLab instalador SHA-256 `D521877506A08F90A89581F4A4699B203C17515B662CAA09D88810E6ED2CA16D`.
- Punto de reanudación: el dueño instala y prueba el ejecutable en el escritorio; después decidir si se integra esta rama en la rama de publicación.
```

**Lo que esta tarjeta no hace:** no añade el peso al flujo de entrenamiento (Hoy y sesión pertenecen al rediseño del dueño), no toca BodyLab, no importa automáticamente las filas del archivo —las ofrece para confirmar, como la cintura—, no recalcula WHtR ni FFMI, no reescribe `Profile.weight` y no modifica `archived-measurements.ts` ni `maxEfforts`.

## 6. Límites de esta ronda

- No se abrió la aplicación ni se generaron capturas: todas las afirmaciones salen del código y de las pruebas citadas.
- No se ejecutó la suite completa; esta entrega es documental y no cambia comportamiento.
- Quedan fuera, por depender de otros carriles: edición de medidas distintas de la cintura, perfiles de referencia con nombre, panel de simetría y borrador de sesión de medición.
- La paridad completa de BodyLab y la prueba con Qwen real siguen pendientes según `PLAN_MAESTRO_TRAININGLAB.md`; este documento solo fija qué falta y en qué orden comprobarlo.

## 7. T05.6 — El archivo de vuelta a BodyLab (cierre 2026-11-21)

Ajustes → Mis datos tiene «Exportar para BodyLab (.bodylab)»: vista previa del recibo, edición de fecha y hora de cada medida propia nueva y descarga del ZIP. El ZIP sale del archivo privado de TrainingLab más la cintura y el peso gestionados, con el formato que el importador de BodyLab ya acepta (`manifest.json`, `profile.json`, `measurements.json`, `snapshots.json`, método 0 y CRC32).

### 7.1 Qué vuelve a BodyLab

| Contenido | Origen en TrainingLab | Resultado al importar en BodyLab |
| --- | --- | --- |
| Perfil (altura en m, peso en kg, fecha de nacimiento, sexo, unidades) | archivo privado, validado antes de escribir | Inserta o actualiza por ID. Un perfil previo puede quedar activo al reabrir BodyLab |
| Medidas archivadas que BodyLab entiende | archivo privado | Inserta o actualiza por ID en la colección de medidas |
| Cintura y peso propios | `meta/waist-measurements`, `meta/weight-measurements` | Se añaden; si corrigen una fila archivada del **mismo tipo e id**, la sustituyen conservando id y fecha originales |
| Instantáneas | archivo privado | Inserta o actualiza por ID en la colección de instantáneas |
| Recibo (incluidos, sustituidos, `aliased`, descartes, conversiones, filas solo-día, fechas editables) | se muestra en Ajustes | **No se serializa**: BodyLab ignora `metadata.json` y el recibo cumple esa función en TrainingLab |

Reglas que el usuario nota: las unidades canónicas son cm/kg/%/m/bpm/mm y solo se convierten pulgadas y libras (factor exacto, sin redondear); una fila propia que solo tiene día toma por defecto el instante de preparación salvo que el usuario edite la fecha, y una fila que **sustituye** una medida archivada conserva el `timestamp` archivado aunque se edite su valor; sin perfil válido no hay archivo y el error nombra el campo.

### 7.2 Qué se queda en TrainingLab

- **Series (`exerciseSets`) y máximos (`maxEfforts`) propios:** la vista previa lo declara; BodyLab no los escribiría desde este ZIP y el archivo no los lleva. Siguen donde están.
- **Sesiones, récords derivados, planeación y ajustes de TrainingLab**, junto con el *ledger* de acciones MCP y las tarjetas de salud: son de este producto, no del archivo compartido.
- **Metadatos, preferencias locales y borrador de sesión** del archivo privado: se conservan pero no viajan.
- **El recibo** de la exportación y el historial compartido por LAN.

Para recuperar el perfil, las medidas y las instantáneas del archivo, Ajustes recomienda un BodyLab vacío. En una base poblada, BodyLab conserva los registros cuyos IDs no aparecen en el ZIP. Las series y los máximos quedan en TrainingLab.

### 7.3 Estado de la verificación

- **Prueba local: pasada** (relevo del 2026-11-21 (u), no re-ejecutada en esta ronda documental). Vitest focal `tests/training/test_bodylab_reexport.test.ts` **9/9**, incluida la colisión de id entre tipos, el recibo tras sustituciones (lb convertido y unidad ausente) y la instantánea sin `profileId`; `pnpm --filter traininglab-desktop typecheck` exit 0; `pnpm check` exit 0 (1.596 raíz, 135 web, 17 E2E BodyLab); `pnpm --filter web test:e2e:traininglab` **26/26**. Chromium a 1440 × 900 y 390 × 844: alta de peso con coma decimal, edición de fecha, descarga con CRC32 válido, importación en Datos de BodyLab y colecciones persistidas tras recargar, con series y máximos ausentes. Sin capturas propias y sin prueba en teléfono físico.
- **QA independiente de OpenCode: ejecutado en `942627b`.** Chromium a 390 × 844, con importación desde Datos, CRC válido, omisiones declaradas y fecha editada en America/New_York conservada tras recargar. En una base poblada la primera importación dejó 2 perfiles, 5 medidas y 2 instantáneas. La segunda conservó los mismos IDs. El aviso se corrigió en `0cad2ec` y la prueba local del recorrido con el nuevo aviso pasó **2/2** a 1440 × 900 y 390 × 844. El relevo del 2026-11-21 (v) recoge las capturas y los artefactos.

## 8. Siguiente tarjeta T05.7 — Guía para medir la cintura

Se elige esta y no otra porque es el hueco de paridad que se cierra **sin esquema nuevo, sin fórmula nueva y sin tocar el mapa de fuerza**: el catálogo de protocolos ya vive en `bodylab/core/measurements/src/protocols.ts`, lo reexporta la app web y `test_measurement_protocols.test.ts` ya lo vigila. Hoy TrainingLab pide un número de cintura sin decir dónde va la cinta; BodyLab sí lo dice.

- **Qué podrá hacer el usuario:** en Progreso, al registrar o corregir la cintura (y al revisar una medida archivada candidata), desplegar «Cómo se mide» y ver el punto anatómico, la orientación de la cinta, la postura, los dos o tres errores que más mueven la cifra, las condiciones estándar y la cita de la fuente — el mismo texto que BodyLab, en español o inglés según el idioma de la app. Cerrado por defecto, para no empujar el campo numérico fuera de pantalla en el móvil.
- **Archivos que tocaría:** `traininglab/apps/desktop/src/features/stats/MeasurementProtocolHint.tsx` (nuevo, lee `protocolFor("waist")` de `@fitness/bodylab-measurements` y `getLanguage`), `traininglab/apps/desktop/src/features/stats/WaistCard.tsx` (montarlo una sola vez sobre el campo y reutilizarlo en la vista previa del candidato archivado), `traininglab/apps/desktop/src/index.css` (solo si hacen falta clases nuevas; `pnpm audit:css` debe seguir en 0) y `bodylab/apps/web/e2e-traininglab/waist-protocol.spec.ts` (nuevo).
- **Cómo se comprobaría:** desde `fitness-ecosystem`, `pnpm exec vitest run tests/training/test_measurement_protocols.test.ts` sigue verde (el catálogo no cambia), `pnpm --filter traininglab-desktop typecheck` exit 0 y `pnpm audit:css` exit 0; desde `bodylab/apps/web`, `pnpm exec playwright test -c playwright.traininglab.config.ts waist-protocol.spec.ts` a 1440 × 900 y 390 × 844 comprueba que el bloque está cerrado al abrir, que al desplegarlo aparecen el punto anatómico y la fuente, que en inglés el texto es inglés, que abrir la guía no inicia peticiones y que, tras recargar, aparece cerrada y se puede volver a abrir. Nada de esto se da por bueno sin reconstruir el instalador y copiarlo al escritorio real (regla de cierre).
- **Lo que esta tarjeta no hace:** no dibuja el esquema SVG (el dibujo es de la app web y compartirlo sería otro contrato), no captura medidas distintas de la cintura, no cambia protocolos, límites ni textos, y limita los cambios en BodyLab a la prueba de TrainingLab alojada en su runner.

**Punto de entrada:** `WaistCard.tsx` es el punto de montaje de T05.7. Freebuff prepara la implementación y OpenCode revisa el candidato cuando tenga un SHA fijo.
