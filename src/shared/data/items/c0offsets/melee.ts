// src/shared/data/items/c0offsets/melee.ts

export const MELEE_OFFSETS: Record<string, C0Offset> = {
	Hammer: {
		position: new Vector3(-0.289, -0.709, -0.34),
		orientation: new Vector3(0, 90, -90),
		leftSpin: new Vector3(0, 0, 180), // start here, tune per item
	},
};
