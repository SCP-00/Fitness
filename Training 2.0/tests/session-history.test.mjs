/**
 * Training 2.0 — closing a session is not losing it.
 *
 * The fixture is what Entrenar actually writes: three recorded sets (one with
 * an ID of its own and corrected, one with a misspelt effort, one with no set
 * number), one omitted set, and an ID that history already has.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  applySessionClose,
  sessionHistoryRows,
} from "../src/domain/session-history.mjs";
import { exposureSetsFromState } from "../src/domain/exposure-records.mjs";

function fixtureState() {
  return {
    today: "2026-11-23",
    history: [
      {
        id: "old-1",
        day: "2026-11-16",
        exerciseId: "dumbbell-floor-press",
        weightKg: 20,
        reps: 10,
        effort: "near",
      },
    ],
    session: {
      status: "in-progress",
      exerciseId: "dumbbell-floor-press",
      previous: { weightKg: 20, reps: 10, restSec: 75 },
      recorded: [
        { set: 1, weightKg: 20, reps: 10, restSec: 75, effort: "near" },
        { id: "corr-1", set: 2, weightKg: 22.5, reps: 8, restSec: 90, effort: "Fácil", corrected: true, day: "2026-11-22" },
        { weightKg: 20, reps: 12, effort: "failure" },
        // Already in history: closing must not append it twice.
        { id: "old-1", set: 9, weightKg: 20, reps: 10, effort: "near" },
      ],
      skipped: [3],
    },
  };
}

test("a close keeps every recorded set with its effort and day", () => {
  const rows = sessionHistoryRows(fixtureState());

  assert.deepEqual(
    rows.map((row) => [row.id, row.day, row.effort]),
    [
      ["session|dumbbell-floor-press|1", "2026-11-23", "near"],
      ["corr-1", "2026-11-22", null],
      ["session|dumbbell-floor-press|row-3", "2026-11-23", "failure"],
    ],
  );
  // Load, reps and rest survive; an unknown effort is null, never guessed.
  assert.equal(rows[0].weightKg, 20);
  assert.equal(rows[0].reps, 10);
  assert.equal(rows[0].restSec, 75);
  assert.equal(rows[1].corrected, true);
  // The omitted set is not work and never becomes a row.
  assert.equal(rows.some((row) => row.set === 3), false);
});

test("closing appends once, empties the session and marks it finished", () => {
  const state = fixtureState();
  const added = applySessionClose(state, { finishedAt: "2026-11-23T18:00:00.000Z" });

  assert.equal(added.length, 3);
  assert.equal(state.history.length, 4);
  assert.equal(state.session.recorded.length, 0);
  assert.deepEqual(state.session.skipped, []);
  assert.equal(state.session.status, "finished");
  assert.equal(state.session.finishedAt, "2026-11-23T18:00:00.000Z");

  // A second close adds nothing, even after forcing the same state.
  const again = applySessionClose(state, { finishedAt: "2026-11-23T19:00:00.000Z" });
  assert.deepEqual(again, []);
  assert.equal(state.history.length, 4);
});

test("a closed session reads the same sets through the exposure adapter", () => {
  const state = fixtureState();
  applySessionClose(state);
  const input = exposureSetsFromState(state);

  assert.deepEqual(
    input.sets.map((set) => [set.id, set.effort, set.source]),
    [
      ["old-1", "near", "state.history"],
      ["session|dumbbell-floor-press|1", "near", "state.history"],
      ["corr-1", null, "state.history"],
      ["session|dumbbell-floor-press|row-3", "failure", "state.history"],
    ],
  );
});
