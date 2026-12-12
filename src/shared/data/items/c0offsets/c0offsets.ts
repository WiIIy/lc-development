//src/shared/data/items/c0offsets.ts

import { FIRE_OFFSETS } from "./fire";
import { FIREARM_OFFSETS } from "./firearm";
import { JUNK_OFFSETS } from "./junk";
import { MEDICAL_OFFSETS } from "./medical";
import { MELEE_OFFSETS } from "./melee";
import { THROWABLE_OFFSETS } from "./throwable";

/** Every offset is authored for the RIGHT arm. Left is derived by mirroring. */
// src/shared/data/items/c0offsets.ts

/** Every offset is authored for the RIGHT arm. Left is derived by mirroring. */
const RIGHT_HAND_OFFSETS: Record<string, C0Offset> = {
	...MELEE_OFFSETS,
	...THROWABLE_OFFSETS,
	...FIREARM_OFFSETS,
	...MEDICAL_OFFSETS,
	...FIRE_OFFSETS,
	...JUNK_OFFSETS,
};

const CRUTCH_OFFSETS: Record<string, C0Offset> = {
	R50: {
		position: new Vector3(/* tuck under arm */),
		orientation: new Vector3(/* upright */),
		leftSpin: new Vector3(),
	},
};

/** reflect across the character's X axis: M * cf * M with M = diag(-1, 1, 1) */
export function mirrorCFrame(cf: CFrame): CFrame {
	const [x, y, z, r00, r01, r02, r10, r11, r12, r20, r21, r22] = cf.GetComponents();
	return new CFrame(-x, y, z, r00, -r01, -r02, -r10, r11, r12, -r20, r21, r22);
}

export function getItemC0(itemName: string, hand: Hand, pose?: "crutch"): CFrame | undefined {
	const offset = (pose === "crutch" ? CRUTCH_OFFSETS[itemName] : undefined) ?? RIGHT_HAND_OFFSETS[itemName];
	if (offset === undefined) return undefined;
	const o = offset.orientation;
	const right = new CFrame(offset.position).mul(CFrame.fromOrientation(math.rad(o.X), math.rad(o.Y), math.rad(o.Z)));
	if (hand === "Right") return right;

	const mirrored = mirrorCFrame(right);
	const s = offset.leftSpin;
	if (s === undefined) return mirrored;

	// rotate about the grip point (keeps the position), in the arm's axes
	const spin = CFrame.fromOrientation(math.rad(s.X), math.rad(s.Y), math.rad(s.Z));
	return new CFrame(mirrored.Position).mul(spin).mul(mirrored.Rotation);
}
