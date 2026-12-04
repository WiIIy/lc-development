import { ENEMY_TYPES } from "../npcs/enemyTypes";
import { INTERACTABLE_CHARACTERS } from "../world/npcs";
import { ALL_ITEMS, ALL_MEDICAL_ITEMS, ALL_PROPS, ALL_SCRAPS } from "./all";

export const HIGHLIGHTABLE_ITEMS = [
	...INTERACTABLE_CHARACTERS,
	...ALL_ITEMS,
	...ALL_PROPS,
	...ENEMY_TYPES,
	...ALL_MEDICAL_ITEMS,
	...ALL_SCRAPS,
	// ...ALL_SEATS,
];
