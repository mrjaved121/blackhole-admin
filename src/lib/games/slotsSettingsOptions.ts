/**
 * Admin-adjustable option sets/ranges/defaults for the Slot Machine's
 * SlotsSettings — split out from slots.ts (which pulls in Node's `crypto`
 * and so can't be imported from a "use client" component), same split as
 * crash's engine.ts/settingsOptions.ts.
 */

/** Target long-run RTP, as a whole percent — one of these tiers only. */
export const SLOTS_RTP_OPTIONS = [88, 90, 92, 94, 96] as const;
export const DEFAULT_SLOTS_RTP: number = 92;

export const SLOTS_MIN_BET_RANGE = { min: 5, max: 50 } as const;
export const SLOTS_MAX_BET_RANGE = { min: 100, max: 5000 } as const;
export const DEFAULT_SLOTS_MIN_BET = 10;
export const DEFAULT_SLOTS_MAX_BET = 1000;
