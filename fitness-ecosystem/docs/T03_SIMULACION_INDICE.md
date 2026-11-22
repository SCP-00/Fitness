# T03 · Simulación del índice de evolución

**Estado:** entrega de evaluación. No modifica motores, store ni interfaz. La fórmula que se simula es la [propuesta de Sol](T03-1B_PROPUESTA_SOL_INDICE.md) (`bf56324`), implementada como candidata en un arnés de datos sintéticos y contrastada con los pares comparables del informe previo (`06522dd`, rama `freebuff/t03-1b-indice-evolucion`, `docs/T03-1B_INDICE_EVOLUCION.md` en ese worktree).

**Base:** `0a95e26` · rama `freebuff/t03-datos-verificacion` · worktree `worktrees/t03-datos-verificacion`.

**Validación del candidato:** `53219ce` · rama `freebuff/t03-validacion-candidato` · worktree `worktrees/t03-validacion-candidato`. Añade los bloques §10 y §11 y siete comprobaciones; el resto del informe se conserva tal como se entregó en `b75d35f`.

**Validación del índice sobre el candidato unificado:** `0894d8d` · rama `codebuff/t03-indice-validacion` · worktree `worktrees/t03-indice-validacion`. Añade los bloques §13 y §14, dos escenarios y once comprobaciones adicionales; §0–§12 se conservan sin cambios de cifras.

**Cobertura y vigencia de la meta:** `ccc63d5` · rama `codebuff/t03-indice-cobertura` · worktree `worktrees/t03-indice-cobertura`. Extiende §13 con la cobertura por ventana y las dos sesiones del mismo día, añade el cambio de meta a mitad de semana en §14 y el bloque §15 de estados para la interfaz. Seis comprobaciones nuevas; las 50 anteriores se conservan con las mismas cifras.

**Comando:**

```bash
cd fitness-ecosystem
node scripts/evaluate-training-evolution.mjs
```

**Resultado:** 56 comprobaciones, exit `0` sobre `ccc63d5` (31 escenarios + la lectura UTC + 24 comprobaciones adicionales). Todos reproducen el valor esperado; los que no lo hacían al primer intento eran errores de la expectativa, no del arnés, y quedaron corregidos antes de esta entrega.

## 0. Lo que hay que saber antes de leer la tabla

1. **El índice funciona como número, pero no distingue solo rendimiento.** El 60 % de P se diluye con C y V: un atleta estable con adherencia perfecta marca 70, y +50 % de carga en dos ejercicios satura en 100. Es un índice de *evolución del entrenamiento registrado*, no una nota de fuerza.
2. **La doble progresión normal no se ve.** Banca 60 kg × 8 → 62,5 kg × 7 no tiene ni reps ni carga comunes: el ejercicio se excluye. Es el fallo más serio de la especificación.
3. **V necesita una meta de series que el producto no tiene.** Hoy `lib/volume-target.ts` define bandas por familia muscular, no un objetivo semanal total. Sin ese contrato, V queda en hueco.
4. **Lastre y asistencia no son representables con `TLSet`.** El arnés usa campos de evaluación (`assistanceKg`, `bodyMassByDay`); el mismo +2,5 kg de lastre puntúa +2,78 % con masa corporal conocida y +25 % topado a +10 % sin ella. La diferencia no es cosmética: cambia el índice 13 puntos.
5. **Bajar la meta sube el índice sin entrenar más.** Con el mismo registro, pasar de 4 días/16 series a 3/9 sube de 57,19 a 70 (+12,81). El número mide cumplimiento relativo, y así debe explicarse.
6. **El día local no es opcional.** Un set a las 23:30 en UTC−5 cambia de ventana si se recorta el ISO en UTC: P pasa de 50 a hueco.
7. **La cobertura manda.** La banca con 2 días recientes puntúa; con 1 día se excluye. P baja de 65,28 a 62,50 y la lista de excluidos cambia. Sin mostrar qué ejercicios entran, el usuario no puede explicar el número.
8. **P no detecta una pausa.** El 2026-11-01, con 23 días sin una sola serie, P sigue en 50 y el total se publica en 40; la base comparable desaparece el 11-02 y el total no vuelve hasta el 11-21 (23,13). El número tiene que decir de qué fecha es la evidencia.
9. **El cambio de meta llega con retraso.** Un bloque se juzga con la meta vigente al **inicio** del bloque: un cambio que rige el 11-09 no mueve el índice hasta el 11-15, y uno que rige el miércoles 11-11 no lo mueve hasta el 11-17, aunque ya esté marcado como no comparable desde el día de vigencia.
10. **La cobertura no es simétrica.** El 2026-11-01 P compara **4 días** comparables recientes con **16** de la base, y el día más nuevo de esa evidencia es el 2026-10-09, 23 días atrás. P se publica igual; sin las dos cifras, el 40 del total parece una medición de hoy.
11. **Un día es un día, por muchas sesiones que tenga.** Dos sesiones el 2026-11-21 añaden 6 series y una sesión, pero los días comparables siguen en 2: la app puede mostrar el trabajo extra, no una segunda jornada de evidencia.

## 1. Qué se simuló y con qué reglas

Ventanas contiguas de 28 días cerrados, con `t = 2026-11-22`:

| Ventana | Desde | Hasta |
|---|---|---|
| Reciente | 2026-10-26 | 2026-11-22 |
| Base | 2026-09-28 | 2026-10-25 |

El arnés fija **UTC−5** para que los casos de medianoche sean reproducibles en cualquier máquina. Producción debe usar `localDayKey()` de `traininglab/apps/desktop/src/lib/day.ts`, que lee la zona del equipo; el arnés imprime el contraste local/UTC en el caso `midnight_utc`.

Decisiones de implementación, todas visibles en el código:

| Regla | Implementación |
|---|---|
| Filtro | Excluye `warmup`, deduplica por `set.id` (gana la primera copia) y descarta filas sin carga, reps ni duración. |
| Modos | `loaded`, `bodyweight`, `loaded_bodyweight` (lastre), `assisted`, `timed`, declarados por ejercicio en la fixture de evaluación. |
| Ancla P | Carga fija o reps fijas, elegida por cobertura (primero el menor número de días de las dos ventanas, después el total, desempate estable: reps fijas y luego el ancla menor). Exige 2 días por ventana. |
| Delta | Reps fijas: carga reciente / carga base − 1. Carga fija: `(1 + reps/30)` de Epley, igual que `epleyOneRm`. Peso corporal: reps recientes / reps base − 1. Topado a ±10 % por ejercicio. |
| P | `50 + 50 × media(deltas topados) / 0,10`; exige 2 ejercicios comparables. |
| C | Cuatro bloques de 7 días en la ventana reciente. `D_j` = días locales con al menos una serie de trabajo; `Q_j` = días/semana del plan vigente al inicio del bloque. `C = 100 × Σ min(D_j,Q_j) / Σ Q_j`. |
| V | `S_j` = series de trabajo del bloque; `U_j` = meta de series/semana vigente al inicio del bloque. `V = 100 × Σ min(S_j,U_j) / Σ U_j`. |
| Total | `I = 0,60 P + 0,25 C + 0,15 V` solo si los tres componentes tienen base; si falta uno, no se publica total. |
| Sin meta | C y V quedan `null`; P sigue visible. |

Los campos `assistanceKg` y `bodyMassByDay` son **solo de evaluación**: `TLSet` no los tiene. El informe los usa para medir el hueco, no para proponer que se guarden sin contrato.

## 2. Resultados

| Caso | P | C | V | Índice | Veredicto |
|---|---:|---:|---:|---:|---|
| `base` · banca +2,5 kg × 8; sentadilla 100 kg × 10 → 12 | 72,92 | 100 | 100 | 83,75 | OK |
| `bench_2_5` · solo banca +2,5 kg; sentadilla estable | 60,42 | 100 | 100 | 76,25 | OK |
| `two_reps` · dos reps extra a 100 kg; banca estable | 62,50 | 100 | 100 | 77,50 | OK |
| `sets_below` · 3 series idénticas, meta 24/semana | 50,00 | 100 | 50,00 | 62,50 | OK |
| `sets_below_3to5` · 3 → 5 series idénticas, meta 24 | 50,00 | 100 | 83,33 | 67,50 | OK |
| `sets_above_same` · 5 → 5 series idénticas, meta 12 | 50,00 | 100 | 100 | 70,00 | OK |
| `sets_above_change` · 3 → 5 series idénticas, meta 12 | 50,00 | 100 | 100 | 70,00 | OK |
| `double_session` · segunda sesión el mismo día con 4 series nuevas | 72,92 | 100 | 85,00 | 81,50 | OK |
| `pause_week` · una semana sin registrar | 72,92 | 75,00 | 75,00 | 73,75 | OK |
| `return_28` · vuelta tras 28 días, una sesión hoy | — | 6,25 | 12,50 | — | OK |
| `return_56` · sin registros en la ventana reciente | — | 0 | 0 | — | OK |
| `pause_40_return` · 40 días sin registrar; vuelta 55/60 kg y 90/100 kg | 27,08 | 12,50 | 25,00 | 23,13 | OK |
| `goal_change` · meta 4/16 → 5/24 desde 2026-11-09 | 72,92 | 88,89 | 80,00 | 77,97 | OK |
| `late_move` · sesión de 2026-11-19 movida a 2026-10-20, mismos IDs | 72,92 | 93,75 | 93,75 | 81,25 | OK |
| `dedupe` · series y sesiones duplicadas con el mismo ID | 72,92 | 100 | 100 | 83,75 | OK |
| `midnight_local` · 23:30 en UTC−5 | 50,00 | — | — | — | OK |
| `body_modes` · dominadas, asistencia y lastre con 80 kg de masa | 78,47 | 100 | 100 | 87,08 | OK |
| `lastre_no_mass` · fondos +10 → +12,5 kg sin masa corporal | 66,67 | 100 | 100 | 80,00 | OK |
| `body_mass_change` · dominadas 10 → 12 con 78 → 82 kg | 50,00 | 100 | 100 | 70,00 | OK |
| `no_common_anchor` · banca 60 kg × 8 → 62,5 kg × 7 | — | 100 | 100 | — | OK |
| `goal_lowered_before` · meta 4/16 con 3 días y 9 series | 50,00 | 75,00 | 56,25 | 57,19 | OK |
| `goal_lowered` · la misma persona con meta 3/9 | 50,00 | 100 | 100 | 70,00 | OK |
| `goal_lowered_versioned` · meta 4/16 hasta 11-01 y 3/9 desde 11-02 | 50,00 | 92,31 | 83,72 | 65,64 | OK |
| `goal_change_same_log` · meta 4/16 → 3/9 desde 11-09, mismo registro | 50,00 | 85,71 | 72,00 | 62,23 | OK |
| `partial_2days` · banca con 2 días recientes | 65,28 | 100 | 75,00 | 75,42 | OK |
| `partial_1day` · banca con 1 día reciente | 62,50 | 100 | 70,83 | 73,13 | OK |
| `no_goal` · sin plan de días ni de series | 72,92 | — | — | — | OK |
| `extreme` · +50 % en banca y sentadilla | 100 | 100 | 100 | 100 | OK |
| `timed` · plancha 40 → 46 s junto a banca y sentadilla | 72,92 | 100 | 100 | 83,75 | OK |
| `effort` · mismo trabajo, D en la base y F en la reciente | 50,00 | 100 | 100 | 70,00 | OK |
| `one_exercise` · un solo ejercicio comparable | — | 25,00 | 100 | — | OK |
| `midnight_utc` · la misma noche recortando el ISO en UTC | — | — | — | — | OK |

Detalle de los casos que más información aportan:

- **`base`** reproduce el ejemplo de la propuesta: banca +4,1667 %, sentadilla +5 %, media +4,5833 %, P = 72,9167. Con C = V = 100, I = 83,75.
- **`sets_below_3to5`**: P queda clavado en 50; el índice sube 5 puntos solo porque V pasa de 50 a 83,33. **`sets_above_change`**: mismo cambio con la meta ya cubierta y el índice no se mueve (70 → 70, 0,00). La condición «pasar de tres a cinco series idénticas no sube el índice» se cumple cuando la meta ya está satisfecha; por debajo de la meta sí sube, y es volumen, no rendimiento.
- **`double_session`**: C cuenta el día una vez; V cuenta las 4 series nuevas una vez y pasa de 80 a 85. El índice sube 0,75, no el doble.
- **`pause_week`**: P intacto (72,92); C y V bajan a 75 y el índice cae 10 puntos. Una pausa se castiga por continuidad, no por rendimiento.
- **`late_move`**: el total de series no cambia, pero la ventana reciente pierde 4 series y un día: C y V bajan a 93,75 y el índice cae de 83,75 a 81,25. Recomputar solo las ventanas afectadas es correcto; el usuario necesita la explicación.
- **`midnight_local` vs `midnight_utc`**: con la zona local, P = 50 (2 días por ventana). Recortando el ISO en UTC, el set de las 23:30 del 25 de octubre cae en la base como 26 de octubre, la base se queda con un día y P pasa a hueco.
- **`body_modes` vs `lastre_no_mass`**: el mismo lastre de fondos (+2,5 kg) puntúa +2,78 % con masa corporal conocida y +25 % topado a +10 % sin ella. El arnés marca el segundo como «solo lastre añadido: falta masa corporal», pero el número ya cambió.

## 3. Casos obligatorios de la orden

| Caso pedido | Escenario | Resultado |
|---|---|---|
| Banca +2,5 kg a 8 reps | `base`, `bench_2_5` | +4,17 % por ejercicio; P 60,42–72,92 |
| Dos reps extra a la misma carga | `two_reps` | +5 % por Epley; P 62,50 |
| Series idénticas 3 → 5 por debajo y encima de la meta | `sets_below_3to5`, `sets_above_change` | P 50 en ambos; I 67,50 vs 70,00 (solo V) |
| Dos sesiones en un día | `double_session` | C 100 sin cambio; V 80 → 85 una sola vez |
| Semana de pausa | `pause_week` | P intacto; C/V 75; I −10 |
| Vuelta tras 28 y 56 días | `return_28`, `return_56` | P hueco; C/V 6,25/12,50 y 0/0; sin total |
| 40 días sin registro y vuelta gradual | `pause_40_return` + §13 | P 50 el 11-01 con 23 días sin registrar; sin total 11-02 → 11-20; vuelve el 11-21 a 23,13 |
| Cambio de meta con las mismas sesiones y series | `goal_change_same_log` + §14 | P 50 en las cinco fechas; I 57,19 → 62,23 sin tocar una serie |
| Meta modificada | `goal_change`, `goal_lowered*` | C 88,89 y V 80 al subirla; I 57,19 → 70 al bajarla |
| Entrenamiento tardío movido con mismo ID | `late_move` | Sin series nuevas; I 83,75 → 81,25 |
| Desduplicación | `dedupe` | Idéntico a `base` |
| Día local cerca de medianoche | `midnight_local`, `midnight_utc` | P 50 local; P hueco en UTC |
| Peso corporal / lastre / asistencia | `body_modes`, `lastre_no_mass`, `body_mass_change` | Topes y exclusiones documentados abajo |
| Cobertura parcial | `partial_2days`, `partial_1day` | P 65,28 vs 62,50; banca excluida con 1 día |
| Ausencia de objetivo | `no_goal` | P visible; C/V sin base; sin total |
| Coberturas cambiantes | `partial_*`, `late_move` | El agregado y la lista de excluidos cambian |
| Casos extremos, pesos y topes | `extreme`, sensibilidad | +50 % satura en P = 100; pesos 60/25/15 |
| Volumen, esfuerzo, rendimiento e índice | `sets_*`, `effort`, `base` | Tabla en §6 |

## 4. Fallos y casos engañosos

### F1 · La doble progresión normal no tiene ancla (alto)

`no_common_anchor`: banca 60 kg × 8 → 62,5 kg × 7. No hay reps comunes ni carga común, así que el ejercicio se excluye. Con la sentadilla estable, P no alcanza dos ejercicios y queda en hueco; C y V siguen en 100 y el índice no se publica.

Es el patrón más habitual de progresión (subir un poco el peso y bajar una repetición). La propuesta solo contempla «misma carga a reps iguales» o «misma carga con reps comparadas por Epley»; ninguna de las dos cubre este caso.

**Propuesta para Sol:** añadir un ancla de rango (misma carga, reps dentro de ±2) o comparar e1RM de Epley cuando no hay ancla exacta, dejando el método visible en el detalle. Mientras no se decida, el ejercicio debe aparecer como «sin comparación directa», no desaparecer.

### F2 · Lastre y asistencia no son representables con `TLSet` (alto)

`TLSet` tiene `weight`, `reps`, `durationSec`, `rpe`, `effort` y `warmup`; **no tiene** masa corporal por día, lastre separado de la carga externa, asistencia ni variante/equipo. El arnés solo puede simular esos modos con campos de evaluación.

La diferencia medida es grande:

| Cambio | Con masa corporal | Sin masa corporal |
|---|---:|---:|
| Fondos +10 → +12,5 kg a 8 reps | +2,78 % (carga efectiva 90 → 92,5) | +25 % → topado +10 % (solo lastre) |

Sin el dato, el índice premia un salto que puede ser solo un cambio de cuerpo o de lastre. Además, `TLSet` no distingue una dominada con lastre de un press con barra: ambos son `weight > 0`.

**Propuesta para Sol:** antes de puntuar lastre/asistencia, exigir masa corporal contemporánea y un campo de modo/variante; si faltan, mostrar reps o lastre por separado sin puntuar. No deducir asistencia de un peso vacío.

### F3 · V exige una meta de series que el producto no tiene (alto)

El plan define `daysPerWeek` (4 por defecto) y `timeBudgetMin`, pero no un objetivo semanal total de series. `lib/volume-target.ts` tiene bandas **por familia muscular** (12–20, tríceps 12–24), no un `U_j` global.

Sin meta, `no_goal` deja V y C en hueco y el índice no se publica aunque P = 72,92. Con meta, el número depende de cómo se derive `U_j`: suma de series prescritas del plan semanal, bandas por familia agregadas o un objetivo explícito nuevo.

**Propuesta para Sol:** decidir la fuente de `U_j` y versionarla. Si se usa la prescripción del plan, documentar que una semana de descarga baja la meta y por tanto sube V con el mismo entrenamiento.

### F4 · Bajar la meta sube el índice sin entrenar más (alto, engañoso)

`goal_lowered_before` → `goal_lowered`: la misma persona, con las mismas 3 sesiones y 9 series, pasa de 57,19 a 70 (+12,81) solo por cambiar la meta de 4/16 a 3/9. La dirección contraria ya se ve en `goal_change`: subir la meta de 4/16 a 5/24 con el mismo entrenamiento baja el índice de 83,75 a 77,97.

No es un error de la fórmula: C y V miden cumplimiento. Pero el titular «tu evolución subió 13 puntos» sería falso.

**Propuesta para Sol:** mostrar siempre meta y versión junto al número; separar «cumplimiento» de «rendimiento» en la ficha; no comparar puntos históricos calculados con metas distintas sin una marca visible.

### F5 · La cobertura cambia el agregado y puede ocultar una mejora (medio)

`partial_2days`: banca con 2 días recientes → P 65,28. `partial_1day`: banca con 1 día → excluida, P 62,50, índice 73,13. El ejercicio mejoró +4,17 % en ambos casos; el índice baja 2,29 puntos por cobertura.

`one_exercise`: un solo ejercicio comparable tiene 4 días por ventana y +4,17 %, pero P exige 2 ejercicios: P hueco, C 25, V 100, índice hueco. El detalle sí muestra la mejora.

**Propuesta para Sol:** la ficha debe listar ejercicios incluidos y excluidos con el motivo y los días; el estado «datos insuficientes» no puede parecer «sin progreso».

### F6 · El trabajo cronometrado queda fuera de P (medio)

`timed`: plancha 40 → 46 s (+15 %) junto a banca y sentadilla. P no cambia (72,92) y el índice tampoco (83,75); la plancha se informa como descriptiva. La propuesta lo permite («componente descriptivo inicial con unidades propias»), pero no dice dónde vive ni cuándo se calibra.

**Propuesta para Sol:** definir una tarjeta descriptiva estable (segundos, fecha, mejor marca) y no prometer que entrará en P hasta tener sesiones emparejadas.

### F7 · El cambio de peso corporal excluye el ejercicio de peso corporal (medio)

`body_mass_change`: dominadas 10 → 12 con masa 78 → 82 kg (+5,1 %). El ejercicio se excluye porque compara reps de otro cuerpo; P queda en 50 con banca y sentadilla estables. Es honesto, pero la mejora desaparece del índice sin explicación en el total.

**Propuesta para Sol:** mantener la exclusión y mostrar las reps y la masa en la ficha; decidir si una variante con lastre o un cociente reps/masa puede entrar como comparación secundaria.

### F8 · El día local cambia la ventana (medio)

`midnight_local` (P 50) frente a `midnight_utc` (P hueco). El set de 2026-10-25 23:30 en UTC−5 se va a la base si se recorta el ISO en UTC y deja la base con un solo día.

**Propuesta para Sol:** usar `localDayKey()` en todas las agregaciones y probar el cambio de zona en la suite; los imports ya escriben mediodía local, pero los sets nuevos se guardan como instantes UTC.

### F9 · Mover una sesión cambia el índice aunque el entrenamiento sea el mismo (medio)

`late_move`: la sesión del 19 de noviembre se mueve al 20 de octubre con los mismos IDs. No se duplica nada (128 series antes y después), pero C y V bajan a 93,75 y el índice cae 2,5 puntos porque la ventana reciente pierde un día y 4 series.

Es el comportamiento correcto de ventanas móviles; el riesgo es de lectura. **Propuesta:** al editar la fecha, mostrar qué puntos se recalculan y mantener el ID; no prometer que «no cambia nada».

### F10 · El índice se satura (bajo)

`extreme`: +50 % en banca y sentadilla → cada delta se topa a +10 %, P = 100 e I = 100. Un atleta que mejora muchísimo no se distingue de uno que mejora exactamente +10 % en todos los ejercicios. El tope es deliberado; conviene que la ficha muestre los deltas originales (el arnés los conserva).

### F11 · C y V pueden ser 0, P no (bajo, pero importante para la UI)

`return_56`: sin registros recientes, C = 0 y V = 0 porque hay meta; P es hueco, no 0, porque no hay evidencia comparable. `return_28`: C 6,25, V 12,50, P hueco. La distinción es correcta y debe sobrevivir a la interfaz: un 0 en P sería una afirmación falsa.

### F12 · El esfuerzo no mueve el número (confirmación, no fallo)

`effort`: mismo trabajo con D en la base y F en la reciente → P 50, V 100, I 70, idéntico a la versión sin marcas. La propuesta dice que el esfuerzo es contexto de V1 y que no se premia buscar el fallo; se cumple. Queda pendiente decidir si la ficha lo muestra como texto y si alguna vez se calibrará con sesiones emparejadas.

## 5. Contraste con pares comparables (alternativa A)

Reimplementación del informe `06522dd` sobre las mismas fixtures: misma carga a reps iguales, fallback a reps fijas; +0,5 pp por `F → D` con trabajo idéntico; delta topado ±10 %; peso `min(3, días recientes)` (0,5 en peso corporal).

| Caso | 60/25/15 (P) | Pares comparables | Diferencia |
|---|---:|---:|---:|
| `base` | 72,92 | 72,92 | 0,00 |
| `partial_1day` | 62,50 (banca excluida) | 63,69 (banca incluida, peso 1) | +1,19 |
| `body_modes` | 78,47 | 60,26 | −18,21 |
| `timed` | 72,92 | 72,92 | 0,00 |

Lo que enseña el contraste:

- En el caso canónico ambas fórmulas coinciden; la diferencia no está en la aritmética del delta, sino en **qué ejercicios entran y cuánto pesan**.
- En `partial_1day`, los pares aceptan un día y lo ponderan con 1; el 60/25/15 lo excluye. Los pares suben 1,19 puntos con la misma evidencia. Es una decisión de producto, no de matemáticas.
- En `body_modes`, los pares ponderan el peso corporal con 0,5 y la banca estable con 3: la mejora de dominadas (+10 % topado) pesa poco y el resultado cae a 60,26 frente a 78,47. En el registro real del dueño, donde dominadas y fondos son gran parte del trabajo, esa ponderación haría el índice casi ciego a su progreso más frecuente.
- La ventaja de los pares es su honestidad con la cobertura: nunca compara un día con dos sin decirlo.

**Recomendación para Sol, no decisión:** conservar el 60/25/15 como titular legible y llevar a P las reglas de comparabilidad de los pares (excluir lo que no tiene ancla, listar incluidos/excluidos, no ponderar a la baja el peso corporal sin una razón explícita), más el fallback de doble progresión de F1. No adoptar hoy la ponderación 0,5 para peso corporal: el caso `body_modes` muestra que castiga el trabajo más frecuente del dueño.

## 6. Volumen, esfuerzo, rendimiento e índice

| Escenario | Qué cambió | P | V | Índice | Lectura |
|---|---|---:|---:|---:|---|
| `base` | +2,5 kg y +2 reps | 72,92 | 100 | 83,75 | Rendimiento real con la meta cubierta |
| `sets_below_3to5` | 3 → 5 series idénticas, meta 24 | 50,00 | 83,33 | 67,50 | Volumen bajo la meta: +5 puntos, P intacto |
| `sets_above_change` | 3 → 5 series idénticas, meta 12 | 50,00 | 100 | 70,00 | Meta saturada: 0,00 puntos por las series extra |
| `effort` | D → F sin mover carga ni reps | 50,00 | 100 | 70,00 | Esfuerzo sin rendimiento: 0,00 |
| `pause_week` | Una semana sin entrenar | 72,92 | 75,00 | 73,75 | El castigo es de continuidad, no de P |
| `goal_lowered` | Bajar la meta, mismo registro | 50,00 | 100 | 70,00 | Cumplimiento, no evolución física |

## 7. Sensibilidad de los pesos y topes

| P | C | V | Índice |
|---:|---:|---:|---:|
| 50 | 100 | 100 | 70,00 |
| 75 | 100 | 100 | 85,00 |
| 100 | 100 | 100 | 100,00 |
| 100 | 50 | 100 | 87,50 |
| 100 | 100 | 50 | 92,50 |
| 100 | 0 | 0 | 60,00 |
| 0 | 0 | 0 | 0,00 |

- P manda: 60 % del total. Un atleta estable con adherencia perfecta vive en 70; para pasar de 70 necesita mover carga o reps.
- C y V juntos pesan 40 %: una persona que no registra nada pero mejora muchísimo en dos ejercicios puede llegar a 60; una que registra perfecto sin mejorar, a 70. El índice no es una nota de fuerza.
- El tope ±10 % por ejercicio hace que +10 % y +50 % den el mismo P. Conservar los deltas originales es obligatorio para que la ficha explique el cambio.
- C y V se saturan por bloque: entrenar de más una semana no rellena las otras. `double_session` lo confirma (C 100, V 85 una sola vez).

## 8. Decisiones que quedan para Sol

1. **Ancla de P:** añadir rango o e1RM para la doble progresión (F1) o aceptar el hueco y explicarlo.
2. **Metas de C y V:** fuente de `Q_j`/`U_j`, versión y fecha; qué pasa en semana de descarga (F3).
3. **Lastre y asistencia:** campos necesarios (modo/variante, masa corporal, asistencia) y regla de exclusión si faltan (F2).
4. **Peso corporal:** mantener la exclusión por cambio de masa y decidir si se muestra aparte (F7).
5. **Trabajo cronometrado:** tarjeta descriptiva y condición para entrar en P (F6).
6. **Cobertura:** mínimo de 2 días/2 ejercicios y lista visible de incluidos/excluidos (F5).
7. **Lectura del número:** meta y versión junto al índice; separar cumplimiento de rendimiento (F4).
8. **Ventanas móviles:** copy y recálculo al mover una fecha (F9).

Ninguna de estas decisiones se implementó. El arnés es de evaluación y no toca `progression.ts`, `records.ts`, el store ni la UI.

## 9. Verificación

| Comprobación | Resultado |
|---|---|
| `node scripts/evaluate-training-evolution.mjs` | exit `0`; 29 comprobaciones, todas OK |
| Node | `v26.8.1` |
| `git diff --check 0a95e26 HEAD` | ver commit de la entrega |
| Archivos tocados | `fitness-ecosystem/docs/T03_SIMULACION_INDICE.md`, `fitness-ecosystem/scripts/evaluate-training-evolution.mjs`, relevo |

**Límites:** datos sintéticos; zona fija UTC−5; los modos de peso corporal, lastre y asistencia usan campos que el producto no tiene; los goals son un contrato candidato, no el plan actual; no se probó contra un historial real ni contra la UI. Las cifras describen la fórmula, no el comportamiento de la app.

## 10. Meta rebajada · vigencia y lectura (validación de `53219ce`)

El arnés ya medía los extremos: `goal_lowered_before` (meta 4/16) daba 57,19 y `goal_lowered` (meta 3/9 en todo el periodo) daba 70,00 sobre el mismo registro. Faltaba el caso realista: **una meta no se reescribe hacia atrás; rige desde su fecha de vigencia**.

`goal_lowered_versioned` usa el mismo registro de 3 días y 9 series por semana, con 4/16 vigente hasta el 2026-11-01 y 3/9 desde el 2026-11-02. El bloque 10-26 → 11-01 conserva la meta vieja; los tres bloques siguientes usan la nueva.

| Lectura del mismo registro | P | C | V | Índice |
|---|---:|---:|---:|---:|
| Meta 4/16 en todo el periodo (`goal_lowered_before`) | 50,00 | 75,00 | 56,25 | 57,19 |
| 4/16 hasta 11-01 y 3/9 desde 11-02 (`goal_lowered_versioned`) | 50,00 | 92,31 | 83,72 | 65,64 |
| Meta 3/9 en todo el periodo (`goal_lowered`) | 50,00 | 100 | 100 | 70,00 |

Tres consecuencias:

1. **P no se mueve.** El rendimiento medido es idéntico en las tres lecturas; los 12,81 puntos que separan 57,19 de 70,00 son C y V.
2. **La vigencia reparte el efecto.** 65,64 no es un número «más justo»: es lo que sale cuando un bloque de la ventana se juzga con una meta y tres con otra. Sin verlo, el usuario no puede explicar el número.
3. **Dos ventanas con metas distintas no son comparables como evolución.** `goalComparison()` marca `changed` cuando base y reciente no comparten una única versión; aquí la base es `4/16` y la reciente es `4/16 → 3/9`.

Cómo mostrarlo sin atribuirlo a una mejora del rendimiento:

- **Cabecera del índice:** `Meta v2 · 3 días / 9 series · desde 2026-11-02`; al abrir, `Antes: 4 días / 16 series`.
- **Cambio dentro de la ventana:** `El objetivo cambió el 2 nov. El índice usa la meta vigente en cada semana.`
- **Delta contra el periodo anterior:** se sustituye por `No comparable: cambió la meta`. Nunca `+12,81` ni «tu evolución subió».
- **Gráfico:** la línea se parte en la fecha de vigencia (punto hueco) y no se dibuja una flecha de mejora entre versiones distintas.
- **Etiquetas:** C y V se llaman `Cumplimiento de la meta`; solo P puede etiquetarse como rendimiento, porque es el único componente que no depende del objetivo.
- **Si se quiere comparar de verdad:** recalcular el periodo entero con una sola versión y decirlo (`Con la meta actual, este periodo habría marcado 70,00`).

Comprobaciones añadidas: `meta_p_igual` (P = 50 en las tres lecturas), `meta_orden` (57,19 < 65,64 < 70,00) y `meta_cambio_marcado` (la vigencia distinta entre ventanas se detecta).

## 11. Doble progresión · ancla directa frente a 1RM estimado (validación de `53219ce`)

`no_common_anchor` sigue siendo el fallo F1: banca 60 kg × 8 → 62,5 kg × 7 no tiene reps ni carga comunes, el ejercicio se excluye y P queda en hueco. El arnés añade una lectura candidata, **solo de evaluación**, para separar lo que la app puede afirmar de lo que no:

- **e1RM de Epley** sobre la mejor serie de cada ventana: 76,00 kg (60 × 8) → 77,08 kg (62,5 × 7), **+1,43 %**.
- **Umbral de una repetición:** `1/(30 + reps base)` = 1/38 = **2,63 %**. Es el cambio más pequeño que Epley puede distinguir de haber contado una repetición más; por debajo, el dato no es evidencia.

| Base | Reciente | e1RM base → reciente | Δ | Umbral | Lectura | P |
|---|---|---:|---:|---:|---|---:|
| 60 × 8 | 62,5 × 7 | 76,00 → 77,08 | +1,43 % | 2,63 % | Sin comparación directa | — |
| 60 × 8 | 67,5 × 6 | 76,00 → 81,00 | +6,58 % | 2,63 % | Mejora estimada | 66,45 |
| 60 × 8 | 70 × 6 | 76,00 → 84,00 | +10,53 % → topado 10 % | 2,63 % | Mejora estimada, con tope | 75,00 |
| 100 × 10 | 100 × 10 | 133,33 → 133,33 | 0 % | — | Estable (control) | 50,00 |

Qué puede afirmar la app, en orden de fuerza:

1. **Hecho, siempre:** `Subiste 2,5 kg y bajaste una repetición`, con las dos series, sus IDs y su sesión. No depende de ninguna fórmula.
2. **Estimación, solo si |Δ| ≥ umbral:** `Rendimiento estimado +6,6 % (1RM Epley, no una marca medida)`. Nunca `récord` ni `mejoraste` sin esa etiqueta.
3. **Sin comparación directa, si no hay ancla y |Δ| < umbral:** la tarjeta muestra las dos sesiones, la estimación con su margen y el motivo (`Cambió la carga y las repeticiones; la diferencia del 1,4 % es menor que una repetición, 2,6 %`). El ejercicio no desaparece ni entra en P.

Lo que la app **no** puede afirmar con 60 × 8 → 62,5 × 7: que haya mejora demostrable. El e1RM sube 1,08 kg, pero el mismo cálculo produce un salto mayor (+2,63 %) si la base se cuenta con una repetición de más. Tampoco puede llamar récord a un e1RM: es un modelo, no una medición.

**Control de series idénticas.** `sets_above_change` (3 → 5 series idénticas con la meta ya cubierta) mantiene P 50 e índice 70,00; `sets_below_3to5` mantiene P 50 y solo mueve V (50 → 83,33, índice 67,50). Añadir series idénticas no cambia el rendimiento.

**Estado actual de la UI.** `ProgressPerformanceCard` agrupa por `exerciseId` y número exacto de repeticiones; 62,5 × 7 aparece en «Sin par · no comparable». Es honesto, pero no explica el motivo ni ofrece la estimación con su margen. La propuesta de copy de arriba cubre ese hueco sin cambiar la fórmula.

Comprobaciones añadidas: `doble_progresion_directa_falta` (P en hueco), `doble_progresion_sin_comparacion` (+1,43 % < 2,63 %), `doble_progresion_estimada` (+6,58 % → P 66,45) y `series_control` (P 50 en los dos casos de 3 → 5 series).

## 12. Verificación de la validación

| Comprobación | Resultado |
|---|---|
| `node scripts/evaluate-training-evolution.mjs` sobre `53219ce` | exit `0`; 37 comprobaciones, todas OK |
| Node | `v26.8.1` · Windows `win32 x64` |
| `git diff --check` | ver el commit de este bloque |
| Archivos | `scripts/evaluate-training-evolution.mjs`, este informe |

## 13. Pausa de 40 días y vuelta gradual (validación de `0894d8d`)

Escenario `pause_40_return`. Catorce semanas de historial desde 2026-07-06: banca 3 × 8 a 60 kg (lunes y jueves) y sentadilla 3 × 10 a 100 kg (martes y viernes), meta de 4 días / 12 series. La última sesión previa es el **2026-10-09**. Del **2026-10-10 al 2026-11-18** no hay una sola serie: **40 días**. La vuelta es gradual: el **2026-11-19** una sesión más ligera (55 kg × 8 y 90 kg × 10) y el **2026-11-21** la segunda, ya con la carga anterior (60 × 8 y 100 × 10).

El arnés no reescribe el historial para mirar otra fecha. `replayAsOf()` desplaza el registro hacia delante lo justo para que la fecha elegida caiga en `TODAY`; lo posterior queda fuera de la ventana porque todavía no había ocurrido, y las metas se desplazan con el registro. Así la misma historia se lee fecha por fecha sin duplicar ni borrar series.

| Fecha | P | C | V | Índice | Ejercicios comparables | Días comparables | Días sin registrar |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2026-10-09 · última sesión antes de la pausa | 50,00 | 100 | 100 | **70,00** | 2 | 16 | 0 |
| 2026-10-25 · 16 días de pausa | 50,00 | 50,00 | 50,00 | 50,00 | 2 | 8 | 16 |
| 2026-11-01 · 23 días | 50,00 | 25,00 | 25,00 | **40,00** | 2 | 4 | 23 |
| 2026-11-02 · 1 día de base perdida | — | 18,75 | 18,75 | — | 1 | 2 | 24 |
| 2026-11-05 · 27 días | — | 6,25 | 6,25 | — | 0 | 0 | 27 |
| 2026-11-15 · 37 días | — | 0 | 0 | — | 0 | 0 | 37 |
| 2026-11-19 · primera sesión de vuelta | — | 6,25 | 12,50 | — | 0 | 0 | 0 |
| 2026-11-21 · segunda sesión | 27,08 | 12,50 | 25,00 | **23,13** | 2 | 2 | 0 |

La misma tabla, mirando dentro de cada ventana. `Ejercicios` son los que tienen par comparable (no los que aparecen en el historial); un día cuenta una vez aunque tenga varias sesiones; `último` es el día comparable más nuevo de esa ventana.

| Fecha | Base · ejercicios / días / último | Reciente · ejercicios / días / último | Evidencia más reciente |
|---|---|---|---|
| 2026-10-09 | 2 / 16 / 2026-09-11 | 2 / 16 / 2026-10-09 | 2026-10-09 (0 días) |
| 2026-10-25 | 2 / 16 / 2026-09-25 | 2 / 8 / 2026-10-09 | 2026-10-09 (16 días) |
| 2026-11-01 | 2 / 16 / 2026-10-02 | 2 / 4 / 2026-10-09 | 2026-10-09 (23 días) |
| 2026-11-02 | 1 / 8 / 2026-10-02 | 1 / 2 / 2026-10-09 | 2026-10-09 (24 días) |
| 2026-11-05 | 0 / 0 / — | 0 / 0 / — | 2026-10-09 (27 días) |
| 2026-11-15 | 0 / 0 / — | 0 / 0 / — | 2026-10-09 (37 días) |
| 2026-11-19 | 0 / 0 / — | 0 / 0 / — | 2026-11-19 (0 días) |
| 2026-11-21 | 2 / 8 / 2026-10-09 | 2 / 2 / 2026-11-21 | 2026-11-21 (0 días) |

Lo que añade esta lectura:

1. **El 2026-11-01 publica P con 4 días y 16 días.** El índice no pondera la cobertura: dos ejercicios con cuatro días recientes pesan lo mismo que dos con dieciséis. El total (40) es aritméticamente correcto y, sin esta tabla, indistinguible de una medición del día.
2. **Cuando no hay par, la cobertura es cero aunque haya historial.** El 2026-11-15 la ventana base todavía contiene semanas de entrenamiento, pero ningún ejercicio tiene un día reciente con el que compararlas: 0 / 0 en las dos ventanas y última evidencia 37 días atrás. «Sin datos» y «sin progreso» son estados distintos.
3. **La vuelta vuelve a tener base asimétrica.** El 2026-11-21 P compara 2 días recientes contra 8 de base; la sesión del 11-19 no cuenta porque sola no llega al mínimo de dos días. El 23,13 se apoya en 2 días y 6 series de vuelta.
4. **Dos sesiones el mismo día no duplican evidencia.** Añadir una segunda sesión el 2026-11-21 (banca y sentadilla, 6 series más) deja la cobertura en 2 ejercicios y 2 días: el día se cuenta una vez y lo que sube es el trabajo registrado, no los días comparables.

Qué cambia y por qué:

1. **P no ve la pausa.** El 2026-11-01 llevan 23 días sin registrar y P sigue exactamente en 50, el mismo valor que el 2026-10-09. P compara dos ventanas de 28 días: las series viejas siguen en la ventana reciente hasta que cumplen 28 días. El total baja de 70 a 40 solo por C y V.
2. **La base comparable se pierde el 2026-11-02.** Ese día la ventana reciente arranca el 10-06 y la banca solo conserva el 10-08: un día, por debajo del mínimo de dos. Queda la sentadilla sola y P exige dos ejercicios, así que no hay total. No es un cero: es un hueco. Entre el 11-02 y el 11-20 (19 días) el índice no se publica; el 11-15 C y V ya son 0 y aun así el estado correcto es «sin base», no «0 de evolución».
3. **El total vuelve el 2026-11-21**, con la segunda sesión, y vuelve a **23,13**. No es una caída de rendimiento: P (27,08) compara una vuelta más ligera contra una base previa a la pausa (banca −4,17 %, sentadilla −5 %), y C (12,50) y V (25,00) cuentan dos días de dieciséis y doce series de cuarenta y ocho. El número mide «vuelta en curso», no «evolución perdida».
4. **La primera sesión no basta.** El 2026-11-19 hay un día por ejercicio: P no alcanza el mínimo y el total sigue sin publicarse, aunque C y V ya se muevan (6,25 / 12,50). Es la misma regla que `return_28`, ahora dentro de una pausa larga.

**Ejemplo donde el total induce a una conclusión equivocada.** El 2026-11-01 el índice publica **40,00** con **P = 50,00** después de 23 días sin una sola serie. Leído como «evolución», dice que el rendimiento se mantuvo; lo único que ocurrió es que la ventana todavía contiene series de hace más de tres semanas. Si la ficha no muestra la fecha de la evidencia, el usuario compara un 40 con un 70 y no puede saber si empeoró, si dejó de entrenar o si el índice se quedó sin datos.

**Copy mínimo que se deduce del caso:**

- Durante la pausa: `Sin sesiones comparables · última sesión hace 23 días`, nunca un total con P de hace tres semanas.
- Del 11-02 al 11-20: `Sin base para el total: faltan 2 días por ejercicio en los últimos 28`. C y V pueden ser 0 y el total no se inventa.
- Al volver: `Vuelta en curso · 2 sesiones y 2 de 16 días`, con la comparación contra la base anterior marcada como tal; no rotular el 23,13 como «retroceso».

**Limitación de datos.** TrainingLab guarda `startedAt`/`completedAt` de cada sesión y sus series, así que el hueco de 40 días es derivable sin campos nuevos. No guarda **por qué** se paró (enfermedad, viaje, descarga deliberada), no registra una sesión abierta y abandonada, y no distingue «no entrené» de «no registré». El arnés cuenta días; la app no puede inferir la causa ni llamarlo decisión. Tampoco hay un objetivo semanal de series en el producto (`lib/volume-target.ts` son bandas por familia), así que `U_j` sigue siendo el contrato candidato de §1 y F3.

Comprobaciones añadidas: `pausa_40_sin_registro` (hueco de 40 días desde 2026-10-10), `pausa_40_p_helado` (P 50 con 23 días sin registrar), `pausa_40_base_perdida` (P y total en hueco; C y V en 0), `pausa_40_total_vuelve` (sin total con una sesión, 23,13 con dos), `pausa_40_vuelta_no_es_mejora` (P < 50 e índice por debajo del previo a la pausa), `pausa_cobertura_por_ventana` (2 ejercicios y 4 días recientes contra 16 de base, último 2026-10-09) y `pausa_cobertura_sin_base` (1 ejercicio / 2 días el 11-02; 0 / 0 el 11-15 con la evidencia 37 días atrás). La comprobación `pausa_mismo_dia_un_solo_dia` añade una segunda sesión el 2026-11-21 y confirma que los días comparables no cambian.

## 14. Cambio de meta con las mismas sesiones y series (validación de `0894d8d`)

Escenario `goal_change_same_log`. Veinte semanas desde 2026-07-06, tres sesiones semanales y tres series por ejercicio: **180 series de trabajo y 60 sesiones**, idénticas en las dos lecturas. La meta de 4 días / 16 series rige desde 2026-07-01 y la de 3 días / 9 series desde el **2026-11-09**. Ninguna serie, ningún ID y ninguna fecha de sesión cambia entre las dos versiones.

| Lectura | P | C | V | Índice |
|---|---:|---:|---:|---:|
| Meta 4/16 en todo el periodo | 50,00 | 75,00 | 56,25 | **57,19** |
| 4/16 → 3/9 desde 2026-11-09 | 50,00 | 85,71 | 72,00 | **62,23** |

La misma historia, fecha por fecha:

| Fecha | P | C | V | Índice | Meta base / reciente | ¿Comparable? |
|---|---:|---:|---:|---:|---|---|
| 2026-10-25 | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 | sí |
| 2026-11-08 | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 | sí |
| 2026-11-09 · vigencia de la meta nueva | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 → 3/9 | **no** |
| 2026-11-15 | 50,00 | 80,00 | 63,16 | 59,47 | 4/16 / 4/16 → 3/9 | no |
| 2026-11-22 | 50,00 | 85,71 | 72,00 | 62,23 | 4/16 / 4/16 → 3/9 | no |

Qué cambia y por qué:

1. **P no se mueve ni un decimal.** 50,00 en las cinco fechas y en las dos lecturas: el registro es el mismo y P mide rendimiento, no cumplimiento. Los 5,04 puntos que separan 57,19 de 62,23 son C (+10,71) y V (+15,75), ponderados 25/15.
2. **El total sube sin entrenar más.** Bajar la meta de 4/16 a 3/9 con el mismo registro sube el índice. La dirección contraria ya estaba medida en `goal_change` (subirla lo baja). Es cumplimiento relativo, no evolución física.
3. **La vigencia no mueve el número el mismo día.** Un bloque se juzga con la meta vigente al **inicio** del bloque, y los cuatro bloques de la ventana del 11-09 empiezan antes del cambio: ese día el índice sigue en 57,19. El primer bloque que empieza después del cambio es el 11-09 → 11-15, que entra en la ventana el 11-15, y ahí el índice pasa a 59,47. El desfase entre la fecha de vigencia y el primer cambio visible puede llegar a seis días.
4. **La marca de comparabilidad va por delante del número.** `goalComparison()` ya devuelve `changed` el 11-09, cuando la ventana reciente contiene 4/16 y 3/9, aunque C y V todavía no se hayan movido. La marca es más sensible que la cifra: si la ficha espera a que cambie el número para avisar, publica durante días una comparación que ya no es válida.

**Ejemplo donde el total induce a una conclusión equivocada.** El titular «tu evolución subió 5 puntos» describe un cambio de meta, no de entrenamiento: entre el 2026-10-25 y el 2026-11-22 se registraron las mismas 9 series por semana con la misma carga y las mismas repeticiones. Sin la meta y su fecha junto al número, 57,19 → 62,23 parece progreso. En la dirección contraria (subir la meta) el mismo atleta «empeora» sin tocar una serie.

**Copy mínimo que se deduce del caso:**

- Cabecera: `Meta v2 · 3 días / 9 series · desde 2026-11-09`; al abrir, `Antes: 4 días / 16 series`.
- Delta contra el periodo anterior: `No comparable: cambió la meta`, no `+5,04`.
- C y V se etiquetan como cumplimiento de la meta; solo P puede llamarse rendimiento.
- Si se quiere comparar de verdad: `Con la meta actual, este periodo habría marcado 62,23` y decirlo.

**Limitación de datos.** TrainingLab guarda un único `settings.daysPerWeek` vigente, sin fecha ni historial, y **no** guarda un objetivo semanal de series: `lib/volume-target.ts` son bandas por familia muscular. Es decir, ni la fecha de vigencia ni `U_j` se pueden reconstruir con lo que el producto almacena hoy. Este bloque es un contrato candidato, como §1 y §10: sin la fecha, cualquier recálculo aplicaría la meta actual a todo el historial y daría los extremos ya medidos (57,19 con 4/16 y 70,00 con 3/9). Documentar la limitación no amplía el esquema.

Comprobaciones añadidas: `meta_mismo_registro` (mismas 180 series y 60 sesiones), `meta_solo_suben_c_v` (P igual; C y V suben), `meta_replay_p_constante` (P 50 en las cinco fechas), `meta_bloque_anclado` (el índice no se mueve el día del cambio), `meta_replay_total_sube` (57,19 → 59,47 → 62,23 sin tocar el registro) y `meta_comparable_marcada` (la marca distingue 11-08 de 11-22).

### 14.1 · Cambio a mitad de semana: el aviso llega antes que la cifra

El escenario anterior cambia la meta un lunes. El caso realista es cambiarla cualquier día: la misma meta de 3 días / 9 series pasa a regir el **miércoles 2026-11-11**, con las mismas 180 series y 60 sesiones.

| Fecha | P | C | V | Índice | Meta base / reciente | ¿Comparable? | Metas de los cuatro bloques |
|---|---:|---:|---:|---:|---|---|---|
| 2026-11-10 · día anterior | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 | sí | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-11 · vigencia | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 → 3/9 | **no** | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-12 · día siguiente | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 → 3/9 | no | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-16 | 50,00 | 75,00 | 56,25 | 57,19 | 4/16 / 4/16 → 3/9 | no | 4/16 · 4/16 · 4/16 · 4/16 |
| 2026-11-17 | 50,00 | 80,00 | 63,16 | **59,47** | 4/16 / 4/16 → 3/9 | no | 4/16 · 4/16 · 4/16 · **3/9** |

1. **El aviso es inmediato; el número no.** `goalComparison()` devuelve `changed` el mismo 11-11, porque la ventana reciente ya contiene las dos versiones de la meta. El índice sigue en 57,19 cuatro días más: ningún bloque de la ventana arranca después de la vigencia.
2. **El desfase es de seis días, sea cual sea el día de la semana.** El cuarto bloque cubre los últimos siete días y empieza seis días antes de la fecha leída. Solo cuando ese inicio alcanza el 11-11 (el 11-17) el bloque se juzga con 3/9 y la cifra se mueve a 59,47. Con el cambio en lunes (11-09) el mismo mecanismo lo movía el 11-15. Un cambio en domingo se vería al día siguiente; uno en sábado, a los dos días. La regla no es «una semana de retraso», es «hasta que el bloque que empieza seis días antes cruza la fecha de vigencia».
3. **Entre el 11-11 y el 11-16 la app publicaría una comparación inválida.** El número no cambió, pero la meta sí: cualquier delta o flecha contra el periodo anterior mezcla 4/16 con 3/9. La marca de comparabilidad tiene que gobernar la interfaz, no la diferencia de puntos.

**Historial de metas que haría falta para reproducir esto en producción.** Hoy TrainingLab guarda un único `settings.daysPerWeek` vigente, sin fecha, y ningún objetivo semanal de series (`lib/volume-target.ts` son bandas por familia). Para reconstruir estas lecturas haría falta, sin ampliar el esquema en este trabajo:

| Dato | Por qué | Estado hoy |
|---|---|---|
| Versión de meta con `from` (fecha local) | Decidir qué meta rige al inicio de cada bloque | No existe: un solo valor, sin fecha |
| `daysPerWeek` de esa versión | `Q_j` de C | Existe solo el valor actual |
| `setsPerWeek` de esa versión | `U_j` de V | No existe en el producto |
| Identificador de versión estable | Etiquetar la ficha y prohibir comparar entre versiones | No existe |
| Zona horaria usada al fechar la vigencia | Evitar que un cambio de zona mueva el bloque | Implícita en el equipo |

Sin esos registros, cualquier recálculo aplicaría la meta actual a todo el historial y daría los extremos ya medidos (57,19 con 4/16 y 70,00 con 3/9): el desfase de seis días sería indetectable. Documentar la limitación no amplía el esquema ni decide el contrato; eso queda para Sol.

Comprobaciones añadidas: `meta_midweek_aviso` (comparable el 11-10; marcada como no comparable el 11-11 y el 11-12), `meta_midweek_cifra_igual` (57,19 en las tres fechas con P 50) y `meta_midweek_bloques` (cuatro bloques en 4/16 el 11-11; último bloque en 3/9 y 59,47 el 11-17).

## 15. Estados para la interfaz

La tabla no propone pantallas: fija qué puede afirmar la app en cada situación y qué comparación debe ocultar. Los cuatro estados salen de los casos medidos en §13 y §14, con el 60/25/15 intacto.

| Estado | Qué puede mostrar la app | Qué comparación se oculta | Por qué |
|---|---|---|---|
| **Comparable** (`base`, `goal_change_same_log` antes del cambio) | El índice, P/C/V, los ejercicios y días de cada ventana, y el delta contra el periodo anterior | Ninguna, si las dos ventanas comparten meta y hay al menos 2 ejercicios y 2 días por ventana | Es el único caso en que el número mide evolución: misma meta, cobertura suficiente y evidencia reciente |
| **Cobertura escasa** (`partial_1day`, `return_28`, `one_exercise`) | P si hay 2 ejercicios comparables; si no, el detalle por ejercicio con sus días; C y V como cumplimiento | El total y cualquier flecha de mejora; el ejercicio con un solo día se lista como «sin comparación directa» con el motivo | P exige 2 ejercicios y 2 días; publicar el total con un ejercicio o un día convierte una falta de datos en un juicio de rendimiento (`partial_1day`: 73,13 → sin total; `one_exercise`: C 25 y V 100 sin índice) |
| **Vuelta tras una pausa** (`pause_40_return`) | Las sesiones de vuelta, sus cargas y series, la fecha de la última evidencia y los días/series de la vuelta (2 de 16 días, 6 de 48 series) | El total como «evolución» y todo delta contra el periodo anterior a la pausa; durante el hueco, también el propio total | El 11-01 publica 40 con P de hace 23 días; del 11-02 al 11-20 no hay base y el 11-21 el 23,13 describe una vuelta en curso, no un retroceso |
| **Cambio de meta** (`goal_change_same_log`, §14.1) | Meta vigente y versión, su fecha, y C/V etiquetados como cumplimiento; el índice del periodo solo si se recalcula con una versión | El delta, la flecha y el gráfico continuo entre versiones; desde la fecha de vigencia, la etiqueta de comparable | Bajar 4/16 → 3/9 con el mismo registro sube 57,19 → 62,23 sin entrenar más; el aviso debe salir el 11-11, seis días antes de que la cifra se mueva |

Reglas comunes que se deducen de la tabla: (1) el total solo se publica con P, C y V con base; (2) toda cifra lleva la fecha de su evidencia más reciente; (3) la meta y su versión acompañan siempre al índice, y C/V se llaman cumplimiento; (4) un ejercicio excluido se muestra con su motivo, nunca se borra.

## 16. Verificación de esta validación

| Comprobación | Resultado |
|---|---|
| `node scripts/evaluate-training-evolution.mjs` sobre `ccc63d5` | exit `0`; 56 comprobaciones, todas OK |
| Node | `v26.8.1` · Windows `win32 x64` |
| `node --check scripts/evaluate-training-evolution.mjs` | OK |
| `git diff --check ccc63d5 HEAD` | exit `0` |
| Archivos | `scripts/evaluate-training-evolution.mjs`, este informe |

**Límites de §13–§15:** datos sintéticos; zona fija UTC−5; la meta con fecha de vigencia y el objetivo de series son un contrato candidato, no el plan actual; las lecturas por fecha desplazan el registro completo en lugar de releer un historial con reloj propio; la cobertura cuenta ejercicios con par y días, no sesiones ni series; no se probó contra la UI ni contra un historial del dueño.

**Límites de §13 y §14:** datos sintéticos; zona fija UTC−5; la meta con fecha de vigencia y el objetivo de series son un contrato candidato, no el plan actual; las lecturas por fecha se obtienen desplazando el registro completo, no releyendo un historial real con reloj propio; no se probó contra la UI ni contra un historial del dueño.
