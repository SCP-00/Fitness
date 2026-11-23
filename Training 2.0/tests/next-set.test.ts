/**
 * Training 2.0 — next-set preview contract.
 *
 * Pins what the adapted engine really decides:
 *   · load: below range, failure back-off, D repeat, unmarked raise, cap;
 *   · reps and rest: never rewritten by the engine, carried from the previous
 *     set; a rest change only exists when an explicit demo rule asks for it;
 *   · bodyweight, 0 kg lastre and an unrecorded load stay distinct;
 *   · a set-count change always returns a proposal with its time cost and is
 *     applied only when the athlete accepts.
 */

import { describe, expect, it } from "vitest";
import {
  addSetManually,
  markerOf,
  proposeNextSet,
  proposeSetCountChange,
  resolveSetCountChange,
} from "../src/domain/next-set";
import type { NextSetInput, PreviousSet } from "../src/domain/next-set";

const RANGE = { min: 8, max: 12 };

function preview(overrides: Partial<NextSetInput> = {}) {
  return proposeNextSet({
    previous: { weightKg: 20, reps: 10 },
    targetReps: RANGE,
    stepKg: 1,
    capKg: null,
    suggestionKg: 20,
    loadKind: "loaded",
    ...overrides,
  });
}

const previous = (set: PreviousSet) => ({ previous: set });

describe("next-set preview — maintain, raise, lower", () => {
  it("keeps the load when the previous set was near failure inside the range", () => {
    const p = preview(previous({ weightKg: 20, reps: 10, intensity: "D" }));
    expect(p.move).toBe("repeat");
    expect(p.editable.weightKg).toBe(20);
    expect(p.changes).toEqual([]);
    expect(p.evidence.rule).toBe("hold-hard");
    expect(p.evidence.marker).toBe("D");
  });

  it("raises one step when an unmarked set beat the top of the range", () => {
    const p = preview(previous({ weightKg: 20, reps: 13 }));
    expect(p.move).toBe("increase");
    expect(p.editable.weightKg).toBe(21);
    expect(p.changes).toEqual([
      expect.objectContaining({
        field: "weightKg",
        from: 20,
        to: 21,
        unit: "kg",
        direction: "up",
        source: "engine",
      }),
    ]);
    expect(p.evidence.rule).toBe("raise-top");
  });

  it("lowers one step when the previous set stayed below the range", () => {
    const p = preview(previous({ weightKg: 20, reps: 6, intensity: "F" }));
    expect(p.move).toBe("decrease");
    expect(p.editable.weightKg).toBe(19);
    expect(p.changes[0]).toMatchObject({ from: 20, to: 19, direction: "down" });
    // Below the range is judged before the failure back-off.
    expect(p.evidence.rule).toBe("below-range");
  });

  it("backs off 10 % rounded down to the gear step after failure in range", () => {
    const p = preview({
      previous: { weightKg: 20, reps: 10, intensity: "F" },
      stepKg: 2.5,
    });
    expect(p.editable.weightKg).toBe(17.5);
    expect(p.changes[0]).toMatchObject({
      from: 20,
      to: 17.5,
      direction: "down",
    });
    expect(p.evidence.rule).toBe("failure-backoff");
  });

  it("never raises past the gear ceiling", () => {
    const p = preview({
      previous: { weightKg: 24, reps: 13 },
      capKg: 24,
    });
    expect(p.move).toBe("repeat");
    expect(p.editable.weightKg).toBe(24);
    expect(p.changes).toEqual([]);
    expect(p.evidence.rule).toBe("capped");
  });
});

describe("next-set preview — effort absent", () => {
  it("repeats an unmarked in-range set and asks for the mark", () => {
    const p = preview(previous({ weightKg: 20, reps: 10 }));
    expect(p.move).toBe("repeat");
    expect(p.editable.weightKg).toBe(20);
    expect(p.evidence.marker).toBeNull();
    expect(p.evidence.rule).toBe("hold-unmarked");
    expect(p.reason).toMatch(/D cerca del fallo/);
  });

  it("reads the legacy note when the structured field is absent", () => {
    expect(markerOf({ notes: "D" })).toBe("D");
    expect(markerOf({ notes: "not a badge" })).toBeNull();
    expect(markerOf({ warmup: true, intensity: "F" })).toBeNull();
  });

  it("ignores a warm-up set: before real work the plan suggests the first load", () => {
    const p = preview({
      previous: { weightKg: 30, reps: 5, intensity: "F", warmup: true },
      suggestionKg: 22.5,
    });
    expect(p.move).toBe("first");
    expect(p.editable.weightKg).toBe(22.5);
    expect(p.evidence.marker).toBeNull();
  });
});

describe("next-set preview — bodyweight, 0 kg lastre, unrecorded", () => {
  it("keeps bodyweight work at bodyweight with no load change", () => {
    const p = preview({
      previous: { weightKg: null, reps: 9 },
      loadKind: "bodyweight",
    });
    expect(p.editable.weightKg).toBeNull();
    expect(p.evidence.loadState).toBe("bodyweight");
    expect(p.changes).toEqual([]);
    expect(p.move).toBe("repeat");
  });

  it("suggests assistance for bodyweight reps below the range", () => {
    const p = preview({
      previous: { weightKg: null, reps: 5, intensity: "F" },
      loadKind: "bodyweight",
      exerciseId: "pull-ups",
      stepKg: null,
    });
    expect(p.move).toBe("decrease");
    expect(p.editable.weightKg).toBeNull();
    expect(p.evidence.rule).toBe("bodyweight-below");
    expect(p.adaptation?.type).toBe("eccentric_tempo");
  });

  it("keeps an explicit 0 kg lastre as 0, distinct from bodyweight", () => {
    const p = preview({
      previous: { weightKg: 0, reps: 10 },
      loadKind: "bodyweight",
      stepKg: null,
    });
    expect(p.editable.weightKg).toBe(0);
    expect(p.evidence.loadState).toBe("zero-load");
    expect(p.changes).toEqual([]);
    expect(p.evidence.rule).toBe("bodyweight-hold");
  });

  it("refuses to guess a load that was never recorded", () => {
    const p = preview({
      previous: { weightKg: null, reps: 10, intensity: "D" },
      loadKind: "loaded",
    });
    expect(p.editable.weightKg).toBeNull();
    expect(p.evidence.loadState).toBe("unrecorded");
    expect(p.evidence.rule).toBe("load-unrecorded");
    expect(p.changes).toEqual([]);
    expect(p.reason).toMatch(/No se registró la carga/);
  });
});

describe("next-set preview — reps and rest", () => {
  it("never rewrites reps: they are carried from the previous set", () => {
    const p = preview(previous({ weightKg: 20, reps: 9, intensity: "D" }));
    expect(p.editable.reps).toBe(9);
    expect(p.changes.some((change) => change.field === "reps")).toBe(false);
  });

  it("leaves an unrecorded rep count empty instead of inventing one", () => {
    const p = preview(previous({ weightKg: 20, reps: null }));
    expect(p.editable.reps).toBeNull();
    expect(p.evidence.lastReps).toBeNull();
  });

  it("proposes no rest change without an explicit demo rule", () => {
    const p = preview(
      previous({ weightKg: 20, reps: 10, intensity: "D", restSec: 75 }),
    );
    expect(p.editable.restSec).toBe(75);
    expect(p.changes).toEqual([]);
  });

  it("marks the demo rest change as demo, not engine", () => {
    const p = preview({
      previous: { weightKg: 20, reps: 10, intensity: "D", restSec: 75 },
      demo: { restAfterNearFailureSec: 105 },
    });
    expect(p.editable.restSec).toBe(105);
    expect(p.changes).toEqual([
      expect.objectContaining({
        field: "restSec",
        from: 75,
        to: 105,
        unit: "s",
        direction: "up",
        source: "demo",
      }),
    ]);
    // The load itself did not move.
    expect(p.editable.weightKg).toBe(20);
    expect(p.changes.some((change) => change.field === "weightKg")).toBe(false);
  });

  it("does not propose a rest for a set with no recorded rest", () => {
    const p = preview({
      previous: { weightKg: 20, reps: 10, intensity: "D" },
      demo: { restAfterNearFailureSec: 105 },
    });
    expect(p.editable.restSec).toBeNull();
    expect(p.changes).toEqual([]);
  });
});

describe("set-count change — a question with a time cost", () => {
  const proposal = proposeSetCountChange({
    currentSets: 3,
    remainingSets: 2,
    proposedSets: 4,
    workSecPerSet: 40,
    restSecPerSet: 75,
  });

  it("requires confirmation and prices work plus rest", () => {
    expect(proposal.requiresConfirmation).toBe(true);
    expect(proposal.completedSets).toBe(1);
    expect(proposal.deltaSets).toBe(1);
    expect(proposal.remainingSets).toBe(3);
    expect(proposal.timeDeltaSec).toBe(115);
    expect(proposal.reason).toMatch(/Añadir 1 serie/);
  });

  it("applies only when the athlete accepts", () => {
    const accepted = resolveSetCountChange(proposal, "accept");
    expect(accepted).toMatchObject({
      accepted: true,
      plannedSets: 4,
      remainingSets: 3,
      timeDeltaSec: 115,
    });
  });

  it("keeps the plan untouched when the athlete rejects", () => {
    const kept = resolveSetCountChange(proposal, "keep");
    expect(kept).toMatchObject({
      accepted: false,
      plannedSets: 3,
      remainingSets: 2,
      timeDeltaSec: 0,
    });
  });

  it("reports a negative delta when sets are removed", () => {
    const fewer = proposeSetCountChange({
      currentSets: 3,
      remainingSets: 2,
      proposedSets: 2,
      workSecPerSet: 40,
      restSecPerSet: 75,
    });
    expect(fewer.deltaSets).toBe(-1);
    expect(fewer.timeDeltaSec).toBe(-115);
    expect(fewer.reason).toMatch(/Quitar 1 serie/);
  });

  it("never proposes fewer sets than those already completed", () => {
    const clamped = proposeSetCountChange({
      currentSets: 3,
      remainingSets: 1,
      proposedSets: 1,
      workSecPerSet: 40,
      restSecPerSet: 75,
    });
    expect(clamped.completedSets).toBe(2);
    expect(clamped.proposedSets).toBe(2);
    expect(clamped.deltaSets).toBe(-1);
  });

  it("adds a set by hand without asking for confirmation", () => {
    const added = addSetManually({ plannedSets: 3, remainingSets: 2 });
    expect(added).toMatchObject({
      requiresConfirmation: false,
      plannedSets: 4,
      remainingSets: 3,
    });
    expect(proposal.requiresConfirmation).toBe(true);
    expect(added.reason).toMatch(/no pide confirmación/);
  });
});

describe("next-set preview — explicit effort states", () => {
  it("reads easy, near failure and failure from the structured field", () => {
    expect(markerOf({ effort: "easy" })).toBe("E");
    expect(markerOf({ effort: "Fácil" })).toBe("E");
    expect(markerOf({ effort: "near" })).toBe("D");
    expect(markerOf({ effort: "failure" })).toBe("F");
    // Prose is not a badge: only the historical D/F notes are read from text.
    expect(markerOf({ notes: "easy" })).toBeNull();
    expect(markerOf({ notes: "D" })).toBe("D");
  });

  it("holds on explicit ease inside the range and says the engine cannot back a raise", () => {
    const easy = preview(previous({ weightKg: 20, reps: 10, effort: "easy" }));
    const absent = preview(previous({ weightKg: 20, reps: 10 }));

    expect(easy.editable.weightKg).toBe(20);
    expect(easy.changes).toEqual([]);
    expect(easy.evidence.effort).toBe("easy");
    expect(easy.evidence.rule).toBe("easy-insufficient");
    expect(easy.support.load).toBe("insufficient");
    expect(easy.reason).not.toBe(absent.reason);
    expect(easy.reason).toMatch(/no sube carga por facilidad/);

    // An absent mark stays unknown; it is not an ease signal.
    expect(absent.evidence.effort).toBeNull();
    expect(absent.evidence.rule).toBe("hold-unmarked");
    expect(absent.support.load).toBe("engine");
  });

  it("raises one step on ease only as a labelled demo rule", () => {
    const p = preview({
      previous: { weightKg: 20, reps: 10, effort: "easy" },
      demo: { raiseOnEasy: true },
    });
    expect(p.move).toBe("increase");
    expect(p.editable.weightKg).toBe(21);
    expect(p.evidence.rule).toBe("easy-raise-demo");
    expect(p.changes).toEqual([
      expect.objectContaining({
        field: "weightKg",
        from: 20,
        to: 21,
        direction: "up",
        source: "demo",
      }),
    ]);
    expect(p.support.load).toBe("demo");
    expect(p.reason).toMatch(/regla de demostración/);
  });

  it("does not let ease bypass the gear ceiling", () => {
    const p = preview({
      previous: { weightKg: 24, reps: 10, effort: "easy" },
      capKg: 24,
      demo: { raiseOnEasy: true },
    });
    expect(p.editable.weightKg).toBe(24);
    expect(p.changes).toEqual([]);
    expect(p.evidence.rule).toBe("capped");
    expect(p.support.load).toBe("engine");
  });

  it("keeps near failure and backs off after failure at the same reps", () => {
    const near = preview(previous({ weightKg: 20, reps: 10, effort: "near" }));
    const failure = preview({
      previous: { weightKg: 20, reps: 10, effort: "failure" },
      stepKg: 2,
    });

    expect(near.editable.weightKg).toBe(20);
    expect(near.evidence.rule).toBe("hold-hard");
    expect(failure.editable.weightKg).toBe(18);
    expect(failure.evidence.rule).toBe("failure-backoff");
  });

  it("keeps the load decision independent of the rest that was recorded", () => {
    const short = preview(
      previous({ weightKg: 20, reps: 10, effort: "near", restSec: 75 }),
    );
    const long = preview(
      previous({ weightKg: 20, reps: 10, effort: "near", restSec: 105 }),
    );
    expect(short.editable.weightKg).toBe(long.editable.weightKg);
    expect(short.changes).toEqual([]);
    expect(long.changes).toEqual([]);
    expect(short.evidence.lastRestSec).toBe(75);
    expect(long.evidence.lastRestSec).toBe(105);
  });

  it("keeps 0 kg lastre and bodyweight distinct even when the set felt easy", () => {
    const zero = preview({
      previous: { weightKg: 0, reps: 10, effort: "easy" },
      loadKind: "bodyweight",
      demo: { raiseOnEasy: true },
    });
    const bodyweight = preview({
      previous: { weightKg: null, reps: 10, effort: "easy" },
      loadKind: "bodyweight",
      demo: { raiseOnEasy: true },
    });

    expect(zero.editable.weightKg).toBe(0);
    expect(zero.evidence.loadState).toBe("zero-load");
    expect(zero.changes).toEqual([]);
    expect(zero.support.load).toBe("insufficient");

    expect(bodyweight.editable.weightKg).toBeNull();
    expect(bodyweight.evidence.loadState).toBe("bodyweight");
    expect(bodyweight.changes).toEqual([]);
    expect(bodyweight.support.load).toBe("insufficient");
  });

  it("states which fields are engine-backed, demo-only or unsupported", () => {
    const p = preview({
      previous: {
        weightKg: 20,
        reps: 10,
        effort: "near",
        restSec: 75,
      },
      demo: { restAfterNearFailureSec: 105 },
    });
    expect(p.support.load).toBe("engine");
    expect(p.support.reps).toBe("insufficient");
    expect(p.support.rest).toBe("demo");
    expect(p.support.interExerciseFatigue).toBe("insufficient");
    expect(p.support.summary).toMatch(/motor validado decide la carga/);
    expect(p.support.summary).toMatch(/descanso es de demostración/);

    const quiet = preview(previous({ weightKg: 20, reps: 10 }));
    expect(quiet.support.rest).toBe("insufficient");
    expect(quiet.support.reps).toBe("insufficient");
  });
});
