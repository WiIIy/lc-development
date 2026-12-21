//src/shared/data/items/weldItems.ts
import { getItemC0 } from "./c0offsets/c0offsets";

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
export function weldItemToHand(item: Model, character: Model, hand: Hand, role?: OffhandRole): boolean {
	const handle = item.FindFirstChild("handle");
	const arm = activeArmOf(character, hand);
	if (handle === undefined || !handle.IsA("BasePart") || arm === undefined) return false;
	// print(handle, arm);
	if (handle === undefined || !handle.IsA("BasePart") || arm === undefined || !arm.IsA("BasePart")) return false;

	const c0 = getItemC0(item.Name, hand, role === "Crutch" ? "crutch" : undefined);
	if (c0 === undefined) {
		print("weirdness in weleditemtohand");
		// return false;
	}

	// re-welding (hand switch): drop this item's old grip
	handle.FindFirstChild(GRIP_NAME)?.Destroy();

	const motor = new Instance("Motor6D");
	motor.Name = GRIP_NAME;
	motor.Part0 = arm;
	motor.Part1 = handle;
	motor.C0 = c0 ? c0 : new CFrame(0, 0, 0);
	motor.Parent = handle;
	return true;
}

/** the arm actually attached to this character's shoulder right now (follows arm swaps) */
export function activeArmOf(character: Model, hand: Hand): BasePart | undefined {
	const name = hand === "Right" ? "Right" : "Left";
	const motor = character.FindFirstChild("Torso")?.FindFirstChild(`${name} Shoulder`);
	if (motor?.IsA("Motor6D") && motor.Part1?.IsA("BasePart")) return motor.Part1;

	const arm = character.FindFirstChild(`${name} Arm`);
	return arm?.IsA("BasePart") ? arm : undefined;
}
