export type NpcDifficulty = "easy" | "normal" | "hard";

export interface DifficultyModifiers {
	delayMultiplier: number; // higher = slower attacks/combos (e.g., easy feels more readable)
	reactionTimeAdd: number; // higher = slower parry/shove reaction window
	reactiveWeightMult: number; // scales how strongly reactive rules win ties
	damageMult: number;
	allowParry: boolean;
	allowShove: boolean;
}

export const NpcDifficultyModifiers: Record<NpcDifficulty, DifficultyModifiers> = {
	easy: {
		delayMultiplier: 1.6,
		reactionTimeAdd: 0.25,
		reactiveWeightMult: 0.4,
		damageMult: 0.7,
		allowParry: false,
		allowShove: false,
	},
	normal: {
		delayMultiplier: 1.0,
		reactionTimeAdd: 0,
		reactiveWeightMult: 1.0,
		damageMult: 1.0,
		allowParry: true,
		allowShove: true,
	},
	hard: {
		delayMultiplier: 0.75,
		reactionTimeAdd: -0.05,
		reactiveWeightMult: 1.4,
		damageMult: 1.25,
		allowParry: true,
		allowShove: true,
	},
};
