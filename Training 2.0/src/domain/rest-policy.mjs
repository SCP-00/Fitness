/**
 * Training 2.0 — the app's rest policy for a declared effort.
 *
 * The engine does not decide rest: no validated rule maps an effort mark to
 * seconds, and pretending otherwise would be the same mistake as inventing a
 * strength norm. What this module does is make the app's own policy explicit,
 * bounded and testable, instead of a frozen pair of numbers buried in a view.
 *
 * The policy is relative to the rest the athlete already used:
 *
 *   · easy    → unchanged. An easy set is no reason to rest longer;
 *   · near    → +30 s;
 *   · failure → +45 s;
 *   · unknown → unchanged, because an absent mark is not a hard set.
 *
 * The result is capped at 180 s so a session cannot quietly stretch. The UI
 * still labels the change as a demo rule: this is a product policy, not
 * physiology.
 *
 * @module domain/rest-policy
 */

import { normalizeRecordedEffort } from "./exposure-records.mjs";

export const REST_POLICY = Object.freeze({
  easyExtraSec: 0,
  nearExtraSec: 30,
  failureExtraSec: 45,
  capSec: 180,
});

/**
 * @param {unknown} baseSec the rest the athlete used for the previous set
 * @param {unknown} effort
 * @returns {{ restSec: number | null, extraSec: number, rule: string }}
 */
export function restForEffort(baseSec, effort) {
  if (baseSec === null || baseSec === undefined || baseSec === "") {
    return { restSec: null, extraSec: 0, rule: "no-base" };
  }
  const base = Number(baseSec);
  if (!Number.isFinite(base) || base < 0) {
    return { restSec: null, extraSec: 0, rule: "no-base" };
  }
  const mark = normalizeRecordedEffort(effort);
  const extraSec =
    mark === "near"
      ? REST_POLICY.nearExtraSec
      : mark === "failure"
        ? REST_POLICY.failureExtraSec
        : 0;
  const rule =
    mark === "near"
      ? "near-extra"
      : mark === "failure"
        ? "failure-extra"
        : mark === "easy"
          ? "easy-hold"
          : "unknown-hold";
  return {
    restSec: Math.min(base + extraSec, Math.max(REST_POLICY.capSec, base)),
    extraSec,
    rule,
  };
}
