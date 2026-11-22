# T03.3 · Inventario de Medidas (TrainingLab)

> **Alcance documental.** Este informe localiza y documenta los contratos que ya existen para peso y cintura, mapea las cuatro pestañas de Medidas del plan maestro sobre los datos y recursos actuales, y deja un caso de aceptación reproducible. **No modifica código de producto.** Base: `24139ba` (rama `freebuff/t03-3-inventario-medidas`, worktree `worktrees/t03-3-inventario-medidas`). Fecha: 2026-11-22.
>
> **Fuentes leídas, no supuestas.** `traininglab/apps/desktop/src/features/stats/{WeightCard,WaistCard,MeasurementProtocolHint,ArchivedMeasurementsCard}.tsx`, `traininglab/apps/desktop/src/lib/{weight,weight-db,waist,waist-db,units,parse-num,backup,private-autobackup,archived-measurements,bodylab-migration-db}.ts`, `traininglab/apps/desktop/src/screens/ProgressScreen.tsx`, `bodylab/core/measurements/src/{protocols,facts,model}.ts`, `bodylab/apps/web/src/lib/{constants,units,measurement-guides}.ts`, `bodylab/apps/web/src/pages/Measurements.tsx`, los E2E `weight.spec.ts`, `waist.spec.ts` y `waist-protocol.spec.ts`, y el paquete de Antropometría (`indice.json`, `revision-visual.json`, `guia-v1/fichas.json`, `LEEME.md`).

## 1. Dónde vive hoy Medidas en TrainingLab

**No hay pantalla «Medidas».** La navegación actual (`lib/i18n.ts`, claves `nav.*`) ofrece Hoy, Entrenamiento, Historial, Progreso, Ejercicios, Semana, Rutinas y Configuración; el plan §4 pide una entrada **Medidas** entre Progreso y Historial. Hoy las dos tarjetas de medida se montan al principio de `ProgressScreen`:

```tsx
// screens/ProgressScreen.tsx
<WaistCard firstDay={buckets[0].date} />
<WeightCard firstDay={buckets[0].date} unit={settings?.unit ?? "kg"} />
<ArchivedMeasurementsCard firstDay={buckets[0].date} />
<ArchivedSnapshotsCard />
```

Consecuencia para T03.3: **la pantalla es nueva; los contratos de datos no.** `firstDay` sale del selector de periodo de Progreso (7/30/90 días), de modo que el «periodo» de las medidas ya es una decisión de pantalla y no del almacenamiento.

## 2. Contrato de peso · `WeightCard` + `lib/weight*.ts`

| Aspecto | Comportamiento real |
|---|---|
| Modelo | `WeightMeasurement { id, day, kg, sourceId? }` (`lib/weight.ts`). `day` es **día local elegido**, no un instante: el comentario del módulo explica que la hora de guardado de BodyLab no es el día en que el usuario se pesó. |
| Validación | `isWeightMeasurement`: id no vacío, `day` con `localDayStart` válido, `kg` finito dentro de `MEASUREMENT_RANGES.weight` (**30–250 kg**). La tarjeta además rechaza fechas futuras. |
| Alta | `saveWeightMeasurement(row)` → `upsertWeightMeasurement` (reemplaza por `id` **en su posición**; si no existe, añade). |
| Corrección | El botón «Corregir» carga `id`, valor y fecha en el formulario; «Guardar corrección» vuelve a llamar a `saveWeightMeasurement` con el mismo `id`. **No se crea una fila nueva.** |
| Historial | Lista filtrada por `firstDay..hoy`, ordenada por `day` y luego `id`, invertida en pantalla. Muestra «Desde BodyLab» cuando hay `sourceId`. |
| Unidades | Almacén **siempre kg**. `lib/units.ts` convierte con el factor exacto `LB_PER_KG = 2.2046226218488`; `fromKg`/`toKg` no redondean y `formatWeight` es el único punto de redondeo de presentación. La tarjeta usa `Intl.NumberFormat(es ? "es" : "en", { maximumFractionDigits: 2 })`. |
| Coma decimal | `parseNumberInput` (`lib/parse-num.ts`) normaliza `78,4`, `1.234,5` y `1,234.5` antes de convertir. Hay prueba dedicada de que la coma se resuelve **en la frontera de entrada**. |
| Procedencia | `sourceId` conserva el id del registro archivado. `upsertWeightMeasurement` hereda `sourceId` previo si la corrección lo omite y uno explícito gana. Antes de importar se muestra **la hora original** porque BodyLab guardó el instante de guardado. |
| Importación | `importWeightMeasurement` → `importWeightMeasurements`: **la fila local gana** ante el mismo id; la primera fila entrante válida gana si el archivo repite id; las inválidas se descartan sin tocar el resto. |
| Persistencia | IndexedDB `traininglab`, store `meta`, clave `private-weight-measurements`. Lectura filtra con `isWeightMeasurement`; escritura valida el array completo y **aborta la transacción** si algo no cuadra. |
| Copia | `backup.ts` v2 incluye `weightMeasurements` y **exige el array** cuando `version >= 2`; al restaurar descarta filas inválidas una a una e informa «Registros inválidos omitidos: N». `private-autobackup.ts` v2 incluye cintura, peso y el archivo BodyLab. |
| Efecto secundario | Tras guardar se llama `schedulePrivateAutobackup()`; no hay guardado «silencioso» sin copia. |

## 3. Contrato de cintura · `WaistCard` + `lib/waist*.ts`

| Aspecto | Comportamiento real |
|---|---|
| Modelo | `WaistMeasurement { id, day, cm, landmark: "navel" \| "narrowest" }`. El punto anatómico **forma parte del registro**, que es lo que hace comparables dos lecturas. |
| Validación | `isWaistMeasurement` con `MEASUREMENT_RANGES.waist` (**50–160 cm**) y `day` válido; la tarjeta rechaza fechas futuras. |
| Alta / corrección | `saveWaistMeasurement` filtra por `id` y **añade al final**. El resultado es un registro único por id, pero el orden del array cambia; la vista no depende de él porque `comparableWaistHistory` ordena por `day`. |
| Historial | `comparableWaistHistory(rows, landmark, firstDay, lastDay)`: filtra por **punto anatómico + periodo** y ordena por día. Cambiar de ombligo a punto estrecho vacía la serie a propósito. |
| Unidades | **Solo cm.** No hay preferencia imperial en esta tarjeta aunque el núcleo sepa convertir (`convertUnits`) y BodyLab muestre `in`. |
| Procedencia | `sourceId` **no se persiste** en cintura; la importación conserva el `id` original (`importWaistMeasurement`), y si ya existe, **conserva la fila guardada** y lo dice en el estado. |
| Importación | `archivedWaistCandidates` exige `type === "waist"`, `method === "manual"`, `unit` `cm`/`in`, id, timestamp y valor; convierte `in → cm` con **2,54 exacto, sin redondear** y guarda valor y unidad originales. La tarjeta **obliga a elegir el punto** antes de incorporar, porque el archivo no lo trae. |
| Guía | `MeasurementProtocolHint` (T05.7) es el **primer hijo** del `card-body`: `<details>` nativo, cerrado por defecto, sin estado que persistir, con punto, cinta, postura/respiración, errores, condiciones y fuente desde `protocolFor("waist")`. Se monta una sola vez, así que cubre alta y revisión de una medida archivada. |
| Persistencia | Clave `private-waist-measurements`, mismas garantías de lectura/escritura que peso. |

**Observación para la entrega de integración.** Al pulsar «Corregir» la tarjeta fija `editing`, `input` y `day`, pero **no** vuelve a fijar `landmark`: se apoya en que la lista ya está filtrada por el punto seleccionado y en que el `<select>` queda deshabilitado mientras se edita. Funciona, pero es una dependencia implícita; si la nueva pantalla permite editar desde una vista que no esté filtrada por punto, hay que fijar `landmark` desde la fila.

## 4. Lo reutilizable, por necesidad

| Necesidad | Pieza existente | Veredicto | Nota |
|---|---|---|---|
| **Alta** | `saveWeightMeasurement`, `saveWaistMeasurement`; patrón `day` + `inputMode="decimal"` + `parseNumberInput` | Reutilizable tal cual para peso y cintura | Para otras medidas hace falta un almacén genérico (ver §6). |
| **Corrección** | Edición por `id` con el mismo `save*` | Reutilizable y **superior a BodyLab**, que solo tiene `addMeasurement`/`removeMeasurement`: corregir allí implica borrar y volver a crear con id nuevo y perder la procedencia. |
| **Historial** | `comparableWaistHistory`, el filtro por periodo de peso, `ArchivedMeasurementsCard` como lector genérico del archivo | Reutilizable como patrón | `readArchivedMeasurements` ya devuelve `type`, `unit`, `method`, `confidence`, `notes`, `profileId` de **cualquier** medida archivada: es la base natural para el historial unificado. |
| **Unidades** | `lib/units.ts` (kg/lb exacto, solo presentación) y `bodylab/apps/web/src/lib/units.ts` (`cm↔in`, `kg↔lb`; `%`, `m`, `bpm`, `mm` nunca convierten) | Reutilizable con una decisión | TrainingLab solo tiene `unit: "kg" \| "lb"` en ajustes; no hay preferencia de longitud. En imperial, cintura debería entrar en `in` y guardarse en cm. |
| **Procedencia** | `sourceId` + timestamp original en peso; id original conservado en cintura; `omitted` del contrato de importación | Parcial | Falta persistir **de dónde viene cada cifra** en un campo común (archivo, método, confianza) para el resto de medidas. |
| **Guía** | `protocolFor` + `MeasurementProtocolHint` | Reutilizable para los 32 ids del catálogo | No copiar textos ni dibujar SVG nuevos: el catálogo ya es compartido. |
| **Idioma** | `getLanguage()` + prop `es` | Reutilizable | El E2E prueba inglés sembrando `settings.language = "en"` en IndexedDB; Ajustes no tiene conmutador visible. |
| **Periodo** | Chips 7/30/90 de `ProgressScreen` y `firstDay` | Reutilizable si Medidas comparte el mismo selector | Si Medidas es pantalla propia, el selector debe ser suyo y no depender de Progreso. |

## 5. Las cuatro pestañas del plan, contra los datos actuales

Recuento del registro de BodyLab (`bodylab/apps/web/src/lib/constants.ts`): **55 medidas** — 26 perímetros, 9 longitudes, 7 anchuras, 5 composición, 8 condición. El catálogo compartido de protocolos tiene **32 entradas** (16 perímetros, 7 anchuras, 9 longitudes; `shoulders` se dibuja como anchura), `MEASUREMENT_FACTS` cubre **14** claves y `MEASUREMENT_RANGES` solo **12** tipos.

### 5.1 Perímetros

- **Datos:** cintura es la única persistida en TrainingLab; el resto llega solo como archivo BodyLab (`ArchivedMeasurementsCard`, sin punto anatómico). BodyLab web tiene las 26 medidas de perímetro con `min/max` propios.
- **Guía:** `protocolFor` cubre todos los perímetros del catálogo, incluidos los bilaterales por resolución de `_left`/`_right`.
- **Reutilizable:** tarjeta de cintura como plantilla (punto + valor + fecha + guía), validación por rango, historial comparable, importación del archivo.
- **Huecos:** almacén genérico; mapa anatómico con puntos seleccionables; unidad `in`; persistir punto anatómico en las medidas que hoy no lo tienen; guía de tensión de cinta del paquete (ficha `ref_tape`, estado **conservar**).
- **Riesgo detectado:** el id `shoulders` es **perímetro** en BodyLab (80–180 cm) y el protocolo compartido lo describe como **anchura** acromio-acromio (mismo dibujo que `biacromial`, 25–70 cm). Hay que decidir cuál es cada uno antes de mostrarlos juntos.

### 5.2 Pliegues cutáneos

- **Datos:** BodyLab tiene 5 pliegues (`mm`, 3–80): abdominal, pectoral, muslo, tricipital y suprailiaco, todos en la categoría `conditioning`. TrainingLab **no tiene** almacén, validación ni tarjeta.
- **Guía:** `protocols.ts` **no incluye ningún pliegue** y `MEASUREMENT_FACTS` tampoco. No hay protocolo compartido que mostrar; el plan exige validarlo antes.
- **Recursos del ZIP:** 6 cuadros (4 pliegues + referencia de plicómetro + abdominal). Estados: abdominal **corregir** (la separación al ombligo parece mayor que los 2 cm del protocolo), pectoral **definir**, suprailiaco **definir**, muslo **marcar**, tricipital **marcar**, referencia de plicómetro **corregir** (las dos mordazas deben tocar el mismo pliegue). **Ninguno está en «conservar».**
- **Conclusión:** pestaña posible a nivel de datos, **no publicable** hasta cerrar protocolo y corregir el dibujo del calibre. Estimaciones (sumas, %grasa por pliegues) siguen la regla de `facts.ts`: no son afirmación individual.

### 5.3 Anchuras óseas

- **Datos:** BodyLab tiene 7 anchuras con rango propio (p. ej. muñeca 3–12 cm, rodilla 5–20 cm). TrainingLab no tiene ninguna.
- **Guía:** los 7 protocolos existen (`biacromial`, `bi_iliac`, `wrist_breadth`, `elbow_breadth`, `knee_breadth`, `malleolar_breadth`, `hand_width`).
- **Recursos del ZIP:** 6 cuadros + `hand_width` en otra lámina. `biacromial` y `bi_iliac` **marcar**; `wrist_breadth`, `elbow_breadth` y `knee_breadth` **corregir**; `malleolar_breadth` **revisar**; `hand_width` **marcar**. `LEEME.md` insiste en el contacto de las dos puntas del calibre.
- **Conclusión:** el modelo de datos y el texto están listos; **el dibujo del instrumento no**. Se puede registrar con la guía textual y sin ilustración, o esperar a la corrección. No usar las anchuras para inferir masa ósea (regla del plan).

### 5.4 Composición

- **Datos:** BodyLab tiene peso, `%grasa`, masa magra, masa ósea y `%agua` (composición) más `body_fat_measured` (condición). TrainingLab tiene peso (kg, con importación y copia v2) y lee el resto del archivo para el mapa corporal y la condición; no lo edita.
- **Cálculos:** `estimateBodyFatNavy` con `NAVY_SEE_PCT` (±3,5 %) existe en `@fitness/bodylab-composition`; `facts.ts` marca `body_fat_percentage` como **estimación** y el porcentaje por pliegues como **no sostenible** individualmente. `MEASUREMENT_FACTS` **no** tiene entrada para `bone_mass` ni `water_percentage`.
- **Recursos del ZIP:** los 5 cuadros de composición son **contexto** (no instrucciones de medición) y `conditioning` está marcado **separar** (Cooper y pulso en reposo comparten cuadro).
- **Conclusión:** la pestaña se construye con peso + lecturas del archivo y una estimación etiquetada; las ilustraciones sirven de contexto, nunca de «cómo se mide».

## 6. Huecos que la integración tendrá que resolver

1. **No hay modelo genérico de medida en TrainingLab.** Existen dos almacenes a medida (`private-waist-measurements`, `private-weight-measurements`). Las otras 50 medidas del catálogo no tienen sitio. Opciones: tabla `meta` única con discriminador `type` (como BodyLab) o una clave por tipo. Cualquiera debe mantener el formato de copia v2 sin romperlo.
2. **Tres registros de medidas distintos.** `MEASUREMENT_TYPES` (55, UI de BodyLab), `MEASUREMENT_RANGES` (12, validación de núcleo) y `MEASUREMENT_PROTOCOLS` (32, guía). Un tipo nuevo puede existir en uno y no en otro; conviene que la pantalla nueva declare explícitamente qué ids atiende.
3. **`MEASUREMENT_FACTS` incompleto** para anchuras, pliegues y condición: sin veredicto no se puede etiquetar «medido» frente a «estimado».
4. **Unidades:** falta preferencia de longitud en ajustes y conversión en la tarjeta de cintura; el núcleo ya sabe convertir.
5. **Navegación:** Medidas no existe como ruta; depende del shell de T03.1.
6. **Procedencia incompleta:** solo peso guarda `sourceId`; cintura conserva el id pero no el origen explícito, y ninguna de las dos guarda método o confianza del archivo.
7. **Sin gráfica ni «última lectura» unificada:** hoy hay texto de último valor y cambio; el plan pide evolución y resumen corporal.

## 7. Paquete de Antropometría: qué se aprovecha y qué no

**Composición.** 8 láminas PNG de 1536 × 1024, cuadrícula 3 × 2 de 512 × 512 → **48 cuadros**; `indice.json` declara `catalogue_count: 55`, con 7 alias (`biceps`, `calf`, `forearm`, `thigh` izquierda/derecha), `waist` con dos variantes por sexo, `conditioning` compartido y `pending_protocol` para `shoulders_left`/`shoulders_right`. `guia-v1/fichas.json` aporta **4 fichas bilingües** con marcadores SVG (cintura hombres, cintura mujeres, cadera, brazo relajado), **2 guías comunes** (tensión de cinta, uso del plicómetro) y **3 pendientes** (`mid_axillary`, `suprailiac_skinfold`, `chest_skinfold`). Fuentes citadas: CDC NHANES 2021, NHANES III, PMC4671451 e ISAK.

**Auditoría (`revision-visual.json`, 48 cuadros):**

| Estado | Nº | Uso permitido |
|---|---|---|
| conservar | 8 | Apoyo visual con texto: pantorrilla, bíceps contraído, tobillo, tensión de cinta, estatura sentado, longitud del pie, estatura, peso. |
| unificar | 2 | Bíceps y tríceps comparten el perímetro relajado; conservar ids históricos. |
| contexto | 5 | Composición (`%grasa`, magra, ósea, `%agua`, grasa medida): ilustración de contexto, sin instrucciones. |
| separar | 1 | `conditioning`: Cooper y pulso en reposo necesitan recursos independientes. |
| marcar | 21 | Sirven solo si se añade el punto anatómico o la postura; hoy el marcador tapa la referencia (cintura masculina tapa el ombligo). |
| revisar | 2 | Cadera (encuadre lateral sin pies juntos) y anchura maleolar. |
| corregir | 6 | Cuello (cinta como collar), las tres anchuras de calibre, pliegue abdominal (separación al ombligo) y referencia del plicómetro. |
| definir | 3 | `mid_axillary`, pliegue pectoral y suprailiaco: falta cerrar el protocolo antes de dibujar. |

**Regla de uso:** se puede publicar la guía **textual** de cualquier medida con protocolo en core; una **imagen** solo entra si su cuadro está en `conservar` o `unificar`. Las de `marcar` necesitan el marcador corregido; `revisar`, `corregir` y `definir` quedan fuera del producto. La ficha de cintura del ZIP coincide con `protocolFor("waist")` en punto, postura y fuente, así que **no hace falta importar su texto**: basta la imagen aprobada.

## 8. Caso de aceptación · peso con coma decimal, corrección y recarga

**Historia.** Ana registra `78,4` el 15/11/2026, guarda, corrige la fecha al 14/11 y el valor a `78,1`, recarga y encuentra **un solo** registro con la fecha y el valor corregidos; después exporta la copia y el peso viaja en kg exactos con su `id`.

| Paso | Acción | Resultado esperado |
|---|---|---|
| 1 | Abrir Progreso → tarjeta «Peso corporal» | Formulario con fecha de hoy y campo «Peso (kg)» |
| 2 | Fecha `2026-11-15`, peso `78,4` → «Guardar peso» | Estado «Peso guardado.»; una fila `2026-11-15 · 78,4 kg` |
| 3 | «Corregir» en esa fila; fecha `2026-11-14`; peso `78,1` → «Guardar corrección» | **Sigue habiendo una fila**, ahora `2026-11-14 · 78,1 kg`; el `id` no cambia |
| 4 | Recargar | Las filas siguen ahí, con el valor corregido |
| 5 | Ajustes → Mis datos → exportar copia | `version: 2`; `weightMeasurements` con `kg: 78.1` y `day: "2026-11-14"` |

**Dónde se apoya.** `parseNumberInput` resuelve la coma; `toKg` no redondea; `saveWeightMeasurement` conserva el `id`; `WeightCard` recarga desde IndexedDB al montar; `backup.ts` emite v2.

**Cobertura existente que ya prueba la mayor parte:** `bodylab/apps/web/e2e-traininglab/weight.spec.ts` (2 viewports, 1440 × 900 y 390 × 844) registra `78,4`, importa un peso en libras, recarga, exporta y restaura con una fila inválida; `waist.spec.ts` prueba `75,5`, la corrección y la persistencia tras recargar. **Lo que falta probar** es la corrección de **fecha** en peso (el E2E cambia la fecha de una importación, no de una fila propia) y el caso de cintura con coma en la misma prueba.

**Comando de aceptación** (desde `fitness-ecosystem/bodylab/apps/web`):

```bash
pnpm exec playwright test -c playwright.traininglab.config.ts weight.spec.ts
```

**Criterio de parada:** la prueba pasa en los dos viewports y la copia exportada conserva exactamente `78.1` kg (sin `78.09999…`), lo que demuestra que la coma se resolvió en la frontera y que no hubo doble conversión.

## 9. Evidencia de esta entrega

- Rama `freebuff/t03-3-inventario-medidas`, base `24139ba`.
- Archivo añadido: `fitness-ecosystem/docs/T03-3_INVENTARIO_MEDIDAS.md` (este informe). Sin cambios en código, dependencias, instaladores ni documentos de paridad.
- `git diff --check 24139ba HEAD`: sin errores de espacio ni conflicto de marcadores (resultado en el relevo de la entrega).
- Datos del ZIP verificados contra `indice.json` (48 cuadros) y `revision-visual.json` (48 estados, suma 21 + 2 + 8 + 2 + 6 + 3 + 5 + 1 = 48).

**Siguiente entrega (no incluida):** conectar Medidas al frontend reutilizando estos contratos, cuando el prototipo de OpenCode (T03.1) fije la navegación y el dueño apruebe el alcance. Antes de escribir código hay que decidir: almacén genérico vs. claves por tipo, si cintura admite `in`, y qué ids entran en la primera versión (propuesta: cintura, cadera y brazo relajado, que son los que tienen protocolo y dibujo aprobado o unificable).
