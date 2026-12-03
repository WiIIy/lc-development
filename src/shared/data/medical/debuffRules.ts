// src/shared/data/medical/debuffRules.ts
// Single source of truth for the client (cycler buttons) and the server (validation).
const LIMBS: DebuffBodyPart[] = ["Left Arm", "Right Arm", "Left Leg", "Right Leg"];
const LIMBS_AND_TORSO: DebuffBodyPart[] = [...LIMBS, "Torso"];
const EYES: DebuffBodyPart[] = ["Left Eye", "Right Eye", "Both Eyes"];

export const DEBUFF_RULES: Record<DebuffId, DebuffBodyPart[]> = {
	Bleeding: LIMBS_AND_TORSO,
	ProfuseBleeding: LIMBS,
	Fracture: LIMBS,
	Blindness: EYES,
	Unsalvageable: LIMBS,
};

export const DEBUFF_IDS: DebuffId[] = ["Bleeding", "ProfuseBleeding", "Fracture", "Blindness", "Unsalvageable"];

export function canAffect(effect: DebuffId, bodyPart: DebuffBodyPart): boolean {
	return DEBUFF_RULES[effect]?.includes(bodyPart) ?? false;
}

export const DEBUFF_DURATION: Partial<Record<DebuffId, number>> = {
	Bleeding: 30,
	ProfuseBleeding: 20,
	Blindness: 15,
	// Fracture / Unsalvageable: until treated
};
