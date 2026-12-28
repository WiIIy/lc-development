//src/client/clientutils/guns/akimboFire.ts (REPLACES)
import { Players, Workspace } from "@rbxts/services";
import { Character } from "@rbxts/wcs";
import { Akimbo } from "shared/skills/gun/akimbo";
import { getFireStats, getHandle } from "shared/utils/akimbo/akimboHands";
import {
	BULLET_CONTAINER, clipToView, createBulletHole, ejectCasing, installFirearmSounds, playFirearmSound, spawnMuzzleEffects,
} from "shared/utils/npc/attack/firearmEffects";
import { launchVisualBullet } from "shared/utils/akimbo/shotFx";
import { buildPattern, ejectName, getMuzzleCount, MAX_HOLES, MAX_VISUAL_PELLETS, muzzleCF } from "shared/utils/akimbo/shotPattern";
// import { spawnBreathFx } from "shared/utils/akimbo/shotgunFire";
import { isMultiAmmo } from "shared/data/items/stats/guns/ammoTypes";
import { getHeldGuns } from "../visual/heldItem";
import { pulseStance } from "./aimState";
import "./ownShotFilter";
import { anyMagOut } from "./magOut";
import { rackSlide } from "./gunSlide";
import { addRecoil } from "./recoil";
import { pressHandUse, releaseThrow } from "../items/throwController";
import { PLAYER_FIREARM_COSMETICS } from "shared/data/items/stats/guns/playerFirearmCosmetics";
import { ShellStats, getShell } from "shared/data/items/stats/guns/shellStats";
import { SHELL_COSMETICS } from "shared/data/items/stats/guns/shellCosmetics";
import { playHandlingSound } from "shared/utils/akimbo/handlingSounds";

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

function playLocalFx(
	char: Model, handle: BasePart, name: string, aimDir: Vector3, seed: number,
	shell: ShellStats | undefined, rounds: number, stats: ReturnType<typeof getFireStats>,
) {
	const cosmetics = { ...PLAYER_FIREARM_COSMETICS[name], ...(shell !== undefined ? SHELL_COSMETICS[shell.id] : {}) };
	const head = char.FindFirstChild("Head") as BasePart;
	const breath = shell?.pattern === "cone";
	const range = shell?.range ?? stats.range;
	const muzzles = getMuzzleCount(name);

	if (handle.FindFirstChild("FirearmSounds") === undefined) installFirearmSounds(handle, cosmetics);
	playFirearmSound(handle, "fire");
	for (let m = 0; m < (breath ? 1 : math.min(muzzles, rounds)); m++) {
		const cf = muzzleCF(handle, m, name);
		// if (breath) spawnBreathFx(handle, cf); // TODO particles live in spawnBreathFx
		// else {
		spawnMuzzleEffects(handle, cf, cosmetics);
		ejectCasing(handle, cosmetics, ejectName(m, name));
		// }
	}
	if (breath) return;

	if (name === "Flare") return;

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [char, BULLET_CONTAINER];
	const rays = buildPattern(name, shell, aimDir, seed).filter((_, i) => i < rounds || shell !== undefined);
	rays.forEach((ray, i) => {
		const origin = head.Position.add(ray.originOffset);
		const hit = Workspace.Raycast(origin, ray.dir.mul(range), params);
		if (hit !== undefined && i < MAX_HOLES) createBulletHole(hit, cosmetics, ray.dir); // my own holes (server copies of mine are dropped)
		if (i >= MAX_VISUAL_PELLETS) return;
		const target = hit?.Position ?? origin.add(ray.dir.mul(range));
		const ballistic = shell?.gravity !== undefined;
		const muzzlePos = clipToView(head.Position, muzzleCF(handle, ray.muzzle, name).Position, [char]);
		launchVisualBullet({
			character: char, muzzle: muzzlePos, target, cosmetics,
			velocity: shell?.velocity ?? stats.velocity, maxDistance: range, gravity: ballistic ? new Vector3(0, -shell!.gravity!, 0) : stats.gravity,
		});
	});
}

function tryFire(wcs: Character, hand: Hand): Result {
	const gun = getHeldGuns().find((g) => g.hand === hand);
	const char = Players.LocalPlayer.Character;
	const head = char?.FindFirstChild("Head") as BasePart | undefined;
	if (gun === undefined || char === undefined || head === undefined) return "nogun";

	const stats = getFireStats(gun.name);
	const now = os.clock();
	if (now - lastFire[hand] < stats.delay) return "cooldown";

	const ammo = char.GetAttribute(`Ammo${hand}`);
	if (!typeIs(ammo, "number") || ammo <= 0) {
		const emptyHandle = getHandle(gun.model);
		if (emptyHandle !== undefined) playHandlingSound(emptyHandle, gun.name, "empty"); //click sound to indicate empty
		return "dry";
	}
	if (anyMagOut()) return "dry"; // still has a round, just blocked: no click

	lastFire[hand] = now;
	const target = crosshairTarget(char);
	const aim = target.sub(head.Position).Unit;
	const seed = math.random(1, 1000000000);
	wcs.GetSkillFromConstructor(Akimbo)?.fireRequest(hand, aim, seed);

	const Next = char.GetAttribute(`Next${hand}`);
	const shell = isMultiAmmo(gun.name) && typeIs(Next, "string") ? getShell(Next) : undefined;
	const rounds = shell === undefined ? math.min(ammo, getMuzzleCount(gun.name)) : 1;

	const handle = getHandle(gun.model);
	if (handle !== undefined) playLocalFx(char, handle, gun.name, aim, seed, shell, rounds, stats);
	pulseStance(hand);
	rackSlide(gun.model);
	addRecoil(gun.name, hand);
	return "fired";
}

export function akimboUse(wcs: Character, hand: Hand, active: boolean) {
	if (!getHeldGuns().some((g) => g.hand === hand)) {
		if (active) pressHandUse(wcs, hand);
		else releaseThrow(hand);
		return;
	}
	held[hand] = active;
	if (!active) return;
	if (tryFire(wcs, hand) !== "fired") return;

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