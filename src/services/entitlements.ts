/**
 * The single place that decides what a user may do.
 *
 * Everything is free today: there is no store, paywall or purchase code.
 * If a premium tier is added later, only getLimits() has to change.
 * The basic countdown must never be checked here: it always stays free.
 */
export interface PlanLimits {
  maxPresets: number;
}

const UNLIMITED: PlanLimits = { maxPresets: Number.POSITIVE_INFINITY };

export function getLimits(): PlanLimits {
  return UNLIMITED;
}

export function canAddPreset(currentCount: number): boolean {
  return currentCount < getLimits().maxPresets;
}
