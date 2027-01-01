// What happens to the amputee's own body. Their limb is never removed, only hidden ("stub").
// While a reattached limb is worn, the stub swaps its Motor6D for a plain Weld, so there are never two
// motors pointing at parts with the same name (animations would get confused).
import { LEGLESS_HIP_HEIGHT, LIMB_STUB, RIG_VERSION } from "shared/data/medical/amputationModelData";
import { jointFrames, LIMB_JOINT, limbOf } from "shared/utils/medical/limbs";

const stubWeldName = (kind: string) => `${kind} StubWeld`;
const BASE_HIP = "BaseHipHeight";

function stubOf(character: Model, kind: string): BasePart | undefined {
	for (const c of character.GetChildren()) {
		if (c.Name === kind && c.IsA("BasePart") && c.GetAttribute(LIMB_STUB) === true) return c;
	}
	return undefined;
}

function motor(torso: BasePart, part: BasePart, kind: string) {
	const [c0, c1] = jointFrames(kind);
	const joint = new Instance("Motor6D");
	joint.Name = LIMB_JOINT[kind];
	joint.Part0 = torso;
	joint.Part1 = part;
	joint.C0 = c0;
	joint.C1 = c1;
	joint.Parent = torso;
}

export function makeStub(character: Model, part: BasePart, kind: string) {
	part.SetAttribute(LIMB_STUB, true);
	part.Transparency = 1;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Massless = true;
	for (const d of part.GetDescendants()) {
		if (d.IsA("Decal")) d.Transparency = 1;
	}
	const torso = character.FindFirstChild("Torso") as BasePart | undefined;
	// a limp arm may have no motor, don't let the stub fall off
	if (torso !== undefined && torso.FindFirstChild(LIMB_JOINT[kind]) === undefined) motor(torso, part, kind);
	clearStubAccessories(character);
}

/** before jointing a reattached limb: free the joint name */
export function parkStub(character: Model, kind: string) {
	const torso = character.FindFirstChild("Torso") as BasePart | undefined;
	if (torso === undefined) return;
	torso.FindFirstChild(LIMB_JOINT[kind])?.Destroy();
	const stub = stubOf(character, kind);
	if (stub === undefined || torso.FindFirstChild(stubWeldName(kind)) !== undefined) return;
	const [c0, c1] = jointFrames(kind);
	stub.CFrame = torso.CFrame.mul(c0).mul(c1.Inverse());
	const weld = new Instance("Weld");
	weld.Name = stubWeldName(kind);
	weld.Part0 = torso;
	weld.Part1 = stub;
	weld.C0 = c0;
	weld.C1 = c1;
	weld.Parent = torso;
}

/** after a reattached limb comes off again */
export function restoreStub(character: Model, kind: string) {
	const torso = character.FindFirstChild("Torso") as BasePart | undefined;
	const stub = stubOf(character, kind);
	if (torso === undefined || stub === undefined) return;
	torso.FindFirstChild(stubWeldName(kind))?.Destroy();
	if (torso.FindFirstChild(LIMB_JOINT[kind]) === undefined) motor(torso, stub, kind);
}

export function clearStubAccessories(character: Model) {
	for (const c of character.GetChildren()) {
		if (!c.IsA("Accessory")) continue;
		const handle = c.FindFirstChild("Handle");
		if (!handle?.IsA("BasePart")) continue;
		const onStub = handle
			.GetJoints()
			.some(
				(j) =>
					j.IsA("JointInstance") &&
					(j.Part0?.GetAttribute(LIMB_STUB) === true || j.Part1?.GetAttribute(LIMB_STUB) === true),
			);
		if (onStub) c.Destroy();
	}
}

/** hip height + tells clients to rebuild their rig. Call after every cut / attach / detach */
export function refreshRig(character: Model) {
	const torso = character.FindFirstChild("Torso");
	const humanoid = character.FindFirstChildOfClass("Humanoid");
	if (torso === undefined || humanoid === undefined) return;

	let base = character.GetAttribute(BASE_HIP) as number | undefined;
	if (base === undefined) {
		base = humanoid.HipHeight;
		character.SetAttribute(BASE_HIP, base);
	}
	const legless = limbOf(character, "Right Leg") === undefined && limbOf(character, "Left Leg") === undefined;
	humanoid.HipHeight = legless ? LEGLESS_HIP_HEIGHT : base;

	torso.SetAttribute(RIG_VERSION, ((torso.GetAttribute(RIG_VERSION) as number | undefined) ?? 0) + 1);
}
