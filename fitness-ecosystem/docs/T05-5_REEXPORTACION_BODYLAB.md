# T05.5 — Reexportación: qué puede volver a abrir BodyLab

- **Base:** `6a74888` (`fix(traininglab): align native notification plugin minor version`).
- **Rama:** `codebuff/t05-5-reexport-audit` · worktree `worktrees/t05-5-reexport-audit`.
- **Fecha:** 2026-11-22.
- **Alcance:** solo lectura y documentación. No cambia interfaz, contratos, esquema, base de datos ni pruebas.
- **Pregunta:** la copia privada de TrainingLab guarda el archivo de BodyLab; ¿qué de todo eso puede BodyLab volver a abrir hoy, y qué haría falta para devolvérselo?

## 0. Resumen

1. **La copia privada conserva más de lo que BodyLab puede leer.** Guarda el archivo completo de BodyLab (siete colecciones, incluidas `exerciseSets` y `maxEfforts`), pero BodyLab solo acepta tres: `profile`, `measurements` y `snapshots`.
2. **No existe hoy ninguna vía de vuelta.** TrainingLab no exporta ni descarga el archivo privado, y sus dos formatos (`traininglab-private-backup` y `bodylab-traininglab-migration`) no son aceptados por el importador de BodyLab.
3. **El máximo sin serie es el caso que más se degrada.** Es un resumen (`MaxEffort`) que no se deriva de las series: con `exerciseSets: []` no hay nada que BodyLab pueda recalcular, y su importador nunca escribe el almacén `maxEfforts`.

La tarjeta propuesta (§5) produce un `.bodylab` reimportable con las tres colecciones que BodyLab sí entiende, y declara explícitamente lo que deja fuera. Antes de codificarla hay seis decisiones de formato (§6), dos de ellas bloqueantes.

## 1. Qué guarda la copia privada v1/v2

Contrato: `traininglab/apps/desktop/src/lib/private-autobackup.ts` (`PrivateBackup`, `parsePrivateBackup`).

| Campo | Clave | Contenido | v1 | v2 |
| --- | --- | --- | --- | --- |
| `format` | — | `"traininglab-private-backup"` | Sí | Sí |
| `version` | — | `1` o `2` | Sí | Sí |
| `exportedAt` | — | ISO del momento de la copia | Sí | Sí |
| `waistMeasurements` | `id` | Cintura propia de TrainingLab (`id`, `day`, `cm`, `landmark`) | Sí | Sí |
| `weightMeasurements` | `id` | Peso propio (`id`, `day`, `kg`, `sourceId?`) | **No** | Sí |
| `bodyLabArchive` | — | Archivo canónico de BodyLab o `null` | Sí | Sí |
| `droppedWeightMeasurements` | — | Recibo de lectura; nunca se serializa | — | Solo al leer |

El archivo de BodyLab (`bodylab/packages/contracts/bodylab-migration.ts`) tiene a su vez siete colecciones, con estas claves:

| Colección | Clave | Origen en BodyLab |
| --- | --- | --- |
| `profiles` | `id` | `profile` |
| `measurements` | `id` | `measurements` |
| `snapshots` | `id` | `snapshots` |
| `exerciseSets` | `id` | `exerciseSets` |
| `maxEfforts` | `exerciseId` | `maxEfforts` |
| `metadata` | `id` | `meta` |
| `localPreferences` | `id` | `localStorage` (onboarding, borrador, tema, idioma…) |

Reglas que ya aplica `parsePrivateBackup` y que una reexportación debe respetar:

- `version: 1` **no puede** traer `weightMeasurements`; `version: 2` **debe** traerlo como array.
- Los ids de `waistMeasurements` son únicos; si no, la copia entera se rechaza.
- El archivo de BodyLab se valida con `parseBodyLabArchive`: formato, versión, `exportedAt` válido y **todas** las colecciones presentes con ids únicos y no vacíos.
- Una fila de peso inválida se descarta individualmente y se cuenta en `droppedWeightMeasurements`; no invalida la copia.

**La copia privada no es un archivo que el dueño descargue.** La escribe el comando Rust `write_private_autobackup` en `%APPDATA%\com.traininglab.desktop\private-backups\private-<milis>.json` (se conservan 8). La interfaz solo ofrece recuperarla (`PrivateBackupRecovery`), no guardarla en el Escritorio. Cualquier tarjeta de reexportación tiene que leerla desde IndexedDB (`readCurrent` en `private-autobackup.ts`), no desde el disco.

## 2. Qué puede volver a abrir BodyLab

BodyLab solo importa desde **Datos → Importar** (`bodylab/apps/web/src/pages/ExportImport.tsx`), y acepta exactamente dos familias:

| Formato | Reconocimiento | Colecciones que se leen |
| --- | --- | --- |
| `.bodylab` (ZIP) | `manifest.json` con `format: "bodylab"` | `profile.json`, `measurements.json`, `snapshots.json`; `metadata.json` se ignora |
| JSON legado | `{ format: "bodylab", data: { profile, measurements, snapshots } }` o `{ format: "bodylab-backup", profile, measurements, snapshots }` | las tres anteriores |

Consecuencias verificadas en el código:

- La validación es `assertImportShape`: perfil objeto o `null`, y `measurements`/`snapshots` arrays de objetos con `id` string. Nada más.
- El reducer `IMPORT_DATA` **reemplaza** perfil, medidas e instantáneas, y persiste solo esos tres almacenes (`saveProfile`, `saveMeasurements`, `saveSnapshots`). No toca `exerciseSets` ni `maxEfforts`.
- El único escritor de `maxEfforts` es `ADD_EXERCISE_SET`, que recalcula el resumen al registrar una serie nueva. Ninguna importación lo escribe.
- `bodylab-traininglab-migration` (el archivo canónico) **no** es aceptado por BodyLab: no tiene `format: "bodylab"` ni `data.profile/measurements/snapshots`.
- `traininglab-private-backup` tampoco: es un envoltorio de TrainingLab con otro `format` y otro `version`.

Además, el propio `.bodylab` de BodyLab **nunca contuvo** series ni máximos: `exportAllData()` devuelve solo `profile`, `measurements`, `snapshots` y `meta`, y `handleExportBackup` escribe únicamente esos archivos. El lector de TrainingLab lo dice de forma explícita: `bodylab-legacy.ts` marca `exerciseSets`, `maxEfforts`, `metadata` y `localPreferences` como `omitted` y rellena con `[]`, sin inventar filas. Es decir: la pérdida empieza en el exportador de BodyLab, no en la importación de TrainingLab; solo el archivo nuevo (`exportForTrainingLab`, `bodylab-traininglab-migration`) transporta las siete colecciones.

## 3. Ejemplo trabajado: una medida original y un máximo sin serie

Fixture mínimo dentro de `bodyLabArchive` (el resto de colecciones, vacías):

```json
{
  "format": "bodylab-traininglab-migration",
  "version": 1,
  "exportedAt": "2026-11-20T12:00:00.000Z",
  "data": {
    "profiles": [
      { "id": "profile-1", "name": "Dueño", "height": 178, "biologicalSex": "male", "units": "metric", "birthDate": "1990-04-02", "createdAt": "2026-01-04T10:00:00.000Z", "updatedAt": "2026-11-18T09:00:00.000Z" }
    ],
    "measurements": [
      { "id": "m-waist-2026-11-18", "profileId": "profile-1", "type": "waist", "value": 82.5, "unit": "cm", "timestamp": "2026-11-18T08:10:00.000Z", "method": "manual", "confidence": "high" }
    ],
    "snapshots": [],
    "exerciseSets": [],
    "maxEfforts": [
      { "exerciseId": "push-ups", "bestWeight": 12.5, "bestReps": 16, "bestEst1RM": 15.8, "achievedAt": "2026-11-17T18:40:00.000Z", "setCount": 5 }
    ],
    "metadata": [],
    "localPreferences": []
  }
}
```

Qué ocurre con cada dato en el viaje de vuelta:

| Dato | En la copia privada | En un `.bodylab` reexportado | BodyLab tras importar |
| --- | --- | --- | --- |
| Medida `m-waist-2026-11-18` (82,5 cm, 18 nov 08:10, manual, alta) | Íntegra | Sí: `measurements.json` | Se muestra con su id, valor, unidad, fecha, método y confianza. **Vuelve tal cual.** |
| Máximo `push-ups` (12,5 kg × 16, e1RM 15,8, 5 series, 17 nov) | Íntegro | No hay contenedor en `.bodylab` | **No vuelve.** `maxEfforts` queda vacío y no se recalcula: sin series, `ADD_EXERCISE_SET` no se ejecuta. |
| Series del ejercicio | `[]` en el ejemplo | No hay contenedor | Nada que importar ni recalcular. |

El detalle importante del máximo: **`setCount: 5` no implica que existan cinco series**. Es un resumen que BodyLab escribió cuando las series existían en su propio almacén. Al pasar por un `.bodylab`, las series se pierden y el resumen llega a TrainingLab por el archivo nuevo; de vuelta, BodyLab recibiría un `setCount: 5` sin series y sin escritor que lo aplique. No es un dato reconstruible: hay que transportarlo o declararlo perdido.

Un segundo caso, ya real en TrainingLab: un peso incorporado desde el archivo conserva `sourceId = "m-weight-…"` apuntando a la medida original. Si la reexportación volcara tanto las medidas archivadas como los pesos propios, la misma pesada aparecería dos veces en BodyLab. La tarjeta de §5 debe deduplicar por `sourceId` antes de escribir `measurements.json`.

## 4. Matriz de conservación del viaje de vuelta

Estados: **Vuelve** = BodyLab lo reabre con los mismos valores; **Degradado** = vuelve, pero con un campo sintetizado o normalizado; **Se pierde** = no hay destino en BodyLab.

| Colección / dato | Copia privada | Reexportación posible hoy | Destino en BodyLab |
| --- | --- | --- | --- |
| `profiles` | Sí | Sí, `profile.json` | Vuelve (un perfil; `age` legado se migra a `birthDate`) |
| `measurements` (originales) | Sí | Sí, `measurements.json` | Vuelve si `unit` es la canónica del tipo y `profileId` existe |
| `snapshots` | Sí | Sí, `snapshots.json` | Vuelve; BodyLab no las recalcula al cambiar de referencia |
| `exerciseSets` | Sí | Sin contenedor en `.bodylab` | **Se pierde** |
| `maxEfforts` | Sí | Sin contenedor en `.bodylab` | **Se pierde** (y no se puede recalcular sin series) |
| `metadata` | Sí | No | Se pierde; BodyLab lo regenera al vuelo |
| `localPreferences` | Sí | No | Se pierde; son del origen BodyLab, no del dispositivo actual |
| `waistMeasurements` (propias) | Sí | Sí, convertidas a `Measurement` | Degradado: hay que elegir `timestamp` y `profileId` |
| `weightMeasurements` (propias) | Sí | Sí, salvo las que tengan `sourceId` | Degradado: el día pasa a instante; duplicado si no se deduplica |

Dos observaciones que afectan al diseño:

- **BodyLab escribe unidades canónicas.** `Measure.tsx` guarda `unit: MEASUREMENT_TYPES.find(...).unit` (cm/kg) aunque el dueño escriba en pulgadas o libras. Pero `getLatestValue` devuelve `value` sin mirar `unit`: una fila archivada en `in`/`lbs` se leería como si fuera cm/kg. Cualquier reexportación debe normalizar con factor exacto (2,54 y 0,453592), nunca redondear.
- **La importación de BodyLab reemplaza, no fusiona.** `IMPORT_DATA` sustituye las tres colecciones. Un archivo de reexportación viejo borraría medidas creadas en BodyLab después de la migración. La tarjeta debe advertirlo en la interfaz y en el nombre del archivo, o limitarse a un archivo de rescate explícito.

## 5. La tarjeta única propuesta

**T05.6 — «Devolver la copia privada a BodyLab»**

**Objetivo.** Desde TrainingLab (Ajustes → Datos de BodyLab), descargar `bodylab-reexport-AAAA-MM-DD.bodylab`: un ZIP con `manifest.json` (`format: "bodylab"`), `profile.json`, `measurements.json` y `snapshots.json`, construido desde `bodyLabArchive` más las medidas propias de cintura y peso. BodyLab lo abre con su importador actual, sin cambios en BodyLab.

**Reglas de construcción.**

1. Se leen `waistMeasurements`, `weightMeasurements` y `bodyLabArchive` de IndexedDB en una sola transacción, con los mismos validadores que `parsePrivateBackup`.
2. Se escriben las tres colecciones que BodyLab acepta. Nada de `exerciseSets`, `maxEfforts`, `metadata` ni `localPreferences` dentro del ZIP.
3. Las medidas archivadas conservan `id`, `type`, `value`, `timestamp`, `method`, `confidence` y `notes`. Si falta `profileId`, se toma el `id` del perfil del archivo; si no hay perfil, esas filas no se exportan y se informan.
4. Los pesos y cinturas propios se convierten a `Measurement` canónica (`type: "weight"` en kg, `type: "waist"` en cm, `method: "manual"`, `confidence: "high"`), con id propio y `profileId` del perfil. Se omiten las filas cuyo `sourceId` ya está entre las medidas archivadas.
5. El recibo de la tarjeta dice, en español: cuántas medidas e instantáneas se incluyen, y que **las series y los máximos no viajan** en este formato.
6. Sin red, sin dependencias nuevas y sin tocar el formato `.bodylab` de BodyLab.

**Archivos propuestos (bounded).**

- Nuevo: `traininglab/apps/desktop/src/lib/bodylab-reexport.ts` (constructor puro del payload y del ZIP).
- Nuevo: `tests/training/test_bodylab_reexport.test.ts`.
- Tocado: `traininglab/apps/desktop/src/screens/SettingsScreen.tsx` (un botón y su texto).
- **Excluidos:** todo `bodylab/apps/web/**`, `bodylab/packages/contracts/**`, `traininglab/.../lib/private-autobackup.ts`, `weight.ts`, `waist.ts` y los E2E existentes.

**Prueba de aceptación (una sola, exportación y reimportación).**

1. Construir un archivo de fixture con el perfil, la medida de cintura y el máximo sin serie de §3.
2. Exportar con `bodylab-reexport.ts`.
3. Leer el ZIP resultante con `readBodyLabZip` (el lector que ya usa TrainingLab) y comprobar: `profile` idéntico; `measurements` con el mismo id, valor, unidad y fecha; `snapshots` idénticos; `omitted` incluye `exerciseSets` y `maxEfforts`.
4. Pasar el mismo payload por la validación de BodyLab (`manifest.format === "bodylab"` y arrays con `id` string) para demostrar que el importador actual lo aceptaría.
5. Comprobar que el máximo sigue intacto en la copia privada de origen y que el recibo lo declara fuera del archivo.

**Comando de verificación.**

```bash
cd fitness-ecosystem
pnpm exec vitest run tests/training/test_bodylab_reexport.test.ts
pnpm --filter traininglab-desktop typecheck
```

**Criterio de parada.** Si para que BodyLab acepte series o máximos hay que cambiar su formato `.bodylab` o su importador, la tarjeta se detiene y vuelve al dueño: eso ya no es una reexportación, es un cambio de contrato en BodyLab.

## 6. Decisiones de formato pendientes

| # | Decisión | Por qué importa | Recomendación |
| --- | --- | --- | --- |
| 1 | **Series y máximos: ¿contrato nuevo o pérdida declarada?** | `.bodylab` no tiene contenedores y el importador de BodyLab no escribe esos almacenes. Sin decisión, el viaje de vuelta siempre pierde el máximo sin serie. | **Bloqueante.** Mantener `.bodylab` intacto y declarar la pérdida en T05.6. Un `formatVersion: 2` con `exerciseSets.json`/`maxEfforts.json` es una tarjeta aparte, con cambio en BodyLab y migración. |
| 2 | **Instante de las filas propias que solo tienen `day`.** | `WaistMeasurement`/`WeightMeasurement` guardan un día local, no un instante; `Measurement.timestamp` exige ISO completo. | **Bloqueante.** Mediodía local (`T12:00:00`) y documentarlo, o `00:00:00`; nunca la hora de exportación. El dueño elige. |
| 3 | **Unidades no canónicas en medidas archivadas.** | `getLatestValue` ignora `unit`; una fila en `in`/`lbs` se leería como cm/kg. | Normalizar a cm/kg con factor exacto al reexportar, conservando el valor original solo en la copia privada. |
| 4 | **Duplicados por `sourceId`.** | Un peso incorporado desde una medida archivada apuntaría a la misma pesada que la medida original. | Omitir la fila propia cuando `sourceId` ya está en `measurements`; informarlo en el recibo. |
| 5 | **Archivo sin perfil.** | Sin `profiles[0]` no hay `profileId` que BodyLab exija en cada medida. | Exportar solo instantáneas y metadatos, o rechazar con un mensaje claro. No inventar un perfil. |
| 6 | **La importación de BodyLab reemplaza.** | Reimportar un archivo antiguo borra medidas posteriores creadas en BodyLab. | Nombre con fecha, aviso explícito antes de descargar y texto que lo describa como rescate, no como sincronización. |

Las decisiones 1 y 2 bloquean la tarjeta; 3–6 se pueden resolver dentro de ella sin cambiar contratos ajenos. Ninguna requiere tocar BodyLab si se acepta la recomendación de la decisión 1.

## 7. Lo que este documento no hace

- No modifica código, interfaz, contratos, esquema ni pruebas.
- No propone reexportar CSV ni el backup completo de TrainingLab (`lib/backup.ts`), que son otro contrato.
- No reabre T05.4 (peso corporal), T05.3 (máximos) ni la tarjeta de instantáneas: solo mide qué sobrevive al viaje de vuelta.
- No autoriza ningún cambio en BodyLab: su formato `.bodylab` queda como está hasta que el dueño decida lo contrario.
