/**
 * Per-user Deal Desk "vehicle sold" push preference.
 * Pure so node tests can load this file. Missing means on.
 */

export const VEHICLE_SOLD_PUSH_KEY = 'vehicleSoldPush';
export const VEHICLE_SOLD_PUSH_LABEL = 'Vehicle sold alerts';
export const VEHICLE_SOLD_PUSH_DESCRIPTION =
  'Push when a car on one of your deals is sold on another deal';

export function readVehicleSoldPush(preferences: unknown): boolean {
  if (!preferences || typeof preferences !== 'object') return true;
  return (preferences as { vehicleSoldPush?: unknown }).vehicleSoldPush !== false;
}

export function isVehicleSoldPushUnsupported(status: number): boolean {
  return status === 404;
}
