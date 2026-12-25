// src/shared/data/medical/woundRules.ts   (client and server both use this, so they can't disagree)
import { BANDAGE_SPIN_LAPS } from "./medicalDefaults";
import { isUnsecured, SPLINT_WRAP_LAPS } from "./splintData";

export const TOURNIQUET_TIGHTEN_LAPS = 3;
export const TOURNIQUET_WRAP_LAPS = 5;
export const TOURNIQUET_HEAL_DURATION = 60;
export const TOURNIQUET_MARGIN = 0.15; // how far above the wound (studs) it must sit to work
export const TOURNIQUET_Y_LIMIT = 0.8;
export const TOURNIQUET_REQUIRES_ITEM = false;
export const BANDAGE_COVER_REDUCTION = 10; // seconds knocked off a covered laceration / profuse bleed

export const hasLooseTourniquet = (s: StatusEffect) => s.tourniquetY !== undefined && s.secured !== true;

export function canBandage(s: StatusEffect): boolean {
	const id = s.id as string;
	if (id === "Bleeding") return s.treated !== true;
	if (id === "Fracture") return isUnsecured(s);
	if (id === "Laceration") return s.covered !== true && (s.treated !== true || s.sutured === true);
	if (id === "ProfuseBleeding") return s.secured !== true && (s.tourniquetY !== undefined || s.covered !== true);
	return false;
}

export function bandageLaps(s: StatusEffect): number {
	if ((s.id as string) === "Fracture") return SPLINT_WRAP_LAPS;
	// same count for a badly placed tourniquet, so the minigame doesn't give it away
	if (s.tourniquetY !== undefined) return TOURNIQUET_WRAP_LAPS;
	return BANDAGE_SPIN_LAPS;
}

export function unbandagedWarning(effects: StatusEffect[]): string | undefined {
	if (effects.some(hasLooseTourniquet)) return "you have not bandaged the profuse bleed wound";
	if (effects.some(isUnsecured)) return "you have not secured the splint in place with a bandage";
	return undefined;
}

export function woundLabel(s: StatusEffect): string {
	if (hasLooseTourniquet(s)) return `${s.id} (needs bandage)`;
	if (s.treated === true) return `${s.id} (treated)`;
	if (s.covered === true) return `${s.id} (covered)`;
	return s.id as string;
}
