// src/shared/data/medical/debuffRules.ts
// Single source of truth for the client (cycler buttons) and the server (validation).

const LIMBS: DebuffBodyPart[] = ["Left Arm", "Right Arm", "Left Leg", "Right Leg"];
const LIMBS_AND_TORSO: DebuffBodyPart[] = [...LIMBS, "Torso"];

const TORSO_LIMBS = LIMBS_AND_TORSO;
const EYES: DebuffBodyPart[] = ["Left Eye", "Right Eye", "Both Eyes"];

export const DEBUFF_RULES: Record<DebuffId, DebuffBodyPart[]> = {
	Bleeding: LIMBS_AND_TORSO,
	ProfuseBleeding: LIMBS,
	Fracture: LIMBS,
	Blindness: EYES,
	Unsalvageable: LIMBS,
	Laceration: TORSO_LIMBS,
	Bullet: TORSO_LIMBS,
	Shrapnel: TORSO_LIMBS,
	Vegetative: ["Torso"], // whole-body state, "Torso" is a stand-in. Swap if you have a "Body" part
	Pain: LIMBS,
	Amputated: LIMBS,
	Unintegrated: LIMBS,
};

export const DEBUFF_IDS: DebuffId[] = [
	"Bleeding",
	"ProfuseBleeding",
	"Fracture",
	"Blindness",
	"Unsalvageable",
	"Laceration",
	"Bullet",
	"Shrapnel",
	"Vegetative",
];

export function canAffect(effect: DebuffId, bodyPart: DebuffBodyPart): boolean {
	return DEBUFF_RULES[effect]?.includes(bodyPart) ?? false;
}

export const DEBUFF_DURATION: Partial<Record<DebuffId, number>> = {
	Bleeding: 60,
	Laceration: 60,
	ProfuseBleeding: 60,
	Fracture: 60,
	Blindness: 60,
	// Fracture / Unsalvageable: until treated
};
