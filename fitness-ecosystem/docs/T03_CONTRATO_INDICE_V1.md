# T03 · Contrato del índice de evolución · v1

**Estado:** documento de contrato. No implementa almacenamiento, fórmula ni interfaz; no toca `progression.ts`, el store, la UI, el esquema de IndexedDB ni los instaladores. La implementación queda para otra ronda.

**Base:** `fc7362b` · rama `codebuff/t03-contrato-indice` · worktree `worktrees/t03-contrato-indice`.

**Fuentes:** `docs/T03_SIMULACION_INDICE.md` (56 comprobaciones sobre `ccc63d5`), `docs/T03-1B_PROPUESTA_SOL_INDICE.md` (fórmula 60/25/15) y `docs/T03_CONTRATOS_DATOS.md` (fechas y procedencia), contrastadas con el código de `traininglab/apps/desktop/src` en `fc7362b`.

**Regla de la tarjeta:** si un bloque necesita un dato que no existe, se registra como ausente y se pasa al siguiente. El 60/25/15 no se cambia: sigue en simulación.

## 0. Resumen ejecutivo

1. **El día no es un campo guardado: es una derivación.** La app guarda instantes (`TLSet.timestamp`, `TLSession.startedAt`) y un `dayId` que **no es una fecha fiable** (puede ser `day-1`, `day-symmetry-…` o `day-YYYY-MM-DD`). El día se obtiene con `localDayKey()`; dos consumidores no coinciden cuando la sesión cruza medianoche.
2. **Los días comparables y la fecha de evidencia no existen en producción.** Solo los calcula el arnés (`coverageOf`). La app sabe contar días con registro (`consistency`) y sesiones (`closedSessionHistory`), pero no días con un par comparable.
3. **«Última evidencia» tiene dos significados y hay que separarlos.** El arnés llama `lastEvidence` al último día con cualquier serie; la frescura de P debe mirar el último día **comparable** (`recent.last`). El 2026-11-19 tiene sesión (0 días de antigüedad) y cero días comparables: usar el primero como frescura sería una falsa señal.
4. **La meta actual es un único valor sin fecha.** `settings.daysPerWeek` no tiene `from`, versión ni historial, y **no existe** un objetivo semanal de series. `settings.goal`, `level` y `timeBudgetMin` también son valores actuales; `weekOverrides` puede cerrar días. No hay forma de reconstruir qué meta regía el 11 de noviembre.
5. **Una copia antigua es una foto del valor, no de su vigencia.** El backup JSON y las 8 copias automáticas llevan `settings`, pero no la fecha del cambio; el CSV no lleva ni sesiones ni ajustes; el sync de hogar no lleva ajustes. La restauración **reemplaza** los ajustes, así que una copia vieja puede rebobinar la meta.
6. **Regla inicial de cobertura:** se conservan los mínimos medidos (2 días por ejercicio en cada ventana y 2 ejercicios), y se propone exigir **4 días comparables por ventana** y **14 días de frescura** para publicar total y delta. Cada uno de los tres casos de la orden falla por una regla distinta: el 11-01 por frescura, el 11-21 por simetría y el 11-22 por cambio de meta.
7. **El cambio de meta deja las dos ventanas sin versión común unos 55 días** (hasta que la ventana base también usa la meta nueva). Es el precio de no comparar 57,19 con 62,23 como si fuera entrenamiento. La alternativa —total con «meta mixta» o recálculo hipotético— es una decisión de producto.

| Caso | Cobertura | Regla que falla | Lo que no se publica |
|---|---|---|---|
| 2026-11-01 · 23 días sin registrar | base 2 ejercicios / 16 días; reciente 2 / 4; último comparable 2026-10-09 (23 días) | frescura (14 días) | P actual, total 40,00 y cualquier delta |
| 2026-11-21 · vuelta con dos días | base 2 / 8; reciente 2 / 2; último comparable 2026-11-21 | simetría (4 días) | total 23,13 y delta contra el 70,00 previo a la pausa |
| 2026-11-22 · mismas sesiones, meta 4/16 → 3/9 | 2 ejercicios y 12 días por ventana (derivado de la fixture, no impreso por el arnés) | meta (dos versiones en las ventanas) | total 62,23 y delta 57,19 → 62,23; solo cabe un «con la meta actual» explícito |

## 1. Datos disponibles

### 1.1 El día de entrenamiento

**Dónde vive.** Cada serie guarda `TLSet.timestamp` (instante ISO) y `TLSet.dayId`; cada sesión guarda `TLSession.startedAt`, `TLSession.completedAt` y `TLSession.dayId`. La app no guarda un campo «día» canónico. El día se deriva:

- `localDayKey(set.timestamp)` para una serie (`lib/progression.ts`, `features/stats/derive.ts`);
- `localDayKey(session.startedAt)` para el historial de sesiones (`closedSessionHistory`);
- `localDayKey(session.completedAt ?? session.startedAt)` en `lib/session-summary.ts`.

**`dayId` no es una fecha.** El tipo lo declara como id del día de rutina («`day-1`»), y en el árbol conviven tres formas: `day-${todayPrefix}` al cerrar una sesión propia, `day-symmetry-${dateIso}` en los imports de Symmetry y `day-${cycleIdx + 1}` en la demo. Tampoco se valida contra el instante: mover una sesión de fecha deja el `dayId` viejo. Por eso **no sirve** como campo de calendario del índice; a lo sumo es una clave de agrupación.

**Dos consumidores, dos días.** `closedSessionHistory` fecha la sesión por `startedAt`; `session-summary` la fecha por `completedAt ?? startedAt`. Una sesión que empieza antes de medianoche y termina después puede aparecer en dos días distintos según la pantalla. El contrato del índice debe fijar uno: **la sesión pertenece al día local de `startedAt`** (decisión ya recomendada en `T03_CONTRATOS_DATOS.md` §1.2). Las series, en cambio, se cuentan por su propio `timestamp`; una sesión que cruza medianoche puede aportar series a dos bloques.

**El día es local al leer, no al guardar.** `localDayKey()` lee la zona del equipo. Los imports escriben mediodía local para que el día no se mueva; las series propias se guardan como instantes UTC. Un backup JSON no guarda la zona: leído en otro huso, un set de las 23:30 puede cambiar de día. El CSV sí conserva `date`/`time` en la zona del exportador, pero no es una copia restaurable. Es un límite del formato, no algo que el índice pueda resolver por sí solo.

**Para el índice, el día de C sale de las series, no de las sesiones.** El arnés cuenta días con al menos una serie de trabajo (`collectRows` excluye `warmup` y deduplica por `set.id`). En producción, `consistency()` hace lo mismo con `localDayKey(set.timestamp)`. Una sesión sin series no aporta a C; una serie sin sesión sí aporta. `closedSessionHistory` descarta sesiones sin series, así que el índice y el historial pueden discrepar en el total de sesiones sin que ninguno mienta: miden cosas distintas.

### 1.2 Días comparables

**No existe una función de producción.** El único cálculo está en `scripts/evaluate-training-evolution.mjs` (`coverageOf`): filtra las filas cuyo detalle de rendimiento quedó en `scored`, forma la clave `exerciseId::variant`, se queda con las filas de la ventana y cuenta **días distintos**. Un ejercicio cuenta solo si tiene un par comparable; un día cuenta una vez aunque tenga varias sesiones.

En producción habría que reimplementarlo sobre `TLSet`, porque `performance.details` es una estructura del arnés. Los inputs sí existen: `exerciseId`, `timestamp`, `weight`, `reps`, `durationSec`, `warmup` y `id`. Lo que **no** existe es `variant`: el arnés lo usa (`set.variant ?? ""`) y en el producto todos los sets quedarían en la misma variante vacía. La comparación de producción sería, como máximo, por `exerciseId`.

**Lo que ya está medido** (`ccc63d5`, 56 comprobaciones):

| Fecha | Base · ejercicios / días | Reciente · ejercicios / días | Último día comparable | Lectura |
|---|---|---|---|---|
| 2026-11-01 | 2 / 16 | 2 / 4 | 2026-10-09 (23 días) | P 50,00; C 25,00; V 25,00; total 40,00 |
| 2026-11-02 | 1 / 8 | 1 / 2 | 2026-10-09 (24 días) | sin P ni total; C/V 18,75 |
| 2026-11-15 | 0 / 0 | 0 / 0 | — (última sesión 2026-10-09, 37 días) | sin P ni total; C/V 0 |
| 2026-11-19 | 0 / 0 | 0 / 0 | — (sesión el 2026-11-19) | sin P ni total; C 6,25; V 12,50 |
| 2026-11-21 | 2 / 8 | 2 / 2 | 2026-11-21 (0 días) | P 27,08; C 12,50; V 25,00; total 23,13 |

Dos consecuencias que el contrato debe respetar:

1. **Un día con registro no es un día comparable.** El 2026-11-19 hay una sesión y cero días comparables; el 2026-11-21 hay dos. La app puede mostrar «sesión registrada» sin mostrar «evidencia comparable».
2. **Dos sesiones el mismo día no duplican evidencia.** `pausa_mismo_dia_un_solo_dia` añade 6 series y una sesión el 2026-11-21: las sesiones pasan de 58 a 59 y las series de 180 a 186, pero los días comparables siguen en 2 y los ejercicios en 2. C cuenta el día una vez; V suma las series nuevas una vez.

### 1.3 Última evidencia: registrada frente a comparable

Hay dos fechas y no son intercambiables:

- **Última evidencia registrada:** el día más nuevo con cualquier serie de trabajo. Es el `lastEvidence` del arnés (`coverageOf` lo calcula sobre `result.rows`, no solo sobre los pares `scored`) y el que aparece en la tabla de §13 como «evidencia más reciente». En el 2026-11-19 vale 2026-11-19 (0 días); en el 2026-11-15 vale 2026-10-09 (37 días).
- **Última evidencia comparable:** el día más nuevo de un par `scored` (`recent.last`). En el 2026-11-19 no existe (la sesión de vuelta no alcanza el mínimo de dos días); en el 2026-11-21 es el 2026-11-21; en el 2026-11-01 es el 2026-10-09.

**La frescura del índice debe usar la comparable.** Si usa la registrada, el 2026-11-19 parece fresco aunque P esté en hueco; si usa la comparable, el 2026-11-01 queda a 23 días y el 2026-11-21 a 0. La UI puede mostrar ambas: «Última sesión: 19 nov» y «Última comparación: 9 oct». No es un detalle de copy: son dos afirmaciones distintas.

**No hay campo guardado.** La fecha se recalcula de los sets; cualquier caché tendría que invalidarse con el mismo criterio que la cobertura. Tampoco sirve el atajo de `topMarks` o de la última sesión: `topMarks` es por ejercicio y la última sesión no implica un par comparable.

### 1.4 La meta actual

Lo que existe hoy en `TLSettingsData` (`lib/types.ts`):

| Campo | Qué es | ¿Tiene fecha o historial? | Uso actual |
|---|---|---|---|
| `daysPerWeek` | Días de entrenamiento por semana (2–6; por defecto 4) | **No**: un solo valor vigente | `buildWeekPlan`, `consistency`, `trainedWeeksIn` |
| `goal` | Objetivo de sesión (`SessionGoal`: hipertrofia, fuerza, …) | No | Generador semanal y prescripción |
| `level` | Experiencia | No | Generador semanal |
| `timeBudgetMin` | Minutos por sesión | No | Generador y plan del día |
| `weekOverrides` | Días de la semana reescritos por el usuario (`rest` / `train`) | Por índice de día, sin fecha ni versión | Overlay del plan; puede cerrar días |
| `volume-target.ts` | Bandas por familia muscular (12–20; tríceps 12–24) | No es una meta semanal total | Tarjeta de volumen |
| `setsPerWeek` | **No existe** | — | — |

**`daysPerWeek` no es toda la meta de días.** `weekOverrides` puede convertir un día en `rest` o en `train` con familias; el plan efectivo de la semana no siempre coincide con `daysPerWeek`. Para C, `Q_j` puede ser la meta declarada (`daysPerWeek`) o el plan efectivo; la simulación usa una sola meta y no resuelve esta dualidad. Es una decisión de contrato, no un detalle de implementación.

**`buildWeekPlan().totalSets` no es una meta de series.** Es una estimación derivada de la prescripción, y cambia con `readiness`, `timeBudgetMin`, `level`, `goal` y el catálogo. Usarla como `U_j` haría que V se moviera al cambiar la disposición del día, no al cambiar una meta. `WEEKLY_SET_TARGETS` es por familia, no un total semanal. Por eso el contrato deja `setsPerWeek` como **dato ausente**, no como valor estimado.

**La meta del arnés es un candidato.** Los `goals` con `from` (4/16, 3/9, 5/24) son la fixture de evaluación, no el plan actual. `goalComparison()` y `windowGoals()` viven solo en el arnés; producción no tiene equivalente.

### 1.5 Qué sobrevive a una copia

Hay cuatro «copias» distintas y no equivalen:

| Copia | Qué lleva | Qué se recupera | Qué no se recupera |
|---|---|---|---|
| **Backup JSON v2** (`lib/backup.ts`) | `sets`, `sessions`, `health`, `settings`, `decisionModel`, cintura, peso, archivo BodyLab | Todos los instantes, ids, cargas, reps, `warmup`, `dayId`, ajustes actuales y `exportedAt` | La fecha de vigencia de una meta; `setsPerWeek`; la variante; la masa corporal del día; la versión de fórmula |
| **Backup v1** | Igual que v2 salvo pesos | Sets, sesiones, salud y ajustes | Lo mismo que v2; además, sin `weightMeasurements` |
| **Copia automática** (`lib/autobackup.ts`) | El mismo JSON, 8 archivos rotativos, debounce de 2 s | Todo lo anterior, con `exportedAt` por archivo | Un historial de metas; solo permite acotar entre dos `exportedAt` si existen ambos |
| **CSV** (`lib/export-csv.ts`) | Solo series, con `set_id`, `timestamp`, `date`, `time`, ejercicio, carga, reps, `warmup`, RPE | Las series y su día local **en la zona del exportador** | Sesiones, ajustes, metas, `dayId` y procedencia de la meta |
| **Sync de hogar** (`lib/shared.ts`) | Sets, sesiones y salud del miembro | El registro, por id | Ajustes y metas: no se envían |

**La restauración reemplaza los ajustes.** `restoreTrainingLabBackup` (`lib/backup-db.ts`) hace `meta.put({ id: "settings", value: settings })` con los ajustes de la copia. Si la copia es anterior al cambio de meta, restaurarla **rebobina** `daysPerWeek` al valor viejo, sin dejar rastro de que hubo un cambio. No es un problema teórico: es la vía por la que una copia de septiembre puede deshacer una decisión de noviembre.

**Validación al leer.** `normalizeSettings` rellena defaults pero **no acota** `daysPerWeek`; la pantalla lo limita a 2–6 al escribir, no al restaurar. Un backup editado a mano con `0` o `99` entra tal cual y C/plan lo usan con `Math.max(1, …)`. El contrato debe validar 2–6 en lectura, no solo en la UI.

**Qué puede recuperarse de una copia antigua.** El valor de `daysPerWeek` en el instante de `exportedAt`, y nada más: no la fecha local en que empezó a regir, no el valor anterior, no si hubo dos cambios, no `setsPerWeek`. Con dos copias se puede decir «cambió entre estas dos fechas», que es una **estimación por intervalo**, no un registro. Una copia sin `settings` deja los ajustes actuales; una con `settings` los reemplaza. El CSV y el sync de hogar no permiten reconstruir la meta en absoluto.

### 1.6 Datos ausentes

| Dato | Estado | Consecuencia para el índice | ¿Estimable con honestidad? |
|---|---|---|---|
| `setsPerWeek` | No existe en el producto | V no tiene denominador; el total no se publica | No: las bandas son por familia y el plan es una prescripción variable |
| Historial de metas (`from`, versión, id) | No existe | No se puede saber qué meta regía cada bloque; el pasado se reescribe con el valor actual | No con los datos guardados; solo acotar con `exportedAt` de copias |
| Variante / equipo por serie | No existe (`TLSet` solo tiene `exerciseId`) | P compara por ejercicio, no por variante real; un cambio de equipo bajo el mismo id es invisible | No: el catálogo describe el ejercicio, no el set |
| Masa corporal del día y asistencia | No existen en `TLSet`; el arnés las usa como campos de evaluación | Lastre/asistencia no se pueden puntuar con honestidad | No: sin masa contemporánea, el +2,5 kg de lastre cambia de significado |
| Versión de fórmula | No se guarda | Una copia antigua no puede reproducir un índice calculado con otra fórmula | No: la fórmula vive en el documento y el arnés |
| `recordedAt` / `createdAt` | No existen en sesión ni serie | No se puede auditar un alta tardía ni un movimiento de fecha | No: `startedAt` es cuándo se hizo, no cuándo se guardó |
| Consistencia `startedAt` / `completedAt` | El historial y el resumen usan días distintos | Una sesión que cruza medianoche puede aparecer en dos días | Sí, eligiendo una regla única (recomendada: `startedAt`) |

## 2. Metas con vigencia

### 2.1 Por qué la meta actual no sirve

`settings.daysPerWeek` es un solo número. La UI lo cambia con `patch({ daysPerWeek })` (`SettingsScreen`) y el onboarding con el mismo `patch`; no hay una función que registre **cuándo** cambió. Tampoco hay `setsPerWeek`. El arnés sí tiene un contrato candidato (`goals: [{ from, daysPerWeek, setsPerWeek }]`) y su `goalComparison` marca `changed` cuando las dos ventanas no comparten una versión. En producción no existe ni el campo ni la marca.

El caso del **11 de noviembre** muestra el problema completo: la meta pasa de 4 días / 16 series a 3 días / 9 series, con las mismas 180 series y 60 sesiones. El arnés ya lo mide; la app no puede reproducirlo porque no guarda ni la fecha ni el valor anterior.

### 2.2 Contrato mínimo propuesto

```ts
/** Una versión de la meta semanal. Se guarda en settings, junto al resto. */
export interface GoalVersion {
  /** Id estable (uid) para poder unir copias sin duplicar. */
  id: string;
  /** Día local inclusivo, YYYY-MM-DD. No es un instante. */
  from: string;
  /** Días objetivo por semana, 2–6. */
  daysPerWeek: number;
  /** Objetivo semanal de series; null = no hay meta (V sin base). */
  setsPerWeek: number | null;
  /** Opcional, solo auditoría: instante en que se guardó el cambio. */
  recordedAt?: string;
}

settings.goalHistory?: GoalVersion[];
```

**Reglas:**

1. **`from` es un día local inclusivo.** Un cambio hecho el 11-11 rige para el bloque que empieza el 11-11; no hay hora ni zona que interpretar. El día se toma con `localDayKey(new Date())` en el momento de la escritura y se guarda como fecha, no como instante.
2. **Lectura por fecha.** `effectiveGoal(history, day)` devuelve la última versión con `from <= day`. Si no hay ninguna, devuelve `null` (meta desconocida) y **no** aplica la primera versión hacia atrás. Un bloque sin meta no aporta a C/V; el total no se publica.
3. **Append-only.** Cada cambio añade una versión; nunca se edita una anterior. Dos cambios el mismo día pueden compartir `from`; la última con `from <= day` gana. No se rellena el pasado.
4. **`settings.daysPerWeek` sigue siendo el espejo vivo.** Se mantiene por compatibilidad con la UI, el plan y el MCP; el índice lee `goalHistory`, no el espejo. Toda escritura de días pasa por **un** helper que actualiza ambos; si una ruta escribe el espejo sin la historia, el contrato se rompe en silencio.
5. **Validación al leer.** `daysPerWeek` entero 2–6; `setsPerWeek` `null` o entero ≥ 1; `from` una fecha válida; se ordena por `from` y se ignoran las versiones inválidas sin borrar el resto. Una copia editada a mano no puede meter un 99 en C.
6. **Migración sin historial.** Si no hay `goalHistory`, la app usa el valor actual como **meta sin fecha** (`daysPerWeek`, `setsPerWeek: null`, `from: null`, fuera del array) y lo etiqueta como tal. No se inventa una fecha de inicio. El primer cambio explícito añade una versión con `from` real; las fechas anteriores siguen sin poder compararse.
7. **Restauración: unir, no reemplazar.** `goalHistory` se une por `id`; nunca se trunca con la copia entrante. Si la copia no trae historial, se conserva el local y **no** se interpreta su `daysPerWeek` como una versión pasada. Si trae historial, se une y la versión más reciente del historial unido pasa a ser la actual. Restaurar no es cambiar la meta: no se crea una versión con la fecha de la restauración.
8. **Compatibilidad de formato.** El campo es aditivo y opcional; no sube `BACKUP_VERSION` ni `DB_VERSION`; un backup v1/v2 sin el campo restaura igual; el CSV no cambia; el sync de hogar no lo lleva (sigue siendo local). Un backup viejo restaurado no puede reconstruir la vigencia.

**Por qué esta forma y no una tabla nueva.** Guardarlo en `settings` hace que el backup y la copia automática lo lleven sin tocar el esquema; una tabla aparte obligaría a una migración y a un merge propio. El coste se paga en la restauración: como `settings` se reemplaza entero, la unión de `goalHistory` tiene que ser explícita. Es más barato que una tabla nueva y más seguro que confiar en el reemplazo.

### 2.3 El 11 de noviembre: qué se conserva antes y después

La meta de 3 días / 9 series rige desde el **miércoles 2026-11-11**. El registro no cambia: 180 series de trabajo y 60 sesiones, 3 sesiones por semana.

| Fecha | P | C | V | Índice | Meta base / reciente | ¿Comparable? | Metas de los cuatro bloques |
|---|---:|---:|---:|---:|---|---|---|
| 2026-11-10 · día anterior | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 | sí | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-11 · vigencia | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 → 3/9 | **no** | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-12 · día siguiente | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 → 3/9 | no | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-16 | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 → 3/9 | no | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-17 | 50,00 | 80,00 | 63,16 | **59,47** | 4/16 / 4/16 → 3/9 | no | 4/16 · 4/16 · 4/16 · **3/9** |

**Antes del cambio** se conserva la versión 4/16 y todos los bloques que empezaron antes del 11-11; el índice es 57,19 y la comparación es válida. **Después** se añade la versión 3/9, pero el número no se mueve hasta el 11-17: un bloque se juzga con la meta vigente al **inicio** del bloque, y el cuarto bloque empieza seis días antes de la fecha leída. El 11-11, 11-12 y 11-16 los cuatro bloques de la ventana siguen empezando antes del cambio; el 11-17 el último bloque empieza el 11-11 y por fin usa 3/9.

**Nada se reescribe hacia atrás.** El bloque que empezó antes del 11-11 sigue juzgado con 4/16; el que empieza el 11-11 usa 3/9. La marca de comparabilidad va por delante de la cifra: `goalComparison()` devuelve `changed` el 11-11, aunque el índice tarde seis días en moverse. Si la ficha espera al número para avisar, publica durante días una comparación que ya no es válida.

**Lo que la app puede mostrar en ese tramo:** la meta vigente y su fecha (`Meta v2 · 3 días / 9 series · desde 2026-11-11`), el «Antes: 4 días / 16 series», P 50,00 y C/V como **cumplimiento**. El 59,47 del 11-17 no es una mejora de rendimiento: P sigue en 50 y lo que sube es C (+5) y V (+6,91), porque el último bloque pasa a juzgarse con una meta más baja.

### 2.4 Una copia antigua sin historial

Una copia anterior al 11-11 solo tiene `daysPerWeek = 4`; una posterior solo tiene `3`. Ninguna sabe cuándo empezó a regir. Al leerlas:

- **Copia con 4/16:** si se aplica 4/16 a todo el periodo, el índice es 57,19; si se aplica 3/9, 70,00. La copia no permite saber que hubo un cambio.
- **Copia con 4/16 → 3/9 (si existiera el campo):** reproduce 65,64 (4/16 hasta 11-01, 3/9 desde 11-02) o 62,23 (4/16 → 3/9 desde 11-09), pero solo si el historial viaja con la copia.
- **Copia sin historial:** no puede reproducir 59,47 ni el aviso del 11-11; el desfase de seis días es indetectable. Como máximo, dos copias con `exportedAt` distintos acotan que el valor cambió entre esas fechas, no el día local ni si hubo dos cambios.
- **Restauración:** una copia anterior al cambio reemplaza `settings` y **rebobina** la meta a 4/16. Una copia posterior la deja en 3/9, pero sin fecha. En ambos casos la app queda con una meta que no puede fechar.

**Una copia antigua no es una máquina del tiempo: es una foto del valor, no de su vigencia.**

### 2.5 Coste de compatibilidad

| Decisión | Coste | Mitigación |
|---|---|---|
| Campo aditivo `goalHistory` en `settings` | Ningún cambio de `DB_VERSION`; backups viejos restauran; el CSV no cambia | Validar y normalizar al leer; el campo ausente es un estado, no un error |
| Un solo escritor (`withGoalVersion`) | Hay que tocar `patch`/onboarding y la restauración; una ruta que escriba `daysPerWeek` directo rompe el historial | Test que comprueba que todo cambio de días crea o actualiza una versión |
| Restauración por unión | Cambia el comportamiento actual (hoy reemplaza `settings`) | Unir `goalHistory` por `id`; no aplicar el `daysPerWeek` de una copia sin historial; probar copia vieja, copia nueva y copia con ids repetidos |
| Meta sin fecha en copias viejas | El índice no puede comparar el pasado; la UI debe decirlo | Estado «meta sin fecha»; no inventar `from`; no publicar delta contra un periodo sin versión |
| `setsPerWeek: null` | V queda sin base y el total no se publica | Mostrar series como dato descriptivo; no derivar de `volume-target` ni del plan |
| Dos fuentes de días (`daysPerWeek` y `weekOverrides`) | C puede usar la meta declarada o el plan efectivo | Decidir `Q_j` en producto; el contrato guarda `daysPerWeek` y trata `weekOverrides` como plan, no como meta |
| Ventanas no comparables ~55 días | El total desaparece del tramo | Aceptar el hueco o publicar un «con la meta actual» explícito; decisión de §3.5 |

**Alternativas descartadas.** (a) Una tabla/meta store separada con merge por id: más limpia para restaurar, pero exige migración y un segundo camino de backup; no compensa para un array pequeño. (b) Derivar `setsPerWeek` de `buildWeekPlan().totalSets`: cambia con readiness, presupuesto, nivel y objetivo, así que V se movería sin que el usuario cambie una meta; es una prescripción, no una promesa. (c) Reconstruir la meta desde los backups: solo da un intervalo, no una fecha; no sirve para el bloque.

### 2.6 La meta semanal de series: dato ausente

Hoy **no existe** `setsPerWeek`. `WEEKLY_SET_TARGETS` son bandas por familia (12–20; tríceps 12–24) y `buildWeekPlan().totalSets` es una estimación del plan. Ninguna de las dos es la meta que V necesita. El contrato la deja en `null`:

- C puede funcionar con `daysPerWeek` (y la decisión sobre `weekOverrides`);
- V no tiene denominador y queda sin base;
- el total no se publica, porque el 60/25/15 exige los tres componentes;
- el usuario puede seguir viendo series registradas, pero no un porcentaje de cumplimiento inventado.

Si el producto quiere V, la meta debe ser **explícita y versionada**, con el mismo `from` y el mismo historial que los días. No se debe inferir de la prescripción semanal. Los valores 9, 16 y 24 que usa el arnés son candidatos de simulación, no valores de producto.

**Historial que haría falta para reproducir el 11-11 en producción:**

| Dato | Por qué | Estado hoy | ¿Lo cubre el contrato? |
|---|---|---|---|
| `from` local de cada versión | Decidir qué meta rige al inicio de cada bloque | No existe | Sí |
| `daysPerWeek` de cada versión | `Q_j` de C | Solo el valor actual | Sí |
| `setsPerWeek` de cada versión | `U_j` de V | No existe | Sí, como `null` hasta que se decida |
| Id estable de versión | Unir copias y etiquetar la ficha | No existe | Sí |
| `recordedAt` (opcional) | Auditar cuándo se guardó, no cuándo rige | No existe | Opcional |
| Zona horaria | No hace falta para leer `from` (es una fecha); sí para auditar el momento | Implícita en el equipo | No se guarda; `from` es la fuente |
| Versión de fórmula | Reproducir un índice viejo con otra fórmula | No existe | Fuera de este contrato; dato ausente |

## 3. Criterio para mostrar una comparación

### 3.1 Lo que ya está medido

| Hecho | Comprobación | Números |
|---|---|---|
| Un ejercicio necesita 2 días por ventana y el agregado 2 ejercicios | `return_28`, `one_exercise`, `partial_1day` | 1 día → P en hueco; 1 ejercicio → P en hueco |
| 23 días sin registrar no impiden publicar el total | `pausa_cobertura_por_ventana`, `pausa_40_p_helado` | 11-01: P 50, total 40, reciente 4 días vs base 16 |
| La vuelta con 2 días comparables sí publica el total | `pausa_40_total_vuelve` | 11-21: P 27,08, C 12,50, V 25,00, total 23,13; base 8 días |
| Una sesión no basta | `pausa_40_total_vuelve` | 11-19: 0 comparables, sin P ni total; C 6,25, V 12,50 |
| Sin ninguna evidencia reciente, C/V pueden ser 0 y el total no | `pausa_cobertura_sin_base` | 11-15: 0/0; última sesión 10-09 (37 días) |
| Dos sesiones el mismo día no duplican días | `pausa_mismo_dia_un_solo_dia` | +6 series, +1 sesión, días 2 → 2 |
| Bajar la meta sube el índice sin entrenar | `goal_lowered_before`, `goal_lowered`, `goal_change_same_log` | 57,19 → 70,00 con 3/9; 57,19 → 62,23 con 4/16 → 3/9 |
| El aviso de meta llega antes que la cifra | `meta_midweek_aviso`, `meta_midweek_cifra_igual`, `meta_midweek_bloques` | 11-11 `changed`; 57,19 hasta 11-16; 59,47 el 11-17 |
| Una meta intermedia no es comparable | `goal_lowered_versioned` | 65,64 entre 57,19 y 70,00 |

### 3.2 Regla inicial propuesta

Se conservan los dos mínimos que ya forman parte de la fórmula y se añaden dos umbrales de producto para decidir **cuándo el total y el delta son una comparación honesta**. La regla no cambia el 60/25/15: decide qué se publica con él.

| Regla | Condición | Qué habilita | Qué bloquea |
|---|---|---|---|
| **R0 · mínimo medido** | Cada ejercicio con par comparable: ≥ 2 días distintos en **cada** ventana. Agregado: ≥ 2 ejercicios | P y el detalle por ejercicio | P si no se cumple; el ejercicio se lista como «sin comparación directa» |
| **R1 · simetría (propuesta: 4)** | Ambas ventanas con ≥ 4 días comparables distintos | Total y delta como evolución | Con 2–3 días: P puede mostrarse con etiqueta de mínimo, pero **no** total ni delta |
| **R2 · frescura (propuesta: 14)** | El día comparable más nuevo está a ≤ 14 días de la fecha leída | P como estado actual y total | 15–28 días: P solo como dato fechado, no actual; total oculto. > 28: sin P |
| **R3 · base completa** | P, C y V tienen base | Total | Nunca convertir un componente ausente en 0; sin total |
| **R4 · una sola meta** | Base y reciente comparten una única versión de meta | Total y delta | Meta cambiada: C/V como cumplimiento; sin total ni delta; aviso desde la fecha de vigencia |
| **R5 · lectura** | P = rendimiento; C/V = cumplimiento; toda cifra lleva la fecha de su evidencia; el ejercicio excluido se lista con motivo | Una ficha explicable | Series de distintas versiones unidas por una línea o una flecha de mejora |

**Estados resultantes:**

- **Comparable:** R0–R4 se cumplen. Se publica el índice, P/C/V, la cobertura de cada ventana y el delta contra el periodo anterior.
- **Cobertura parcial:** R0 se cumple, R1 no. Se publica P con su etiqueta de días; C/V; no total, no flecha.
- **Sin evidencia reciente:** R2 no se cumple. Se publica C/V y la fecha de la última evidencia; P histórico fechado, nunca como «hoy»; no total.
- **Meta cambiada:** R4 no se cumple. Se publica la meta vigente, su versión y fecha; P si es comparable; C/V como cumplimiento; no total, no delta.
- **Sin base:** R3 no se cumple. Se publica lo que exista; el total no se inventa; un 0 de C/V no es un 0 de P.

**Los dos umbrales nuevos no están medidos.** El arnés demuestra que 2 días es el mínimo de la fórmula y que 23 días es demasiado; no demuestra que 4 y 14 sean los cortes correctos. Son decisiones de producto y se marcan como tales en §3.5.

### 3.3 Aplicación a los tres casos

#### 3.3.1 Evidencia de hace 23 días · 2026-11-01

| Regla | Resultado |
|---|---|
| R0 | Pasa: 2 ejercicios, 4 días recientes y 16 de base |
| R1 | Pasa: 4 ≥ 4 |
| R2 | **Falla**: el último día comparable es el 9 oct, 23 días antes |
| R3 | Pasa: P 50,00, C 25,00, V 25,00 |
| R4 | Pasa: una sola meta en el tramo |

**Lo que vería el usuario:**

> **Sin comparación reciente** · última evidencia comparable: 9 oct (hace 23 días)
> Cumplimiento de la meta: 25 % de los días · 25 % de las series
> El índice y la comparación de rendimiento se publicarán cuando haya una sesión comparable de los últimos 14 días.

Si se conserva un dato histórico, que sea **fechado**: «Último índice con evidencia: 70,00 (9 oct)», no el 40,00 del 11-01. El 40,00 es aritméticamente correcto, pero su P se apoya en series de hace más de tres semanas; publicarlo como estado actual es el ejemplo más claro de conclusión equivocada.

**Comparación pendiente:** P actual y total. Se habilita cuando exista al menos un día comparable con ≤ 14 días de antigüedad y se mantengan 2 días por ejercicio.

#### 3.3.2 Vuelta con dos días comparables · 2026-11-21

| Regla | Resultado |
|---|---|
| R0 | Pasa: 2 ejercicios, 2 días recientes y 8 de base |
| R1 | **Falla**: 2 días recientes < 4; la base tiene 8 |
| R2 | Pasa: último comparable 11-21 (0 días) |
| R3 | Pasa: P 27,08, C 12,50, V 25,00 |
| R4 | Pasa: una sola meta |

**Lo que vería el usuario:**

> **Vuelta en curso** · 2 de 4 días comparables
> Rendimiento: 27,08 (2 días, mínimo de la fórmula) · Cumplimiento: 12,50 de días · 25,00 de series
> El total y la comparación con antes de la pausa quedan pendientes: faltan 2 días comparables.

Se pueden mostrar las dos sesiones de vuelta (19 y 21 nov), sus cargas y sus series. El 23,13 no se publica como «evolución»: describe una vuelta en curso, no un retroceso. Tampoco se dibuja un delta contra el 70,00 del 9 oct; si se muestra, es una referencia fechada, no una flecha.

**Comparación pendiente:** total y delta contra el periodo anterior. Se habilitan cuando la ventana reciente llegue a 4 días comparables; con el ritmo de la vuelta, faltan dos días.

#### 3.3.3 Cambio de meta con las mismas series · 2026-11-22 (y el aviso del 11-11)

La fixture tiene 2 ejercicios y 12 días comparables por ventana (3 sesiones semanales × 4 semanas; el arnés no imprime esta cobertura, se deduce de la fixture). La última sesión es el 19 nov, 3 días antes.

| Regla | Resultado |
|---|---|
| R0 | Pasa: 2 ejercicios, 12 días por ventana |
| R1 | Pasa: 12 ≥ 4 en ambas |
| R2 | Pasa: 3 días |
| R3 | Pasa: P 50,00, C 85,71, V 72,00 |
| R4 | **Falla**: la base es 4/16; la reciente mezcla 4/16 y 3/9 |

**Lo que vería el usuario el 11-22:**

> **Meta v2 · 3 días / 9 series · desde el 9 nov** · Antes: 4 días / 16 series
> No comparable: cambió la meta.
> Rendimiento 50,00 · Cumplimiento 85,71 de días · 72,00 de series
> Con la meta actual, este periodo habría marcado 62,23 (recalculado, no histórico).

**Lo que vería el 11-11, con el cambio a mitad de semana:** la misma cabecera con «desde el 11 nov», el aviso «No comparable: cambió la meta» y el índice **57,19**, que todavía no se ha movido. El 11-17 la cifra pasa a **59,47**, pero el aviso y la ausencia de total siguen: lo que subió es C/V por la meta más baja, no el rendimiento (P sigue en 50,00).

**Comparación pendiente:** total y delta 57,19 → 62,23. No se publican como evolución. Se habilitan cuando las dos ventanas usen una sola versión: con el cambio del 11-09, la ventana base termina de salir de 4/16 el **2027-01-03**; con el cambio del 11-11, el **2027-01-05** (geometría de ventanas contiguas de 28 días; derivado, no comprobado por el arnés). Mientras tanto, el 62,23 solo puede aparecer como «con la meta actual» explícito, nunca como histórico.

### 3.4 Casos límite que la regla debe respetar

1. **Una sesión no es evidencia comparable.** El 11-19 hay una sesión y 0 días comparables; C y V se mueven (6,25 / 12,50), P y total no. El estado correcto es «vuelta iniciada», no «0 de evolución».
2. **La base perdida no es un cero.** El 11-02 queda 1 ejercicio / 2 días; el 11-15, 0 / 0. C y V pueden ser 0 y el total sigue sin publicarse. «Sin base» y «sin progreso» son estados distintos.
3. **Dos sesiones el mismo día cuentan un día.** Añadir 6 series el 11-21 sube V y el número de sesiones, no los días comparables.
4. **El 4 y el 14 son umbrales, no hechos.** El 11-01 pasa R1 con 4 días; si el producto exigiera 8, también fallaría por simetría. El 11-21 pasa R2 con 0 días; lo que lo frena es R1, no la frescura. Los cortes cambian qué se oculta, no la fórmula.
5. **El total nunca se inventa.** Sin P, C o V con base, no hay total; un componente ausente no es 0. `return_56` ya lo demuestra: C y V son 0 porque hay meta y no registros; P es hueco, no 0.
6. **La meta mezclada no se une con una línea.** Entre el 11-11 y el 11-17 el índice es 57,19 pero la meta ya cambió; la ficha no puede dibujar una flecha de mejora hacia 59,47. La marca de comparabilidad manda sobre la cifra.
7. **El coste de R4 es un hueco largo.** Con ventanas contiguas de 28 días, la base tarda 28 días más que la reciente en quedar toda con la meta nueva: unos 55 días desde el cambio. Es el precio de no comparar metas distintas. La alternativa —publicar el total con «meta mixta» o recalcularlo con la meta actual— es una decisión de producto, no una consecuencia de la fórmula.
8. **El 60/25/15 sigue intacto.** Ninguna regla cambia los pesos, los topes ni los mínimos de la fórmula; solo decide qué se publica y qué se etiqueta.

### 3.5 Decisiones para Sol

**Primero, la que bloquea las demás:**

1. **Aprobar el contrato de historial de metas y su restauración.** `goalHistory` append-only con `from` local, `setsPerWeek: null`, y restauración por unión en vez de reemplazo de `settings`. Sin esto, cualquier umbral de cobertura se aplicaría sobre una meta que no se puede fechar, y una copia antigua podría rebobinar la decisión.

**Después, los umbrales de producto:**

2. **Aprobar o cambiar R1 (4 días por ventana) y R2 (14 días de frescura).** Son los dos números que deciden si el 11-21 y el 11-01 publican total. También hay que decidir si P se muestra con 2 días (mínimo de la fórmula) o si se le exige el mismo 4.
3. **Decidir qué hacer con la meta cambiada:** aceptar ~55 días sin total comparable, publicar el total con una etiqueta «meta mixta» (más información, más riesgo de lectura como evolución) o mostrar solo un «con la meta actual» recalculado. La recomendación es ocultar el total/delta y ofrecer el what-if fechado.
4. **Decidir si `setsPerWeek` será una meta explícita o seguirá ausente.** Si se deriva del plan, hay que versionar también `goal`, `level`, `timeBudgetMin` y el catálogo; no se recomienda.
5. **Decidir si se guardan variante/equipo y masa corporal por serie.** Sin ellos, P solo puede comparar por `exerciseId` y no puede puntuar lastre/asistencia con honestidad; el contrato debe decir qué afirmación queda limitada.
6. **Versionar la fórmula.** Un índice guardado o mostrado hoy debe poder reproducirse mañana; sin `formulaVersion`, una copia antigua no explica un número viejo.

**Umbrales que Sol debe aprobar explícitamente:** 4 días por ventana, 14 días de frescura, la política de ~55 días con meta cambiada y si P se muestra con 2 días o se le exige 4. Los mínimos de 2 días por ejercicio y 2 ejercicios ya están en la fórmula y no son nuevos.

## 4. Verificación

| Comprobación | Resultado |
|---|---|
| `cd fitness-ecosystem && node scripts/evaluate-training-evolution.mjs` | exit `0`; **56 comprobaciones**, todas OK; Node `v26.8.1` · Windows `win32 x64` |
| `git diff --check fc7362b HEAD` | exit `0` |
| `git diff --stat fc7362b HEAD` | un solo archivo: este documento |
| Archivos de producto tocados | ninguno |

**Commit:** el de esta entrega (`git log -1`). La tarjeta es documental; no se tocó `progression.ts`, el store, la UI, el esquema ni los instaladores.

## 5. Límites

- **Datos sintéticos.** Las cifras vienen del arnés, no de un historial real ni de la UI.
- **Zona fija UTC−5.** El arnés fija el huso para reproducir la medianoche; producción debe usar `localDayKey()`, que lee la zona del equipo.
- **Replay por desplazamiento.** Las lecturas por fecha desplazan el registro completo; no releen un historial con reloj propio.
- **Cobertura no impresa en el caso de meta.** Los 12 días por ventana del 11-22 se deducen de la fixture (3 sesiones semanales × 4 semanas); el arnés no los imprime. Los ~55 días hasta una versión única se deducen de la geometría de las ventanas, no de una comprobación.
- **Umbrales sin calibrar.** 4 y 14 son propuestas de producto; el arnés solo demuestra que 2 es el mínimo de la fórmula y que 23 días es demasiado.
- **Datos ausentes.** `setsPerWeek`, historial de metas, variante/equipo, masa corporal por día, asistencia, `recordedAt` y versión de fórmula no existen en el producto; el contrato los registra como ausentes o condicionales, no los inventa.
- **Sin implementación.** No se probó almacenamiento, migración, restauración ni interfaz. Las rutas citadas corresponden a `fc7362b`.

## Decisión de integración de Sol · 2026-11-22

El próximo prototipo debe demostrar primero la restauración del historial de metas. Cada versión conserva su inicio inclusivo en día civil y su identificador. Una copia antigua sin historial deja intactas las versiones locales y no crea versiones retroactivas. Una meta de series desconocida se representa con null.

La unión se limita al historial de metas. El resto de Ajustes conserva la semántica actual de restauración. El prototipo debe comprobar idempotencia, el límite del día efectivo, copias antiguas y colisiones del mismo ID con distinto contenido o de distintas versiones con el mismo día. Una colisión debe quedar explícita para evitar que cambie en silencio la meta efectiva. Con este resultado se podrá decidir dónde persistir la colección y cómo actualizar la meta vigente.

Cuatro días comparables por ventana y catorce días de frescura son parámetros provisionales de evaluación. La espera cercana a 55 días tras cambiar de meta es una consecuencia del criterio estricto del simulador y queda por comparar con alternativas antes de publicarla. Por ahora continúa la comparación observada por ejercicio y la actividad registrada. El 60/25/15 queda en el simulador.

## Revisión del prototipo · 2026-11-23

La unión conserva la versión local cuando la copia contradice su identificador y devuelve todas las variantes en el conflicto. Si el identificador existe solo en la copia y aparece con contenidos incompatibles, el prototipo lo deja fuera del historial reconciliado y devuelve las variantes para revisión. Un cambio de fecha bajo el mismo ID es una contradicción aunque las dos cifras sean iguales. Dos identificadores distintos con metas incompatibles desde el mismo día se conservan y la lectura queda en conflicto hasta que rija otra versión válida.

Para el siguiente ensayo, el resultado de la restauración debe llevar los conflictos al llamador. Se probará la transacción con IndexedDB de prueba antes de activar el historial en Ajustes. Quedan por decidir la corrección intencional dentro del mismo día, la escritura desde onboarding, Ajustes y MCP, y el formato de persistencia. Las metas preexistentes sin fecha siguen sin vigencia conocida. El índice sigue en simulación.
