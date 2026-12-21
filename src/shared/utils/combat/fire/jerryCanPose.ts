// src/shared/utils/combat/fire/jerrycanPose.ts  (client + server)
// Rolls the held jerrycan about its grip by editing the ItemGrip Motor6D's C0. The base C0 is remembered
// as an attribute, so re-welding to the other hand (a fresh motor) starts clean.
export function setGripRoll(model: Model, roll: number) {
	const grip = model.FindFirstChild("handle")?.FindFirstChild("ItemGrip");
	if (grip === undefined || !grip.IsA("Motor6D")) return;
	let base = grip.GetAttribute("BaseC1") as CFrame | undefined;
	if (base === undefined) {
		base = grip.C1;
		grip.SetAttribute("BaseC1", base);
	}
	grip.C1 = base.mul(CFrame.Angles(roll, 0, 0)); // 0 tilt = untouched C1, max tilt = gripRollDeg on X
}