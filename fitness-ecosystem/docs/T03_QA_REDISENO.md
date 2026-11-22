# T03 · QA independiente del rediseño

**Estado:** baseline ejecutado sobre `0a95e26`, matriz preparada para repetir cuando Sol entregue el SHA integrado. **No se editó frontend, motor, store ni configuración.**

**Base:** `0a95e26` · rama `freebuff/t03-datos-verificacion` · worktree `worktrees/t03-datos-verificacion`.

**Entorno:** Windows `win32 x64` · Node `v26.8.1` · Playwright `1.62.1` · Chromium de escritorio (no WebView2) · servidores Vite de la configuración `playwright.traininglab.config.ts`.

## 0. Resumen

| Comprobación | Comando | Resultado |
|---|---|---|
| Typecheck de TrainingLab | `pnpm --filter traininglab-desktop typecheck` | **exit 0** |
| Lint | `pnpm lint` | **0 warnings, 0 errors** |
| Auditoría CSS | `pnpm audit:css` | **exit 0** · 137 archivos, 161 clases, 0 usadas sin definir, 0 definidas sin usar, lista blanca al día |
| Suites raíz de TrainingLab | `pnpm exec vitest run tests/training` | **83 archivos / 967 tests**, exit 0 |
| Unitarias web | `cd bodylab/apps/web && pnpm test` | **13 archivos / 135 tests**, exit 0 |
| E2E focal TrainingLab | `pnpm exec playwright test -c playwright.traininglab.config.ts session.spec.ts demo-journey.spec.ts weight.spec.ts waist.spec.ts waist-protocol.spec.ts` | **11/11**, exit 0, 52,5 s |
| Simulación del índice (D1) | `node scripts/evaluate-training-evolution.mjs` | **29 comprobaciones**, exit 0 |

**No hay defectos de producto encontrados en la base.** El único fallo de la primera pasada de E2E fue de entorno: el puerto 5208 estaba ocupado por otro proceso Vite y la configuración exige `reuseExistingServer: false` para ese servidor. Cuando el puerto quedó libre, la misma orden pasó 11/11. No se cambió la configuración para forzarlo.

## 1. Qué cubre esta QA

La base `0a95e26` **no contiene todavía** el shell nuevo de U2, el Progreso v2 de U1/U3 ni la exclusión temporal de equipo. Por eso esta pasada verifica:

- que la base actual sigue sana (typecheck, lint, CSS, unitarias, e2e);
- que los recorridos existentes que el rediseño no debe romper siguen funcionando: Inicio/ZEN, peso, cintura, historial y recorrido completo;
- que las derivaciones y los contratos que alimentarán Progreso siguen cubiertos por las suites raíz;
- que la simulación del índice (D1) no toca producto y reproduce sus resultados.

Lo que **no** se puede verificar todavía: navegación nueva de Progreso, Inicio con acciones reales, barra plegable, exclusión de equipo, restauración desde la UI nueva. Eso se repite con el SHA de Sol.

## 2. Matriz de repetición

Cada fila debe volver a pasar sobre el SHA integrado. La columna «Base 0a95e26» registra lo observado hoy; «SHA Sol» queda vacía hasta que exista el candidato.

| # | Área | Comprobación | Esperado | Base 0a95e26 | SHA Sol |
|---|---|---|---|---|---|
| 1 | Inicio / ZEN | Iniciar o reanudar desde Inicio usa la misma sesión y no duplica series | Una sesión, las series una vez | Cubierto por `session.spec.ts` (cerrar y no reutilizar series) y `demo-journey`; el botón nuevo de Inicio aún no existe | — |
| 2 | Inicio / ZEN | Registrar una serie en ZEN mantiene foco y descanso suspendible | Foco conservado; descanso etiquetado | Pasa (`session.spec.ts`, 3 casos) | — |
| 3 | Navegación antigua | Entrar por hashes antiguos a Rutinas, Semana, Historial, Ejercicios y Ajustes | La ruta existe y no pierde estado | Base sin shell nuevo; los enlaces actuales pasan en `demo-journey` | — |
| 4 | Peso | Registrar 78,4 kg con coma decimal, corregir día y valor, conservar un solo ID, recargar | Una fila, mismo ID, fecha correcta | Pasa en 1440 × 900 y 390 × 844 (`weight.spec.ts`, 2 casos × 2 tamaños) | — |
| 5 | Peso | Copia de seguridad v2 con la medición | La copia contiene la fila y restaura sin duplicar | Cubierto por `private_backup` y `weight.spec`; la restauración desde la UI nueva queda pendiente | — |
| 6 | Cintura | Registrar, corregir y conservar historial comparable tras recargar | Una lectura por landmark, historial intacto | Pasa (`waist.spec.ts`) | — |
| 7 | Cintura | La guía abre cerrada, explica punto y fuente y no estorba | No tapa el registro; texto con fuente | Pasa en 1440 × 900 y 390 × 844 (`waist-protocol.spec.ts`) | — |
| 8 | Progreso | Dos sesiones compatibles, una variante incompatible y un periodo vacío | Solo compara compatibles; fecha y unidad visibles | Las derivaciones están cubiertas en `tests/training`; la pantalla nueva no existe | — |
| 9 | Historial | Historial conserva todos los registros y la selección al volver | La tarjeta y el detalle sobreviven a la navegación | Cubierto por la suite de historial y `session.spec`; el rediseño de la pantalla no está | — |
| 10 | Restauración | Backup viejo y nuevo restauran sin perder el log | Unión por ID; sin duplicados | Cubierto por `private_backup_version` y `backup` en raíz; falta el flujo visual nuevo | — |
| 11 | Recorrido | Ocho semanas de ejemplo, Inicio → sesión → historial | Sin errores de consola; mismo plan | Pasa (`demo-journey.spec.ts`) | — |
| 12 | Estático | Typecheck, lint y CSS | 0 errores | Pasa | — |
| 13 | Índice | Arnés D1 con los 29 escenarios | Exit 0 | Pasa | — |
| 14 | Candidato | `pnpm check` completo sobre el SHA de Sol | Typecheck + core + web + e2e | No ejecutado: pertenece al candidato | — |
| 15 | Candidato | Build de TrainingLab (`pnpm --filter traininglab-desktop build`) y `dist/assets` con los textos nuevos | Build exitoso y cadena presente | No ejecutado: pertenece al candidato | — |
| 16 | Candidato | 1440 × 900, 1280 × 720, 390 × 844, teclado, zoom 200 %, consola, tema/contraste, movimiento reducido | Sin recorte, sin overflow, sin errores | No ejecutado: UI nueva pendiente | — |
| 17 | Candidato | WebView2 y teléfono físico | Comportamiento equivalente a Chromium | No ejecutado: requiere el instalador y un dispositivo | — |
| 18 | Candidato | `pnpm tauri build` desde el mismo commit y NSIS en el escritorio real | Dos instaladores nuevos, SHA-256 anotado | No ejecutado: es cierre de producto, no de esta tarjeta | — |

## 3. Evidencia de la base

### 3.1 Typecheck y lint

```text
TYPECHECK_EXIT=0
Found 0 warnings and 0 errors.
LINT_EXIT=0
```

### 3.2 CSS

```text
137 ficheros · 161 clases definidas · 88 clases tl-* usadas
✓ Ninguna clase usada sin definir.
✓ Ninguna clase definida sin usar.
✓ Ningún selector nombra una clase que no existe.
✓ Lista blanca al día (50 clases aparcadas, todas sin uso).
? Nombres montados en runtime, no verificables (19)
```

Los 19 nombres con plantilla (`tab-${…}`, `day-${…}`, `mcp-${…}`) son los que el script no puede resolver por diseño; no son un fallo.

### 3.3 Suites

```text
tests/training:  83 archivos · 967 tests · 11,17 s · exit 0
web (vitest):    13 archivos · 135 tests · 17,05 s · exit 0
```

Un aviso `WebSocket server error: Port 24678 is already in use` apareció durante la suite raíz y no afectó al resultado: es el HMR de Vite de otro proceso, no una prueba. El exit fue 0.

### 3.4 E2E focal

```text
Running 11 tests using 1 worker
ok 1  demo-journey · el recorrido completo con las ocho semanas de ejemplo
ok 2  session · a finished session cannot reuse its sets, and the mobile finish button is reachable
ok 3  session · Hoy, Entrenamiento, Semana and ZEN project the same session — and the same rest day
ok 4  session · ZEN keeps keyboard focus after logging and labels a paused rest
ok 5  waist-protocol · 1440 × 900
ok 6  waist-protocol · 390 × 844
ok 7  waist · registra y corrige medidas comparables, conservando el historial tras recargar
ok 8  weight · registra, corrige e importa peso… 1440 × 900
ok 9  weight · corrige fecha y valor… 1440 × 900
ok 10 weight · registra, corrige e importa peso… 390 × 844
ok 11 weight · corrige fecha y valor… 390 × 844

11 passed (52.5s) · E2E_EXIT=0
```

Primer intento: `Error: http://127.0.0.1:5208 is already used…`. Se comprobó que el puerto pertenecía a un servidor Vite ajeno al worktree; al liberarse, la misma orden pasó. No se mató ningún proceso ni se editó `playwright.traininglab.config.ts`.

## 4. Limitaciones

- **Chromium de escritorio, no WebView2.** La app instalada puede diferir en fuentes, scroll y eventos de puntero.
- **Sin teléfono físico.** 390 × 844 es viewport emulado; el tacto real y el teclado móvil no se probaron.
- **Sin capturas nuevas.** Esta tarjeta es QA de datos y recorridos; la revisión visual del prototipo corresponde a OpenCode y al dueño.
- **Sin tema/contraste/zoom/movimiento reducido.** Son comprobaciones del candidato integrado (§5 del plan), no de la base.
- **Sin build ni instaladores.** No se ejecutó `tauri build` porque no hay cambio de producto que empaquetar en esta entrega.
- **Sin SHA de Sol.** La matriz queda lista; las filas 1, 3, 8, 9, 10 y 14–18 se completan cuando exista el candidato.
- **Sin prueba de regresión nueva.** El plan asigna a Sol el archivo y el alcance de la prueba focal del SHA integrado; crearla ahora sin ese SHA sería adivinar el contrato.

## 5. Criterio para repetir

1. Sol confirma un SHA único de integración y el worktree limpio.
2. Desde `fitness-ecosystem`: `pnpm install --frozen-lockfile`, `pnpm --filter traininglab-desktop typecheck`, `pnpm lint`, `pnpm audit:css`, `pnpm exec vitest run tests/training`.
3. Desde `bodylab/apps/web`: `pnpm test` y la misma orden de Playwright con los cinco specs focales.
4. Sobre el SHA: `pnpm check` completo, build de TrainingLab y `pnpm tauri build` desde el mismo commit.
5. Revisar 1440 × 900, 1280 × 720 y 390 × 844 con teclado, zoom 200 %, consola, tema/contraste y movimiento reducido.
6. Registrar cada fallo con pasos, salida y captura; un fallo de datos vuelve a Freebuff, uno de interfaz a OpenCode, y ninguno detiene las demás tarjetas.

## 6. Verificación de esta entrega

| Comprobación | Resultado |
|---|---|
| Comandos de §0 ejecutados en este worktree | sí; salidas arriba |
| `git diff --check 0a95e26 HEAD` | ver commit |
| Archivos tocados | este documento y el relevo; ningún archivo de producto |
