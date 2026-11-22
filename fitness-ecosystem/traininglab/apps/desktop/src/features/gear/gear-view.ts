/**
 * Gear presentation helpers shared by Rutinas and Ajustes.
 *
 * The planner stays the only authority on what an inventory row grants: this
 * module calls the same `ownedCapabilities` + `isUsable` pair used by `lib/plan`
 * and only turns its output into labels and a before/after diff for the UI.
 * A preview never writes to the store — the panel calls `onChange` only when the
 * user confirms.
 *
 * @module features/gear/gear-view
 */

import {
  ownedCapabilities,
  type OwnedEquipment,
} from "@fitness/bodylab-exercises";
import { isUsable, plannerCatalog } from "../../lib/plan";

type Capability = OwnedEquipment["capabilities"][number];

const CAPABILITY_LABELS: Partial<Record<Capability, string>> = {
  bodyweight: "Peso corporal",
  mat: "Colchoneta",
  dumbbell: "Mancuernas",
  kettlebell: "Pesa rusa",
  barbell: "Barra y discos",
  bench: "Banca",
  rack: "Rack",
  pullup_bar: "Barra de dominadas",
  dip_bars: "Barras de fondos",
  rings: "Anillas",
  bands: "Bandas",
  cable: "Polea",
  machines: "Máquinas",
  bike: "Bici",
  jump_rope: "Cuerda",
  box: "Cajón",
  ab_wheel: "Rueda abdominal",
  strap: "Correas",
  stairs: "Escalones",
};

/** Spanish label for a planner capability; the id is the honest fallback. */
export function capabilityLabel(capability: Capability): string {
  return CAPABILITY_LABELS[capability] ?? capability.replaceAll("_", " ");
}

export type GearIconKind = "bike" | "machine" | "mat" | "weight" | "tool";

/** One of four own icons per row, chosen from the capabilities it actually grants. */
export function gearIconKind(item: OwnedEquipment): GearIconKind {
  const capabilities = item.capabilities;
  if (capabilities.includes("bike")) return "bike";
  if (capabilities.some((cap) => ["machines", "cable", "rack"].includes(cap)))
    return "machine";
  if (
    capabilities.some((cap) =>
      ["mat", "bands", "jump_rope", "strap", "stairs"].includes(cap),
    )
  )
    return "mat";
  if (
    capabilities.some((cap) =>
      ["dumbbell", "kettlebell", "barbell", "bench"].includes(cap),
    )
  )
    return "weight";
  return "tool";
}

export interface GearImpact {
  /** Exercise ids the planner would allow with this inventory. */
  usableIds: Set<string>;
  usableCount: number;
  totalCount: number;
  /** Ids that become usable compared with the inventory currently stored. */
  gained: string[];
  /** Ids that stop being usable compared with the inventory currently stored. */
  lost: string[];
}

/**
 * Compare a proposed inventory with the one already applied. Both sides use the
 * planner's own gate, so a row can never claim an exercise the session builder
 * would refuse. Pure: the caller decides when (or whether) to persist.
 */
export function gearImpact(
  current: OwnedEquipment[],
  proposed: OwnedEquipment[],
): GearImpact {
  const catalog = plannerCatalog();
  const usableWith = (items: OwnedEquipment[]): Set<string> => {
    const owned = ownedCapabilities(items) as unknown as Set<string>;
    return new Set(
      catalog
        .filter((entry) => isUsable(entry, owned))
        .map((entry) => entry.exercise.id),
    );
  };
  const before = usableWith(current);
  const after = usableWith(proposed);
  return {
    usableIds: after,
    usableCount: after.size,
    totalCount: catalog.length,
    gained: [...after].filter((id) => !before.has(id)),
    lost: [...before].filter((id) => !after.has(id)),
  };
}
