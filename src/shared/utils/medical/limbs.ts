//src/shared/utils/medical/limbs.ts
// The shoulder/hip joint decides which part is "the limb", NOT the child name.
// A reattached limb lives under another player's model, and a severed one still lives under its owner's.
import { LIMB_STATE } from "shared/data/medical/amputationData";

export const LIMB_NAMES = ["Right Arm", "Left Arm", "Right Leg", "Left Leg"];

export const LIMB_JOINT: Record<string, string> = {
	"Right Arm": "Right Shoulder",
	"Left Arm": "Left Shoulder",
	"Right Leg": "Right Hip",
	"Left Leg": "Left Hip",
};

/** standard R6 joints */
export function jointFrames(limb: string): [CFrame, CFrame] {
	const sx = limb === "Right Arm" || limb === "Right Leg" ? 1 : -1;
	const turn = CFrame.Angles(0, math.rad(90 * sx), 0);
	if (limb === "Right Arm" || limb === "Left Arm") {
		return [new CFrame(sx, 0.5, 0).mul(turn), new CFrame(-0.5 * sx, 0.5, 0).mul(turn)];
	}
	return [new CFrame(sx, -1, 0).mul(turn), new CFrame(0.5 * sx, 1, 0).mul(turn)];
}

export function limbOf(character: Model, limb: string): BasePart | undefined {
	const joint = character.FindFirstChild("Torso")?.FindFirstChild(LIMB_JOINT[limb]);
	if (joint?.IsA("Motor6D") && joint.Part1 !== undefined) return joint.Part1;
	// no joint (e.g. a limp arm whose motor was removed): only accept a limb that was never severed
	for (const c of character.GetChildren()) {
		if (c.Name === limb && c.IsA("BasePart") && c.GetAttribute(LIMB_STATE) === undefined) return c;
	}
	return undefined;
}

export function limbParts(character: Model): BasePart[] {
	const out: BasePart[] = [];
	for (const name of LIMB_NAMES) {
		const part = limbOf(character, name);
		if (part !== undefined) out.push(part);
	}
	return out;
}

/** the limb name of a part returned by limbOf / a raycast */
export const limbNameOf = (part: Instance | undefined) =>
	part !== undefined && LIMB_NAMES.includes(part.Name) ? part.Name : undefined;

/** where a missing limb would be, for drop targets */
export function stumpCFrame(character: Model, limb: string): CFrame | undefined {
	const torso = character.FindFirstChild("Torso") as BasePart | undefined;
	if (torso === undefined) return undefined;
	const [c0, c1] = jointFrames(limb);
	return torso.CFrame.mul(c0).mul(c1.Inverse());
}
