import { Character } from "@rbxts/wcs";
import { Action } from "shared/data/profile/defaultKeybinds";
import { Akimbo } from "shared/skills/gun/akimbo";

export const BaseInteractionHandlers: Partial<
	Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
	[Action.MainHandUse]: (c, _, a) => c.GetSkillFromConstructor(Akimbo)?.use("Main", a),
	[Action.OffHandUse]: (c, _, a) => c.GetSkillFromConstructor(Akimbo)?.use("Off", a),
	[Action.DualAimMiddle]: (c, _, a) => c.GetSkillFromConstructor(Akimbo)?.aimMiddle(a),
	[Action.DualEjectEmptiest]: (c, _, a) => a && c.GetSkillFromConstructor(Akimbo)?.ejectEmptiest(),
	[Action.DualEjectBoth]: (c, _, a) => a && c.GetSkillFromConstructor(Akimbo)?.ejectBoth(),
};
