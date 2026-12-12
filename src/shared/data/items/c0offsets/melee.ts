// src/shared/data/items/c0offsets/melee.ts

export const MELEE_OFFSETS: Record<string, C0Offset> = {
	Hammer: {
		position: new Vector3(-0.289, -0.709, -0.34),
		orientation: new Vector3(0, 90, -90),
		leftSpin: new Vector3(0, 0, 180), // start here, tune per item
	},
	Knife: {
		position: new Vector3(0.165, -0.789, -0.951),
		orientation: new Vector3(-0, -90, 0),
		leftSpin: new Vector3(0, 180, 0),
	},
	Baseballbat: {
		position: new Vector3(-0.2, -0.736, -1.556),
		orientation: new Vector3(-0, 90, 180),
		leftSpin: new Vector3(0, 180, 0),
	},
	Sledgehammer: {
		position: new Vector3(-0.105, -0.723, -0.888),
		orientation: new Vector3(-90, 0, 0),
		leftSpin: new Vector3(),
	},
	Fireaxe: {
		position: new Vector3(-0.224, -0.757, -0.789),
		orientation: new Vector3(-90, 0, 0),
		leftSpin: new Vector3(),
	},
	Chainsaw: {
		position: new Vector3(-0.059, -1.519, 0.38),
		orientation: new Vector3(-0, 180, 0),
		leftSpin: new Vector3(),
	},
	Katana: {
		position: new Vector3(-0.24, -0.932, 0.044),
		orientation: new Vector3(10, -0, -0),
		leftSpin: new Vector3(),
	},
	Lobotomizer: {
		position: new Vector3(0.045, -0.677, -1.215),
		orientation: new Vector3(0, 90, 90),
		leftSpin: new Vector3(),
	},
	ComicallyHugeKnife: {
		position: new Vector3(-0.207, -0.925, -1.486),
		orientation: new Vector3(0, -90, 0),
		leftSpin: new Vector3(0, 180, 0),
	},
};
