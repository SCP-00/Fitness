/**
 * Training 2.0 — the gym equipment catalogue.
 *
 * Pins the shelf the Equipo screen shows:
 *   · one card per piece, IDs unique, categories valid;
 *   · the eight gym IDs the demo already treats as active, plus the four home
 *     items of the week projection, all resolvable;
 *   · the five pieces the owner asked to differentiate;
 *   · priority pieces (polea, prensa, jalón, extensión) first;
 *   · engine support declared honestly: a Smith machine or a loose plate is a
 *     visual card with no capability, never a load or a substitution.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  ACTIVE_GYM_IDS,
  ENGINE_CAPABILITIES,
  ENGINE_SUPPORT_LABELS,
  EQUIPMENT_CATALOG,
  EQUIPMENT_CATEGORIES,
  PRIORITY_EQUIPMENT_IDS,
  catalogWithImages,
  compareWithActive,
  equipmentByCategory,
  equipmentOf,
  visualCataloguePending,
} from "../src/domain/equipment-catalog.mjs";
import { createDemoState } from "../src/state/demo.mjs";
import { DEMO_GEAR } from "../src/domain/plan-equipment.mjs";

const CATEGORY_IDS = EQUIPMENT_CATEGORIES.map((entry) => entry.id);

test("every piece has a unique ID, a name and a known category", () => {
  const ids = EQUIPMENT_CATALOG.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const entry of EQUIPMENT_CATALOG) {
    assert.match(entry.id, /^[a-z0-9-]+$/);
    assert.ok(entry.name.length > 0, entry.id);
    assert.ok(CATEGORY_IDS.includes(entry.category), entry.id);
    assert.ok(
      Object.hasOwn(ENGINE_SUPPORT_LABELS, entry.engine.support),
      entry.id,
    );
  }
});

test("the three shelves are not empty and keep the priority pieces first", () => {
  for (const category of CATEGORY_IDS) {
    assert.ok(equipmentByCategory(category).length > 0, category);
  }
  const machines = equipmentByCategory("maquinas");
  assert.deepEqual(
    machines.slice(0, 4).map((entry) => entry.id),
    PRIORITY_EQUIPMENT_IDS,
  );
  assert.throws(() => equipmentByCategory("cardio"), RangeError);
});

test("the eight active gym IDs and the four home IDs all resolve", () => {
  const state = createDemoState();
  const gymIds = Object.keys(state.gearCatalog);
  assert.equal(gymIds.length, 8);
  assert.deepEqual(gymIds, [...ACTIVE_GYM_IDS]);

  const homeIds = Object.keys(DEMO_GEAR);
  const { known, unknown } = compareWithActive([...gymIds, ...homeIds]);
  assert.deepEqual(unknown, []);
  assert.equal(known.length, gymIds.length + homeIds.length);
  for (const id of known) {
    assert.equal(equipmentOf(id)?.id, id);
  }
});

test("the five new pieces exist as their own cards", () => {
  for (const id of [
    "leg-curl",
    "pec-deck",
    "seated-row",
    "smith-machine",
    "calf-raise",
  ]) {
    const piece = equipmentOf(id);
    assert.ok(piece, id);
    assert.equal(piece.source, "extension");
    assert.equal(piece.category, "maquinas");
  }
  assert.equal(equipmentOf("leg-curl").name, "Curl femoral");
  assert.equal(equipmentOf("pec-deck").name, "Peck deck");
  assert.equal(equipmentOf("seated-row").name, "Remo sentado");
  assert.equal(equipmentOf("smith-machine").name, "Máquina Smith");
  assert.equal(equipmentOf("calf-raise").name, "Máquina de gemelos");
});

test("engine support is declared, and a card without support prescribes nothing", () => {
  for (const entry of EQUIPMENT_CATALOG) {
    if (entry.engine.support === "none") {
      assert.equal(entry.engine.capability, null, entry.id);
      assert.ok(entry.engine.note, `${entry.id} necesita explicar el hueco`);
      assert.equal(Object.hasOwn(entry, "load"), false, entry.id);
      assert.equal(Object.hasOwn(entry, "maxLoadKg"), false, entry.id);
      assert.equal(Object.hasOwn(entry, "substitutes"), false, entry.id);
      continue;
    }
    assert.ok(
      ENGINE_CAPABILITIES.includes(entry.engine.capability),
      `${entry.id}: ${entry.engine.capability}`,
    );
  }

  const pending = visualCataloguePending().map((entry) => entry.id);
  assert.deepEqual(pending.sort(), ["plates", "smith-machine"]);

  const smith = equipmentOf("smith-machine");
  assert.match(smith.engine.note, /smith/);
  assert.equal(equipmentOf("plates").engine.support, "none");
  assert.equal(equipmentOf("plates").engine.capability, null);
});

test("grouped machines say so instead of claiming an exact capability", () => {
  for (const id of [
    "leg-press",
    "leg-extension",
    "leg-curl",
    "pec-deck",
    "calf-raise",
  ]) {
    const piece = equipmentOf(id);
    assert.equal(piece.engine.support, "group");
    assert.equal(piece.engine.capability, "machines");
    assert.match(piece.engine.note, /familia|máquina de gimnasio/);
  }
  // The lat pulldown is a cable station, not a plate-loaded machine.
  assert.equal(equipmentOf("lat-pulldown").engine.capability, "cable");
  assert.equal(equipmentOf("lat-pulldown").engine.support, "exact");
});

test("no card invents an image or a load: the shelf ships no assets yet", () => {
  assert.deepEqual(catalogWithImages(), []);
  for (const entry of EQUIPMENT_CATALOG) {
    assert.equal(entry.image, null, entry.id);
    assert.equal(entry.priority === true, PRIORITY_EQUIPMENT_IDS.includes(entry.id));
  }
});

test("an active ID the shelf does not know is reported, never dropped", () => {
  const { known, unknown } = compareWithActive(["cables", "hack-squat"]);
  assert.deepEqual(known, ["cables"]);
  assert.deepEqual(unknown, ["hack-squat"]);
  assert.equal(equipmentOf("hack-squat"), null);
});
