// src/shared/data/medical/splintData.ts

export const SPLINT_WRAP_LAPS = 5;
export const SPLINT_HEAL_DURATION = 60; // seconds a secured splint stays on before the fracture is gone
export const SPLINT_REQUIRES_ITEM = false; // false = testing, you can splint without owning one
export const SPLINT_MODEL_NAME = "AppliedSplint"; // NOT "Splint", or hideServerCopy() hides it from its wearer

// limb space -> splint handle. Assumes the handle is long on Y and thin on Z. Tune these.
export const SPLINT_OFFSETS: Record<"Front" | "Left" | "Right", CFrame> = {
	Front: new CFrame(0, -0, -0.48).mul(CFrame.Angles(math.rad(-90), math.rad(90), math.rad(180))),
	Left: new CFrame(-0.48, -0, 0).mul(CFrame.Angles(math.rad(0), math.rad(0), math.rad(-90))),
	Right: new CFrame(0.48, -0, 0).mul(CFrame.Angles(math.rad(0), math.rad(0), math.rad(90))),
};

//splint is put on healthy limb
export const SPLINT_USELESS_DURATION = 20; // wrapped splint on a healthy limb
export const isUnsecured = (s: StatusEffect) => s.splintSide !== undefined && s.treated !== true;

/** is there a surface wound on this face of the limb? (the fracture itself is deep, so it never counts) */
export function isSideWounded(effects: StatusEffect[], bodyPart: string, side: string): boolean {
	return effects.some(
		(s) =>
			(s.bodyPart as string) === bodyPart &&
			s.wound !== undefined &&
			s.wound.deep !== true &&
			s.wound.side === side,
	);
}
