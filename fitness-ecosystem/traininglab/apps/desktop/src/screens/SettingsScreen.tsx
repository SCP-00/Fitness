/**
 * Ajustes — everything that is not the session.
 *
 * The mockup's sections, in its order: perfil · objetivo · equipo ·
 * entrenamiento · datos · acerca de. The panels themselves already existed
 * (`GearPanel`, `SettingsPanel`, `CoachPanel`, `SharedPanel`, `MobileCard`); what
 * was missing was a place to put them that was not "the bottom of the logging
 * screen", and that is what this file is.
 *
 * Nothing here is a stub: every control writes through the store to IndexedDB.
 *
 * @module screens/SettingsScreen
 */

import { useState } from "react";
import {
  Activity,
  Bot,
  Cloud,
  Download,
  Dumbbell,
  FileJson,
  FlaskConical,
  Info,
  RotateCcw,
  Ruler,
  Settings2,
  Smartphone,
  Target,
  Upload,
  UserRound,
} from "lucide-react";
import { navigate } from "../app/router";
import { useStore, type ImportPreview } from "../app/store";
import { buildSetsCsv } from "../lib/export-csv";
import { isDesktopHost } from "../lib/autobackup";
import { canUndo, sortAudit } from "../lib/mcp-actions";
import { plannerCatalog } from "../lib/plan";
import { t, tInterp } from "../lib/i18n";
import { resolveBodyMapFigure } from "../lib/settings";
import { uid } from "../lib/uid";
import {
  freeGearName,
  gearShelf,
  withGearProfileDelete,
  withGearProfileName,
  withGearProfileRename,
  withGearProfileSwitch,
  withNewGearProfile,
  type GearProfileRule,
} from "../lib/gear-profiles";
import { Badge, Button, Chip, SectionCard, Switch } from "../ui/primitives";
import { GearPanel } from "../features/today/GearPanel";
import { GearProfileBar } from "../features/today/GearProfileBar";
import { GoalsPanel } from "../features/today/GoalsPanel";
import { SettingsPanel } from "../features/today/SettingsPanel";
import { CoachPanel, CoachResultView } from "../features/today/CoachPanel";
import { SharedPanel } from "../features/today/SharedPanel";
import { MobileCard } from "../features/today/MobileCard";
import { BodyLabSetsImport } from "../features/today/BodyLabSetsImport";
import { BodyLabMigration } from "../features/today/BodyLabMigration";
import { PrivateBackupRecovery } from "../features/today/PrivateBackupRecovery";
import { BodyLabReexport } from "../features/today/BodyLabReexport";

/**
 * Shown in "Acerca de". Kept in sync by hand with `src-tauri/tauri.conf.json`:
 * it is a display string, and reading it from the shell would mean a build-time
 * dependency for one line of text.
 */
const APP_VERSION = "0.2.0";

export default function SettingsScreen() {
  /** Result of the last restore attempt (or null). Hooks run before the guard. */
  const [backupNote, setBackupNote] = useState<string | null>(null);
  /** Result of the last sample-data action (or null). */
  const [demoNote, setDemoNote] = useState<string | null>(null);
  /**
   * The import awaiting confirmation: which file it came from, and what the
   * store says it would leave in the log. `null` is "nothing selected".
   *
   * The preview is a state variable rather than a re-parse on every render
   * because the store has to see the *same* log the numbers were computed
   * against — the counts would go stale the moment a set was logged.
   */
  const [importPreview, setImportPreview] = useState<
    (ImportPreview & { kind: "csv" | "symmetry"; file: File }) | null
  >(null);
  /** Result of the last import attempt (or null). */
  const [importNote, setImportNote] = useState<string | null>(null);
  /** True while a preview or an import is running. */
  const [importBusy, setImportBusy] = useState(false);
  const {
    settings,
    payload,
    model,
    sets,
    sessions,
    coachResult,
    coachBusy,
    health,
    syncing,
    sharedError,
    loadError,
    patch,
    handleFile,
    askCoach,
    cancelCoach,
    resetModel,
    addHealthRecord,
    removeHealthRecord,
    runSharedSync,
    exportBackup,
    importBackup,
    previewOwnerLog,
    previewSymmetry,
    importOwnerLog,
    importSymmetry,
    loadDemoData,
    clearDemoData,
    plan,
    mcpLedger,
    undoMcpAction,
  } = useStore();

  if (!settings) {
    return <div className="tl-loading">{t("common.loading")}</div>;
  }

  /**
   * Which drawing the Progreso map will paint, and where that answer came from
   * — the same helper the map itself calls, so the screen and the setting can
   * never disagree.
   */
  const figure = resolveBodyMapFigure(settings, payload);

  /**
   * The gear shelf (2026-10-20): the live inventory's name plus the parked
   * rooms. Read through the same sanitiser the store and the MCP validator use,
   * so the chip that says «En uso: Casa» cannot disagree with what a switch
   * would load.
   */
  const shelf = gearShelf(settings);
  /** The suggestion for a new profile: «Casa» now, «Gimnasio» once one exists. */
  const gearDefaultName = freeGearName(
    t(
      shelf.active ? "gear.profiles.suggestedNew" : "gear.profiles.defaultName",
    ),
    shelf,
  );
  /**
   * One write path for the four profile gestures. Each pure helper returns either
   * the next settings or the rule that refused it; this maps it onto the store,
   * and the bar renders the refusal in the owner's language.
   */
  const gearWrite = (
    run: () => ReturnType<typeof withGearProfileSwitch>,
  ): GearProfileRule | null => {
    const out = run();
    if (!out.ok) return out.rule;
    patch(out.settings);
    return null;
  };

  /**
   * Download every logged set as CSV. The file is built purely by
   * `buildSetsCsv` (BOM + `;` + decimal comma) and handed to the browser as a
   * Blob — no server, no library, nothing leaves the device.
   */
  const exportCsv = () => {
    const catalog = new Map(
      plannerCatalog().map((entry) => [entry.exercise.id, entry]),
    );
    const csv = buildSetsCsv(sets, {
      unit: settings.unit,
      lookup: (id) => {
        const entry = catalog.get(id);
        if (!entry) return null;
        return {
          nameEs: entry.exercise.name.es,
          nameEn: entry.exercise.name.en,
          primaryFamily: entry.primary,
          pattern: entry.traits.pattern,
          equipment: entry.exercise.equipment.es,
        };
      },
    });
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
      now.getDate(),
    )}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `traininglab-sets-${stamp}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  /** Local timestamp for the two download names (`YYYYMMDD-HHMM`). */
  const stampForFile = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
      now.getDate(),
    )}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  };

  /** Full JSON backup: series, sessions, health, settings and the local model. */
  const downloadBackup = async () => {
    try {
      const url = URL.createObjectURL(
        new Blob([await exportBackup()], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `traininglab-backup-${stampForFile()}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setBackupNote(null);
    } catch {
      setBackupNote(settings.language === "es"
        ? "No se pudo descargar la copia."
        : "Could not download the backup.");
    }
  };

  const restoreBackup = async (file: File) => {
    const result = await importBackup(file);
    setBackupNote(result.message);
  };

  /**
   * Read an import file and ask the store what it *would* leave in the log.
   *
   * One entry point for both sources — the kind decides which plan runs
   * (`previewOwnerLog` / `previewSymmetry`), and both share that plan with the
   * import itself, so the numbers below cannot drift from the numbers after the
   * import. Nothing is written here.
   */
  const previewImport = async (kind: "csv" | "symmetry", file: File) => {
    setImportBusy(true);
    setImportNote(null);
    const result = await (kind === "csv"
      ? previewOwnerLog(file)
      : previewSymmetry(file));
    setImportPreview({ ...result, kind, file });
    setImportBusy(false);
  };

  /** Apply the import that is on screen, and report what it did. */
  const confirmImport = async () => {
    if (!importPreview) return;
    setImportBusy(true);
    const result = await (importPreview.kind === "csv"
      ? importOwnerLog(importPreview.file)
      : importSymmetry(importPreview.file));
    setImportNote(result.message);
    setImportPreview(null);
    setImportBusy(false);
  };

  /**
   * Load (or remove) the eight weeks of sample history.
   *
   * Both halves report through one line, because the interesting part of either
   * answer is how many series moved — and because "I pressed it and nothing
   * seemed to happen" is the failure a demo loader is most likely to have.
   */
  const onDemo = async (action: "load" | "remove") => {
    const result =
      action === "load" ? await loadDemoData() : await clearDemoData();
    setDemoNote(result.message);
  };

  return (
    <>
      <header className="topbar">
        <div>
          <div className="topbar-title">{t("nav.settings")}</div>
          <div className="topbar-sub">{t("settings.pageHint")}</div>
        </div>
      </header>

      <div className="content">
        <div className="mx-auto w-full max-w-3xl flex flex-col gap-4">

      {/*
       * Sections are `<details>` (2026-09-30 f), in the order the plan fixes
       * (`DESIGN_DECISIONS_2026-11-07.md`, Ajustes): perfil · objetivo · equipo · entrenar ·
       * datos · acerca de. Collapsed by default because Ajustes is a reference
       * surface — you come here to change one thing, not to read everything —
       * and open by default for the two sections a new user is here to fill in.
       *
       * The profile section is *not* a local profile editor: BodyLab owns the
       * profile (weight, measures, sex) and TrainingLab reads it from the
       * import. The one local choice is which anatomical drawing the map paints.
       */}
      <SectionCard
        title={t("settings.section.profile")}
        hint={t("settings.section.profileHint")}
        icon={<UserRound className="w-4 h-4" />}
      >
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl tl-media-wash border border-[var(--tl-border)] grid place-items-center font-bold text-[var(--tl-accent)]">
            {(payload?.profile ? "B" : "TL").slice(0, 2)}
          </span>
          <div className="min-w-0">
            <p className="font-semibold leading-tight">
              {payload?.profile
                ? t("settings.profile.linked")
                : t("settings.profile.local")}
            </p>
            <p className="text-xs text-[var(--tl-text-muted)] mt-0.5">
              {payload
                ? t("settings.profile.bodylab")
                : t("settings.profile.bodylabNone")}
            </p>
          </div>
          <Badge
            tone={payload ? "success" : "neutral"}
            title={settings.sourcePath ?? t("today.noSource")}
          >
            {payload ? t("setup.loaded") : t("today.noSource")}
          </Badge>
        </div>

        {/* ── Figura anatómica del mapa 2D (Progreso) ─────────────────────── */}
        <div className="flex items-center justify-between gap-3 mt-5 mb-2">
          <h3 className="font-semibold flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--tl-accent)]" />
            {t("settings.figure.title")}
          </h3>
          <Badge tone="neutral">
            {figure.figure === "female"
              ? t("settings.figure.female")
              : t("settings.figure.male")}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["auto", "settings.figure.auto"],
              ["male", "settings.figure.male"],
              ["female", "settings.figure.female"],
            ] as const
          ).map(([value, label]) => (
            <Chip
              key={value}
              active={(settings.bodyMapFigure ?? "auto") === value}
              onClick={() => patch({ bodyMapFigure: value })}
            >
              {t(label)}
            </Chip>
          ))}
        </div>
        <p className="text-xs text-[var(--tl-text-muted)] mt-3 leading-relaxed">
          {figure.from === "bodylab"
            ? t("settings.figure.fromBodyLab")
            : figure.from === "default"
              ? t("settings.figure.fallback")
              : t("settings.figure.manual")}
        </p>
      </SectionCard>

      {/* ── Objetivo y preferencias ──────────────────────────────────────── */}
      <SectionCard
        title={t("settings.section.goal")}
        hint={t("settings.section.goalHint")}
        icon={<Target className="w-4 h-4" />}
      >
        <SettingsPanel
          goal={settings.goal}
          level={settings.level}
          budgetMin={settings.timeBudgetMin}
          daysPerWeek={settings.daysPerWeek}
          unit={settings.unit}
          useModel={settings.useDecisionModel}
          model={model}
          sound={settings.sound}
          notifications={settings.notifications}
          onGoal={(goal) => patch({ goal })}
          onLevel={(level) => patch({ level })}
          onBudget={(timeBudgetMin) =>
            patch({
              timeBudgetMin: Math.max(10, Math.min(240, timeBudgetMin || 30)),
            })
          }
          onDaysPerWeek={(daysPerWeek) =>
            patch({ daysPerWeek: Math.max(2, Math.min(6, daysPerWeek)) })
          }
          onUnit={(unit) => patch({ unit })}
          onToggleModel={(useDecisionModel) => patch({ useDecisionModel })}
          onResetModel={resetModel}
          onSound={(p) => patch({ sound: { ...settings.sound, ...p } })}
          onNotifications={(p) =>
            patch({ notifications: { ...settings.notifications, ...p } })
          }
        />
      </SectionCard>

      {/* ── Equipo disponible ────────────────────────────────────────────── */}
      <SectionCard
        title={t("gear.title")}
        hint={t("gear.hint")}
        icon={<Dumbbell className="w-4 h-4" />}
        defaultOpen={false}
      >
        <GearProfileBar
          active={shelf.active}
          parked={shelf.parked}
          hasItems={settings.inventory.length > 0}
          defaultName={gearDefaultName}
          onName={(name) =>
            gearWrite(() =>
              withGearProfileName(settings, name, uid()),
            )
          }
          onNew={(name) =>
            gearWrite(() =>
              withNewGearProfile(settings, name, uid()),
            )
          }
          onRename={(id, name) =>
            gearWrite(() => withGearProfileRename(settings, id, name))
          }
          onSwitch={(id) =>
            gearWrite(() => withGearProfileSwitch(settings, id))
          }
          onDelete={(id) =>
            gearWrite(() => withGearProfileDelete(settings, id))
          }
        />
        <GearPanel
          inventory={settings.inventory}
          onChange={(inventory) => patch({ inventory })}
          available={plan?.gearNote.usable ?? 0}
          total={(plan?.gearNote.usable ?? 0) + (plan?.gearNote.excluded ?? 0)}
        />
      </SectionCard>

      {/* ── Objetivos corporales (the goal lens of the 2D map) ─────────── */}
      <SectionCard
        title={t("settings.goals.title")}
        hint={t("settings.goals.hint")}
        icon={<Ruler className="w-4 h-4" />}
        defaultOpen={false}
      >
        <GoalsPanel
          waistCm={settings.waistCm ?? null}
          targets={settings.goalTargets ?? {}}
          onWaist={(waistCm) => patch({ waistCm })}
          onTargets={(goalTargets) => patch({ goalTargets })}
        />
      </SectionCard>

      {/* ── Asistente local ──────────────────────────────────────────────── */}
      <SectionCard
        title={t("coach.title")}
        hint={t("settings.section.coachHint")}
        icon={<Bot className="w-4 h-4" />}
        defaultOpen={false}
        actions={
          /* Short status word, like every other SectionCard: the full sentence
             («El coach local está apagado — se usa el plan determinista.») is
             rendered inside the panel and, as a nowrap badge, pushed the
             settings page 40 px sideways at 320 px (audited 2026-10-24). */
          <Badge tone={settings.llm.enabled ? "success" : "neutral"}>
            {settings.llm.enabled ? t("coach.onBadge") : t("coach.offBadge")}
          </Badge>
        }
      >
        <CoachPanel
          llm={settings.llm}
          onLlmChange={(llm) => patch({ llm })}
          onAsk={askCoach}
          onCancel={cancelCoach}
          busy={coachBusy}
        />
        {/*
         * The agent's seat is a screen of its own (2026-10-24): asking a model
         * over MCP, or pasting an answer, needs a brief to copy and a result to
         * read, which is more than a settings row should carry.
         */}
        <button
          type="button"
          className="btn tl-focusable mt-3"
          onClick={() => navigate("coach")}
        >
          <Bot className="w-4 h-4" />
          {t("coach.page.title")}
        </button>
        {coachResult && (
          <div className="mt-4">
            <CoachResultView result={coachResult} />
          </div>
        )}
      </SectionCard>

      {/* ── Datos: BodyLab ───────────────────────────────────────────────── */}
      {/*
       * Open when there is no export yet (2026-10-30). The owner's report was
       * literal: "es difícil hallar el archivo de importación". A collapsed
       * section named after another app is not a place you look; an open one
       * with the exact steps is. With a payload already loaded it stays shut,
       * because then it is reference, not a task.
       */}
      <SectionCard
        title={t("setup.title")}
        hint={t("settings.section.bodylabHint")}
        icon={<FileJson className="w-4 h-4" />}
        defaultOpen={!payload}
        actions={
          <Badge tone={payload ? "success" : "neutral"}>
            {payload ? t("setup.loaded") : t("today.noSource")}
          </Badge>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl tl-btn-ghost text-sm cursor-pointer">
            {t("setup.chooseFile")}
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
              }}
            />
          </label>
          {payload?.profile && (
            <span className="text-xs text-[var(--tl-text-muted)]">
              {payload.profile.height} cm · {payload.profile.weight ?? "—"} kg ·{" "}
              {payload.profile.age ?? "—"} a
            </span>
          )}
          {payload?.conditioning?.conditioningScore != null && (
            <Badge
              tone={
                payload.conditioning.conditioningScore < 60
                  ? "warning"
                  : "success"
              }
            >
              conditioning {payload.conditioning.conditioningScore}/100
            </Badge>
          )}
          {!payload && (
            <span className="text-xs text-[var(--tl-text-muted)]">
              {plannerCatalog().length} {t("settings.catalogNote")}
            </span>
          )}
          {loadError && (
            <span className="text-xs text-[var(--tl-danger)]">{loadError}</span>
          )}
        </div>
        <p className="text-xs text-[var(--tl-text-muted)] mt-3">
          {t("settings.importSteps")}
        </p>
        <p className="text-xs text-[var(--tl-text-muted)] mt-1">
          {t("settings.importHint")}
        </p>
        <BodyLabMigration language={settings.language} />
        <PrivateBackupRecovery language={settings.language} />
        <BodyLabSetsImport language={settings.language} sets={sets} sessions={sessions} importBackup={importBackup} />
      </SectionCard>

      {/* ── Mis datos: CSV (Excel + LLM) y copia completa (restaurar) ─────── */}
      <SectionCard
        title={t("data.title")}
        hint={t("backup.hint")}
        icon={<Download className="w-4 h-4" />}
        defaultOpen={false}
        actions={
          <Badge tone="neutral">
            {tInterp("data.setsCount", { n: sets.length })}
          </Badge>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <span data-testid="export-csv">
            <Button size="sm" onClick={exportCsv}>
              {t("data.exportCsv")}
            </Button>
          </span>
          <span className="text-xs text-[var(--tl-text-muted)] max-w-md">
            {t("data.exportHint")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-4 pt-4 border-t border-[var(--tl-border)]">
          <span data-testid="export-backup">
            <Button size="sm" variant="ghost" onClick={downloadBackup}>
              <Download className="w-3.5 h-3.5" />
              {t("backup.export")}
            </Button>
          </span>
          <label
            data-testid="restore-backup"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl tl-btn-ghost text-xs font-semibold cursor-pointer tl-focusable"
          >
            <Upload className="w-3.5 h-3.5" />
            {t("backup.restore")}
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void restoreBackup(f);
                e.target.value = "";
              }}
            />
          </label>
          <span className="text-xs text-[var(--tl-text-muted)] max-w-md">
            {t("backup.hint")}
          </span>
        </div>
        <BodyLabReexport language={settings.language} />
        {backupNote && (
          <p
            role="status"
            className="mt-3 text-xs flex items-center gap-1.5 text-[var(--tl-text-secondary)]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[var(--tl-accent)]" />
            {backupNote}
          </p>
        )}
      </SectionCard>

      {/*
       * ── Importar historial ──────────────────────────────────────────
       *
       * The two importers (`lib/owner-log.ts` for his corrected CSV and
       * `lib/symmetry.ts` for the OCR backup) have always existed in the store
       * and had **no screen**: importing meant writing IndexedDB by hand or
       * asking an agent over MCP. This section is that missing surface, and its
       * whole shape is "look before you leap": the file is parsed, deduped
       * against the log and *reported* — new sets, new sessions, rows already
       * present, rows the converters refuse to invent an id for — and only the
       * confirmation writes anything.
       *
       * The numbers come from the same plan the import runs (see
       * `planOwnerLog`/`planSymmetry` in the store), so a preview that says
       * "442 series nuevas" cannot turn into a different import.
       */}
      <SectionCard
        title={t("import.title")}
        hint={t("import.hint")}
        icon={<Upload className="w-4 h-4" />}
        defaultOpen={false}
      >
        <div className="flex flex-wrap items-center gap-3">
          <label
            data-testid="import-csv"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl tl-btn-ghost text-xs font-semibold cursor-pointer tl-focusable"
          >
            {t("import.csvLabel")}
            <input
              type="file"
              accept=".csv,.txt,.xlsx,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void previewImport("csv", f);
                e.target.value = "";
              }}
            />
          </label>
          <label
            data-testid="import-symmetry"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl tl-btn-ghost text-xs font-semibold cursor-pointer tl-focusable"
          >
            {t("import.symmetryLabel")}
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void previewImport("symmetry", f);
                e.target.value = "";
              }}
            />
          </label>
          <span className="text-xs text-[var(--tl-text-muted)] max-w-md">
            {t("import.filesHint")}
          </span>
        </div>

        {importBusy && (
          <p className="mt-3 text-xs text-[var(--tl-text-muted)]">
            {t("common.loading")}
          </p>
        )}

        {importPreview && !importPreview.ok && (
          <p role="alert" className="mt-3 text-xs text-[var(--tl-danger)]">
            {t(importPreview.errorKey ?? "ownerlog.error.file")}
          </p>
        )}

        {importPreview?.ok && (
          <div
            role="status"
            className="mt-4 pt-4 border-t border-[var(--tl-border)]"
          >
            <p className="text-sm">
              {tInterp("import.preview", {
                sets: importPreview.sets,
                sessions: importPreview.sessions,
              })}
            </p>
            {importPreview.duplicates > 0 && (
              <p className="text-xs text-[var(--tl-text-muted)] mt-1">
                {tInterp("import.previewDuplicates", {
                  n: importPreview.duplicates,
                })}
              </p>
            )}
            {importPreview.skipped > 0 && (
              <p className="text-xs text-[var(--tl-text-muted)] mt-1">
                {tInterp("import.previewSkipped", { n: importPreview.skipped })}
              </p>
            )}
            {importPreview.sets === 0 && (
              <p className="text-xs text-[var(--tl-text-secondary)] mt-1">
                {t("import.previewNothing")}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <span data-testid="import-confirm">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={importBusy || importPreview.sets === 0}
                  onClick={() => void confirmImport()}
                >
                  {t("import.confirm")}
                </Button>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setImportPreview(null)}
              >
                {t("common.cancel")}
              </Button>
            </div>
          </div>
        )}

        {importNote && (
          <p
            role="status"
            className="mt-3 text-xs flex items-center gap-1.5 text-[var(--tl-text-secondary)]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[var(--tl-accent)]" />
            {importNote}
          </p>
        )}
      </SectionCard>

      {/*
       * ── Datos de ejemplo ───────────────────────────────────────────
       *
       * Placed right after the data section, because that is what it is: a way
       * to put data in, and its exact inverse. It is not a hidden developer
       * switch — the app is a beta used by one person, and being able to see the
       * redesigned screens with eight weeks in them is worth a visible button, as
       * long as it says what it does and can be undone in one tap.
       */}
      <SectionCard
        title={t("demo.title")}
        hint={t("demo.hint")}
        icon={<FlaskConical className="w-4 h-4" />}
        defaultOpen={false}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span data-testid="load-demo">
            <Button size="sm" onClick={() => void onDemo("load")}>
              <FlaskConical className="w-3.5 h-3.5" />
              {t("demo.load")}
            </Button>
          </span>
          <span data-testid="clear-demo">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void onDemo("remove")}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t("demo.remove")}
            </Button>
          </span>
          <span className="text-xs text-[var(--tl-text-muted)] max-w-md">
            {t("demo.hint")}
          </span>
        </div>
        {demoNote && (
          <p
            role="status"
            className="mt-3 text-xs flex items-center gap-1.5 text-[var(--tl-text-secondary)]"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[var(--tl-accent)]" />
            {demoNote}
          </p>
        )}
      </SectionCard>

      {/* ── Red de casa ──────────────────────────────────────────────────── */}
      <SectionCard
        title={t("shared.title")}
        hint={t("settings.lanSwitchHint")}
        icon={<Cloud className="w-4 h-4" />}
        defaultOpen={false}
        actions={
          <span onClick={(e) => e.stopPropagation()}>
            <Switch
              checked={settings.shared.enabled}
              onChange={(enabled) =>
                patch({ shared: { ...settings.shared, enabled } })
              }
              label={t("settings.lanSwitch")}
            />
          </span>
        }
      >
        <SharedPanel
          settings={settings.shared}
          health={health}
          syncing={syncing}
          lastError={sharedError}
          onSettings={(p) => patch({ shared: { ...settings.shared, ...p } })}
          onAddHealth={addHealthRecord}
          onRemoveHealth={removeHealthRecord}
          onSyncNow={() => void runSharedSync({ report: true })}
        />
      </SectionCard>

      {/* ── Acciones de agentes (canal MCP) ─────────────────────────────── */}
      <SectionCard
        title={t("settings.mcp.title")}
        hint={t("settings.mcp.hint")}
        icon={<Bot className="w-4 h-4" />}
        defaultOpen={false}
        actions={<Badge tone="neutral">{mcpLedger.length}</Badge>}
      >
        {mcpLedger.length === 0 ? (
          <p className="text-xs text-[var(--tl-text-muted)]">
            {isDesktopHost()
              ? t("settings.mcp.empty")
              : t("settings.mcp.desktopOnly")}
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="mcp-audit-list">
            {sortAudit(mcpLedger).map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-3 bg-[var(--tl-surface-2)] rounded-xl px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      tone={
                        entry.undoneAt
                          ? "neutral"
                          : entry.status === "applied"
                            ? "success"
                            : "danger"
                      }
                    >
                      {entry.undoneAt
                        ? t("settings.mcp.undone")
                        : entry.status === "applied"
                          ? t("settings.mcp.applied")
                          : t("settings.mcp.rejected")}
                    </Badge>
                    <span className="text-sm text-[var(--tl-text-secondary)]">
                      {entry.detail[settings.language]}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--tl-text-muted)] mt-1">
                    {tInterp("settings.mcp.requestedBy", { o: entry.origin })}
                    {entry.appliedAt
                      ? ` · ${new Date(entry.appliedAt).toLocaleString()}`
                      : ""}
                    {entry.rule
                      ? ` · ${tInterp("settings.mcp.rule", { r: entry.rule })}`
                      : ""}
                  </p>
                </div>
                {canUndo(entry) && (
                  <span onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="sm"
                      onClick={() => void undoMcpAction(entry.id)}
                      title={t("settings.mcp.undo")}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t("settings.mcp.undo")}
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {/* ── Móvil ────────────────────────────────────────────────────────── */}
      <SectionCard
        title={t("mobile.title")}
        icon={<Smartphone className="w-4 h-4" />}
        defaultOpen={false}
      >
        <MobileCard />
      </SectionCard>

      {/* ── Acerca de ────────────────────────────────────────────────────── */}
      <SectionCard
        title={t("settings.section.about")}
        icon={<Settings2 className="w-4 h-4" />}
        defaultOpen={false}
      >
        <div className="flex items-start gap-3">
          <div className="text-sm">
            <p className="font-semibold">
              TrainingLab <span className="tabular-nums">v{APP_VERSION}</span>
            </p>
            <p className="text-xs text-[var(--tl-text-muted)] mt-1">
              {t("settings.about.privacy")}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <Button size="sm" onClick={() => navigate("exercises")}>
                {t("nav.exercises")}
              </Button>
              <Button size="sm" onClick={() => navigate("week")}>
                {t("nav.week")}
              </Button>
            </div>
          </div>
        </div>
      </SectionCard>

          <p className="text-[12px] text-[var(--tl-text-muted)] text-center flex items-center justify-center gap-1.5">
            <Info size={12} />
            {t("settings.about.offline")}
          </p>
        </div>
      </div>
    </>
  );
}
