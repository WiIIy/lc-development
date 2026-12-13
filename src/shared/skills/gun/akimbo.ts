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
import { findAnchor, asShotOwner, installFirearmSounds, playFirearmSound, spawnMuzzleEffects, ejectCasing } from "shared/utils/npc/attack/firearmEffects";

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

		const dir = direction.Unit;
		
		const model = getHandModel(character, gun.name, gun.offhand);
		const handle = model !== undefined ? getHandle(model) : undefined;
		if (handle !== undefined) {
			const cosmetics = PLAYER_FIREARM_COSMETICS[gun.name];
			const muzzleCF = findAnchor(handle, "muzzle") ?? handle.CFrame;
			const target = result?.Position ?? head.Position.add(dir.mul(stats.range));
			asShotOwner(player.UserId, () => {
				if (handle.FindFirstChild("FirearmSounds") === undefined) installFirearmSounds(handle, cosmetics);
				playFirearmSound(handle, "fire");
				spawnMuzzleEffects(handle, muzzleCF, cosmetics);
				ejectCasing(handle, cosmetics);
			});
			launchVisualBullet({
				character, muzzle: muzzleCF.Position, target, cosmetics,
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

	ejectEmptiest() {}
	ejectBoth() {}
}