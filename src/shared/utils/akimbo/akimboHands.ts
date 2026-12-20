//src/client/clientutils/akimboHands.ts
import { Entity, Name } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";
import { ALL_FIREARMS } from "shared/data/items/all";
import { HELD_HAND_ATTRIBUTE } from "shared/data/items/weldItems";
import { FIREARM_SETTINGS } from "shared/data/items/stats/guns/gunStats";
import { isMagOutEntity, isCockingEntity } from "./magState";
import { getGunStats } from "shared/data/items/playerStats/firearm";

/** which item entity is in the Left/Right hand (main hand = HELD_HAND_ATTRIBUTE, offhand = the other) */
export function getHandItem(
	playerEntity: Entity,
	character: Model,
	hand: Hand,
): { entity: Entity; name: string; offhand: boolean } | undefined {
	const mainHand = (character.GetAttribute(HELD_HAND_ATTRIBUTE) as Hand | undefined) ?? "Right";
	const relation = hand === mainHand ? Components.CurrentlyEquipped : Components.OffhandEquipped;
	const entity = world.target(playerEntity, relation);
	if (entity === undefined) return undefined;
	const name = world.get(entity, Name) as string | undefined;
	return name !== undefined ? { entity, name, offhand: hand !== mainHand } : undefined;
}

/** AmmoLeft / AmmoRight attributes: -1 = no gun in that hand */
export function publishHandAmmo(playerEntity: Entity, character: Model) {
	for (const hand of ["Left", "Right"] as Hand[]) {
		const item = getHandItem(playerEntity, character, hand);
		const isGun = item !== undefined && ALL_FIREARMS.includes(item.name);
		const ammo = isGun ? (world.get(item!.entity, Components.ChamberedAmmo) as number | undefined) ?? 0 : -1;
		character.SetAttribute(`Ammo${hand}`, ammo);
		character.SetAttribute(`MagOut${hand}`, isGun && isMagOutEntity(item!.entity));
		character.SetAttribute(`Cocking${hand}`, isGun && isCockingEntity(item!.entity)); // shotguns, later
	}
}

// field names guessed from your old GunSettings, adjust to gunStats.ts
interface LooseGunStats {
	DELAY_BETWEEN_SHOTS?: number;
	MAX_DISTANCE?: number;
	AUTOMATIC?: boolean;
	FIRE_SOUND_RADIUS?: number;
	VELOCITY?: number;
	GRAVITY?: Vector3;
}
export function getFireStats(name: string) {
	const f = getGunStats(name)?.firearm; // new per-gun stats, e.g. M10_STATS
	const s = (FIREARM_SETTINGS as unknown as Record<string, LooseGunStats | undefined>)[name]; // legacy fallback
	return {
		delay: f?.fireDelay ?? s?.DELAY_BETWEEN_SHOTS ?? 0.25,
		range: f?.ballistics?.maxDistance ?? s?.MAX_DISTANCE ?? 1000,
		automatic: f?.automatic ?? s?.AUTOMATIC ?? false,
		soundRadius: f?.soundRadius ?? s?.FIRE_SOUND_RADIUS ?? 60,
		velocity: f?.ballistics?.velocity ?? s?.VELOCITY ?? 300,
		gravity: f?.ballistics?.gravity ?? s?.GRAVITY ?? new Vector3(),
	};
}

export function getHandModel(character: Model, name: string, offhand: boolean): Model | undefined {
	for (const child of character.GetChildren()) {
		if (child.IsA("Model") && child.Name === name && (child.GetAttribute("OffhandModel") === true) === offhand)
			return child;
	}
}
export function getHandle(model: Model): BasePart | undefined {
	const h = model.FindFirstChild("handle") ?? model.FindFirstChild("Handle");
	return h !== undefined && h.IsA("BasePart") ? h : model.PrimaryPart;
}
