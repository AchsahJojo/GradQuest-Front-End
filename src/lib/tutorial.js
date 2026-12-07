/**
 * In-app tutorial gating (server-truth).
 *
 * Back-End contract (GradQuest-Back-End — not implemented in this PR):
 *
 * 1) Persist on `users`:
 *    - Column: `tutorial_seen` BOOLEAN NOT NULL DEFAULT FALSE
 *    - Migration for existing rows: UPDATE users SET tutorial_seen = TRUE
 *      so returning accounts never re-see the walkthrough.
 *    - New inserts (OAuthUserService.getOrCreateUser create path) keep DEFAULT FALSE.
 *
 * 2) GET /api/me (authenticated):
 *    - Include `tutorialSeen: boolean` from the DB user row.
 *    - Optional: `justCreated: boolean` true only when this request's
 *      getOrCreateUser inserted a new users row (session one-shot is fine).
 *      Front-End prefers `tutorialSeen`; `justCreated` is a fallback.
 *
 * 3) PATCH /api/me:
 *    - Accept `{ "tutorialSeen": true }` (alongside existing `{ "email" }`).
 *    - When `tutorialSeen` is true, set users.tutorial_seen = true and save.
 *    - Response should include the updated `tutorialSeen` (and other /api/me fields).
 *
 * Front-End tolerance:
 * - If neither `tutorialSeen` nor `justCreated` is present, do NOT show the tutorial
 *   (avoids forcing walkthrough on all users while Back-End is not yet updated).
 * - markTutorialSeen() ignores 404/405 and still returns ok so local auth state can advance.
 */

import { apiFetch } from "./api";

/**
 * Whether the coach-mark tutorial should run for this /api/me payload.
 * @param {object|null|undefined} me
 * @returns {boolean}
 */
export function shouldShowTutorial(me) {
  if (!me || me.authenticated === false) return false;

  if (typeof me.tutorialSeen === "boolean") {
    return me.tutorialSeen === false;
  }

  if (typeof me.justCreated === "boolean") {
    return me.justCreated === true;
  }

  return false;
}

/**
 * Tell the Back-End the user finished or dismissed the tutorial.
 * Safe when the field/endpoint is not deployed yet.
 * @returns {Promise<{ ok: boolean, me?: object|null, status?: number }>}
 */
export async function markTutorialSeen() {
  try {
    const res = await apiFetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tutorialSeen: true }),
    });

    if (res.ok) {
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      return { ok: true, me: data, status: res.status };
    }

    // Endpoint or field not available yet — treat as non-fatal.
    if (res.status === 404 || res.status === 405) {
      return { ok: true, me: null, status: res.status };
    }

    return { ok: false, me: null, status: res.status };
  } catch {
    return { ok: false, me: null };
  }
}
