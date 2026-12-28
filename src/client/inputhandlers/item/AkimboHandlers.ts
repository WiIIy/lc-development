import { Character } from "@rbxts/wcs";
import { clearAim, setMiddleAim, setAim } from "client/clientutils/guns/aimState";
import { akimboUse } from "client/clientutils/guns/akimboFire";
import { getMode } from "client/clientutils/loadoutMode";
import { Action } from "shared/data/profile/defaultKeybinds";
import { Akimbo } from "shared/skills/gun/akimbo";
import { gunHands } from "./GunInteractionHandler";
import { Players } from "@rbxts/services";
import { getHeldGuns } from "client/clientutils/visual/heldItem";
import { anyMagOut, isMagOut, predictMag } from "client/clientutils/guns/magOut";

function eject(c: Character, both: boolean) {
	const guns = getHeldGuns().filter((g) => !isMagOut(g.hand)); // only guns whose mag is still in
	if (guns.size() === 0) return;

	let targets = guns;
	if (!both) {
		const ammo = (h: Hand) => (Players.LocalPlayer.Character?.GetAttribute(`Ammo${h}`) as number | undefined) ?? math.huge;
		let emptiest = guns[0];
		for (const g of guns) if (ammo(g.hand) < ammo(emptiest.hand)) emptiest = g;
		targets = [emptiest];
	}
	clearAim(); // no aiming with the mag out
	const akimbo = c.GetSkillFromConstructor(Akimbo);
	for (const g of targets) {
		predictMag(g.hand, true);
		akimbo?.magOutRequest(g.hand);
	}
}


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
		if (anyMagOut()) return;
		const m = getMode();
		if (m === "GunGun") setMiddleAim(true);
		else if (m === "GunMelee" || m === "UtilGun") for (const hand of gunHands(m)) setAim(hand, true, Action.AimMiddle);
	},
	[Action.DualEjectEmptiest]: (c, _, a) => a && eject(c, false),
	[Action.DualEjectBoth]: (c, _, a) => a && eject(c, true),
};
