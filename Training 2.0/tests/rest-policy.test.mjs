/**
 * Training 2.0 — the app's rest policy, not physiology.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { REST_POLICY, restForEffort } from "../src/domain/rest-policy.mjs";

test("the rest policy is relative, bounded and explicit", () => {
  assert.deepEqual(
    {
      easy: restForEffort(75, "easy"),
      near: restForEffort(75, "near"),
      failure: restForEffort(75, "failure"),
      unknown: restForEffort(75, null),
    },
    {
      easy: { restSec: 75, extraSec: 0, rule: "easy-hold" },
      near: { restSec: 105, extraSec: 30, rule: "near-extra" },
      failure: { restSec: 120, extraSec: 45, rule: "failure-extra" },
      unknown: { restSec: 75, extraSec: 0, rule: "unknown-hold" },
    },
  );
  assert.equal(REST_POLICY.capSec, 180);
});

test("the policy caps the total and never invents a base", () => {
  assert.equal(restForEffort(170, "failure").restSec, 180);
  // A base already above the cap is respected, not shortened.
  assert.equal(restForEffort(200, "near").restSec, 200);
  assert.equal(restForEffort(null, "near").restSec, null);
  assert.equal(restForEffort("", "near").restSec, null);
  assert.equal(restForEffort(-10, "failure").restSec, null);
});

test("the tracking fixtures' spelling is the same mark", () => {
  assert.equal(restForEffort(75, "near_failure").restSec, 105);
  // Any other string is unknown: no extra rest, no guess.
  assert.equal(restForEffort(75, "Fácil").restSec, 75);
});
