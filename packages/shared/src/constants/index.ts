/**
 * Nebula Cinema · Constants.
 *
 * Stable identifiers and enum-like values shared across apps. Real values
 * land in P3 (see docs/07-implementation-plan.md §2 P3).
 */

export const APP_NAME = 'Nebula Cinema';
export const APP_VERSION = '0.1.0';

/** Z-index scale (must match docs/01-frontend-design.md §七). */
export const Z_INDEX = {
  bg: -10,
  content: 10,
  nav: 40,
  modal: 50,
  toast: 60,
} as const;
