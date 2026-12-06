//src/shared/data/items/c0offsets.ts

/** Every offset is authored for the RIGHT arm. Left is derived by mirroring. */
const RIGHT_HAND_OFFSETS: Record<string, C0Offset> = {
	// -- Melee ------------------------------------------------------------------------------------------------------------------------------
	Hammer: {
		position: new Vector3(-0.289, -0.709, -0.34),
		orientation: new Vector3(0, 90, -90),
		leftSpin: new Vector3(0, 0, 180), // start here, tune per item
	},

	// -- Throwable ------------------------------------------------------------------------------------------------------------------------------
	Brick: {
		position: new Vector3(0.041, -1.02, -0.35),
		orientation: new Vector3(75, -90, 0),
		leftSpin: new Vector3(),
	},

	// -- Firearm ------------------------------------------------------------------------------------------------------------------------------
	A300: {
		position: new Vector3(0.257, -0.842, 0.393),
		orientation: new Vector3(-5, 0, 0),
		leftSpin: new Vector3(),
	},
	Taurus: {
		position: new Vector3(-0.138, -0.43, -0.394),
		orientation: new Vector3(90, 180, 0),
		leftSpin: new Vector3(),
	},
	R50: {
		position: new Vector3(-0.437, -1.365, -0.495),
		orientation: new Vector3(90, 180, 0),
		leftSpin: new Vector3(),
	},
	M10: {
		position: new Vector3(0.2, -0.856, -0.694),
		orientation: new Vector3(90, 180, 0),
		leftSpin: new Vector3(),
	},
	Vag73: {
		position: new Vector3(-0.32, -0.431, -0.248),
		orientation: new Vector3(90, 180, 0),
		leftSpin: new Vector3(),
	},
	Serpent: {
		position: new Vector3(0.233, -0.932, -0.6),
		orientation: new Vector3(-90, 0, 0),
		leftSpin: new Vector3(),
	},

	// -- Medical ------------------------------------------------------------------------------------------------------------------------------
	Sandwich: {
		position: new Vector3(-0.26, -1.251, -0.58),
		orientation: new Vector3(0, -90, 90),
		leftSpin: new Vector3(),
	},
	Splint: {
		position: new Vector3(-0.044, -0.871, -0.459),
		orientation: new Vector3(-90, 90, 0),
		leftSpin: new Vector3(),
	},
	IFAK: {
		position: new Vector3(-0.241, -1.02, -0.55),
		orientation: new Vector3(-90, 90, 0),
		leftSpin: new Vector3(), //done
	},
	Magnesium: {
		position: new Vector3(-0.188, -0.749, -0.466),
		orientation: new Vector3(-0, -90, 90),
		leftSpin: new Vector3(),
	},
	"Duct Tape": {
		position: new Vector3(-0.238, -0.841, -0.541),
		orientation: new Vector3(-90, 0, 0),
		leftSpin: new Vector3(),
	},
	Gauze: {
		position: new Vector3(-0.083, -0.858, -0.521),
		orientation: new Vector3(0, -90, 90),
		leftSpin: new Vector3(),
	},
	Bandage: {
		position: new Vector3(-0.085, -0.763, -0.516),
		orientation: new Vector3(0, -90, 90),
		leftSpin: new Vector3(), //done
	},
	Epi: {
		position: new Vector3(-0.067, -0.691, -0.355),
		orientation: new Vector3(0, -90, 180),
		leftSpin: new Vector3(0, 180, 0), //done
	},
	Tourniquet: {
		position: new Vector3(-0.041, -0.75, -0.53),
		orientation: new Vector3(-0, 85, -90),
		leftSpin: new Vector3(0,0,180),
	},

	// Tourniquet: {
	// 	position: new Vector3(),
	// 	orientation: new Vector3(),
	// 	leftSpin: new Vector3(),
	// },
};
/** reflect across the character's X axis: M * cf * M with M = diag(-1, 1, 1) */
export function mirrorCFrame(cf: CFrame): CFrame {
	const [x, y, z, r00, r01, r02, r10, r11, r12, r20, r21, r22] = cf.GetComponents();
	return new CFrame(-x, y, z, r00, -r01, -r02, -r10, r11, r12, -r20, r21, r22);
}

export function getItemC0(itemName: string, hand: Hand): CFrame | undefined {
	const offset = RIGHT_HAND_OFFSETS[itemName];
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
