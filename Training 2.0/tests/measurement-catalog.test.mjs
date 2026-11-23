/**
 * Training 2.0 — the measurement catalogue.
 *
 * Pins the four families of the atlas, the units and methods each one speaks,
 * the IDs that already have a protocol and the ones that do not, the two
 * shoulder IDs that must not be merged, and the wall between a direct reading
 * and an estimate.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPOSITION_ESTIMATES,
  CONTEXT_RESOURCES,
  MEASUREMENT_CATALOG,
  MEASUREMENT_FAMILIES,
  PRIORITY_MEASUREMENT_IDS,
  VISUAL_STATE_LABELS,
  baseMeasurementId,
  catalogByFamily,
  catalogInventory,
  measurementOf,
  pendingGuides,
  priorityMeasurements,
  sideOfMeasurement,
  storageIdFor,
} from "../src/domain/measurement-catalog.mjs";

const FAMILY_IDS = MEASUREMENT_FAMILIES.map((entry) => entry.id);

test("the four families are complete and every entry belongs to one", () => {
  assert.deepEqual(FAMILY_IDS, ["perimeter", "breadth", "length", "skinfold"]);
  const ids = MEASUREMENT_CATALOG.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const entry of MEASUREMENT_CATALOG) {
    assert.ok(FAMILY_IDS.includes(entry.family), entry.id);
    assert.ok(entry.label.length > 0, entry.id);
    assert.ok(Object.hasOwn(VISUAL_STATE_LABELS, entry.visual.state), entry.id);
    assert.match(entry.visual.sheet, /^\d{2}-[a-z0-9-]+\.png$/);
    assert.ok(entry.visual.row >= 1 && entry.visual.row <= 2, entry.id);
    assert.ok(entry.visual.col >= 1 && entry.visual.col <= 3, entry.id);
  }
});

test("the inventory counts the atlas without hiding a metric", () => {
  assert.deepEqual(
    catalogInventory().map((entry) => [entry.family, entry.count]),
    [
      ["perimeter", 16],
      ["breadth", 7],
      ["length", 11],
      ["skinfold", 5],
    ],
  );
  const total = catalogInventory().reduce((sum, entry) => sum + entry.count, 0);
  assert.equal(total, MEASUREMENT_CATALOG.length);
  for (const entry of catalogInventory()) {
    assert.equal(entry.ready + entry.pending, entry.count);
  }
});

test("each family speaks its own unit and instrument", () => {
  for (const entry of MEASUREMENT_CATALOG) {
    if (entry.family === "skinfold") {
      assert.equal(entry.unit, "mm");
      assert.equal(entry.method, "caliper");
    } else if (entry.id === "weight") {
      assert.equal(entry.unit, "kg");
      assert.equal(entry.method, "scale");
    } else if (entry.family === "breadth") {
      assert.equal(entry.unit, "cm");
      assert.equal(entry.method, "anthropometer");
    } else {
      assert.equal(entry.unit, "cm", entry.id);
    }
    assert.equal(entry.reading, "direct", entry.id);
  }
});

test("the first integration starts with weight, waist, hips and relaxed arm", () => {
  assert.deepEqual(PRIORITY_MEASUREMENT_IDS, [
    "weight",
    "waist",
    "hips",
    "biceps",
  ]);
  const priority = priorityMeasurements();
  assert.deepEqual(
    priority.map((entry) => entry.id),
    PRIORITY_MEASUREMENT_IDS,
  );
  for (const entry of priority) assert.equal(entry.priority, true);
  assert.equal(measurementOf("biceps").label, "Perímetro del brazo relajado");
  assert.deepEqual(
    catalogByFamily("length").slice(0, 2).map((entry) => entry.id),
    ["weight", "height"],
  );
});

test("waist is one ID with two sex variants, not two catalogue entries", () => {
  const waist = measurementOf("waist");
  assert.equal(waist.protocolId, "waist");
  assert.equal(waist.variants.length, 2);
  assert.deepEqual(
    waist.variants.map((variant) => variant.sex),
    ["male", "female"],
  );
  assert.equal(
    waist.variants[0].image.ref,
    "guia-v1/recursos/cintura-hombres.webp",
  );
  assert.equal(
    waist.variants[1].image.ref,
    "guia-v1/recursos/cintura-mujeres.webp",
  );
  // The sex variants are tiles of one metric, not metric IDs of their own.
  assert.equal(measurementOf("waist_male"), null);
  assert.equal(
    MEASUREMENT_CATALOG.some((entry) => entry.id.startsWith("waist_")),
    false,
  );
});

test("a bilateral metric resolves its sides without duplicating the ID", () => {
  assert.equal(baseMeasurementId("biceps_left"), "biceps");
  assert.equal(sideOfMeasurement("biceps_left"), "left");
  assert.equal(sideOfMeasurement("biceps"), null);
  assert.equal(measurementOf("biceps_right").id, "biceps");
  assert.equal(storageIdFor("biceps", "left"), "biceps_left");
  assert.equal(storageIdFor("biceps", "right"), "biceps_right");
  // A waist is not stored per side, whatever the caller asks.
  assert.equal(storageIdFor("waist", "left"), "waist");
  assert.equal(measurementOf("unknown_metric"), null);
});

test("the historical shoulder perimeter stays separate from biacromial breadth", () => {
  const shoulders = measurementOf("shoulders");
  const biacromial = measurementOf("biacromial");
  assert.ok(shoulders && biacromial);
  assert.notEqual(shoulders.id, biacromial.id);
  assert.equal(shoulders.family, "perimeter");
  assert.equal(biacromial.family, "breadth");
  assert.equal(shoulders.method, "tape");
  assert.equal(shoulders.protocolId, null);
  assert.equal(shoulders.guide.status, "pending");
  assert.equal(shoulders.image, null);
  assert.equal(biacromial.protocolId, "biacromial");
  assert.equal(biacromial.method, "anthropometer");
  assert.match(shoulders.note, /biacromial/);
  assert.match(shoulders.note, /shoulders_left/);
  assert.equal(
    MEASUREMENT_CATALOG.some((entry) => entry.id === "shoulders_left"),
    false,
  );
});

test("a pending guide carries its reason and no invented instruction", () => {
  const pending = pendingGuides().map((entry) => entry.id);
  assert.deepEqual(pending.sort(), [
    "abdominal_skinfold",
    "chest_skinfold",
    "height",
    "mid_axillary",
    "shoulders",
    "suprailiac_skinfold",
    "thigh_skinfold",
    "triceps_skinfold",
    "weight",
  ]);
  for (const entry of pendingGuides()) {
    assert.equal(entry.guide.status, "pending");
    assert.ok(entry.guide.note, `${entry.id} sin motivo`);
    assert.equal(Object.hasOwn(entry, "steps"), false, entry.id);
    assert.equal(Object.hasOwn(entry, "instructions"), false, entry.id);
  }

  // The four cards the atlas already wrote are ready, not pending.
  for (const id of ["waist", "hips", "biceps"]) {
    assert.equal(measurementOf(id).guide.status, "ready", id);
  }
  // …and `mid_axillary` is pending because its visual review asks to close the
  // protocol first, even though the shared catalogue has text for it.
  assert.equal(measurementOf("mid_axillary").visual.state, "definir");
  assert.equal(measurementOf("mid_axillary").protocolId, "mid_axillary");
});

test("skinfolds have no side because the atlas declares none", () => {
  for (const entry of catalogByFamily("skinfold")) {
    assert.equal(entry.sides, "single", entry.id);
    assert.equal(entry.protocolId, null);
  }
});

test("only reviewed cards with a ficha get an image reference", () => {
  const withImage = MEASUREMENT_CATALOG.filter(
    (entry) => entry.image !== null,
  ).map((entry) => entry.id);
  assert.deepEqual(withImage.sort(), ["biceps", "hips"]);

  const images = [
    ...MEASUREMENT_CATALOG.filter((entry) => entry.image).map((entry) => entry.image),
    ...MEASUREMENT_CATALOG.flatMap((entry) => entry.variants ?? []).map(
      (variant) => variant.image,
    ),
  ];
  assert.equal(images.length, 4);
  for (const image of images) {
    assert.match(image.ref, /^guia-v1\/recursos\/.+\.(webp|svg)$/);
    assert.equal(image.ready, false);
    assert.equal(
      ["definir", "corregir", "separar"].includes(image.review),
      false,
      image.ref,
    );
  }
});

test("an estimate is never filed as a direct reading or as a family metric", () => {
  assert.ok(COMPOSITION_ESTIMATES.length > 0);
  for (const estimate of COMPOSITION_ESTIMATES) {
    assert.equal(estimate.reading, "estimate");
    assert.ok(estimate.note.length > 0);
    assert.equal(
      MEASUREMENT_CATALOG.some((entry) => entry.id === estimate.id),
      false,
      estimate.id,
    );
  }
  assert.deepEqual(
    CONTEXT_RESOURCES.map((entry) => entry.id).sort(),
    ["ref_skinfold_caliper", "ref_tape"],
  );
  for (const resource of CONTEXT_RESOURCES) {
    assert.equal(
      MEASUREMENT_CATALOG.some((entry) => entry.id === resource.id),
      false,
    );
  }
});
