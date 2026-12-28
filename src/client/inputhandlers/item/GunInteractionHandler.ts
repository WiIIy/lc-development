//src/client/inputhandlers/item/GunInteractionHandler.ts
import { Character } from "@rbxts/wcs";
import { clearAim, setAim, setMiddleAim } from "client/clientutils/guns/aimState";
import { akimboUse } from "client/clientutils/guns/akimboFire";
import { getHeldGuns } from "client/clientutils/visual/heldItem";
import { getMode } from "client/clientutils/loadoutMode";
import { anyMagOut, isMagOut, predictMag } from "client/clientutils/guns/magOut";
import { Action } from "shared/data/profile/defaultKeybinds";
import { Akimbo } from "shared/skills/gun/akimbo";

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
		if (anyMagOut()) return;
		const m = getMode();
		if (m !== "Single" && m !== "FistsGun" && m !== "Crutch") return;
		// for (const hand of gunHands(m)) setAim(hand, true, Action.AimGun);
		for (const hand of gunHands("Single")) setAim(hand, true, Action.AimGun);
	},
	[Action.AimMiddle]: (char, input, active) => {
		if (!active) {
			clearAim();
			return;
		}
		setMiddleAim(true);
	},
	[Action.TakeoutMagezine]: (char, _i, active) => {
		if (!active) return;
		const g = getHeldGuns()[0];
		if (g === undefined || isMagOut(g.hand)) return;
		predictMag(g.hand, true);
		char.GetSkillFromConstructor(Akimbo)?.magOutRequest(g.hand);
	},
	[Action.QuickReload]: (char, _i, active) => {
		if (!active) return;
		char.GetSkillFromConstructor(Akimbo)?.loadRoundRequest();
	},
	[Action.CockGun]: (char, _i, active) => {
		if (!active) return;
		const held = getHeldGuns();
		const hand = (["Left", "Right"] as Hand[]).find((h) => held.some((g) => g.hand === h) && isMagOut(h));
		if (hand === undefined) return;
		predictMag(hand, false);
		char.GetSkillFromConstructor(Akimbo)?.magInRequest(hand);
	},
};
