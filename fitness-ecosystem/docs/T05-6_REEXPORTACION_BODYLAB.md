# T05.6 — Contrato de reexportación de TrainingLab a BodyLab

- **Base:** `5c7da88` (`docs: audit the way back from TrainingLab to BodyLab`).
- **Rama:** `codebuff/t05-6-reexport-contract` · worktree `worktrees/t05-5-reexport-audit`.
- **Fecha:** 2026-11-22.
- **Alcance:** solo documentación. Define el formato de salida y su prueba; no implementa código, no toca BodyLab y no decide el formato de series ni máximos.
- **Precede a:** `fitness-ecosystem/docs/T05-5_REEXPORTACION_BODYLAB.md` (auditoría del viaje de vuelta).

## 0. Resumen

La reexportación produce **un `.bodylab` (ZIP sin compresión)** con exactamente cuatro entradas —`manifest.json`, `profile.json`, `measurements.json`, `snapshots.json`— que BodyLab ya importa sin cambios. El contenido sale del archivo privado de TrainingLab más las medidas propias de cintura y peso, con estas reglas:

- **Un solo perfil.** Sin perfil válido no hay archivo.
- **Unidades canónicas:** cm, kg, %, m, bpm, mm. Solo se convierten pulgadas y libras, con factor exacto y sin redondear.
- **Deduplicación por identidad:** una fila propia que corresponde a una medida archivada **sustituye** a esa medida (mismo `id`, mismo `timestamp`, valor corregido). No se duplica.
- **Registros con solo día local:** toman por defecto el instante de preparación. Ajustes permite editar la fecha y hora de cada fila nueva antes de descargar.
- **Series y máximos no viajan.** Se describen las tres opciones en §4; la decisión queda pendiente del dueño.

## 1. Fuentes leídas

| Lado | Archivo | Qué se toma |
| --- | --- | --- |
| BodyLab | `bodylab/apps/web/src/pages/ExportImport.tsx` | Importador real: `manifest.format === "bodylab"`, `assertImportShape`, `importData` |
| BodyLab | `bodylab/apps/web/src/lib/store.tsx` | `IMPORT_DATA` guarda perfil, medidas e instantáneas por ID en IndexedDB. Series y máximos quedan fuera. |
| BodyLab | `bodylab/apps/web/src/lib/types.ts` | `Profile` (altura en **metros**, peso en **kg**), `Measurement`, `BodySnapshot` |
| BodyLab | `bodylab/apps/web/src/lib/constants.ts` | `MEASUREMENT_TYPES`: unidad canónica, mínimo y máximo por tipo |
| BodyLab | `bodylab/packages/contracts/bodylab-zip.ts` | `readZipEntries`, `readBodyLabZip` (lector real, sin dependencias) |
| BodyLab | `bodylab/packages/contracts/bodylab-legacy.ts` | `archiveFromCollections`, lista `omitted` |
| BodyLab | `bodylab/packages/contracts/bodylab-migration.ts` | `parseBodyLabArchive`, claves por colección |
| TrainingLab | `traininglab/apps/desktop/src/lib/private-autobackup.ts` | `PrivateBackup` v1/v2 y validación |
| TrainingLab | `traininglab/apps/desktop/src/lib/weight.ts` / `waist.ts` | Forma de las filas propias y `sourceId` |
| TrainingLab | `traininglab/apps/desktop/src/lib/units.ts` | `LB_PER_KG = 2.2046226218488` |
| TrainingLab | `traininglab/apps/desktop/src/lib/day.ts` | `localDayKey`, `localDayStart` |
| Pruebas | `tests/training/test_legacy_import.test.ts` | `buildZip` sin dependencias (base del fixture) |

## 2. Formato de salida

### 2.1 Envoltorio

- **Nombre:** `bodylab-reexport-AAAA-MM-DD.bodylab`, con el día local de `exportedAt`.
- **Tipo:** ZIP, entradas **stored** (método 0, sin DEFLATE), UTF-8 sin BOM, CRC32 correcto por entrada, sin entradas de directorio.
- **Orden fijo:** `manifest.json`, `profile.json`, `measurements.json`, `snapshots.json`.
- **Contenido:** JSON con `JSON.stringify(value, null, 2)` y salto de línea final; sin campos `undefined`.
- **Sin `metadata.json`:** BodyLab lo ignora al importar y su lector lo excluye del archivo canónico; el recibo de TrainingLab (§3.6) cumple esa función.
- **Compatibilidad:** JSZip (BodyLab) y `readZipEntries` (TrainingLab) leen método 0; el fixture de pruebas ya usa esa ruta.

### 2.2 `manifest.json`

```json
{
  "format": "bodylab",
  "formatVersion": 1,
  "appVersion": "traininglab-desktop",
  "schemaVersion": 1,
  "createdAt": "2026-11-22T15:04:05.000Z",
  "contains": ["profile", "measurements", "snapshots"]
}
```

- `format: "bodylab"` es la **única** condición que BodyLab exige del manifiesto.
- `formatVersion`, `appVersion`, `schemaVersion` y `contains` son informativos; `contains` enumera exactamente lo que el ZIP lleva.
- `createdAt` es el mismo instante que `exportedAt` del recibo.

### 2.3 `profile.json`

Un objeto `Profile` de BodyLab, **copiado del archivo privado sin normalizar** (incluido `age` legado si existe: `normalizeProfile` lo migra al cargar). Se valida antes de escribir:

| Campo | Regla |
| --- | --- |
| `id` | string no vacío |
| `height` | número finito en **1,0–2,5** (metros; 178 es un valor en cm y se rechaza) |
| `weight` | número finito en **20–300** (kg) |
| `birthDate` | `null` o `YYYY-MM-DD` real (no `2026-02-31`) |
| `biologicalSex` | `"male"` o `"female"` |
| `units` | `"metric"` o `"imperial"` (los valores siguen siendo metros/kg) |
| `createdAt`, `updatedAt` | instantes ISO válidos |

Si el archivo privado no trae perfil, o el perfil no pasa esta tabla, **no se genera el archivo** y se devuelve un error que nombra el campo. No se inventa un perfil, no se convierte una altura de cm a m y no se elige entre varios perfiles (ver §6, pregunta 3).

### 2.4 `measurements.json`

Array de `Measurement` de BodyLab:

```json
{
  "id": "m-waist-2026-11-18",
  "profileId": "profile-1",
  "type": "waist",
  "value": 82.5,
  "unit": "cm",
  "timestamp": "2026-11-18T08:10:00.000Z",
  "method": "manual",
  "confidence": "high"
}
```

`notes` se copia solo si es string no vacío. Reglas por campo en §3.

### 2.5 `snapshots.json`

Array de `BodySnapshot` copiados **verbatim** del archivo privado: `id`, `profileId`, `timestamp`, `measurements`, `bodyParameters`, `referenceProfileId`, `assessmentResults`, `algorithmVersion` y `notes` opcional.

- No se recalculan ni se normalizan las medidas internas: una instantánea es un registro congelado y BodyLab ya la escribió en unidades canónicas.
- Solo se incluyen las instantáneas cuyo `profileId` coincide con el perfil exportado; el resto se cuenta como descartado en el recibo.
- Se valida `id` y `profileId` string no vacío y `timestamp` ISO; una fila inválida se descarta sin afectar a las demás.

## 3. Reglas de transformación

### 3.1 Origen y orden

1. Se leen en una sola transacción `waistMeasurements`, `weightMeasurements` y `bodyLabArchive`, con los validadores de `private-autobackup.ts`.
2. Las medidas archivadas se recorren **en el orden del archivo**; una sustitución ocupa el lugar de la fila sustituida.
3. Las filas propias sin correspondencia se añaden después, ordenadas por `day` ascendente y, a igualdad, por `id` ascendente.
4. Las instantáneas conservan el orden del archivo.

El resultado es determinista: dos exportaciones del mismo estado con el mismo `now` producen los mismos bytes.

### 3.2 Identidad y deduplicación

- `archivedIds` = ids de las medidas del archivo.
- Una fila propia **sustituye** una medida archivada cuando `row.id` está en `archivedIds` o, en el peso, cuando `row.sourceId` está en `archivedIds`.
- La fila emitida conserva de la archivada: `id`, `profileId`, `type` y `timestamp`. Toma de la propia: `value` (ya canónica) y `unit`. Conserva de la archivada `method`, `confidence` y `notes`, porque describen el registro original; el valor corregido no reescribe su procedencia.
- Si `row.id` no coincide pero `row.sourceId` sí, se emite con el `id` archivado y se anota el id propio como alias en el recibo.
- Un `id` repetido en la salida es un error de contrato: se conserva la primera aparición y se descarta la siguiente con recibo.
- Las filas propias sin correspondencia conservan su `id` y reciben `profileId` del perfil exportado.

Hoy la app cumple el caso normal: al incorporar una medida archivada, `WeightCard` y `WaistCard` usan `source.id` como id de la fila, de modo que `row.id === sourceId`. La corrección posterior conserva ese id; la reexportación devuelve **una** fila con el valor corregido.

### 3.3 Tipos

`type` debe existir en `MEASUREMENT_TYPES` (`bodylab/apps/web/src/lib/constants.ts`). Un tipo desconocido se descarta con motivo `unknown_type`; BodyLab no tiene forma de pintarlo.

### 3.4 Unidades

Unidad canónica por categoría del catálogo:

| Categoría | Unidad canónica | Conversión aceptada |
| --- | --- | --- |
| circumference, length, breadth | `cm` | `in` → `value × 2.54` |
| weight, lean_mass, bone_mass | `kg` | `lb`, `lbs` → `value / 2.2046226218488` |
| body_fat_percentage, water_percentage, body_fat_measured | `%` | ninguna |
| cooper_12m_distance | `m` | ninguna |
| resting_heart_rate | `bpm` | ninguna |
| skinfolds | `mm` | ninguna |

- Se usa el factor exacto de `LB_PER_KG` (`2.2046226218488`), no el `0.453592` de `convertUnits` del core ni ningún redondeo. El redondeo es solo de presentación.
- Si `unit` falta, se asigna la canónica y se cuenta en `defaulted.unit` (los archivos legados pueden omitirla).
- Cualquier otra unidad se descarta con `unsupported_unit`; no se adivina.
- No se aplican los mínimos/máximos del catálogo: un valor registrado por el dueño no se corrige ni se descarta por rango. BodyLab tampoco valida al importar.

### 3.5 Fecha de registros con solo día local

`WaistMeasurement` y `WeightMeasurement` guardan `day` (`YYYY-MM-DD`), no un instante.

- El editor muestra el día registrado como referencia y propone la fecha y hora locales de preparación. El valor por defecto puede caer en un día distinto al registrado. Si la persona lo modifica, se serializa el instante elegido en ISO UTC.
- Una fila propia que sustituye a una archivada conserva el `timestamp` original. El editor aparece únicamente para las filas que se añadirán.
- La lectura de datos privados valida los días antes de preparar el archivo.

### 3.6 Recibo (no se serializa)

El constructor devuelve, junto a los bytes:

```ts
interface ReexportReceipt {
  format: "bodylab";
  exportedAt: string;
  profileId: string;
  included: { measurements: number; snapshots: number };
  replaced: string[];          // ids archivados sustituidos por una fila propia
  aliased: { id: string; sourceId: string }[];
  skipped: { collection: "measurements" | "snapshots"; id: string; reason: SkipReason }[];
  conversions: number;         // filas convertidas de in/lb a cm/kg
  dayOnlyRows: number;         // filas nuevas con fecha editable
  editableDates: { id: string; day: string; type: "waist" | "weight" }[];
  defaulted: { unit: number; provenance: number };
}
```

`SkipReason` = `unknown_type | unsupported_unit | invalid_value | invalid_timestamp | missing_profile | duplicate_id | other_profile`. El recibo alimenta la vista previa y queda fuera del ZIP.

### 3.7 Idempotencia y reimportación

- Exportar dos veces el mismo estado con el mismo `now` produce bytes idénticos (incluido `createdAt`).
- BodyLab importa con `IMPORT_DATA` y persiste con `put`. Sobrescribe IDs coincidentes y conserva filas con otros IDs, incluido un perfil anterior que puede seguir activo al reabrir. La vista recomienda importar este archivo de rescate en un BodyLab sin datos.
- El archivo no se reimporta a TrainingLab como copia: su lector lo acepta (`readBodyLabZip`) y lo marcaría como `omitted` en series y máximos, que es exactamente lo que ya se sabe.

## 4. Series y máximos

Este contrato **no** cambia el `.bodylab` de BodyLab ni su importador. Tres opciones para el dueño:

| Opción | Qué implica | Ventaja | Coste |
| --- | --- | --- | --- |
| **A. Pérdida declarada** (base de este contrato) | El ZIP no lleva series ni máximos; el recibo y la interfaz lo dicen | Cero cambios en BodyLab; archivo aceptado hoy | El máximo sin serie no vuelve a BodyLab |
| **B. `formatVersion: 2`** | `exerciseSets.json` y `maxEfforts.json` dentro del ZIP, más importador en BodyLab que escriba esos almacenes | Viaje completo | Cambia el contrato de BodyLab, su importador y sus pruebas; necesita migración y aprobación propia |
| **C. Contenedor lateral ignorado** | Un `traininglab-extra.json` dentro del ZIP con series y máximos | No se pierde nada si el archivo vuelve a TrainingLab; BodyLab lo ignora | No restaura nada en BodyLab y duplica datos que ya están en la copia privada; el ZIP deja de ser un formato de BodyLab |

Recomendación para T05.6: **A**. B y C quedan fuera de esta tarjeta y no se codifican hasta que el dueño elija. Ninguna opción se implementa aquí.

## 5. Prueba de ida y vuelta con los lectores reales

### 5.1 Fixture

Archivo privado v2 con:

- Perfil `profile-1` con `height: 1.78` (metros) y `weight: 78` (kg); la altura en cm se prueba en §5.3 como caso negativo.
- Medida archivada `m-waist-2026-11-18`: `waist`, 82,5, `cm`, `2026-11-18T08:10:00.000Z`, manual, high.
- Medida archivada `m-weight-2026-11-18`: `weight`, 176,4, `lbs`, mismo instante, manual, high.
- Una instantánea de `profile-1` y otra de `profile-2` (esta última debe quedar fuera).
- `maxEfforts`: un resumen de `push-ups` con `setCount: 5`; `exerciseSets`: dos series.
- Filas propias: peso `m-weight-2026-11-18` con `kg: 80.4` y `sourceId: "m-weight-2026-11-18"` (corrección); peso nuevo `w-manual-2026-11-19` (`day: "2026-11-19"`, 80,1 kg); cintura nueva `wst-manual-2026-11-19` (79,8 cm).

### 5.2 Recorrido

1. `buildReexport(state, now)` → `Uint8Array`.
2. `readZipEntries(bytes)` → nombres exactos: `manifest.json`, `profile.json`, `measurements.json`, `snapshots.json`; ninguna entrada extra.
3. `readBodyLabZip(bytes)` (lector real de TrainingLab) → `LegacyArchive` no nulo.
4. `parseBodyLabArchive(read.archive)` → no nulo (validador canónico).
5. Comprobaciones de contenido:
   - `measurements` tiene 4 filas: la cintura archivada intacta, el peso corregido con su id y fecha originales, y dos registros nuevos. El constructor respeta las fechas editadas y usa el instante de preparación para las filas sin edición.
   - Ninguna unidad queda en `in`/`lb`/`lbs`; ninguna se redondea (el peso convertido es `176.4 / 2.2046226218488`).
   - Todas las filas tienen `profileId: "profile-1"`; no hay ids repetidos.
   - `snapshots` contiene solo la de `profile-1`.
   - `exerciseSets` y `maxEfforts` están vacíos y `omitted` incluye ambas colecciones: el archivo no finge llevarlas.
6. Compuerta de BodyLab: `manifest.format === "bodylab"`, `profile.json` es objeto y `measurements`/`snapshots` son arrays de objetos con `id` string. Es la misma condición de `assertImportShape`; `readBodyLabZip` ya es más estricto (exige ids únicos y no vacíos), así que pasar el paso 3 implica pasar el importador.
7. Repetir la exportación con el mismo `now` → bytes idénticos.

### 5.3 Casos negativos

- Perfil sin `id`, con `height: 178` o sin `weight` → el constructor lanza un error con el campo; no produce bytes.
- Medida con `type` desconocido, `unit: "furlong"` o `value: NaN` → se descarta y el recibo lo explica; el resto se exporta.
- Archivo con dos perfiles → error explícito (ver §6, pregunta 3).
- ZIP truncado o sin `manifest.json` → `readBodyLabZip` devuelve `null` (ya cubierto por `test_legacy_import.test.ts`).

### 5.4 Comando

```bash
cd fitness-ecosystem
pnpm exec vitest run tests/training/test_bodylab_reexport.test.ts
pnpm --filter traininglab-desktop typecheck
```

Vitest construye el ZIP con el escritor de producción. El E2E `bodylab-reexport.spec.ts` verifica su CRC32 y lo importa desde la pantalla Datos de BodyLab en un perfil nuevo de Chromium.

## 6. Decisiones de la integración

| # | Pregunta | Opciones | Recomendación |
| --- | --- | --- | --- |
| 1 | ¿Qué se hace con series y máximos en el viaje de vuelta? | A pérdida declarada · B `formatVersion: 2` con cambio en BodyLab · C contenedor lateral | **A** para T05.6; B y C en tarjeta aparte |
| 2 | Fecha para filas con solo día | Mediodía local · `00:00:00` local · hora de exportación | **Instante de preparación**, editable por fila |
| 3 | Un archivo con varios perfiles | Rechazar · elegir el de más medidas · exportar solo el primero | **Rechazar**: BodyLab es de un perfil y elegir en silencio perdería datos |
| 4 | Una corrección propia sobre una medida archivada | Sustituir conservando id y fecha (valor nuevo) · emitir ambas · descartar la corrección | **Sustituir**: es la misma pesada/cintura y duplicarla falsea el historial |
| 5 | ¿La procedencia del valor corregido? | Conservar `method`/`confidence` del original · forzar `manual`/`high` | **Conservar** el original: describe cómo se tomó el registro, no cómo se editó |
| 6 | ¿`metadata.json` dentro del ZIP? | Incluirlo · omitirlo | **Omitirlo**: BodyLab no lo lee y el recibo ya da procedencia |

La integración aplica A, el instante editable por fila, el rechazo de archivos con varios perfiles y la sustitución que conserva id y fecha. Mantiene también el método y la confianza originales y genera el ZIP sin `metadata.json`.

## 7. Límites

- Este documento no modifica BodyLab, no amplía `.bodylab`, no crea archivos de código y no decide series ni máximos.
- No cubre la importación de BodyLab hacia TrainingLab (ya existe y está probada) ni el backup completo de TrainingLab (`lib/backup.ts`), que es otro contrato.
- La revisión de OpenCode y la instalación manual en Windows se registran en el relevo.
