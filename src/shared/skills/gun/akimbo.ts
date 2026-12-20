	//src/shared/skills/gun/akimbo.ts
	import { Workspace } from "@rbxts/services";
	import { Message, Skill, SkillDecorator } from "@rbxts/wcs";
	import { ref } from "@willy/jecs-utils";
	import world from "shared/world";
	import Components from "shared/components";
	import { ServerContext } from "shared/ServerContext";
	import { ALL_FIREARMS } from "shared/data/items/all";
	import { getFireStats, getHandItem, getHandle, getHandModel } from "shared/utils/akimbo/akimboHands";
	import { PLAYER_FIREARM_COSMETICS } from "shared/data/items/stats/playerFirearmCosmetics";
	import { launchVisualBullet } from "shared/utils/akimbo/shotFx";
	import { findAnchor, asShotOwner, installFirearmSounds, playFirearmSound, spawnMuzzleEffects, ejectCasing, createBulletHole, clipToView } from "shared/utils/npc/attack/firearmEffects";
	import { getPlayerGunStats, applyPlayerShotHit } from "shared/utils/combat/playerGun";
	import { GUN_AMMO_TYPE } from "shared/data/items/stats/ammoTypes";
	import { FIREARM_SETTINGS } from "shared/data/items/stats/gunStats";
	import { getMag } from "shared/utils/akimbo/magState";
	import { getMagConfig, SHOTGUN_COCK_TIME } from "shared/data/items/stats/magConfig";

	
	@SkillDecorator
	export class Akimbo extends Skill {
		private lastFire = new Map<Hand, number>();

		/** Called on the client, the body runs on the server. Client never sends an origin. */
		@Message({ Type: "Event", Destination: "Server" })
		fireRequest(hand: Hand, direction: Vector3) {
			if (hand !== "Left" && hand !== "Right") return;
			if (!typeIs(direction, "Vector3") || direction.Magnitude < 0.01) return;

			const player = this.Character.Player;
			const character = player?.Character;
			if (player === undefined || character === undefined) return;
			const playerEntity = ref.find(player);
			if (playerEntity === undefined) return;
			// if (character.GetAttribute("OffhandRole") !== "Akimbo") return;

			const gun = getHandItem(playerEntity, character, hand);
			if (gun === undefined || !ALL_FIREARMS.includes(gun.name)) return;
			if (gun.offhand && character.GetAttribute("OffhandRole") !== "Akimbo") return; // a crutch gun must not fire

			const mag = getMag(gun.entity);
			if (mag.out || mag.cocking) return;

			const other = getHandItem(playerEntity, character, hand === "Left" ? "Right" : "Left");
			if (other !== undefined && ALL_FIREARMS.includes(other.name)) {
				const om = getMag(other.entity);
				if (om.out || om.cocking) return;
			}

			const stats = getFireStats(gun.name);
			const now = os.clock();
			if (now - (this.lastFire.get(hand) ?? 0) < stats.delay * 0.8) return; // small tolerance for latency
			const ammo = (world.get(gun.entity, Components.ChamberedAmmo) as number | undefined) ?? 0;
			if (ammo <= 0) return;
			this.lastFire.set(hand, now);
			world.set(gun.entity, Components.ChamberedAmmo, ammo - 1);

			const head = character.FindFirstChild("Head") as BasePart | undefined;
			if (head === undefined) return;
			const params = new RaycastParams();
			params.FilterType = Enum.RaycastFilterType.Exclude;
			params.FilterDescendantsInstances = [character];
			const result = Workspace.Raycast(head.Position, direction.Unit.mul(stats.range), params);
			const cosmetics = PLAYER_FIREARM_COSMETICS[gun.name];

			const gunStats = getPlayerGunStats(gun.name);
			if (result !== undefined && gunStats !== undefined) {
				applyPlayerShotHit(playerEntity, result, gunStats.firearm, gunStats.id);
			}

			if (result !== undefined) asShotOwner(player.UserId, () => createBulletHole(result, cosmetics));
			const dir = direction.Unit;
			
			const model = getHandModel(character, gun.name, gun.offhand);
			const handle = model !== undefined ? getHandle(model) : undefined;
			if (handle !== undefined) {
				const rawMuzzle = findAnchor(handle, "muzzle") ?? handle.CFrame;
				const muzzlePos = clipToView(head.Position, rawMuzzle.Position, [character]);
				const target = result?.Position ?? head.Position.add(dir.mul(stats.range));
				asShotOwner(player.UserId, () => {
					if (handle.FindFirstChild("FirearmSounds") === undefined) installFirearmSounds(handle, cosmetics);
					playFirearmSound(handle, "fire");
					spawnMuzzleEffects(handle, rawMuzzle, cosmetics);
					ejectCasing(handle, cosmetics);
				});
				launchVisualBullet({
					character, muzzle: muzzlePos, target, cosmetics,
					velocity: stats.velocity, maxDistance: stats.range, gravity: stats.gravity, owner: player.UserId,
				});
			}

			const stim = world.entity();
			world.set(stim, Components.Stimulus, {
				stimulusType: "gunshot",
				channel: "auditory",
				position: head.Position,
				strength: stats.soundRadius,
				sender: player,
			});

			// syncs profile ammo + republishes AmmoLeft/AmmoRight (see InventoryService edit)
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
			const ammoType = GUN_AMMO_TYPE[gun.name];
			if (settings === undefined || ammoType === undefined) return undefined;
			return { player, character, playerEntity, gun, ammoType, capacity: settings.CAPACITY as number };
		}

		private addRound(c: NonNullable<ReturnType<Akimbo["resolve"]>>): boolean {
			const have = (world.get(c.gun.entity, Components.ChamberedAmmo) as number | undefined) ?? 0;
			if (have >= c.capacity) return false;
			if ((ServerContext.InventoryService?.takeReserve(c.player, c.ammoType, 1) ?? 0) < 1) return false;
			world.set(c.gun.entity, Components.ChamberedAmmo, have + 1);
			ServerContext.InventoryService?.updateClientInventory(c.player); // republishes Ammo/MagOut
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
				while (mag.out && mag.fillToken === token) {
					task.wait(cfg.fillDelay);
					if (!mag.out || mag.fillToken !== token) break;
					if (getHandItem(c.playerEntity, c.character, hand)?.entity !== c.gun.entity) break; // holstered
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
				if (this.addRound(c)) return; // one bullet per press
			}
		}

		@Message({ Type: "Event", Destination: "Server" })
		magInRequest(hand: Hand) { // C
			const c = this.resolve(hand);
			if (c === undefined) return;
			const mag = getMag(c.gun.entity);
			if (!mag.out) return;
			mag.out = false;
			mag.fillToken++; // cancels a running auto-fill
			if (getMagConfig(c.gun.name, c.capacity).shotgun) {
				mag.cocking = true; // can't shoot until cocked once
				task.delay(SHOTGUN_COCK_TIME, () => {
					mag.cocking = false;
					ServerContext.InventoryService?.updateClientInventory(c.player);
				});
			}
			ServerContext.InventoryService?.updateClientInventory(c.player);
		}

		ejectEmptiest() {}
		ejectBoth() {}

		
	}