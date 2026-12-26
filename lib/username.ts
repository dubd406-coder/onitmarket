/**
 * Username rules, shared by the sign-up form, the sign-up route, the
 * availability check, and the auth callback.
 *
 * Phone keyboards autocapitalize and people naturally type spaces or
 * hyphens ("Derrick Downing", "Derrick-Downing"). Instead of rejecting
 * that, normalize it to the stored form ("derrick_downing") and only
 * error when what is left is genuinely unusable.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;
export const USERNAME_RULES =
  "3–30 characters: letters, numbers, and underscores. Spaces and hyphens become underscores, and capitals are fine — we lowercase them for you.";

/** Normalize whatever the user typed into the stored username form. */
export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_") // spaces / hyphens -> underscore
    .replace(/[^a-z0-9_]/g, "") // strip anything else (dots, @, emoji…)
    .replace(/_+/g, "_") // collapse repeats
    .replace(/^_+|_+$/g, ""); // no leading/trailing underscore
}

/**
 * Validate a normalized username. Returns a plain-language error
 * message, or null when the username is usable.
 */
export function usernameError(normalized: string): string | null {
  if (!normalized) {
    return "Pick a username — letters, numbers, and underscores work best.";
  }
  if (normalized.length < USERNAME_MIN) {
    return `That username is too short — use at least ${USERNAME_MIN} letters or numbers.`;
  }
  if (normalized.length > USERNAME_MAX) {
    return `That username is too long — keep it to ${USERNAME_MAX} characters or fewer.`;
  }
  if (!/[a-z0-9]/.test(normalized)) {
    return "Username needs at least one letter or number.";
  }
  return null;
}

/** Escape a normalized username for an exact, case-insensitive ilike match. */
export function usernameIlikePattern(normalized: string): string {
  // "_" and "%" are wildcards in LIKE/ILIKE; a normalized username can
  // contain underscores, so escape them for an exact match.
  return normalized.replace(/([\\%_])/g, "\\$1");
}
