/**
 * Training 2.0 — the delivered catalogues against the real state.
 *
 * Not another example catalogue: every assertion uses `createDemoState()` or the
 * real planning functions, because the point of this file is to catch the day a
 * catalogue and the app disagree.
 *
 *   · the eight active gym IDs are exactly the demo inventory, name by name;
 *   · a piece whose engine support is `none` can be shown as a card and grants
 *     nothing: no capability, no load, no substitution;
 *   · the four first measurements keep a complete contract, and the one whose
 *     guide is missing says so;
 *   · the shoulder perimeter and the acromial breadth are two different
 *     measurements, not one renamed;
 *   · a composition estimate is never a direct measurement, and a pending guide
 *     never announces a ready image.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  ACTIVE_GYM_IDS,
  equipmentOf,
  visualCataloguePending,
} from "../src/domain/equipment-catalog.mjs";
import {
  COMPOSITION_ESTIMATES,
  MEASUREMENT_CATALOG,
  PRIORITY_MEASUREMENT_IDS,
  catalogByFamily,
  catalogInventory,
  measurementOf,
  pendingGuides,
  storageIdFor,
} from "../src/domain/measurement-catalog.mjs";
import { createDemoState } from "../src/state/demo.mjs";
import { DEMO_SUBSTITUTES, planWeek } from "../src/domain/plan-equipment.mjs";
import { exposureSetsFromState } from "../src/domain/exposure-records.mjs";
import { muscleExposure } from "../src/domain/muscle-exposure.mjs";

test("the eight active gym IDs are the demo inventory, name by name", () => {
  const state = createDemoState();
  assert.deepEqual(Object.keys(state.gearCatalog), [...ACTIVE_GYM_IDS]);
  for (const id of ACTIVE_GYM_IDS) {
    const piece = equipmentOf(id);
    assert.ok(piece, id);
    assert.equal(piece.name, state.gearCatalog[id].name, id);
    assert.equal(piece.category === "maquinas" || piece.category === "pesas", true);
  }
});

test("a piece without engine support is a card and grants nothing", () => {
  const smith = equipmentOf("smith-machine");
  assert.ok(smith);
  assert.equal(smith.engine.support, "none");
  assert.equal(smith.engine.capability, null);
  // Presentable: it has an identity, a category and no pretend art.
  assert.equal(smith.category, "maquinas");
  assert.equal(smith.image, null);
  // And nothing to prescribe from.
  assert.equal(Object.hasOwn(smith, "load"), false);
  assert.equal(Object.hasOwn(smith, "substitutes"), false);
  assert.equal(DEMO_SUBSTITUTES["smith-machine"], undefined);
  assert.ok(visualCataloguePending().some((entry) => entry.id === smith.id));

  // Owning only the Smith machine does not satisfy a machine requirement…
  const state = createDemoState();
  const projection = planWeek({
    today: state.today,
    week: [
      { day: state.today, title: "Prueba", exerciseIds: ["machine-curl"] },
    ],
    exercises: {
      ...state.exercises,
      "machine-curl": { name: "Curl en máquina", gear: ["machines"] },
    },
    profiles: { gym: { name: "Gimnasio", gear: ["smith-machine"] } },
    baseProfileId: "gym",
    substitutes: DEMO_SUBSTITUTES,
  });
  const day = projection.days[0];
  const [entry] = day.exercises;
  assert.equal(entry.status, "needs-review");
  assert.equal(entry.available, false);
  assert.deepEqual(entry.missingGear, ["machines"]);
  assert.equal(entry.changedFrom, null);
  assert.equal(day.unavailable.length, 1);
  // …and the projection invents no substitute for a piece nobody covers.
  assert.equal(day.unavailable[0].id, "machine-curl");
});

test("a machine the engine groups is still a card, with its family named", () => {
  for (const id of ["leg-press", "leg-extension"]) {
    const piece = equipmentOf(id);
    assert.equal(piece.engine.support, "group");
    assert.equal(piece.engine.capability, "machines");
    assert.match(piece.engine.note, /familia|máquina de gimnasio/);
  }
});

test("the four first measurements keep a complete contract", () => {
  assert.deepEqual(PRIORITY_MEASUREMENT_IDS, [
    "weight",
    "waist",
    "hips",
    "biceps",
  ]);
  for (const id of PRIORITY_MEASUREMENT_IDS) {
    const entry = measurementOf(id);
    assert.ok(entry, id);
    assert.equal(entry.reading, "direct");
    assert.ok(["perimeter", "length"].includes(entry.family), id);
    assert.ok(["cm", "kg"].includes(entry.unit), id);
    assert.ok(typeof entry.method === "string" && entry.method.length > 0, id);
    assert.ok(["single", "bilateral"].includes(entry.sides), id);
    assert.ok(["ready", "pending"].includes(entry.guide.status), id);
    assert.ok(entry.visual.sheet.endsWith(".png"), id);
  }

  // Waist is one metric with two sex variants, not two records.
  const waist = measurementOf("waist");
  assert.equal(waist.variants.length, 2);
  assert.deepEqual(
    waist.variants.map((variant) => variant.sex),
    ["male", "female"],
  );
  // A bilateral arm keeps two sides; a waist keeps one.
  assert.equal(storageIdFor("biceps", "left"), "biceps_left");
  assert.equal(storageIdFor("waist", "left"), "waist");

  // Weight is the first measurement the form asks for and the shared catalogue
  // has no protocol for it yet: it must say so instead of pretending.
  const weight = measurementOf("weight");
  assert.equal(weight.guide.status, "pending");
  assert.match(weight.guide.note, /no trae protocolo/);
  assert.equal(weight.unit, "kg");
  assert.equal(weight.method, "scale");
});

test("the shoulder perimeter and the acromial breadth are different measurements", () => {
  const shoulders = measurementOf("shoulders");
  const biacromial = measurementOf("biacromial");
  assert.ok(shoulders && biacromial);
  assert.notEqual(shoulders.id, biacromial.id);

  // The perimeter keeps the historical ID, with the tape.
  assert.equal(shoulders.family, "perimeter");
  assert.equal(shoulders.method, "tape");
  assert.equal(shoulders.unit, "cm");
  assert.equal(shoulders.guide.status, "pending");
  assert.match(shoulders.label, /perímetro/);
  assert.match(shoulders.note, /biacromial/);
  assert.equal(
    catalogByFamily("breadth").some((entry) => entry.id === "shoulders"),
    false,
  );

  // The breadth is the acromial one, and it has a protocol.
  assert.equal(biacromial.family, "breadth");
  assert.equal(biacromial.method, "anthropometer");
  assert.equal(biacromial.protocolId, "biacromial");
  assert.equal(biacromial.guide.status, "ready");

  // A left shoulder is not invented while the side protocol is pending.
  assert.equal(storageIdFor("shoulders", "left"), "shoulders");
  assert.equal(measurementOf("shoulders_left"), shoulders);
});

test("a composition estimate is never a direct measurement", () => {
  assert.ok(COMPOSITION_ESTIMATES.length > 0);
  for (const estimate of COMPOSITION_ESTIMATES) {
    assert.equal(estimate.reading, "estimate");
    assert.equal(
      MEASUREMENT_CATALOG.some((entry) => entry.id === estimate.id),
      false,
      estimate.id,
    );
    assert.equal(
      catalogInventory().some((family) => family.family === estimate.id),
      false,
    );
  }
  const counted = catalogInventory().reduce((sum, family) => sum + family.count, 0);
  assert.equal(counted, MEASUREMENT_CATALOG.length);
  assert.ok(MEASUREMENT_CATALOG.every((entry) => entry.reading === "direct"));
});

test("the demo state fits the delivered catalogues, field by field", () => {
  const state = createDemoState();

  // Every exercise declares a usable participation card: a real muscle, an
  // intensity the model knows, and no muscle counted twice.
  for (const [id, exercise] of Object.entries(state.exercises)) {
    assert.ok(Array.isArray(exercise.muscles) && exercise.muscles.length > 0, id);
    const seen = new Set();
    for (const item of exercise.muscles) {
      assert.ok(typeof item.muscle === "string" && item.muscle.length > 0, id);
      assert.ok([1, 2, 3].includes(item.intensity), `${id}: ${item.intensity}`);
      assert.equal(seen.has(item.muscle), false, `${id}: ${item.muscle} repetido`);
      seen.add(item.muscle);
    }
    for (const gear of exercise.gear ?? []) {
      assert.ok(typeof gear === "string" && gear.length > 0, id);
    }
  }

  // The week names only known exercises and each one is mapped.
  for (const day of state.week) {
    for (const id of day.exerciseIds) assert.ok(state.exercises[id], id);
  }

  // Every active gym piece is the same card the inventory names.
  for (const id of ACTIVE_GYM_IDS) {
    assert.equal(state.gearCatalog[id].name, equipmentOf(id).name, id);
  }

  // Every stored measurement points at a direct catalogue entry, same unit.
  for (const row of state.measurements) {
    const entry = measurementOf(row.type);
    assert.ok(entry, row.type);
    assert.equal(entry.reading, "direct");
    assert.equal(entry.unit, row.unit);
  }

  // And the whole pipeline maps every demo set: no silent gap.
  const exposure = muscleExposure(exposureSetsFromState(state));
  assert.equal(exposure.totals.setsWithoutMapping, 0);
  assert.ok(exposure.byMuscle.length > 0);
});

test("a pending guide never announces a ready image", () => {
  const pending = pendingGuides();
  assert.ok(pending.length > 0);
  for (const entry of pending) {
    assert.equal(entry.guide.status, "pending");
    assert.ok(entry.guide.note, `${entry.id} sin motivo`);
    if (entry.image) assert.equal(entry.image.ready, false, entry.id);
    for (const variant of entry.variants ?? []) {
      if (variant.image) assert.equal(variant.image.ready, false, variant.image.ref);
    }
  }

  // No catalogue image claims to be ready while `assets/measurements/` is empty.
  const images = [
    ...MEASUREMENT_CATALOG.filter((entry) => entry.image).map((entry) => entry.image),
    ...MEASUREMENT_CATALOG.flatMap((entry) => entry.variants ?? []).map(
      (variant) => variant.image,
    ),
  ];
  for (const image of images ?? []) {
    assert.equal(image.ready, false, image.ref);
    assert.match(image.ref, /^guia-v1\/recursos\//);
  }
});
