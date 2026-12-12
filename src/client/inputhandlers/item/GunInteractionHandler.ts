import { Character } from "@rbxts/wcs";
import { clearAim, setAim, setMiddleAim } from "client/clientutils/aimState";
import { getHeldGuns } from "client/clientutils/heldItem";
import { getMode } from "client/clientutils/loadoutMode";
import { LoadoutMode } from "shared/data/items/itemRegistry";
import { Action } from "shared/data/profile/defaultKeybinds";

export function gunHands(mode: LoadoutMode): Hand[] {
	const guns = getHeldGuns(); // from heldItem.ts, see below
	if (mode === "GunGun") return guns.map((g) => g.hand);
	return guns.size() > 0 ? [guns[0].hand] : []; // Single / GunMelee: the main gun
}

export const GunInteractionHandlers: Partial<
	Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
	[Action.FireGun]: (char, input, active) => {
		// // print("fire gun runs");
		// const parrySkill = char.GetSkillFromConstructor(Parry);
		// if (parrySkill?.parrying) {
		// 	print("cant aim while parrying");
		// 	return;
		// }
		// //usually only one is active
		// const pistolSkill = char.GetSkillFromConstructor(Pistol);
		// // const rifleSkill = char.GetSkillFromConstructor(Rifle);
		// const sniperSkill = char.GetSkillFromConstructor(Sniper);
		// const smgSkill = char.GetSkillFromConstructor(Smg);
		// if (active) {
		// 	//only on inputbegan not inputended
		// 	pistolSkill?.Fire();
		// 	sniperSkill?.Fire();
		// 	smgSkill?.startShooting();
		// 	// rifleSkill?.startShooting();
		// } else {
		// 	smgSkill?.stopShooting();
		// 	// rifleSkill?.stopShooting();
		// }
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
