import assert from "node:assert/strict";
import test from "node:test";
import { createDemoState } from "../src/state/demo.mjs";
import {
  applyEquipmentChoice,
  cancelEquipmentDraft,
  effectiveProfileId,
  resolveExercise,
} from "../src/views/equipo.mjs";

const FRIDAY = "2026-11-27";

test("Solo hoy altera solo el día de demo; el viernes conserva la plantilla", () => {
  const state = createDemoState();
  assert.equal(effectiveProfileId(state), "home");
  assert.equal(effectiveProfileId(state, FRIDAY), "home");

  state.pendingEquipment = "away";
  assert.equal(applyEquipmentChoice(state, "today"), true);

  assert.equal(state.profileId, "home");
  assert.equal(state.temporaryProfile, "away");
  assert.equal(state.pendingEquipment, null);
  assert.equal(effectiveProfileId(state), "away");
  assert.equal(effectiveProfileId(state, FRIDAY), "home");
});

test("Desde hoy altera los tres días pendientes", () => {
  const state = createDemoState();
  state.pendingEquipment = "away";
  assert.equal(applyEquipmentChoice(state, "from-today"), true);

  assert.equal(state.profileId, "away");
  assert.equal(state.temporaryProfile, null);
  for (const day of state.week) assert.equal(effectiveProfileId(state, day.day), "away");
});

test("Cancelar conserva el estado previo y disuelve el borrador", () => {
  const state = createDemoState();
  state.temporaryProfile = "away";
  state.pendingEquipment = "home";
  const before = JSON.stringify({
    profileId: state.profileId,
    temporaryProfile: state.temporaryProfile,
    profiles: state.profiles,
    session: state.session,
    week: state.week,
  });

  assert.equal(cancelEquipmentDraft(state), true);
  assert.equal(state.pendingEquipment, null);
  assert.equal(
    JSON.stringify({
      profileId: state.profileId,
      temporaryProfile: state.temporaryProfile,
      profiles: state.profiles,
      session: state.session,
      week: state.week,
    }),
    before,
  );
});

test("los cambios de equipo no reescriben series registradas", () => {
  const state = createDemoState();
  state.session.status = "active";
  state.session.recorded.push({ exerciseId: "dumbbell-floor-press", weightKg: 20, reps: 10, restSec: 75 });
  const recordedRef = state.session.recorded;
  const recordedBefore = structuredClone(state.session.recorded);

  state.pendingEquipment = "away";
  applyEquipmentChoice(state, "today");
  state.pendingEquipment = "away";
  applyEquipmentChoice(state, "from-today");

  assert.equal(state.session.recorded, recordedRef);
  assert.deepEqual(state.session.recorded, recordedBefore);
});

test("alternativas honestas: press a flexiones, dominadas sin sustituto", () => {
  const state = createDemoState();
  state.pendingEquipment = "away";
  applyEquipmentChoice(state, "today");

  const press = resolveExercise(state, "dumbbell-floor-press");
  assert.equal(press.status, "substitute");
  assert.equal(press.substitute.id, "push-ups");

  const pullUps = resolveExercise(state, "pull-ups");
  assert.equal(pullUps.status, "unavailable");
  assert.equal(pullUps.substitute, null);
  assert.match(pullUps.detail, /Sin sustituto compatible/);
});
