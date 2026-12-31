export const WAND_NAME = "Wand";
export const WAND_TAG = "WandNpc"; // CollectionService tag on everything the wand spawns
export const WAND_RANGE = 200;
export const WAND_MAX_NPCS = 100;
export const WAND_HOLD_TIME = 0.25; // LMB held longer than this on an npc = grab

export const NPC_CATEGORIES = ["merchant", "ally", "enemy", "benign"] as const;
export type NpcCategory = (typeof NPC_CATEGORIES)[number];

/** folder names under ReplicatedStorage.LCAssets.npcs */
export const NPC_FOLDERS: Record<NpcCategory, string> = {
	merchant: "merchant",
	ally: "allies",
	enemy: "enemies",
	benign: "benign",
};

export const NPC_DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type NpcDifficultyChoice = (typeof NPC_DIFFICULTIES)[number];

/** model name (lowercase) -> default weapon variant. Add one line per new enemy model. */
const DEFAULT_VARIANTS: Record<string, string> = {
	evilwilly: "fists",
};
export const defaultVariantOf = (modelName: string) => DEFAULT_VARIANTS[modelName.lower()] ?? "fists";

export interface WandSpawnRequest {
	category: NpcCategory;
	model: string;
	reactive: boolean; // enemies only
	difficulty: NpcDifficultyChoice; // enemies only
	variant: string; // enemies only (ally variants later)
}
