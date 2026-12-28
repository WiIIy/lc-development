//src/shared/data/npcs/weaponsData/index.ts
import { createDifficultyVariants } from "shared/utils/ecs/createDifficultyVariants.";
import { NPC_DIFFICULTY_OVERRIDES } from "../stats/difficultyOverrides";
import { baseMeleeWeapons } from "./melee";
import { baseGunWeapons } from "./guns";

export const baseWeapons = {
	...baseMeleeWeapons,
	...baseGunWeapons,
};

// Keep this if existing callers specifically expect melee-only variants;
// otherwise you can also export NpcWeaponsData for all weapons.
export const NpcMeleeWeaponsData = {
	...createDifficultyVariants(baseMeleeWeapons, NPC_DIFFICULTY_OVERRIDES),
};

export const NpcWeaponsData = {
	...createDifficultyVariants(baseWeapons, NPC_DIFFICULTY_OVERRIDES),
};

export const BASE_WEAPON_IDS: string[] = (() => {
	const ids: string[] = [];
	for (const [id] of pairs(baseWeapons)) ids.push(id as string);
	ids.sort();
	return ids;
})();
