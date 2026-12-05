//src/shared/data/items/c0offsets.ts
type Offset = {
	position: Vector3;
	orientation: Vector3; // degrees
	leftSpin?: Vector3; // extra degrees applied ONLY for the left hand, in the arm's local axes
};

/** Every offset is authored for the RIGHT arm. Left is derived by mirroring. */
const RIGHT_HAND_OFFSETS: Record<string, Offset> = {
	Hammer: {
		position: new Vector3(-0.289, -0.709, -0.34),
		orientation: new Vector3(0, 90, -90),
		leftSpin: new Vector3(0, 0, 180), // start here, tune per item
	},
}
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
