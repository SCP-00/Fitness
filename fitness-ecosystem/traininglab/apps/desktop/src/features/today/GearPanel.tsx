/**
 * Gear panel — the user declares what they own, ONE ITEM AT A TIME.
 *
 * This is the gate that makes the planner honest: a mountain bike or a pair of
 * adjustable dumbbells are inventory rows, and every prescription is filtered
 * through the capabilities they grant.
 *
 * **U4.1 (2026-11-22).** Editing is staged. Typing in a label or a load field
 * no longer writes to IndexedDB on every keystroke: the row shows a local draft,
 * the impact panel recomputes the planner's usable catalogue *before* the write,
 * and only «Guardar» calls `onChange`. «Cancelar» discards the draft. Removing a
 * row asks once. The daily «not available today» switch is deliberately absent:
 * that contract belongs to Sol/D2, and pretending it exists here would corrupt
 * the one inventory every consumer reads.
 *
 * @module features/today/GearPanel
 */

import { useMemo, useState } from "react";
import {
  Activity,
  Bike,
  Check,
  Dumbbell,
  Gauge,
  Pencil,
  Plus,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  EQUIPMENT_PRESETS,
  ownedFromPreset,
  type OwnedEquipment,
} from "@fitness/bodylab-exercises";
import { t, tInterp, getLanguage } from "../../lib/i18n";
import { parseNumberInput } from "../../lib/parse-num";
import { exerciseName } from "../../lib/plan";
import { uid } from "../../lib/uid";
import { Badge, SectionCard } from "../../ui/primitives";
import { capabilityLabel, gearIconKind, gearImpact } from "../gear/gear-view";

type Pending = { item: OwnedEquipment; mode: "new" | "edit" };

function GearIcon({ item }: { item: OwnedEquipment }) {
  const className = "w-4 h-4";
  switch (gearIconKind(item)) {
    case "bike":
      return <Bike className={className} />;
    case "machine":
      return <Gauge className={className} />;
    case "mat":
      return <Activity className={className} />;
    case "weight":
      return <Dumbbell className={className} />;
    default:
      return <Wrench className={className} />;
  }
}

function GearRowEditor({
  item,
  testId,
  onChange,
  onSave,
  onCancel,
}: {
  item: OwnedEquipment;
  testId: string;
  onChange: (next: OwnedEquipment) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const patch = (over: Partial<OwnedEquipment>) =>
    onChange({ ...item, ...over });

  return (
    <div
      className="rounded-xl border border-[var(--tl-accent)] bg-[var(--tl-surface-2)] px-3 py-2 flex flex-wrap items-center gap-3"
      data-testid={testId}
    >
      <span className="text-[var(--tl-accent)]">
        <GearIcon item={item} />
      </span>
      <input
        value={item.label}
        onChange={(event) => patch({ label: event.target.value })}
        className="gear-label-input bg-transparent text-sm font-medium flex-1 min-w-[140px] focus:outline-none"
        aria-label={t("gear.title")}
      />
      {item.maxLoadKg !== null && (
        <label className="flex items-center gap-1 text-[12px] text-[var(--tl-text-muted)]">
          {t("gear.maxLoad")}
          <input
            type="number"
            min={1}
            step={0.5}
            value={item.maxLoadKg ?? ""}
            onChange={(event) =>
              patch({
                maxLoadKg: parseNumberInput(event.target.value) ?? 0,
              })
            }
            className="tl-input w-20 px-2 py-1 text-xs tabular-nums"
          />
        </label>
      )}
      {item.incrementKg !== null && (
        <label className="flex items-center gap-1 text-[12px] text-[var(--tl-text-muted)]">
          {t("gear.increment")}
          <input
            type="number"
            min={0.25}
            step={0.25}
            value={item.incrementKg ?? ""}
            onChange={(event) =>
              patch({
                incrementKg: parseNumberInput(event.target.value) ?? 0,
              })
            }
            className="tl-input w-20 px-2 py-1 text-xs tabular-nums"
          />
        </label>
      )}
      <button
        type="button"
        onClick={onSave}
        className="flex items-center gap-1 px-3 py-1.5 rounded-lg tl-btn-primary text-xs tl-focusable"
        data-testid="gear-save"
      >
        <Check className="w-3.5 h-3.5" />
        {t("common.save")}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-[var(--tl-text-muted)] hover:text-[var(--tl-text)] tl-focusable"
        data-testid="gear-cancel"
      >
        <X className="w-3.5 h-3.5" />
        {t("gear.profiles.cancel")}
      </button>
    </div>
  );
}

export function GearPanel({
  inventory,
  onChange,
  available,
  total,
}: {
  inventory: OwnedEquipment[];
  onChange: (next: OwnedEquipment[]) => void;
  available: number;
  total: number;
}) {
  const [presetId, setPresetId] = useState("dumbbells-adjustable");
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const lang = getLanguage();
  const preset = EQUIPMENT_PRESETS.find((p) => p.id === presetId);

  const proposed = useMemo(() => {
    if (!pending) return inventory;
    if (pending.mode === "new") return [...inventory, pending.item];
    return inventory.map((item) =>
      item.id === pending.item.id ? pending.item : item,
    );
  }, [inventory, pending]);
  const impact = useMemo(
    () => gearImpact(inventory, proposed),
    [inventory, proposed],
  );

  const startAdd = () => {
    const item = ownedFromPreset(presetId, uid());
    if (!item) return;
    const label =
      EQUIPMENT_PRESETS.find((p) => p.id === presetId)?.name[lang] ??
      item.label;
    setConfirmRemove(null);
    setPending({ item: { ...item, label }, mode: "new" });
  };

  const commit = () => {
    if (!pending) return;
    onChange(proposed);
    setPending(null);
    setConfirmRemove(null);
  };

  const remove = (id: string) => {
    onChange(inventory.filter((item) => item.id !== id));
    if (pending?.item.id === id) setPending(null);
    setConfirmRemove(null);
  };

  const diffLine = (ids: string[], sign: "+" | "−") =>
    ids.length === 0
      ? null
      : `${sign}${ids
          .slice(0, 3)
          .map((id) => exerciseName(id, lang))
          .join(", ")}${ids.length > 3 ? ` +${ids.length - 3}` : ""}`;

  return (
    <SectionCard
      title={t("gear.title")}
      hint={t("gear.hint")}
      icon={<Wrench className="w-4 h-4" />}
      actions={
        <Badge tone={available > 60 ? "success" : "accent"}>
          {tInterp("gear.available", { n: available, total })}
        </Badge>
      }
    >
      {/* Add row: staged, like an edit — nothing is written until Guardar. */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <select
          value={presetId}
          onChange={(event) => setPresetId(event.target.value)}
          className="tl-input px-3 py-2 text-sm w-full sm:w-auto sm:flex-1 min-w-0"
        >
          {EQUIPMENT_PRESETS.filter((p) => p.id !== "bodyweight").map((p) => (
            <option key={p.id} value={p.id}>
              {p.name[lang]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={startAdd}
          disabled={pending?.mode === "new"}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl tl-btn-primary text-sm tl-focusable disabled:opacity-40"
          data-testid="gear-add"
        >
          <Plus className="w-4 h-4" />
          {t("gear.add")}
        </button>
      </div>
      {preset?.hint && (
        <p className="text-xs text-[var(--tl-text-muted)] mb-4 -mt-2">
          {preset.hint[lang]}
        </p>
      )}

      <div
        className="rounded-xl border border-[var(--tl-border)] bg-[var(--tl-surface-2)] px-3 py-2.5 mb-4"
        data-testid="gear-impact"
      >
        <p className="text-xs text-[var(--tl-text-secondary)]">
          {pending
            ? `${tInterp("gear.available", {
                n: impact.usableCount,
                total: impact.totalCount,
              })} · vista previa sin guardar`
            : tInterp("gear.available", { n: available, total })}
        </p>
        {pending && (
          <>
            {diffLine(impact.gained, "+") && (
              <p
                className="text-[12px] mt-1"
                style={{ color: "var(--tl-accent)" }}
              >
                Ganarías: {diffLine(impact.gained, "+")}
              </p>
            )}
            {diffLine(impact.lost, "−") && (
              <p
                className="text-[12px] mt-1"
                style={{ color: "var(--tl-warning)" }}
              >
                Perderías: {diffLine(impact.lost, "−")}
              </p>
            )}
          </>
        )}
      </div>

      {inventory.length === 0 && pending?.mode !== "new" ? (
        <p className="text-sm text-[var(--tl-text-muted)]">{t("gear.empty")}</p>
      ) : (
        <ul className="space-y-2">
          {inventory.map((item) => {
            const isPending =
              pending?.mode === "edit" && pending.item.id === item.id;
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3 bg-[var(--tl-surface-2)] rounded-xl px-3 py-2"
                data-testid={`gear-item-${item.id}`}
              >
                {isPending ? (
                  <GearRowEditor
                    item={pending.item}
                    testId={`gear-edit-${item.id}`}
                    onChange={(next) =>
                      setPending({ item: next, mode: "edit" })
                    }
                    onSave={commit}
                    onCancel={() => setPending(null)}
                  />
                ) : (
                  <>
                    <span className="text-[var(--tl-accent)]">
                      <GearIcon item={item} />
                    </span>
                    <span className="text-sm font-medium flex-1 min-w-[140px]">
                      {item.label}
                    </span>
                    <span className="row-wrap" style={{ gap: 4 }}>
                      <Badge tone="success">En uso</Badge>
                      <Badge tone="neutral">Hoy: disponible</Badge>
                      {item.capabilities.slice(0, 3).map((capability) => (
                        <span key={capability} className="tag">
                          {capabilityLabel(capability)}
                        </span>
                      ))}
                    </span>
                    {item.setupMin > 0 && (
                      <span className="text-[12px] text-[var(--tl-text-muted)]">
                        {tInterp("gear.setup", { n: item.setupMin })}
                      </span>
                    )}
                    {item.maxLoadKg !== null && (
                      <span className="text-[12px] text-[var(--tl-text-muted)]">
                        {t("gear.maxLoad")}: {item.maxLoadKg}
                      </span>
                    )}
                    {item.incrementKg !== null && (
                      <span className="text-[12px] text-[var(--tl-text-muted)]">
                        {t("gear.increment")}: {item.incrementKg}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRemove(null);
                        setPending({ item: { ...item }, mode: "edit" });
                      }}
                      className="p-1.5 rounded-lg text-[var(--tl-text-muted)] hover:text-[var(--tl-text)] tl-focusable"
                      aria-label={t("ru.detail.edit")}
                      data-testid="gear-edit-open"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmRemove === item.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => remove(item.id)}
                          className="px-2 py-1 rounded-lg text-xs text-red-400 border border-[var(--tl-border)] tl-focusable"
                          data-testid="gear-remove-yes"
                        >
                          {t("ru.detail.deleteYes")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemove(null)}
                          className="px-2 py-1 rounded-lg text-xs text-[var(--tl-text-muted)] tl-focusable"
                          data-testid="gear-remove-no"
                        >
                          {t("gear.profiles.cancel")}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemove(item.id)}
                        className="p-1.5 rounded-lg text-[var(--tl-border-strong)] hover:text-red-400 tl-focusable"
                        aria-label={t("common.delete")}
                        data-testid="gear-remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </li>
            );
          })}
          {pending?.mode === "new" && (
            <li>
              <GearRowEditor
                item={pending.item}
                testId="gear-draft-new"
                onChange={(next) => setPending({ item: next, mode: "new" })}
                onSave={commit}
                onCancel={() => setPending(null)}
              />
            </li>
          )}
        </ul>
      )}

      <p className="text-xs text-[var(--tl-text-muted)] mt-4" role="status">
        La exclusión diaria («no disponible hoy») todavía no está disponible: el
        contrato lo revisa Sol/D2. Mientras tanto, este{" "}
        <a href="#/ajustes" className="tl-focusable">
          inventario efectivo
        </a>{" "}
        es lo único que lee el planificador; cambiarlo aquí recalcula los
        ejercicios disponibles y no borra lo registrado.
      </p>
    </SectionCard>
  );
}
