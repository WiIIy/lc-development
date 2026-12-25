//src/shared/skills/gun/akimbo.ts (REPLACES)
import { Workspace } from "@rbxts/services";
import { Message, Skill, SkillDecorator } from "@rbxts/wcs";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { ServerContext } from "shared/ServerContext";
import { ALL_FIREARMS } from "shared/data/items/all";
import { getFireStats, getHandItem, getHandle, getHandModel } from "shared/utils/akimbo/akimboHands";
import { launchVisualBullet } from "shared/utils/akimbo/shotFx";
import {
	asShotOwner, installFirearmSounds, playFirearmSound, spawnMuzzleEffects, ejectCasing, createBulletHole, clipToView,
} from "shared/utils/npc/attack/firearmEffects";
import { getPlayerGunStats, applyPlayerShotHit } from "shared/utils/combat/playerGun";
import { DEFAULT_SHELL, isMultiAmmo } from "shared/data/items/stats/guns/ammoTypes";
import { FIREARM_SETTINGS } from "shared/data/items/stats/guns/gunStats";
import { getMag, normalizeLoaded, publishNextShell } from "shared/utils/akimbo/magState";
import { getMagConfig, SHOTGUN_COCK_TIME } from "shared/data/items/stats/guns/magConfig";
import {
	buildPattern, ejectName, getMuzzleCount, MAX_HOLES, MAX_VISUAL_PELLETS, muzzleCF,
} from "shared/utils/akimbo/shotPattern";
// import { breathHit, spawnBreathFx, spawnFireBits, stunIfNeeded } from "shared/utils/akimbo/shotgunFire";
import { PLAYER_FIREARM_COSMETICS } from "shared/data/items/stats/guns/playerFirearmCosmetics";
import { getShell, effectChances } from "shared/data/items/stats/guns/shellStats";
import { BROKEN_BLOCKS_FIRE, wearPerShot } from "shared/data/items/wear";
import { SHELL_COSMETICS } from "shared/data/items/stats/guns/shellCosmetics";
import { fireFlare } from "shared/utils/combat/fire/flare";
import { firePellet, stunIfNeeded } from "shared/utils/akimbo/shellFire";
import { playHandlingSound } from "shared/utils/akimbo/handlingSounds";

@SkillDecorator
export class Akimbo extends Skill {
	private lastFire = new Map<Hand, number>();

	/** client sends the aim direction + a seed, the server never trusts an origin. Same seed = same pellets on both sides */
	@Message({ Type: "Event", Destination: "Server" })
	fireRequest(hand: Hand, direction: Vector3, seed?: number) {
		if (hand !== "Left" && hand !== "Right") return;
		if (!typeIs(direction, "Vector3") || direction.Magnitude < 0.01) return;

		const player = this.Character.Player;
		const character = player?.Character;
		if (player === undefined || character === undefined) return;
		const playerEntity = ref.find(player);
		if (playerEntity === undefined) return;

		const gun = getHandItem(playerEntity, character, hand);
		if (gun === undefined || !ALL_FIREARMS.includes(gun.name)) return;
		if (gun.offhand && character.GetAttribute("OffhandRole") !== "Akimbo") return;

		const mag = getMag(gun.entity);
		if (mag.out || mag.cocking) return;
		const other = getHandItem(playerEntity, character, hand === "Left" ? "Right" : "Left");
		if (other !== undefined && ALL_FIREARMS.includes(other.name)) {
			const om = getMag(other.entity);
			if (om.out || om.cocking) return;
		}

		const stats = getFireStats(gun.name);
		const now = os.clock();
		if (now - (this.lastFire.get(hand) ?? 0) < stats.delay * 0.8) return;
		const condition = world.get(gun.entity, Components.Condition) as number | undefined;
		if (BROKEN_BLOCKS_FIRE && condition !== undefined && condition <= 0) return; // worn out
		const ammo = (world.get(gun.entity, Components.ChamberedAmmo) as number | undefined) ?? 0;
		if (ammo <= 0) return;
		this.lastFire.set(hand, now);

		// ---- which round, how many rounds ----
		let shell = undefined as ReturnType<typeof getShell>;
		if (isMultiAmmo(gun.name)) {
			normalizeLoaded(mag, ammo, DEFAULT_SHELL);
			shell = getShell(mag.loaded.shift() ?? DEFAULT_SHELL);
		}
		const muzzles = getMuzzleCount(gun.name);
		const rounds = shell === undefined ? math.min(ammo, muzzles) : 1;
		world.set(gun.entity, Components.ChamberedAmmo, ammo - rounds);
		publishNextShell(character, hand, gun.name, gun.entity, ammo - rounds); //updates shotgun UI

		// ---- wear ----
		if (condition !== undefined) {
			world.set(gun.entity, Components.Condition, math.max(0, condition - wearPerShot(gun.name, shell, rounds)));
		}

		const head = character.FindFirstChild("Head") as BasePart | undefined;
		if (head === undefined) return;
		const dir = direction.Unit;

		if (gun.name === "Flare") {
			fireFlare({ attacker: playerEntity, character, origin: head.Position.add(dir.mul(1.5)), dir, item: gun.name });
			const stim = world.entity();
			world.set(stim, Components.Stimulus, { stimulusType: "gunshot", channel: "auditory", position: head.Position, strength: stats.soundRadius, sender: player });
			ServerContext.InventoryService?.updateClientInventory(player);
			return;
		}

		const useSeed = typeIs(seed, "number") && seed === seed ? math.floor(seed) : math.random(1, 1000000000);
		const range = shell?.range ?? stats.range;
		const rays = buildPattern(gun.name, shell, dir, useSeed).filter((_, i) => i < rounds || shell !== undefined);

		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = [character];
		const cosmetics = { ...PLAYER_FIREARM_COSMETICS[gun.name], ...(shell !== undefined ? SHELL_COSMETICS[shell.id] : {}) };
		const gunStats = getPlayerGunStats(gun.name);

		// per pellet damage and wound chances come from the shell, everything else from the gun
		let firearm = gunStats?.firearm;
		if (firearm !== undefined && shell !== undefined) {
			firearm = { ...firearm, damage: shell.damage, headDamage: shell.headDamage, ...effectChances(shell) };
		}

		const model = getHandModel(character, gun.name, gun.offhand);
		const handle = model !== undefined ? getHandle(model) : undefined;
		// const breath = shell?.pattern === "cone";

		// ---- damage ----
		const results: (RaycastResult | undefined)[] = [];
		// if (breath && shell !== undefined) {
		// 	const rawMuzzle = handle !== undefined ? muzzleCF(handle, 0, gun.name) : undefined;
		// 	const origin = rawMuzzle !== undefined ? clipToView(head.Position, rawMuzzle.Position, [character]) : head.Position;
		// 	breathHit({ attacker: playerEntity, character, origin, dir, shell, item: gun.name });
		// 	spawnFireBits({ attacker: playerEntity, origin, dir, shell, item: gun.name });
		// } 
		// else {
			rays.forEach((ray, i) => {
				const origin = head.Position.add(ray.originOffset);
				if (shell?.gravity !== undefined) {
					firePellet({
						attacker: playerEntity, character, origin, dir: ray.dir, shell, item: gun.name,
						onHit: (hit) => {
							if (firearm !== undefined && gunStats !== undefined) applyPlayerShotHit(playerEntity, hit, firearm, gunStats.id);
							stunIfNeeded(hit, shell!);
						},
					});
					return;
				}

				const result = Workspace.Raycast(origin, ray.dir.mul(range), params);
				results[i] = result;
				if (result === undefined) return;
				if (firearm !== undefined && gunStats !== undefined) applyPlayerShotHit(playerEntity, result, firearm, gunStats.id);
				if (shell !== undefined) stunIfNeeded(result, shell);
				if (i < MAX_HOLES) asShotOwner(player.UserId, () => createBulletHole(result, cosmetics, ray.dir));
			});
		// }

		// ---- visuals for everyone else ----
		if (handle !== undefined) {
			asShotOwner(player.UserId, () => {
				if (handle.FindFirstChild("FirearmSounds") === undefined) installFirearmSounds(handle, cosmetics);
				playFirearmSound(handle, "fire");
				// for (let m = 0; m < (breath ? 1 : math.min(muzzles, rounds)); m++) {
				// 	const cf = muzzleCF(handle, m, gun.name);
				// 	if (breath) spawnBreathFx(handle, cf);
				// 	else spawnMuzzleEffects(handle, cf, cosmetics);
				// 	if (!breath) ejectCasing(handle, cosmetics, ejectName(m, gun.name));
				// }
			});
				rays.forEach((ray, i) => {
					if (i >= MAX_VISUAL_PELLETS) return;
					const origin = head.Position.add(ray.originOffset);
					const ballistic = shell?.gravity !== undefined;
					const target = ballistic ? origin.add(ray.dir.mul(range)) : (results[i]?.Position ?? origin.add(ray.dir.mul(range)));
					// const target = results[i]?.Position ?? origin.add(ray.dir.mul(range));
					const muzzlePos = clipToView(head.Position, muzzleCF(handle, ray.muzzle, gun.name).Position, [character]);
					launchVisualBullet({
						gravity: ballistic ? new Vector3(0, -shell!.gravity!, 0) : stats.gravity,
						character, muzzle: muzzlePos, target, cosmetics,
						velocity: shell?.velocity ?? stats.velocity, maxDistance: range, owner: player.UserId,
					});
				});
		}

		const stim = world.entity();
		world.set(stim, Components.Stimulus, {
			stimulusType: "gunshot", channel: "auditory", position: head.Position,
			strength: stats.soundRadius, sender: player,
		});

		ServerContext.InventoryService?.updateClientInventory(player);
	}

	private resolve(hand: Hand) {
		if (hand !== "Left" && hand !== "Right") return undefined;
		const player = this.Character.Player;
		const character = player?.Character;
		if (player === undefined || character === undefined) return undefined;
		const playerEntity = ref.find(player);
		if (playerEntity === undefined) return undefined;
		const gun = getHandItem(playerEntity, character, hand);
		if (gun === undefined || !ALL_FIREARMS.includes(gun.name)) return undefined;
		if (gun.offhand && character.GetAttribute("OffhandRole") !== "Akimbo") return undefined;
		const settings = FIREARM_SETTINGS[gun.name as keyof typeof FIREARM_SETTINGS];
		if (settings === undefined) return undefined;
		return { player, character, playerEntity, gun, hand, capacity: settings.CAPACITY as number };
	}

	/** loads ONE round. Multi ammo guns take the first type in the player's priority list that they still have */
	private addRound(c: NonNullable<ReturnType<Akimbo["resolve"]>>): boolean {
		const inv = ServerContext.InventoryService;
		const reserves = ServerContext.AmmoReserveService;
		const guns = ServerContext.GunInventoryService;
		if (inv === undefined || reserves === undefined || guns === undefined) return false;
		const have = (world.get(c.gun.entity, Components.ChamberedAmmo) as number | undefined) ?? 0;
		if (have >= c.capacity) return false;
		const Type = guns.pickAmmoType(c.player, c.gun.name);
		if (Type === undefined || reserves.takeReserve(c.player, Type, 1) < 1) return false;
		if (isMultiAmmo(c.gun.name)) {
			const mag = getMag(c.gun.entity);
			normalizeLoaded(mag, have, DEFAULT_SHELL);
			mag.loaded.push(Type);
		}
		world.set(c.gun.entity, Components.ChamberedAmmo, have + 1);
		publishNextShell(c.character, c.hand, c.gun.name, c.gun.entity, have + 1);

		//reload sound
		const model = getHandModel(c.character, c.gun.name, c.gun.offhand);
		const handle = model !== undefined ? getHandle(model) : undefined;
		if (handle !== undefined) playHandlingSound(handle, c.gun.name, "reload");

		inv.updateClientInventory(c.player);
		return true;
	}

	@Message({ Type: "Event", Destination: "Server" })
	magOutRequest(hand: Hand) {
		const c = this.resolve(hand);
		if (c === undefined) return;
		const mag = getMag(c.gun.entity);
		if (mag.out) return;
		mag.out = true;
		mag.cocking = false;
		const token = ++mag.fillToken;
		ServerContext.InventoryService?.updateClientInventory(c.player);

		const cfg = getMagConfig(c.gun.name, c.capacity);
		if (cfg.manual) return; // R loads by hand
		task.spawn(() => {
			// auto fill: one round every cfg.fillDelay seconds until full / out of reserve / mag put back / holstered
			while (mag.out && mag.fillToken === token) {
				task.wait(cfg.fillDelay);
				if (!mag.out || mag.fillToken !== token) break;
				if (getHandItem(c.playerEntity, c.character, hand)?.entity !== c.gun.entity) break;
				if (!this.addRound(c)) break;
			}
		});
	}

	@Message({ Type: "Event", Destination: "Server" })
	loadRoundRequest() {
		for (const hand of ["Left", "Right"] as Hand[]) {
			const c = this.resolve(hand);
			if (c === undefined || !getMag(c.gun.entity).out) continue;
			if (!getMagConfig(c.gun.name, c.capacity).manual) continue;
			if (this.addRound(c)) return;
		}
	}

	@Message({ Type: "Event", Destination: "Server" })
	magInRequest(hand: Hand) {
		const c = this.resolve(hand);
		if (c === undefined) return;
		const mag = getMag(c.gun.entity);
		if (!mag.out) return;
		mag.out = false;
		mag.fillToken++; // cancels a running auto fill, you can put it back midway
		if (getMagConfig(c.gun.name, c.capacity).shotgun) {
			mag.cocking = true;
			task.delay(SHOTGUN_COCK_TIME, () => {
				mag.cocking = false;
				ServerContext.InventoryService?.updateClientInventory(c.player);
			});
		}
		ServerContext.InventoryService?.updateClientInventory(c.player);
	}

	ejectEmptiest() { }
	ejectBoth() { }
}