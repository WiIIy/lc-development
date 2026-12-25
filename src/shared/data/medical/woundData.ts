// src/shared/data/medical/woundData.ts
// Wounds live ON the StatusEffect (effect.wound) so they replicate with ActiveStatusEffects. No attachments are stored,
// the client builds them from this data. Part-local space: Front = -Z, Right = +X, Left = -X. Never the back face.

const SIDES: WoundSide[] = ["Front", "Left", "Right"];
export const WOUND_Y_MIN = -0.6; // part-local Y. Shoulder joint is ~+0.5, grip is -1, so stay clear of both
export const WOUND_Y_MAX = 0.2;

const WOUNDING = new Set<string>([
	"Bleeding", "ProfuseBleeding", "Fracture", "Unsalvageable", "Laceration", "Bullet", "Shrapnel",
]);
const LIMBS = new Set<string>(["Left Arm", "Right Arm", "Left Leg", "Right Leg"]);

export function makeWound(effect: string, bodyPart: string | undefined): WoundData | undefined {
	if (bodyPart === undefined || !WOUNDING.has(effect) || !LIMBS.has(bodyPart)) return undefined;
	if (effect === "Fracture") return { side: "Front", y: -0.2, deep: true };
	const top = effect === "ProfuseBleeding" ? -0.15 : WOUND_Y_MAX;
	return {
		side: SIDES[math.random(0, SIDES.size() - 1)],
		y: WOUND_Y_MIN + math.random() * (top - WOUND_Y_MIN),
	};
}

/** [position, outward normal] in the limb part's local space */
export function woundLocal(w: WoundData): [Vector3, Vector3] {
	if (w.deep === true) return [new Vector3(0, w.y, 0), Vector3.zero];
	if (w.side === "Right") return [new Vector3(0.52, w.y, 0), new Vector3(1, 0, 0)];
	if (w.side === "Left") return [new Vector3(-0.52, w.y, 0), new Vector3(-1, 0, 0)];
	return [new Vector3(0, w.y, -0.52), new Vector3(0, 0, -1)];
}