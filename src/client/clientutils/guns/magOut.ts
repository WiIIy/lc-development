//src/client/clientutils/guns/magOut.ts
import { Players, RunService } from "@rbxts/services";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { AKIMBO_ANIMS, getGunAnims } from "shared/data/items/playerStats/firearm";
import { getHeldGuns } from "../visual/heldItem";
import { watchLoadout } from "../watchLoadout";
import { HELD_HAND_ATTRIBUTE } from "shared/data/items/weldItems";

const NAMES = { Left: "magout_left", Right: "magout_right", Both: "magout_both" };
const active = new Set<string>();
const predicted: Partial<Record<Hand, { out: boolean; expires: number }>> = {};

/** server attribute, with a short local prediction so the pose starts instantly */
export function isMagOut(hand: Hand): boolean {
	const p = predicted[hand];
	if (p !== undefined && os.clock() < p.expires) return p.out;
	return Players.LocalPlayer.Character?.GetAttribute(`MagOut${hand}`) === true;
}

export const anyMagOut = () => isMagOut("Left") || isMagOut("Right");

function sync() {
	const char = Players.LocalPlayer.Character;
	if (char === undefined) return;
	const guns = getHeldGuns();
	const out = (h: Hand) => guns.some((g) => g.hand === h) && isMagOut(h);

	const wanted = new Map<string, string>();
	if (out("Left") && out("Right")) {
		wanted.set(NAMES.Both, AKIMBO_ANIMS.magOut); // add magOut to AKIMBO_ANIMS
	} else {
		for (const g of guns) {
			if (!out(g.hand)) continue;
			const id = getGunAnims(g.name, g.hand)?.magOut; // add magOut to getGunAnims' return
			if (id !== undefined) wanted.set(NAMES[g.hand], id);
		}
	}

	for (const name of [NAMES.Left, NAMES.Right, NAMES.Both]) {
		const id = wanted.get(name);
		if (id === undefined) {
			if (active.delete(name)) AnimationUtils.stopAnim(char, name, undefined, 0); // 0 fade out
		} else if (!active.has(name)) {
			const track = AnimationUtils.loadAnim(char, name, id, 0, true); // 0 fade in, looped
			if (track === undefined) continue;
			track.Priority = Enum.AnimationPriority.Action;
			active.add(name);
		}
	}
}

Players.LocalPlayer.CharacterAdded.Connect(() => active.clear());
export function predictMag(hand: Hand, out: boolean) {
	predicted[hand] = { out, expires: os.clock() + 0.4 };
	sync(); // pose starts instantly
	task.delay(0.45, sync); // prediction expired, fall back to the server attribute
}
// delete: RunService.Heartbeat.Connect(sync)
watchLoadout(["MagOutLeft", "MagOutRight", "OffhandItem", "OffhandRole", HELD_HAND_ATTRIBUTE], sync);