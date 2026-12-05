import { Entity } from "@rbxts/jecs";
import { getSetting } from "shared/data/settings/serverSettings";

const deathDrops = new Map<Entity, number>(); // item entity -> userId of the player who died

export function recordDeathDrop(item: Entity, ownerUserId: number) {
	deathDrops.set(item, ownerUserId);
}

export function clearDeathDrop(item: Entity) {
	deathDrops.delete(item);
}

export function canPickUpItem(player: Player, item: Entity | undefined): boolean {
	if (item === undefined) return true;
	const owner = deathDrops.get(item);
	if (owner === undefined) return true; // dropped on purpose, or not a death drop
	return getSetting("playerGriefing") || owner === player.UserId;
}
