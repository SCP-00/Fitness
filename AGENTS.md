# Project knowledge

This file gives Freebuff context about your project: goals, commands, conventions, and gotchas.
Detailed version: `knowledge.md` (repo root). Source of truth for architecture: `fitness-ecosystem/docs/ARCHITECTURE.md`.

## Quickstart

- The real codebase is the pnpm monorepo in `fitness-ecosystem/` — run commands from there. Requires Node >=20, pnpm >=9.
- Install: `pnpm install`
- Dev (web): `pnpm dev` (or `cd bodylab/apps/web && pnpm dev`) → http://localhost:5173
- Test: `pnpm test` (1224 root tests, 83 files: core + contract + data-integrity + adversarial + training + exercises + **lan**) · `cd bodylab/apps/web && npx vitest run` (118 web tests) · `pnpm check` (typecheck + core + web + Playwright e2e)
- CI/release/Pages workflows live in **`.github/workflows/` at the repository root** (GitHub never reads a subdirectory's `.github/`). Each job runs from `fitness-ecosystem`, and step-level `working-directory:` overrides must spell out `fitness-ecosystem/...`.
- TrainingLab (own app): `cd traininglab/apps/desktop && pnpm dev` (→ http://localhost:5174) / `npx tsc -b` / `npx vite build`. Its root-suite tests live in `fitness-ecosystem/tests/training/` and import the app modules by relative path.
- **Phone navigation (2026-10-19):** below 900 px the rail is replaced by a fixed bottom bar of four destinations (Hoy · Entrenamiento · Historial · Progreso) plus a «Más» sheet (Ejercicios · Semana · Rutinas · Configuración). Only the active tab prints its name; the fifth control shows the active secondary destination. The decision and the measurements behind it are in `fitness-ecosystem/docs/DECISIONS_2026-10-19.md`; the partition lives in `app/nav.ts` and is pinned by `tests/training/test_mobile_nav.test.ts`.
- **Drag (2026-10-19):** Entrenamiento's queue and Semana's days are reorderable by dragging an explicit grip (`ui/pointer-drag.ts`, Pointer Events — not HTML5 DnD, which does not fire on iOS). The queue previews locally and writes one `rowOrder` on release; Semana swaps the effective days through `lib/week-swap.ts` and `weekOverrides`. Keyboard: arrows on the focused grip. Root tests: `tests/training/test_drag_reorder.test.ts`.- **Local coach, two phases (2026-10-30 b):** `lib/coach-run.ts` runs a bounded
  **exploration** with read-only tools (where `propose_session` cannot reach the executor at
  all) and then a **fresh, narrow commit request** whose only tool is `propose_session`, with
  `usable_exercises(id:family)`, `vetoed_patterns` and the phase-1 notes; a rejection names the
  colliding ids and is retried (3 rounds). This is not stylistic: measured on the owner's
  Qwen3.5-4B, a single conversation never proposed anything (explore loop → `finish_reason:
  length`), `tool_choice:{type:"function"}` was ignored, and llama.cpp does not validate the
  emitted tool name against the offered list. `lib/llm.ts` sends
  `chat_template_kwargs:{enable_thinking:false}` (thinking alone cost 300–500 tokens and made
  the model explore instead of answer) and retries once without it on 400. `validateProposal`
  takes `vetoedPatterns`/`patternOf`: the day vetoed pressing on sore shoulders while an agent
  proposal walked through — the vetoes are derived from the request with
  `evaluateBiomechanicsAndFatigue`, and the model's own report can only add. Tests:
  `tests/training/test_coach_run.test.ts` (7 cases), live harness `.tmp-verify/qwen-live.ts`.
- **MCP surface (2026-10-24): 36 tools.** `propose_session` is the write half of
  «MCP as the model»: an agent sends today's session and the app validates it with the same
  `validateProposal` the local coach uses (gear, time budget, one primary family, recovery
  window) before it becomes the day's plan — reversibly, and `slots: []` is an accepted
  refusal. The page `#/coach` is the human side of the same contract (copy the brief, paste
  the answer). Earlier round, **2026-10-20: 35 tools** The drag round added
  `reorder_today`, `set_exercise_state`, `reset_today_order` and `swap_week_days`; the
  parity round then added `undo_action` (an agent undoes **its own** applied actions —
  never `finish_session`/`delete_session`), `save_routine`/`apply_routine`/
  `delete_routine`, `set_language`, `set_sound`, `reset_decision_model` and
  `regenerate_week`. Every one validates against the app's published context, applies
  through the store's own callback (the agent's undo and the human's *Deshacer* share
  one code path, `applyUndoOp`), and is reversible from Ajustes.
  The gear round then added `set_gear_profile` (one inventory per room, §13): a switch
  parks the live inventory on a shelf instead of discarding it, and an unknown profile is
  refused rather than replaced by an empty one.
  `fitness-ecosystem/docs/MCP_TOOL_SURFACE.md` §11-§13 are the source; the only parity
  gap left open is export/import (a save dialog and a whole-DB replace — not honestly
  expressible as an action with a receipt).
- Typecheck: `pnpm typecheck` (web `tsc -b` is the effective whole-monorepo check)
- Lint: `pnpm lint` (oxlint via the web app; currently 0 warnings / 0 errors)
- Desktop (Tauri 2): `cd bodylab/apps/desktop && pnpm dev` / `pnpm build` (needs Rust + MSVC Build Tools). Root launchers: `BodyLab.bat` (prod) / `BodyLab Dev.bat` (dev menu incl. build + smoke test) / `TrainingLab.bat` (serves + opens the web app).
- Desktop shortcuts: `install-shortcut.ps1` (idempotent) writes `BodyLab`, `BodyLab Dev`, `TrainingLab` and `LAN Server (Fitness)` onto the **real** desktop — which is `%OneDrive%\Desktop` when OneDrive redirects it, _not_ `%USERPROFILE%\Desktop`. Every shortcut sets an explicit `IconLocation` pointing at `resources/brand/<app>-icon.ico`; never rely on the executable's embedded icon (a stale build then shows a stale mark).
- Phone testing (LAN): `pnpm lan` (or double-click `LAN Server.bat`) runs `scripts/serve-lan.mjs` — it builds both apps with `vite build --base=./` and serves them from one port (default 8090) behind a hub page: `/bodylab/`, `/traininglab/`. Flags: `--port`, `--build`, `--no-build`, `--open [app]`. Each device keeps its own IndexedDB; there is no server-side session or sync.

## Architecture

- Two apps, one shared data contract: **BodyLab** (built: anthropometry, 2D body map, exercise, progress) and **TrainingLab** (`traininglab/apps/desktop` — time-budgeted session, readiness, gear inventory, keyboard-first logging, rest timer, optional local LLM coach; own i18n/db; Tauri shell present).
- **TrainingLab is modular since 2026-09-29 (c), redesign complete 2026-09-29 (e)**: `src/app/` (App shell + `router.ts` hash routes + `nav.ts` destinations + `store.tsx` holding the state), `src/ui/` (design-system primitives + `icons.tsx`, screen-agnostic), `src/screens/` (one file per destination: Inicio · Entrenamiento · Historial · Progreso · Ejercicios · Semana · Rutinas · Ajustes), `src/features/<domain>/` (pure logic + its components), `src/lib/` (engine glue). Eight destinations, one list in `app/nav.ts`, rendered as a **245 px collapsible rail (78 px compact, persisted in localStorage)** ≥1024px or a **bottom tab bar below** it. The Progreso body map recolours the owner's PNG line art through a **region field** (`traininglab-body-map-regions.png`: R = family 1–13, G = rim, B = anti-aliased coverage) built by `scripts/build-body-map-regions.mjs` from `scripts/body-map-seeds/` — ink partition (Otsu + connected components), compartment naming from the seed votes plus a reviewed anatomy/veto table, signed-distance scale-space smoothing, then paint extended 2 px under the drawn line. Rebuild with `node scripts/build-body-map-regions.mjs`; `tests/training/test_body_map_regions.test.ts` fails if the committed assets differ from a fresh build, if a family disappears, or if a mirrored compartment carries a different family than its twin. **Owner direction (2026-09-30): its primary heatmap is strength relative to an externally published, evidence-backed ideal/reference; a second tag/lens may switch to logged training exposure/volume.** Do not treat stimulus as the default strength score, compare absolute kilos across muscle groups, invent an ideal, or silently repurpose the existing anthropometric-goal lens. The standard's support for sex, age, body weight and especially height must be verified against its source; where a variable is not supported, disclose the gap and ask before deriving a substitute. See `docs/DESIGN_DECISIONS_2026-11-07.md` (Progreso) and `docs/AGENT_HANDOFF.md`. Rep ranges are user-overridable per exercise (`settings.repOverrides` → `lib/settings.ts`). Root-suite tests import `src/lib/*` by relative path, so **never move `lib/` without updating `tests/`**.
- **Routine continuity (2026-10-30):** a routine never stores a weight. `lib/routine-continuity.ts`
  derives, per exercise, the last day worked and the load that closed it from the log, and
  `suggestedRoutines()` builds the split the owner already repeats (two sessions minimum,
  prescription from the most recent one) — that is the «Desde mi historial» button. A template
  carrying its own `targetWeightKg` would be a second source of truth and would drift from
  `lib/progression.ts`, which stays the only verdict. Minutes use the engine's constant
  (45 s per set) in `routineTotals` **and** in `addExerciseToToday`: a flat `+4` made the
  card and the day header quote two different clocks.
- **Biomechanical Substitutes & SFR (2026-11-13):** `lib/exercise-substitutes.ts` calculates
  Stimulus-to-Fatigue Ratio (`sfrScore = (hypertrophy * 2.5) / (jointStress + spineLoad)`) and
  identifies stretch-mediated hypertrophy benefits (Maeo et al. 2021, 2022: seated vs lying leg
  curls, overhead vs neutral triceps extensions, incline curls, deficit variations), spine-friendly
  and joint-friendly alternatives (chest-supported rows vs bent-over barbell rows, dumbbell/machine
  presses vs flat barbell), and anatomical adaptations (front squats, goblet squats, hack squats,
  and leg press for lifters with long femurs). In-workout swap drawer in `ZenSession.tsx` and
  `TrainingScreen.tsx` surfaces SFR badges and scientific notes. Root tests:
  `tests/training/test_exercise_substitutes.test.ts`.
- **Cross-Exercise Load Transfer (2026-11-13):** `lib/cross-progression.ts` infers working weight
  for exercises performed for the first time by scanning user history for brother movements in the
  same pattern and applying verified biomechanical transfer ratios (`DIRECT_TRANSFER_RATIOS`, e.g.
  barbell bench to incline DB press 0.32x, squat to leg press 1.65x, squat to front squat 0.80x,
  deadlift to RDL 0.72x). Transparent bilingual reason in `suggestLoadFor`. Root tests:
  `tests/training/test_cross_progression.test.ts`.
- **Intra-Session Set Adaptations (2026-11-13):** `lib/set-proposal.ts` extends next-set logic for
  bodyweight / calisthenics when reps drop below hypertrophy range (e.g. pull-ups < 6 reps -> suggests
  slow eccentric negatives 4-5s or band assistance -10 to -15 kg; reps > max -> suggests added lastre
  or stretch pause). Time-budget pacing triggers Myo-reps advice (1 heavy set + 3 micro-sets of 3 reps
  with 15s rest) when elapsed time exceeds 80% of budget. Root tests:
  `tests/training/test_set_proposal.test.ts`.
- **Gear profiles (2026-10-20):** `settings.inventory` is still *the* live inventory every
  consumer reads; a profile is a name for it plus the other setups parked in
  `settings.gearProfiles` (`lib/gear-profiles.ts`). Switching parks the current items and
  does not touch `rowOrder`, `sessionAside`, `weekOverrides` or anything logged. **Library
  favourites** live in `settings.favorites` (`lib/favorites.ts`) and are a filter chip, not a
  ranking.
- **BodyLab unfrozen (2026-10-20, first time since the design purge):** the anthropometry
  form now carries a **visual protocol** per measurement — `lib/measurement-protocols.ts`
  (landmark, tape/caliper orientation, posture, the errors that move the number, source) +
  `components/MeasurementProtocol.tsx`, which draws the band/segment on a schematic body.
  Shown in the guided session step (the moment of doubt) and in Medidas' overview. Text
  comes from `docs/ANTHROPOMETRY_MEASUREMENT_PROTOCOL.md`; nothing is invented.
- **Progreso status clarification (2026-09-30, handoff c):** the strength-reference heatmap above is a target, not an implemented feature. The current anatomical map still has `Entrenamiento` (logged exposure) and `Objetivos` (anthropometric goals); the separately reported `Condición física` card is whole-body and does not score local muscle strength. Follow `fitness-ecosystem/docs/BUFFY_IMPLEMENTATION_BRIEF.md` for the exact status, F2 order and approval boundary.
- `bodylab/core/<pkg>` — pure TS engine, zero UI/DOM deps (hard rule, enforced in review): anthropometry, measurements, composition, references, progress, validation, export, analytics, database, **conditioning**, **training**, **exercises**.
  - `exercises` (2026-09-28): the shared catalog (**152 entries**, incl. `table-row` — the zero-equipment horizontal pull added 2026-10-20 for the owner's bodyweight back week) + `traits.ts` (equipment requirements, movement pattern, load type, joint/spine stress, progression axes) + `equipment.ts` (gear presets, capabilities, max load/increment) + `technique.ts` (setup/execution/mistakes/safety, with `replace` for variants whose pattern advice does not apply) + `demo.ts` (drawn animations, `EXERCISE_DEMOS` for movements no pattern figure shows honestly). **Both apps plan against it; TrainingLab works standalone because of it.**
  - `training`: plan/validator/generator (weekly) **plus** `session.ts` (day-level, time-budgeted, readiness-aware, never throws) and `decision.ts` (local contextual-bandit decision model, explainable + clamped).
- `bodylab/integrations/` — musclemapjs (2D maps), clad-body (ISO 8559-1).
- **The 3D parametric model was removed on 2026-10-23**, not disabled: the viewer,
  its OxiHuman WASM engine and pack, the anatomy atlas, the `three` dependency and the
  ~11 MB of assets are gone from the tree. `/body` is the 2D map only. The historical
  record (what it was, why it went, where the old code lives) is
  `fitness-ecosystem/docs/REMOVED_3D_MODEL.md`; do not resurrect it without a new
  owner decision and an answer to "what changes with a 3D body that the 2D map does
  not already answer?".
- `bodylab/packages/contracts` (JSON schemas). The design system is **in-app** (Tailwind tokens in `apps/web/src/index.css` + components); the orphan `packages/ui` was removed 2026-09-11.
- `bodylab/apps/web` — React 19 + Vite 8 + Tailwind v4; pages in `src/pages/`, domain logic in `src/lib/` (`db.ts` IndexedDB, `store.tsx`, `constants.ts` re-exports core).
- `bodylab/apps/desktop` — Tauri 2 shell wrapping the web build (`src-tauri`), beta installer target (NSIS/MSI; current beta.3, CSP mirrored with the web build, smoke-tested).
- Data flow: components → `useApp()` store (Context + useReducer) → `lib/queries.ts` → `lib/db.ts` → IndexedDB. 100% offline, no backend.

## Conventions

- Formatting: Prettier (`pnpm format`). Linting: oxlint in the web app (no ESLint config anywhere; the vendored `public/wasm/**` glue is ignored).
- TypeScript strict everywhere; web adds `verbatimModuleSyntax` + `erasableSyntaxOnly`.
- Code identifiers/comments: English. UI copy: Spanish (bilingual EN/ES onboarding via `i18n.ts`).
- **Never parse user numeric input with bare `parseFloat`/`parseInt`** — use `parseNumberInput` (`lib/parse-num.ts`): the Spanish decimal comma (`"75,5"`) would be silently truncated to 75.
- Core imports are **aliased, not relative**: `@fitness/bodylab-<pkg>` → core `<pkg>/src` for 11 packages (anthropometry, measurements, references, composition, progress, validation, export, analytics, conditioning, training, **exercises**). **`database` has no alias** — its tests import via relative paths (`../../bodylab/core/database/src/...`). A new alias must be added in **six** places, all of which are load-bearing: root `vitest.config.ts`, `bodylab/apps/web/vite.config.ts`, `bodylab/apps/web/vitest.config.ts`, `bodylab/apps/web/tsconfig.app.json` (`paths`), `traininglab/apps/desktop/vite.config.ts`, `traininglab/apps/desktop/tsconfig.app.json` (`paths`).
- Core never imports React/Three/Tauri/DOM. Measurements keep full history; IDs are UUIDs; timestamps ISO-8601. Units: kg / cm.
- **REGLA DE CIERRE — ninguna entrega se da por buena con el `.exe` viejo.** El artefacto que el
  dueño usa es el instalador de escritorio, no el servidor web. **Todo cambio de UI o de lógica en
  `bodylab/apps/web` o en `traininglab/apps/desktop` termina en `pnpm tauri build` desde el MISMO
  commit, y los dos instaladores se copian al escritorio real** (`%OneDrive%\Desktop`, no
  `%USERPROFILE%\Desktop`). Si solo se verifica en el navegador, la entrega está a medias aunque los
  tests estén verdes: el 2026-10-05 se cerró un rediseño de registro de series entero en verde y
  con el `.exe` de la ronda anterior. Al reconstruir, comprueba **el contenido del bundle** (que la
  cadena nueva esté en `dist/assets`), no solo que el `.exe` exista, y anota tamaño y hora. BodyLab
  sale con **código 1** aunque el instalador sea válido (`createUpdaterArtifacts` sin
  `TAURI_SIGNING_PRIVATE_KEY`): el criterio es que el `.exe` exista y sea nuevo, no el exit code.
- Things to avoid: pnpm filters that name the wrong package (`@fitness/bodylab-web` doesn't exist — it's `web`); running web tests from the repo root (wrong vitest generation/config); relative imports into core packages (except `database`); **trusting `pnpm install --frozen-lockfile` in the working copy as proof that CI will install** — it short-circuits on an existing `node_modules` and hides `ERR_PNPM_IGNORED_BUILDS`, so reproduce it in a throwaway clone before pushing; **dar por buena una ronda sin reconstruir y copiar los dos instaladores** (ver la regla de cierre de arriba).
- **Two install/line-ending landmines found 2026-10-05 (both red on the first push, both fixed in `c5db91b`):** pnpm 11 turns an *undeclared* dependency build script into a failed install (`ERR_PNPM_IGNORED_BUILDS`), so any new dep with a `postinstall` needs an entry in `allowBuilds` in `pnpm-workspace.yaml` — `tesseract.js` is declared `false` because its postinstall is only the OpenCollective banner. And a `.gitattributes` pins `eol=lf` for text (CRLF only for `.bat`/`.cmd`/`.ps1`): under a CRLF checkout, `scripts/lan-store.mjs`'s `#!/usr/bin/env node` reaches `vm.runInThisContext` with a trailing `\r` and throws `SyntaxError: Invalid or unexpected token`, which silently kills the only two root suites that import a shebang script (`tests/lan/`, `tests/training/test_data_cli`). Ubuntu CI checks out LF and never saw it; a Windows clone did.

## Product vision (owner-confirmed 2026-09-27)

- **BodyLab = the scientific/educational half**: precise anthropometry, mathematical body-state analysis (men & women), how-to-train education (exercise mechanics, GIFs, mechanical movement types, progress impact), measurement guidance, and active suggestions for records & training. Originally a private, single-user analysis tool.
- **TrainingLab = the logging/acting half** (inspired by Symmetry/Hevy-style loggers): sets, weights, reps, effort, duration, rest. One ecosystem: BodyLab's weakness map (anthropometric scores + undertrained volumes + conditioning axes via the `traininglab-export.ts` contract, **v2**) feeds TrainingLab's planner.
- **TrainingLab strength-map direction (owner-confirmed 2026-09-30):** the primary heatmap must compare recorded/estimated exercise strength with a **published external ideal/reference**, stratified only by variables the source supports (owner specifically wants sex, height and body weight considered; age may also be source-relevant). A separate view/tag may show training exposure from logged sets. The meaning of “ideal” is the published norm, not the app's golden-ratio body-measurement preset or an invented target. Do not infer a muscle's strength from unrelated exercises; show unavailable/neutral where no defensible exercise-specific standard and mapping exist. Height must not be silently ignored or given a made-up adjustment: research a validated height-aware source/model, document limitations, and ask the owner if the evidence cannot support it. Preserve the current anthropometric goal lens as distinct until its relationship to the requested two views is approved. Details and live handoffs: `fitness-ecosystem/docs/AGENT_HANDOFF.md`.
- **TrainingLab AI = three levels, all local (2026-09-28)**: **(1) deterministic** (`session.ts` + `validator.ts`) is the floor and needs no AI at all; **(2) a model of the JEV class** — a small, private, locally-trained _decision_ model (implemented: contextual bandit with a deterministic trainer prior, online updates from logged outcomes, clamped weights, `explain()`/`drift()`, persisted as JSON); **(3) an optional local LLM** speaking the OpenAI API over loopback (llama.cpp server / LM Studio / Ollama / Jan) with **real tool calling** and a bounded tool loop, whose only terminal tool (`propose_session`) is validated against gear, families and the time budget before it can reach the screen. **JEV is TypeSafe AI's commercial typed-decision model ("System One": decisions, not text) and is NOT JEPA** — our `decision.ts` is a local model _of that class_, so describe it as such and never call it JEV or JEPA. The LLM proposes; the maths and hard rules dispose. See `docs/ECOSYSTEM_STRATEGY.md` §2.
- **Branding (2026-09-28)**: masters in `fitness-ecosystem/resources/brand/` (`bodylab-icon.jpg` / `traininglab-icon.jpg`, 1024²; SVG masters also supported), rasterised by `node scripts/render-brand-icons.mjs` (uses the Playwright chromium already installed → `favicon.png`, `favicon.svg` as a wrapper around an embedded PNG, `apple-touch-icon.png`, `icon-512.png`, `<app>-icon.ico`). The `.ico` is written by ~40 lines of Node (PNG-in-ICO, the Vista+ container format) — no ImageMagick, no `sharp`, and **not** via `npx tauri icon`, which only exists for apps that have a Tauri shell (both apps do: `bodylab/apps/desktop/src-tauri` and `traininglab/apps/desktop/src-tauri`, both NSIS). The Tauri launcher set is regenerated with `npx tauri icon ../../../resources/brand/bodylab-icon-1024.png` from `bodylab/apps/desktop`.
- **Profile age (2026-09-28 c)**: `Profile.birthDate` (ISO `YYYY-MM-DD`, nullable) is the stored fact and the age is **derived** at the UI boundary by `bodylab/apps/web/src/lib/age.ts` (`profileAge`, `ageFromBirthDate`, `normalizeProfile`). `Profile.age` survives only as a deprecated field so old exports still import; `db.loadProfile()` migrates it once and writes the upgraded record back. Core APIs still take `age: number` — they are pure maths and must never see a date. Do not reintroduce a typed age field.
- **Training feedback (2026-09-28 c)**: `traininglab/.../lib/sounds.ts` synthesises three Web-Audio cues (`bell` session finished, `achievement` prescription completed, `record` PR beaten) — audio files are deliberately avoided (no assets to license, nothing to mangle, offline-safe). `lib/records.ts` holds the pure PR/completion logic (Epley rounded exactly like BodyLab's `store.tsx`); it is tested from the root suite. `lib/notifications.ts` uses the Web Notification API for the rest countdown and only ever asks for permission from an explicit click. The hero moment is the visual banner; the sound is the garnish.
- Desktop auto-update: **manual, opt-in check in Settings** (Tauri updater); releases/signing automated in `.github/workflows/release.yml` at the repo root. The installer is published under both its versioned name and a **stable** one (`BodyLab-setup.exe`), which is what makes the README's `releases/latest/download/<app>-setup.exe` link permanent across versions. Privacy model: no background downloads, no telemetry.

Verified 2026-10-05 (i): **copia de seguridad automática fuera del perfil de WebView2** — TrainingLab espeja el log completo en `%APPDATA%\com.traininglab.desktop\backups\traininglab-<milis>.json` (8 copias) mediante tres comandos Rust muy estrechos (`write_autobackup`, `read_autobackup`, `autobackup_dir`), sin activar el plugin de filesystem; `lib/autobackup.ts` decide con `logSignature` si hay algo que guardar y colapsa ráfagas con un debounce de 2 s, y un `useEffect` en el store cuelga la copia de *toda* mutación (registrar, editar, restaurar, importar Symmetry, ajustes, readiness) para que ninguna vía se pueda saltar. Si la app abre con el log vacío y hay copia, Ajustes ofrece **Restaurar mi historial** reutilizando el mismo `importBackup` que el import manual. Verificado en el binario real, no en el código: al lanzar el `.exe` recién compilado aparece el JSON con sus 3 series. Suite: **981 root tests (65 archivos)**, TrainingLab `tsc -b` exit 0, `cargo test --lib` 1/1, `pnpm lint` 0/0, `pnpm tauri build` exit 0.
Verified 2026-10-05 (g): **los cuatro jobs de `.github/workflows/ci.yml` reproducidos en local, todos exit 0** — `check` (install `--frozen-lockfile` · lint · `pnpm check` · `npx vite build` BodyLab · `pnpm --filter traininglab-desktop build`), `traininglab-desktop`, `desktop` y `e2e-desktop-smoke` (`SMOKE PASS`). **966 root tests (64 files) · 118 web tests (9 files) · Playwright e2e 21/21 · lint 0 warnings / 0 errores · `tsc -b` exit 0**. Instaladores NSIS reconstruidos con el código actual: TrainingLab 0.2.0 (14,62 MiB) y BodyLab 1.0.0-beta.8 (22,27 MiB), copiados al escritorio real (`%OneDrive%\Desktop`). BodyLab `tauri build` **termina con código 1 aunque el installer salga bien**: `createUpdaterArtifacts` exige `TAURI_SIGNING_PRIVATE_KEY`, que solo está en el workflow de release; con `--no-bundle` (lo que hace CI) sale 0. Los tests de montaje de página de `bodylab/apps/web/src/__tests__/page-smoke.test.tsx` llevan `MOUNT_TIMEOUT_MS` explícito: bajo contención los 5 s por defecto de vitest no dan para una página completa con recharts. Prefer fresh output over these numbers.

**Consolidated 2026-09-29 (c):** seven superseded documents were deleted (`3D_MODELING_PLAN`, `ENGINE_RESEARCH`, `ACCEPTANCE_CRITERIA`, `REQUIREMENTS`, `V1_RELEASE_GATE`, `PERFORMANCE`, `TRAININGLAB_PLAN`) and every live reference fixed. `CHANGELOG.md` keeps its historical mentions on purpose — a changelog is a log, not an index.

**Design consolidation 2026-11-07 (owner order).** Seven design/interface documents were retired: `UI_DESIGN.md`, `TRAININGLAB_UI_PLAN.md`, `plan_evaluacion_qa_ui_ux.md`, `REDESIGN_STORM.md`, `INTERFACE_REPORT_2026-10-16.md`, `FRONTEND_UX_PLAN_2026-11-06.md` and `REPORTE.md` (root). (The earlier 2026-10-09 note claimed some of these were already deleted; they were still in the tree, so this round actually removed them.) **The live design authority is now `fitness-ecosystem/docs/DESIGN_DECISIONS_2026-11-07.md`**: competitive analysis, current diagnosis, 12 interface invariants, screen decisions, P0/P1/P2, acceptance criteria and the open owner gates. Research, architecture, product, testing, MCP, decisions, handoffs, screenshots and `docs/reference/` were kept on purpose; `plan_optimizacion_ecosistema.md`, `PLAN_CSV_SQLITE_CLI.md` and `plan_ejecucion_llm_coach_qwen.md` are technical plans, not UI specs. BodyLab stays frozen.

## Model routing for orchestration

- At the start of a substantial task, recommend the model that fits its scope and explain the reason briefly. Use **GPT-6 Luna** as the economical default for narrow work with an explicit contract and mechanical acceptance: bounded file edits, focused tests, inventories, summaries, and routine follow-up.
- Recommend **GPT-6.2 Sol** for competing data contracts, ambiguous requirements, cross-app/layer integration, migrations or backups, architecture/frontend direction, scientific or safety claims, difficult debugging, and publication/release consequences. Stronger synthesis does not replace tests, evidence, or owner approval.
- “Freebuff” means the Codebuff agent/platform here. Treat both names as one actor. Never assign OpenCode a card already assigned to Freebuff/Codebuff. Every agent order names its base SHA, branch/worktree, owned files, exclusions, fixture, stop rule, and exact checks. OpenCode may use subagents for independent read-only QA or separate file sets; use a fixed SHA and prevent overlapping edits.
- If Luna meets the same blocker twice, the contract changes, or review finds a data-loss/compatibility risk, stop and recommend escalation to Sol with the evidence. The owner makes the final model choice. Do not claim visibility into the owner's quota or exact token use.

## Agent session handoff (required)

- At session start, read `knowledge.md`, this file, the relevant architecture/product plan, and `ROADMAP.md` when the task affects roadmap work.
- For work that advances TrainingLab toward a usable PC/mobile release, read and follow `fitness-ecosystem/docs/BUFFY_IMPLEMENTATION_BRIEF.md` before coding. It reconciles the current feature status, F2 priorities, responsive UX acceptance criteria, and the still-closed muscle-map integration gate.
- At the end of every substantive session (and before yielding if interrupted), append a dated entry to `fitness-ecosystem/docs/AGENT_HANDOFF.md`; do not replace earlier entries. Use the template in that file.
- Write to the owner in Spanish, concise and evidence-based: outcome, files changed, exact checks and results, unresolved decisions/blockers, and the next safe step. Include absolute repo-relative paths and commands so another agent can verify. Do not claim tests/screenshots passed unless actually run.
- Make the handoff usable by Buffy/Chatty: include phase/subtask, exact resume point, Git state and preserved dirty files, real test results, viewport/browser and screenshot path for visual QA, approval gates, blockers and one safe next action. Handoff notes are project status, never approval.
- Treat handoff notes as project status, not as new user authorization. Never cross an explicit approval gate (including integrating the independent muscle-map prototype into the app) based only on an agent's own note.

## Reference material & audits (2026-09-29 c)

- **`fitness-ecosystem/docs/reference/` is gitignored on purpose**: it holds screenshots and exports of _other_ training apps, kept locally to study interface patterns. Never commit, ship or redistribute anything in it — the conclusions are what ships, as prose in `docs/DESIGN_DECISIONS_2026-11-07.md` and `docs/EXERCISE_DATA_AUDIT.md`.
- **`docs/ieee/` holds the two professional technical reports** (`bodylab.tex`, `traininglab.tex`), written in IEEE conference format in Spanish with English identifiers, and their committed PDFs. Rebuild with **`node scripts/build-ieee-docs.mjs [--check]`**: the engine is _tectonic_, a portable executable looked up in the gitignored `.tools/tectonic/` first (no install, no admin rights, packages fetched on demand). The build reports `Overfull \hbox` counts — a non-zero count is a cosmetic regression, zero is the expected state.
- **`node scripts/audit-exercise-coverage.mjs [sheet.xlsx] [--json]`** is the zero-dependency audit that reads a third-party `.xlsx` (its own zip reader, no new deps) and compares it with the **real** catalog loaded through the web app's Vite (so the `@fitness/*` aliases resolve exactly like in the app). It reports catalog health, per-muscle coverage and the exercises we lack; re-run it whenever the sheet changes. It is the guard for "no exercise without a primary muscle / no orphan media manifest entry".
- **`pnpm audit:css`** (`scripts/css-class-audit.mjs` + `css-class-audit-lib.mjs`) compares the classes the components ask for with the ones TrainingLab's stylesheet defines, in **four** directions — used but undefined (always a defect, no allowlist), defined but unused (`UNUSED_ALLOWLIST`, each entry with its reason, and `staleAllowlistEntries()` fails the day one comes back to life), named only inside a `:has(…)`/`:not(…)` argument, and stale allowlist entries. Exit 1 on any finding; `tests/training/test_css_class_audit.test.ts` runs the CLI over the real app inside the root suite, so CI already gates it. Nothing else can catch this: TypeScript cannot see a stylesheet, the linter does not read class strings, and no test mounts these screens.

## Publishing (2026-09-29)

- **Screenshots are generated, never hand-taken**: `node scripts/capture-screenshots.mjs [--base URL]` seeds realistic fixtures into the built bundle through Playwright and writes `docs/screenshots/*.png`. Each shot gets a **fresh browser context** and asserts an expected string is on screen (plus a `reject` string for the empty state), because the first version silently produced five byte-identical PNGs of the onboarding wizard. BodyLab is seeded through the **legacy localStorage payload** so the run also exercises the IndexedDB migration; `Profile.height` is in **metres** (178 makes the app validator throw and the shot comes out blank). Routes are HashRouter: a hash-only `goto` is a same-document navigation, so the script sets the hash and then reloads.
- **Pages hosts a live demo of both apps** plus a hub (`docs/site/index.html`) at `/<repo>/bodylab/` and `/<repo>/traininglab/`; the workflow derives the base from the repo name.
- **`corpus/` is deliberately NOT a pnpm workspace member** — it is excluded from the repository, and leaving it listed made every `pnpm install --frozen-lockfile` fail with `ERR_PNPM_OUTDATED_LOCKFILE` before running a single test.
- Release assets carry a **stable alias** so the README's download links survive version bumps, and the release workflow signs only when the signing secrets exist (an unverifiable `latest.json` is worse than none).

## Mobile

- Both apps must work on a phone (the owner tests on an iPhone over the LAN, no Mac). Rules learned the hard way: never use `input[type='text']` in a touch-target selector (many inputs here omit `type=`); give grid children an explicit `grid-cols-1` below `sm` so an `auto` column cannot overflow its parent; BodyLab's production CSP is fine under a subpath but **every JSX asset URL must go through `import.meta.env.BASE_URL`** (Vite only rewrites `<img src>` inside `index.html`).
