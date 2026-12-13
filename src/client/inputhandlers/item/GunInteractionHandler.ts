import { Character } from "@rbxts/wcs";
import { clearAim, setAim, setMiddleAim } from "client/clientutils/aimState";
import { akimboUse } from "client/clientutils/akimboFire";
import { getHeldGuns } from "client/clientutils/heldItem";
import { getMode } from "client/clientutils/loadoutMode";
import { Action } from "shared/data/profile/defaultKeybinds";

export function gunHands(mode: LoadoutMode): Hand[] {
	const guns = getHeldGuns(); // from heldItem.ts, see below
	if (mode === "GunGun") return guns.map((g) => g.hand);
	return guns.size() > 0 ? [guns[0].hand] : []; // Single / GunMelee: the main gun
}

export const GunInteractionHandlers: Partial<
	Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
	[Action.FireGun]: (char, _input, active) => {
		const gun = getHeldGuns()[0]; // Single: main gun. FistsGun: the offhand gun
		if (gun !== undefined) akimboUse(char, gun.hand, active);
		else if (!active) {
			akimboUse(char, "Left", false);
			akimboUse(char, "Right", false);
		}
	},

	[Action.AimGun]: (char, input, active) => {
		if (!active) {
			clearAim();
			return;
		}
		const m = getMode();
		if (m !== "Single" && m !== "FistsGun") return;
		for (const hand of gunHands(m)) setAim(hand, true, Action.AimGun);
		for (const hand of gunHands("Single")) setAim(hand, true, Action.AimGun);
	},
	[Action.AimMiddle]: (char, input, active) => {
		if (!active) {
			clearAim();
			return;
		}
		setMiddleAim(true);
	},
	[Action.QuickReload]: (char, input, active) => {
		// if (!active) return;
		// const pistolSkill = char.GetSkillFromConstructor(Pistol);
		// const smgSkill = char.GetSkillFromConstructor(Smg);
		// if (smgSkill?.magOut) {
		// 	smgSkill.Reload();
		// }
	},
	[Action.CockGun]: (char, input, active) => {
		//auto pistols dont need cocking
	},
	[Action.TakeoutMagezine]: (char, input, active) => {
		// if (!active) return;
		// const pistolSkill = char.GetSkillFromConstructor(Pistol);
		// const smgSkill = char.GetSkillFromConstructor(Smg);
		// // const rifleSkill = char.GetSkillFromConstructor(Rifle);
		// const sniperSkill = char.GetSkillFromConstructor(Sniper);
		// pistolSkill?.takeoutInsertMag();
		// smgSkill?.takeoutInsertMag();
		// // rifleSkill?.takeoutInsertMag();
		// sniperSkill?.takeoutInsertMag();
	},
};
