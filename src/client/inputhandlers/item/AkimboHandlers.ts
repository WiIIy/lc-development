import { Character } from "@rbxts/wcs";
import { clearAim, setMiddleAim, setAim } from "client/clientutils/aimState";
import { akimboUse } from "client/clientutils/akimboFire";
import { getMode } from "client/clientutils/loadoutMode";
import { Action } from "shared/data/profile/defaultKeybinds";
import { Akimbo } from "shared/skills/gun/akimbo";
import { gunHands } from "./GunInteractionHandler";

export const AkimboInteractionHandlers: Partial<
	Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
	[Action.LeftHandUse]: (c, _, a) => akimboUse(c, "Left", a),
	[Action.RightHandUse]: (c, _, a) => akimboUse(c, "Right", a),
	[Action.AimMiddle]: (char, input, active) => {
		if (!active) {
			clearAim();
			return;
		}
		const m = getMode();
		if (m === "GunGun") setMiddleAim(true);
		else if (m === "GunMelee") for (const hand of gunHands("GunMelee")) setAim(hand, true, Action.AimMiddle);
	},
	[Action.DualEjectEmptiest]: (c, _, a) => a && c.GetSkillFromConstructor(Akimbo)?.ejectEmptiest(),
	[Action.DualEjectBoth]: (c, _, a) => a && c.GetSkillFromConstructor(Akimbo)?.ejectBoth(),
};
