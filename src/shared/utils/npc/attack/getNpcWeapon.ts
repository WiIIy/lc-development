//src/shared/utils/npc/attack/getNpcWeapon.ts
import { Entity, pair } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { NpcWeaponsData } from "shared/data/npcs/weaponsData";
// import { NpcMeleeWeaponsData } from "shared/data/npcs/stats/npcWeaponsData";

// add future tables (firearms...) here
const registry = new Map<string, NpcWeapon>();
for (const [key, weapon] of pairs(NpcWeaponsData)) {
	// the key and weapon.id must match, ActionLifecycleSystem compares ids
	if (key !== weapon.id) warn(`[getNpcWeapon] key "${key}" != weapon.id "${weapon.id}"`);
	registry.set(key as string, weapon as NpcWeapon);
}

const DEFAULT_DIFFICULTY = "normal";
const warned = new Set<string>();

/** CurrentlyEquipped holds the BASE id ("fists"). Difficulty is its own component, combined here */
export function getNpcWeapon(e: Entity): NpcWeapon | undefined {
	const item = world.target(e, Components.CurrentlyEquipped);
	if (item === undefined) return undefined;
	const baseId = world.get(e, pair(Components.CurrentlyEquipped, item) as unknown as Entity<string>);
	if (baseId === undefined) return undefined;

	const difficultyValue = world.get(e, Components.Difficulty) as unknown as string;
	const difficulty = typeIs(difficultyValue, "string") ? difficultyValue : DEFAULT_DIFFICULTY;
	const id = `${baseId}_${difficulty}`;

	const weapon = registry.get(id);
	if (weapon === undefined && !warned.has(id)) {
		warned.add(id);
		warn(`[getNpcWeapon] entity ${e} equips "${baseId}" on "${difficulty}", but "${id}" has no weaponsData entry`);
	}
	return weapon;
}
