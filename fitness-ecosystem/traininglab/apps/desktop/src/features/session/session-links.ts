/**
 * The two halves of the close-of-session loop.
 *
 * The summary links to one exact closed session by its existing id, and the
 * history remembers which record the owner was looking at. Both use data the
 * log already owns (`session.id`); neither adds a field to the contract.
 *
 * @module features/session/session-links
 */

import { hashFor } from "../../app/router";

/** Session-scoped: one tab's selection must not leak into another tab. */
const HISTORY_SELECTION_KEY = "traininglab.history.selectedSession";

/** The canonical address of one closed session inside Historial. */
export function historyHashForSession(sessionId: string): string {
  return hashFor("history", [sessionId]);
}

/** Remembered selection, when storage is available and still holds an id. */
export function readHistorySelection(): string | null {
  try {
    const value = window.sessionStorage.getItem(HISTORY_SELECTION_KEY);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Remember (or forget) the selected session without touching the log. */
export function rememberHistorySelection(sessionId: string | null): void {
  try {
    if (sessionId) window.sessionStorage.setItem(HISTORY_SELECTION_KEY, sessionId);
    else window.sessionStorage.removeItem(HISTORY_SELECTION_KEY);
  } catch {
    // A locked-down WebView may refuse storage. The selection then lasts only
    // as long as this mount, which is the behaviour before this helper.
  }
}
