//src/client/clientutils/akimboFire.ts
import { Players, Workspace } from "@rbxts/services";
import { Character } from "@rbxts/wcs";
import { Akimbo } from "shared/skills/gun/akimbo";
import { getFireStats, getHandle } from "shared/utils/akimbo/akimboHands";
import { PLAYER_FIREARM_COSMETICS } from "shared/data/items/stats/playerFirearmCosmetics";
import { clipToView, ejectCasing, findAnchor, installFirearmSounds, playFirearmSound, spawnMuzzleEffects } from "shared/utils/npc/attack/firearmEffects";
import { launchVisualBullet } from "shared/utils/akimbo/shotFx";
import { getHeldGuns } from "../heldItem";
import { pulseStance } from "./aimState";
import "./ownShotFilter";
import { anyMagOut, isMagOut } from "./magOut";
import { rackSlide } from "./gunSlide";
import { addRecoil } from "./recoil";
import { pressHandUse, releaseThrow } from "../items/throwController";

const lastFire: Record<Hand, number> = { Left: 0, Right: 0 };
const held: Record<Hand, boolean> = { Left: false, Right: false };

type Result = "fired" | "cooldown" | "dry" | "nogun";

function crosshairTarget(char: Model): Vector3 {
	const cam = Workspace.CurrentCamera!;
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [char];
	const hit = Workspace.Raycast(cam.CFrame.Position, cam.CFrame.LookVector.mul(1000), params);
	return hit?.Position ?? cam.CFrame.Position.add(cam.CFrame.LookVector.mul(1000));
}

function playLocalFx(char: Model, handle: BasePart, name: string, target: Vector3, stats: ReturnType<typeof getFireStats>) {
	const cosmetics = PLAYER_FIREARM_COSMETICS[name];
	if (handle.FindFirstChild("FirearmSounds") === undefined) installFirearmSounds(handle, cosmetics);
	playFirearmSound(handle, "fire");
	const muzzleCF = findAnchor(handle, "muzzle") ?? handle.CFrame;
	const head = char.FindFirstChild("Head") as BasePart;
	const muzzlePos = clipToView(head.Position, muzzleCF.Position, [char]);
	spawnMuzzleEffects(handle, muzzleCF, cosmetics);
	ejectCasing(handle, cosmetics);
	launchVisualBullet({
		character: char, muzzle: muzzlePos, target, cosmetics,
		velocity: stats.velocity, maxDistance: stats.range, gravity: stats.gravity,
	});
}

function tryFire(wcs: Character, hand: Hand): Result {
	const gun = getHeldGuns().find((g) => g.hand === hand);
	const char = Players.LocalPlayer.Character;
	const head = char?.FindFirstChild("Head") as BasePart | undefined;
	if (gun === undefined || char === undefined || head === undefined) return "nogun";

	if (anyMagOut()) return "dry"; // <- add: no shot, no effects, no request

	const stats = getFireStats(gun.name);
	const now = os.clock();
	if (now - lastFire[hand] < stats.delay) return "cooldown";
	const ammo = char.GetAttribute(`Ammo${hand}`);
	if (!typeIs(ammo, "number") || ammo <= 0) return "dry";  //TODO click sound to indicate empty

	lastFire[hand] = now;
	const target = crosshairTarget(char);
	wcs.GetSkillFromConstructor(Akimbo)?.fireRequest(hand, target.sub(head.Position).Unit);

	const handle = getHandle(gun.model);
	if (handle !== undefined) playLocalFx(char, handle, gun.name, target, stats);
	pulseStance(hand);
	rackSlide(gun.model);
	addRecoil(gun.name, hand);

	return "fired";
}

// akimboUse is unchanged from last time
export function akimboUse(wcs: Character, hand: Hand, active: boolean) {
	if (!getHeldGuns().some((g) => g.hand === hand)) {
		// not a gun: util item, melee or fists
		if (active) pressHandUse(wcs, hand);
		else releaseThrow(hand);
		return;
	}
	// print("use")
	held[hand] = active;
	if (!active) return;
	if (tryFire(wcs, hand) !== "fired") return; // "nogun" = melee hand, TODO akimboMelee (tap = light, hold = heavy)
	if (anyMagOut()) return "dry";

	const gun = getHeldGuns().find((g) => g.hand === hand);
	if (gun !== undefined && getFireStats(gun.name).automatic) {
		task.spawn(() => {
			while (held[hand]) {
				task.wait(getFireStats(gun.name).delay);
				if (!held[hand] || tryFire(wcs, hand) !== "fired") break;
			}
		});
	}
}
