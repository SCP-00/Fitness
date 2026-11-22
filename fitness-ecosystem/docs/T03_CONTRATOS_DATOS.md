# T03 · Contratos de datos: fechas, equipo y procedencia

**Estado:** propuesta de contrato, sin implementación. **Base:** `0a95e26` · rama `freebuff/t03-datos-verificacion`.

Este documento responde a tres preguntas que el rediseño necesita antes de tocar el motor o la UI:

1. cómo registrar una sesión pasada sin duplicarla y cómo corregir su fecha;
2. cómo excluir equipo **solo por hoy** sin alterar el inventario habitual;
3. cómo enlazar cada cifra de Progreso con los registros que la explican.

Por cada tema se anota **qué existe**, **qué debe extenderse**, **cómo convive con datos viejos**, **qué archivos se tocan**, **qué fixture lo prueba** y **cuál es el criterio de salida**. Ninguna de estas propuestas está implementada todavía; las decisiones de esquema y de producto son de Sol y del dueño.

## Resumen

| Tema | Qué existe hoy | Qué falta | Riesgo si se improvisa |
|---|---|---|---|
| Fecha de sesión | `startedAt` = instante de la primera serie; `dayId`; `completedAt`; `setIds`; `localDayKey()` | Un alta de día pasado y un movimiento de fecha que actualice sesión **y** series con los mismos IDs | Series huérfanas, doble sesión, puntos de ventana que no cuadran |
| Disponibilidad de equipo | `settings.inventory` (vivo), `gearProfiles` (estacionados), `sessionAside` por fecha | Una exclusión temporal por día local que no borre inventario ni series | El plan prescribe con equipo que hoy no está, o el usuario borra su equipo habitual para evitarlo |
| Evidencia de Progreso | Derivaciones puras en `features/stats/derive.ts`, `records.ts`, `progression.ts`, `weight.ts`, `waist.ts` | Un contrato `{valor, unidad, ventana, método, ids de origen}` y enlaces a la pantalla/serie exacta | Cifras sin origen, comparaciones entre métodos incompatibles, hombros perímetro vs anchura |

## 1. Fecha de la sesión

### 1.1 Qué existe

- **`TLSet`** (`lib/types.ts`): `id`, `exerciseId`, `dayId` (`day-YYYY-MM-DD`), `timestamp` (instante ISO), `weight`, `reps`, `durationSec?`, `rpe?`, `effort?`, `warmup?`. **No tiene `sessionId`**: la pertenencia se guarda en la sesión.
- **`TLSession`**: `id`, `dayId`, `startedAt`, `completedAt`, `setIds[]`, `readiness?`, `budgetMin?`, `title?`, `location?`, `source?`. **No tiene fecha de realización separada** ni `createdAt`.
- **`finishSession`** (`app/store.tsx`, ~1826): crea la sesión con `id: uid()`, `dayId: day-${todayPrefix}`, `startedAt: logged[0].timestamp` (la primera serie), `completedAt: new Date().toISOString()` y `setIds` de las series de hoy que aún no pertenecen a otra sesión (`unassignedTodaySets`, `lib/session-identity.ts`). Esa función es la que impide reutilizar series al cerrar dos veces.
- **`editSession(id, patch)`** existe en el store y la pantalla Historial la usa para editar título/fecha de la sesión (`screens/HistoryScreen.tsx:327`). **`setSetTime(setId, timestamp)`** existe para mover la hora de una serie; el MCP `set_set_time` valida que el instante sea **de hoy** y rechaza días pasados (`lib/mcp-actions.ts`: «past days are immutable»).
- **`addSet(..., { occurredAt })`** acepta un instante distinto del momento de guardado, pero la validación del MCP también exige que caiga en el día local actual.
- **`localDayKey()`** (`lib/day.ts`) es la única definición de día: acepta un `Date` o un ISO y devuelve `YYYY-MM-DD` en la zona del equipo; una fecha sin hora se devuelve tal cual. `closedSessionHistory()` usa `localDayKey(session.startedAt)` para la fecha de la tarjeta y calcula la duración con `completedAt` o con el lapso entre la primera y la última serie (descarta menos de 5 min).
- **CSV** (`lib/export-csv.ts`): cada fila lleva `timestamp` y, derivados, `date` y `time` locales. La sesión no se exporta como tal.
- **Backup** (`lib/backup.ts`): versión 2; `isRestorableSession` exige `id`, `dayId` y `startedAt`; la restauración es una unión por `id` con la fila entrante ganando. No hay campo de fecha de realización ni de creación.
- **Medianoche:** los sets se guardan como instantes UTC y el día se deriva en local. Un set a las 23:30 en UTC−5 es del día local correcto, pero recortar el ISO daría el día siguiente. La simulación D1 lo demuestra: `midnight_local` P = 50, `midnight_utc` P = hueco.

### 1.2 Qué debe extenderse

**Alta de una sesión pasada.** No se puede usar `finishSession()`: está atada a `todayPrefix` y a las series de hoy. Hace falta una operación explícita, por ejemplo `recordPastSession({ day, sets, title?, location? })`, que:

1. valide `day` con `localDayStart()` y rechace fechas futuras;
2. cree series con IDs nuevos y `timestamp` coherente con `day` (hora local elegida o mediodía por defecto, como ya hacen los imports);
3. cree **una** sesión con `id` nuevo, `startedAt` = primera serie, `completedAt` = última + duración razonable o `null` si el usuario no la declara;
4. escriba series y sesión en una sola transacción lógica y sea idempotente por IDs: reintentar no duplica;
5. no toque la sesión abierta de hoy ni las series ya asignadas.

**Mover una fecha existente.** `editSession` acepta un `patch` arbitrario, pero cambiar solo `startedAt` deja las series en el día viejo y el `dayId` desactualizado. La operación correcta es `moveSession(sessionId, newDay, { keepTimes })`:

- mantiene `session.id` y todos los `set.id` (la identidad no cambia);
- actualiza `session.startedAt`, `session.completedAt` y `session.dayId`;
- actualiza el `timestamp` y el `dayId` de **cada** serie de `session.setIds` que exista en el log;
- valida que el día destino no sea futuro;
- devuelve las ventanas afectadas (la vieja y la nueva) para que la UI pueda decir qué puntos se recalculan;
- deja intactos peso, reps, esfuerzo y notas: una corrección de fecha no reescribe el trabajo.

Si el día destino ya tiene otra sesión, se permite: C cuenta el día una vez y el historial muestra dos tarjetas. Lo que no se permite es reutilizar los mismos `set.id` en otra sesión.

**Auditoría opcional.** Añadir `recordedAt?: string` a `TLSession` (y quizá a `TLSet`) para distinguir «cuándo se hizo» de «cuándo se guardó». Es aditivo, opcional y no requiere subir `BACKUP_VERSION`; los backups viejos simplemente no lo traen. No es imprescindible para el primer corte, pero sin él no se puede auditar un movimiento de fecha.

**Sesiones que cruzan medianoche.** Hoy la sesión pertenece al día de `startedAt`; las series pueden caer en dos días locales. Para C (días con actividad) y V (series por bloque) hay que decidir una regla única:

- **Recomendación:** C usa el día local de `startedAt` de la sesión; V cuenta cada serie en su propio día local. Es lo que hace el arnés de D1 y lo que menos sorprende al usuario («la sesión fue el lunes», aunque la última serie fuera a las 00:10 del martes). Documentarlo en la ficha.
- Alternativa: imputar toda la sesión a `startedAt`; simple, pero una serie del martes desaparece del bloque del martes.

### 1.3 Transición desde datos viejos

- Sesiones importadas sin `completedAt`: la duración se deriva del lapso entre series o queda `null`; no se inventa.
- Sesiones con `startedAt` pero sin series en disco: `closedSessionHistory` las descarta (tarjeta vacía); el movimiento de fecha debe reportar `missingSets` como ya hace `session-delete.ts`.
- Series sin `dayId` no son restaurables (`isRestorableSet`); no se migran a ciegas.
- Un backup restaurado con IDs ya presentes gana la fila entrante; el movimiento de fecha debe usar `mergeById`/`put`, nunca `add`, para ser idempotente.
- No se cambia el CSV: sus columnas son contrato con el espejo SQLite. Si se añade `recordedAt`, se exporta como columna nueva solo con una versión de contrato revisada.

### 1.4 Archivos, fixture y criterio de salida

| Archivos previsibles | Papel |
|---|---|
| `traininglab/apps/desktop/src/lib/types.ts` | `recordedAt?` opcional, si se aprueba |
| `lib/session-identity.ts` | Reutilizar `unassignedTodaySets` para el alta tardía |
| `lib/day.ts` | Validación del día destino |
| `app/store.tsx` | `recordPastSession`, `moveSession`; `editSession` deja de ser un `patch` libre para fecha |
| `lib/db.ts` | Escritura transaccional de series + sesión |
| `lib/backup.ts` | Campos aditivos, sin cambio de versión |
| `lib/export-csv.ts` | Sin cambios en la primera versión |

**Fixture:** dos sesiones compatibles, una de ellas movida de la ventana reciente a la base; un alta tardía con los mismos IDs ejecutada dos veces; una sesión que cruza medianoche; un día futuro rechazado; un backup restaurado dos veces.

**Criterio de salida:** el total de series no cambia al mover; ningún `set.id` aparece en dos sesiones; repetir el alta no duplica; `localDayKey` decide el día en una prueba con dos zonas; el historial conserva la selección al volver; las ventanas afectadas se recalculan y las demás no.

## 2. Disponibilidad de equipo solo por hoy

### 2.1 Qué existe

- **`settings.inventory`** es el inventario vivo: lo leen el plan diario, la semana, la progresión, el contexto MCP y `set_inventory`. No hay una segunda copia.
- **`settings.gearProfiles`** son los equipos **estacionados** (casa, gimnasio) y `settings.activeGearProfile` nombra el vivo. `lib/gear-profiles.ts` garantiza que el vivo no se duplique en la estantería; cambiar de perfil estaciona el actual y carga el destino, sin tocar `rowOrder`, `sessionAside`, `weekOverrides` ni nada registrado.
- **`plan.ts`** consume `inventory` para filtrar ejercicios posibles y calcular incremento y techo (`incrementFor`, `maxLoadFor`, `ownedCapabilities`). `week-stress.ts` y el generador semanal reciben el mismo inventario.
- **`lib/settings.ts`** ya tiene el patrón exacto de una decisión **por fecha** que no muta el plan: `sessionAside` guarda `{ date, skipped, postponed }`, `sessionAsideFor()` devuelve vacío para otro día y `withRowSkip`/`withRowPostpone` la escriben. No borra ejercicios del plan: los marca y la derivación los aplica.
- **No existe** una exclusión de equipo por día. La única forma hoy de entrenar sin una máquina es borrarla del inventario (pierde el equipo habitual) o cambiar de perfil (cambia todo el equipamiento).

### 2.2 Qué debe extenderse

**Un registro por fecha, no un inventario reducido.** Propuesta:

```ts
interface GearAside {
  /** Día local al que se aplica; otro día no lo hereda. */
  date: string;
  /** Perfil al que pertenece la exclusión; null = inventario sin nombre. */
  profileId: string | null;
  /** Ids de OwnedEquipment que hoy no están disponibles. */
  itemIds: string[];
}
settings.gearAside?: GearAside | null;
```

Reglas:

1. **Derivación, no escritura.** `effectiveInventory(settings, date)` = `settings.inventory` menos los `itemIds` de un `gearAside` cuya `date` sea `date` y cuyo `profileId` coincida con el perfil activo. Nadie guarda un inventario reducido.
2. **Solo hoy.** Al cambiar el día local, `gearAsideFor()` devuelve vacío sin borrar el registro; el siguiente día vuelve el inventario completo. También se puede limpiar explícitamente («volver a disponible»).
3. **Nunca borra equipo ni series.** `settings.inventory` y los `TLSet` quedan intactos; el plan se reconstruye con el inventario efectivo y las series ya registradas conservan su carga.
4. **Cambio de perfil.** La exclusión está atada a `profileId`: al cambiar de cuarto no se aplica a otro inventario. Si se cambia de perfil y se vuelve el mismo día, la exclusión del perfil original puede reaparecer; decisión de producto: **recomendado conservarla por perfil y día**, porque describe una circumstances física de ese cuarto, no del otro.
5. **Ítems borrados.** Un `itemId` que ya no está en `inventory` es inerte; no rompe la lectura ni resucita equipo.
6. **Backup y restore.** `gearAside` vive en `settings`, así que viaja en el backup y en la restauración por unión; un archivo viejo no lo trae y no cambia nada. No hace falta `DB_VERSION`.
7. **MCP.** `set_inventory` sigue escribiendo el inventario vivo; una nueva acción `set_gear_availability` (o parámetro `unavailable_today`) escribiría el aside. El contexto MCP debe publicar `inventory` y `unavailableToday` por separado para que el modelo no confunda «no lo tengo» con «hoy no lo llevo».

**Qué lee el planificador.** `plan.ts`, el generador semanal, el selector de sustituciones y el contexto MCP deben recibir `effectiveInventory(settings, day)` en lugar de `settings.inventory`. El resto de consumidores (Ajustes, edición de equipo) siguen viendo el inventario completo, con el estado «no disponible hoy» marcado.

**UI.** En la lista de equipo, un control por ítem «No disponible hoy» con chip y una acción «Volver a disponible»; el plan del día muestra el aviso «Hoy sin X» y ofrece la sustitución. No se ofrece borrar el ítem desde ese control.

### 2.3 Transición desde datos viejos

- Sin `gearAside` → comportamiento actual exacto.
- Sin perfiles → `profileId: null`; el aside funciona igual sobre el inventario sin nombre.
- Un backup restaurado con un `gearAside` de otra fecha es inerte hasta que llegue esa fecha; no se aplica retroactivamente al plan de hoy.
- Cambiar de perfil con un aside activo no borra series ni el equipo estacionado; solo cambia qué inventario es efectivo.
- No se toca `settings.inventory` en la migración: no hay migración.

### 2.4 Archivos, fixture y criterio de salida

| Archivos previsibles | Papel |
|---|---|
| `lib/types.ts` | `gearAside?: GearAside \| null` |
| `lib/gear-availability.ts` (nuevo) | `effectiveInventory`, `gearAsideFor`, `withGearAside`, `clearGearAside`; puro |
| `lib/plan.ts` | Recibir el inventario efectivo |
| `lib/settings.ts` | Escritura por fecha, mismo patrón que `sessionAside` |
| `app/store.tsx` | Selector `effectiveInventory` y acción de UI |
| `lib/mcp-actions.ts` | Acción/param opcional y contexto separado |
| `lib/backup.ts` | Sin cambios (settings ya viaja) |

**Fixture:** inventario con tres ítems; excluir uno hoy; comprobar que el plan de hoy no lo prescribe y el de mañana sí; recargar y conservar; cambiar de perfil y comprobar que la exclusión no se filtra; borrar el ítem del inventario y comprobar que el aside es inerte; restaurar un backup sin `gearAside`.

**Criterio de salida:** el inventario guardado no cambia en ningún caso; las series registradas antes y después conservan su carga; el plan de hoy y el de mañana difieren solo por la exclusión; el backup viejo sigue restaurando; ninguna pantalla ofrece borrar equipo como atajo.

## 3. Procedencia de las cifras de Progreso

### 3.1 Qué existe (mapa reutilizable)

| Cifra / tarjeta | Derivación existente | Unidad | Origen verificable |
|---|---|---|---|
| Series y volumen por día | `dayBuckets`, `weeklyVolume` (`features/stats/derive.ts`) | series, kg | `TLSet.id`, día local |
| Constancia semanal | `consistency`, `trainedWeeksIn` | días, % | días locales con series |
| Volumen por familia | `familyTotals`, `familyBalance`, `weeklyDirectSets` | series, estímulo | `TLSet.id` + catálogo (`exerciseId`) |
| Marcas / récords | `topMarks`, `marksOf`, `detectRecord`, `previousBestFor` (`records.ts`) | kg, reps, s | `TLSet.id` (falta en `Mark`) |
| Progresión por ejercicio | `summariseExerciseDays`, `progressionFor` (`progression.ts`) | kg, reps, fecha | series del día, `exerciseId` |
| Historial de ejercicio | `exerciseHistory` | series, kg, s | `HistorySetRow.id` |
| Historial de sesiones | `closedSessionHistory`, `sessionDeletePlan` | series, kg, min | `session.id`, `setIds` |
| Peso corporal | `weight.ts` (`WeightMeasurement`) | kg | `id`, `day`, `sourceId` |
| Cintura | `waist.ts` (`WaistMeasurement`, `comparableWaistHistory`) | cm | `id`, `day`, `landmark` |
| Medidas archivadas | `archived-measurements.ts`, `archived-max-efforts.ts`, `archived-snapshots.ts` | según medida | id + `sourceId` |

Hechos que el contrato debe respetar:

- **Unidad canónica:** kg y cm. `lb`/`in` son presentación (`lib/units.ts`); nunca se mezclan en una comparación.
- **Calentamientos fuera:** `warmup` no cuenta en volumen, récords ni series efectivas. Ya es así en todas las derivaciones.
- **Peso corporal, carga externa, reps y tiempo son monedas distintas.** `TLSet` no distingue lastre de barra; `rpe` y `effort` son contexto, no carga. Una cifra de rendimiento debe declarar cuál de las cuatro está midiendo.
- **Familias:** un ejercicio fuera del catálogo se omite de los mapas (`familyTotals` busca en `plannerCatalog`); la lista de omitidos debe estar disponible para la ficha, no desaparecer.
- **Hombros:** el `shoulders` histórico es **perímetro**; `biacromial` es **anchura**. No son la misma medida y no se comparan. La guía de hombros no debe dibujar una cinta hasta validar el protocolo; tarjeta aparte.

### 3.2 Qué debe extenderse

**Un contrato de evidencia, no un número suelto.** Cada cifra que Progreso muestre debería salir de una estructura como:

```ts
interface ProgressEvidence {
  id: string;                 // estable para la tarjeta/punto
  value: number;
  unit: "kg" | "cm" | "reps" | "s" | "sets" | "days" | "%";
  window: { from: string; to: string; version?: string };
  method: string;             // p.ej. "epley-1rm", "top-weight", "median-days"
  sourceIds: string[];        // set.id / session.id / weight.id / waist.id
  excluded?: { reason: string; ids: string[] }[];
  comparable: boolean;        // false si mezcla métodos o falta cobertura
}
```

Reglas:

1. **Cada punto de gráfica enlaza a su origen.** Para rendimiento: `sourceIds` son los `set.id` de las series que produjeron el punto; para actividad, los `session.id`; para peso/cintura, el `id` de la medición. La UI abre la sesión, el ejercicio o Medidas con ese id seleccionado.
2. **`topMarks` debe devolver el `set.id`** que produjo la marca (hoy devuelve `exerciseId`, fecha y valores, pero no el id de la serie). Es un cambio aditivo y mínimo.
3. **Método visible.** «Mejor serie», «e1RM Epley», «mediana de días» o «perímetro de cintura» deben viajar con el número; dos puntos de métodos distintos no se unen con una línea continua.
4. **Cobertura explícita.** Un punto con 1 día no es comparable con uno de 8; `excluded` dice qué ejercicios/días quedaron fuera y por qué. Esto conecta con los hallazgos F5 y F7 de `T03_SIMULACION_INDICE.md`.
5. **Ventana versionada.** Si la meta o la fórmula cambia, el punto debe llevar la versión; de lo contrario el histórico se reescribe sin aviso (D1, F4).
6. **Sin denominadores inventados.** La exposición muscular se muestra en series/estímulo, no en porcentajes de un total que no existe; el índice global no se publica si falta un componente.
7. **Hombros separados.** `shoulders` (perímetro) y `biacromial` (anchura) tienen tarjetas y guías distintas; nunca se suman ni se dibujan con la misma cinta.

### 3.3 Transición desde datos viejos

- `topMarks` sin `set.id`: se añade al tipo y se rellena al vuelo; los registros viejos no necesitan migración porque el id se deriva de la serie existente.
- `history` importado sin `completedAt`: duración `null`, no inventada; el enlace sigue funcionando por `session.id`.
- `weight`/`waist`: los imports guardan `sourceId`; una corrección conserva la procedencia (`upsertWeightMeasurement`). No se reescriben filas del archivo BodyLab.
- `rpe` ausente: la cifra de esfuerzo se muestra como «sin dato», no como 0.
- Medidas con `landmark` distinto: `comparableWaistHistory` ya filtra por landmark; la ficha debe decir cuál se está mostrando.
- Un backup v2 sin campos nuevos sigue restaurando; los campos de evidencia son derivados y no se guardan.

### 3.4 Archivos, fixture y criterio de salida

| Archivos previsibles | Papel |
|---|---|
| `features/stats/derive.ts` | Añadir `setId` a `Mark`; helper de ventana/versión |
| `lib/records.ts` | Sin cambios de cálculo; el id sale del llamador |
| `lib/progression.ts` | Reutilizar `ExerciseDaySummary`; no duplicar la derivación |
| `lib/weight.ts`, `lib/waist.ts` | Ids y `day` ya presentes; no cambiar el esquema |
| `screens/ProgressScreen.tsx`, `features/stats/*` | Consumir el contrato y enlazar |
| `lib/units.ts` | Conversión solo en presentación |

**Fixture:** dos sesiones compatibles, una variante incompatible, un periodo vacío, una medición de cintura con landmarks distintos, un peso en lb, un ejercicio fuera del catálogo, hombros perímetro + biacromial, y un récord sin `setId` antiguo.

**Criterio de salida:** cada cifra de la ficha tiene unidad, ventana, método y al menos un id de origen; al pulsar, la app abre el registro correcto; una lectura no comparable se marca como tal y no se promedia; kg/lb se conservan en la presentación sin cambiar el valor guardado; hombros no se compara con biacromial.

## 4. Lo que este documento no decide

- No cambia el esquema ni el motor: las estructuras son propuestas para revisión de Sol.
- No fija si la fecha de realización será `startedAt` o un campo nuevo; recomienda `startedAt` como fecha de realización y `recordedAt` opcional para auditoría.
- No fija la regla de sesiones que cruzan medianoche; recomienda C por `startedAt` y V por día de cada serie.
- No decide la UI de equipo; solo el contrato de datos y la derivación.
- No autoriza tocar el mapa muscular, el índice global ni las normas externas.

## 5. Verificación de esta entrega

| Comprobación | Resultado |
|---|---|
| Lectura de `types.ts`, `store.tsx`, `session-identity.ts`, `settings.ts`, `gear-profiles.ts`, `plan.ts`, `backup.ts`, `export-csv.ts`, `derive.ts`, `records.ts`, `progression.ts`, `weight.ts`, `waist.ts` | hecho |
| `git diff --check 0a95e26 HEAD` | ver commit |
| Archivos tocados | este documento y el relevo; ningún archivo de producto |

**Límites:** no se ejecutó ninguna migración ni prueba de integración porque no hay implementación. Las rutas y números de línea citados corresponden a `0a95e26` y pueden moverse en la integración de Sol.
