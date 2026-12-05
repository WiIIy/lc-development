import { getItemC0 } from "./c0offsets";

export const HELD_HAND_ATTRIBUTE = "HeldHand";
export const CLIENT_CLONE_ATTRIBUTE = "ClientHeldItem";
const GRIP_NAME = "ItemGrip";
const LEGACY_JOINTS = ["viewmodelweld", "characterweld"]; // leftovers from the old viewmodel setup

/** strips old joints, unanchors, and prepares the model so it can be held */
export function prepareItemModel(item: Model) {
	for (const d of item.GetDescendants()) {
		if (d.IsA("Motor6D") && LEGACY_JOINTS.includes(d.Name)) d.Destroy();
		else if (d.IsA("BasePart")) {
			d.Anchored = false;
			d.CanCollide = false;
			d.Massless = true;
		}
	}
}

/** Welds item.handle to the hand's arm. Safe to call again to switch hands. */
export function weldItemToHand(item: Model, character: Model, hand: Hand): boolean {
	const handle = item.FindFirstChild("handle");
	const arm = character.FindFirstChild(hand === "Right" ? "Right Arm" : "Left Arm");
	const c0 = getItemC0(item.Name, hand);
	if (handle === undefined || !handle.IsA("BasePart") || arm === undefined || !arm.IsA("BasePart")) return false;
	if (c0 === undefined) {
		warn(`[weldItem] no C0 offset for "${item.Name}" in c0Offsets.ts`);
		return false;
	}

	// remove the grip from BOTH arms (this is what makes switching hands work)
	// in weldItemToHand, replace the cleanup loop with:
	for (const armName of ["Right Arm", "Left Arm"]) {
		const a = character.FindFirstChild(armName);
		if (a === undefined) continue;
		for (const child of a.GetChildren()) {
			if (
				child.IsA("Motor6D") &&
				child.Name === GRIP_NAME &&
				child.Part1 !== undefined &&
				child.Part1.IsDescendantOf(item)
			)
				child.Destroy();
		}
	}
	const motor = new Instance("Motor6D");
	motor.Name = GRIP_NAME;
	motor.Part0 = arm;
	motor.Part1 = handle;
	motor.C0 = c0;
	motor.Parent = arm;
	return true;
}
