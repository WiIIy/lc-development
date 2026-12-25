// src/shared/data/medical/sutureData.ts
import { canBandage } from "shared/data/medical/woundRules";

export const SUTURE_PASS_ACCURACY = 0.5; // below this you also get a Bleeding
export const SUTURE_HEAL_DURATION = 60; // seconds a sutured, unbandaged laceration lingers
export const SUTURE_REQUIRES_ITEM = false; // false = testing, you can suture without the kit
export const SUTURE_KIT_ITEM = "IFAK"; // not consumed

export const canSuture = (s: StatusEffect) => (s.id as string) === "Laceration" && s.treated !== true;

/** stitched, but no bandage on it yet */
// export const isAwaitingBandage = (s: StatusEffect) => s.sutured === true && s.covered !== true;

/** use instead of canBandage: a sutured wound is "treated" but can still be wrapped */
// export const canBandageWound = (s: StatusEffect) => isAwaitingBandage(s) || canBandage(s);
