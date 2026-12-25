//src/shared/data/medical/amputationData.ts
// Shared by client and server.

import assets from "shared/assets";

export const BONESAW_CYCLES = 12; // one cycle = back AND forth
export const BONESAW_STROKE = 200; // px of travel needed for a stroke to count
export const BONESAW_TRAVEL = 180; // px the saw can move either side of the joint
export const BONESAW_IMAGE = assets["img/medical/bonesaw.png"]; // TODO: side view asset id. Empty = placeholder
export const BONESAW_REQUIRES_ITEM = false; // false = testing
export const STEM_REQUIRES_ITEM = false; // false = testing
export const LIMB_FRESH_SECONDS = 180;
export const LIMB_PICKUP_RANGE = 15;

export const LIMB_ID = "LimbId"; // attribute on the limb part
export const LIMB_STATE = "LimbState"; // "severed" | "attached"
export const HELD_LIMB_ATTRIBUTE = "HeldLimb"; // on the holder's character
export const LIMB_DRAG_PREFIX = "limb:"; // medicalDragItem value for a severed limb

export const limbItemName = (kind: string, owner: string, necrotic: boolean) =>
	`${necrotic ? "Necrotic " : ""}Severed ${kind} (${owner})`;

export function isLimbItemName(name: string | undefined): boolean {
	if (name === undefined) return false;
	const [at] = name.find("Severed ", 1, true);
	return at === 1 || at === 10; // 10 = after "Necrotic "
}
