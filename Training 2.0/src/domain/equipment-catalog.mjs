/**
 * Training 2.0 — the gym equipment catalogue, one card per piece.
 *
 * The demo already knew twelve gear IDs: the eight gym pieces in
 * `state/demo.mjs` (`gearCatalog`) and the four home items in
 * `domain/plan-equipment.mjs` (`DEMO_GEAR`). This module gives them names,
 * categories and a machine card without changing either source: the inventory
 * still decides what the athlete owns, and the week projection still decides
 * what that inventory allows.
 *
 * What the catalogue adds is a *visual* shelf — pesas, máquinas, accesorios —
 * with the five pieces a gym visit actually needs and the demo did not
 * differentiate: hamstring curl, peck deck, seated row, Smith machine and calf
 * raise. Every card declares how the shared engine sees it:
 *
 *   · `exact`  — the engine has a capability for it (`barbell`, `cable`,
 *                `bench`, `pullup_bar`…);
 *   · `group`  — the engine has one capability for a whole family of machines
 *                (`machines`), so the piece can be shown and logged but the
 *                engine cannot prescribe per machine;
 *   · `none`   — no capability exists (a Smith machine, a plate by itself).
 *                The card is a visual catalogue entry pending support: it never
 *                receives a substitute, a load or a prescription.
 *
 * Deliberately absent: load ceilings, increments and substitutions. Those are
 * engine facts (`bodylab/core/exercises/src/equipment.ts`); inventing them here
 * would create a second source of truth the validator cannot see. There is also
 * no image reference yet: this worktree ships no `assets/equipment/`, so every
 * card returns `image: null` and the view keeps its placeholder.
 *
 * Pure data + pure lookups. Tested at `tests/equipment-catalog.test.mjs`.
 *
 * @module domain/equipment-catalog
 */

/**
 * @typedef {"pesas" | "maquinas" | "accesorios"} EquipmentCategoryId
 * @typedef {"exact" | "group" | "none"} EngineSupport
 * @typedef {{ id: string, name: string, category: EquipmentCategoryId,
 *   priority: boolean, image: string | null,
 *   engine: { capability: string | null, support: EngineSupport,
 *     note: string | null }, source: "demo" | "extension" }} EquipmentPiece
 */

/** The three shelves the Equipo screen groups by. */
export const EQUIPMENT_CATEGORIES = Object.freeze([
  Object.freeze({
    id: /** @type {const} */ ("pesas"),
    label: "Pesas y estaciones",
    hint: "Lo que se carga y se monta a mano.",
  }),
  Object.freeze({
    id: /** @type {const} */ ("maquinas"),
    label: "Máquinas y poleas",
    hint: "Piezas guiadas; el motor las reconoce por familia.",
  }),
  Object.freeze({
    id: /** @type {const} */ ("accesorios"),
    label: "Accesorios",
    hint: "Pequeño material y trabajo con el propio cuerpo.",
  }),
]);

/**
 * How a card relates to the engine. `none` is not an error: it is the honest
 * state of a piece the engine cannot plan with yet.
 */
export const ENGINE_SUPPORT_LABELS = Object.freeze({
  exact: "El motor la reconoce por su capacidad.",
  group: "El motor la cubre como parte de una familia, no pieza a pieza.",
  none: "Catálogo visual pendiente de soporte en el motor.",
});

/**
 * The capability IDs the shared model declares
 * (`bodylab/core/exercises/src/equipment.ts` → `Capability`). Kept as a literal
 * so a typo in a card fails the test instead of silently matching nothing.
 * @type {readonly string[]}
 */
export const ENGINE_CAPABILITIES = Object.freeze([
  "bodyweight",
  "mat",
  "dumbbell",
  "kettlebell",
  "barbell",
  "bench",
  "rack",
  "pullup_bar",
  "dip_bars",
  "rings",
  "bands",
  "cable",
  "machines",
  "bike",
  "jump_rope",
  "box",
  "ab_wheel",
  "strap",
  "stairs",
]);

/** @type {(piece: EquipmentPiece) => EquipmentPiece} */
const freeze = (piece) => Object.freeze(piece);

const piece = ({
  id,
  name,
  category,
  priority = false,
  capability = null,
  support,
  note = null,
  source,
}) =>
  freeze({
    id,
    name,
    category,
    priority,
    image: null,
    engine: Object.freeze({ capability, support, note }),
    source,
  });

/**
 * One card per piece. Order inside a shelf is the order the view shows: the
 * inventory and the pieces the owner named first go before the rest.
 * @type {readonly EquipmentPiece[]}
 */
export const EQUIPMENT_CATALOG = Object.freeze([
  // ── Pesas y estaciones (the eight active gym IDs start here) ─────────────
  piece({
    id: "barbell",
    name: "Barra olímpica",
    category: "pesas",
    capability: "barbell",
    support: "exact",
    source: "demo",
  }),
  piece({
    id: "plates",
    name: "Discos",
    category: "pesas",
    capability: null,
    support: "none",
    note: "Un disco suelto no da una capacidad: el motor la declara con la barra.",
    source: "demo",
  }),
  piece({
    id: "bench",
    name: "Banco ajustable",
    category: "pesas",
    capability: "bench",
    support: "exact",
    source: "demo",
  }),
  piece({
    id: "rack",
    name: "Rack de sentadillas",
    category: "pesas",
    capability: "rack",
    support: "exact",
    source: "demo",
  }),

  // ── Máquinas y poleas ────────────────────────────────────────────────────
  piece({
    id: "cables",
    name: "Polea",
    category: "maquinas",
    priority: true,
    capability: "cable",
    support: "exact",
    source: "demo",
  }),
  piece({
    id: "leg-press",
    name: "Prensa de piernas",
    category: "maquinas",
    priority: true,
    capability: "machines",
    support: "group",
    note: "El motor la cubre como máquina de gimnasio, sin distinguir modelos.",
    source: "demo",
  }),
  piece({
    id: "lat-pulldown",
    name: "Jalón al pecho",
    category: "maquinas",
    priority: true,
    capability: "cable",
    support: "exact",
    source: "demo",
  }),
  piece({
    id: "leg-extension",
    name: "Extensión de piernas",
    category: "maquinas",
    priority: true,
    capability: "machines",
    support: "group",
    note: "El motor la cubre como máquina de gimnasio, sin distinguir modelos.",
    source: "demo",
  }),
  piece({
    id: "leg-curl",
    name: "Curl femoral",
    category: "maquinas",
    capability: "machines",
    support: "group",
    note: "El motor la cubre como máquina de gimnasio, sin distinguir modelos.",
    source: "extension",
  }),
  piece({
    id: "pec-deck",
    name: "Peck deck",
    category: "maquinas",
    capability: "machines",
    support: "group",
    note: "El motor la cubre como máquina de gimnasio, sin distinguir modelos.",
    source: "extension",
  }),
  piece({
    id: "seated-row",
    name: "Remo sentado",
    category: "maquinas",
    capability: "machines",
    support: "group",
    note: "Si la pieza es de polea y no de máquina, la ficha que corresponde es «cables».",
    source: "extension",
  }),
  piece({
    id: "smith-machine",
    name: "Máquina Smith",
    category: "maquinas",
    capability: null,
    support: "none",
    note: "El motor no tiene una capacidad «smith»: la barra guiada no se planifica todavía.",
    source: "extension",
  }),
  piece({
    id: "calf-raise",
    name: "Máquina de gemelos",
    category: "maquinas",
    capability: "machines",
    support: "group",
    note: "El motor la cubre como máquina de gimnasio; los gemelos no tienen ficha propia.",
    source: "extension",
  }),

  // ── Accesorios (the four home IDs of the week projection) ────────────────
  piece({
    id: "dumbbells",
    name: "Mancuernas",
    category: "accesorios",
    capability: "dumbbell",
    support: "exact",
    source: "demo",
  }),
  piece({
    id: "pull-up-bar",
    name: "Barra de dominadas",
    category: "accesorios",
    capability: "pullup_bar",
    support: "exact",
    source: "demo",
  }),
  piece({
    id: "dip-bars",
    name: "Paralelas",
    category: "accesorios",
    capability: "dip_bars",
    support: "exact",
    source: "demo",
  }),
  piece({
    id: "jump-rope",
    name: "Cuerda",
    category: "accesorios",
    capability: "jump_rope",
    support: "exact",
    source: "demo",
  }),
]);

/** The eight gym pieces the demo already treats as active. */
export const ACTIVE_GYM_IDS = Object.freeze([
  "barbell",
  "plates",
  "bench",
  "rack",
  "cables",
  "leg-press",
  "lat-pulldown",
  "leg-extension",
]);

/** The pieces the owner asked to present first, with their own card. */
export const PRIORITY_EQUIPMENT_IDS = Object.freeze([
  "cables",
  "leg-press",
  "lat-pulldown",
  "leg-extension",
]);

/**
 * One card by ID.
 * @param {string} id
 * @returns {EquipmentPiece | null}
 */
export function equipmentOf(id) {
  return EQUIPMENT_CATALOG.find((entry) => entry.id === id) ?? null;
}

/**
 * The cards of one shelf, priority pieces first.
 * @param {EquipmentCategoryId} category
 * @returns {EquipmentPiece[]}
 */
export function equipmentByCategory(category) {
  if (!EQUIPMENT_CATEGORIES.some((entry) => entry.id === category)) {
    throw new RangeError(`Categoría de equipo desconocida: ${String(category)}.`);
  }
  return EQUIPMENT_CATALOG.filter((entry) => entry.category === category).sort(
    (a, b) => Number(b.priority) - Number(a.priority),
  );
}

/**
 * Which of the given active IDs the catalogue can name, and which it cannot.
 * An unknown ID is reported, never dropped: the view has to keep showing the
 * piece the athlete owns even if the shelf forgot it.
 * @param {readonly string[]} activeIds
 */
export function compareWithActive(activeIds = []) {
  const known = [];
  const unknown = [];
  for (const id of activeIds) {
    (equipmentOf(id) ? known : unknown).push(id);
  }
  return { known, unknown };
}

/**
 * Cards whose engine support is still missing. They are usable as a catalogue
 * entry, but nothing may prescribe from them.
 * @returns {EquipmentPiece[]}
 */
export function visualCataloguePending() {
  return EQUIPMENT_CATALOG.filter((entry) => entry.engine.support === "none");
}

/** Cards with an image reference, so a view can reserve the space. */
export function catalogWithImages() {
  return EQUIPMENT_CATALOG.filter((entry) => entry.image !== null);
}
