import assert from "node:assert/strict";
import test from "node:test";
import { createDemoState } from "./demo.mjs";

test("each demo starts with its own session and inventory", () => {
  const first = createDemoState();
  first.session.recorded.push({ weightKg: 20, reps: 10 });
  first.profiles.home.gear.pop();
  const next = createDemoState();
  assert.equal(next.session.recorded.length, 0);
  assert.equal(next.profiles.home.gear.length, 3);
});

test("every prescribed exercise exists in the demo catalog", () => {
  const state = createDemoState();
  for (const day of state.week) {
    for (const id of day.exerciseIds) assert.ok(state.exercises[id], id);
  }
});
