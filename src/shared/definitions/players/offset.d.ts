// src/shared/data/items/c0offsets/types.ts
type C0Offset = {
	position: Vector3;
	orientation: Vector3; // degrees
	leftSpin?: Vector3; // extra degrees applied ONLY for the left hand, in the arm's local axes
};
