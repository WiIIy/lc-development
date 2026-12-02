import { NpcWeaponOverrides } from "shared/utils/ecs/createDifficultyVariants.";
import { FIST_BOX } from "./blockcasts";

export const NPC_DIFFICULTY_OVERRIDES: NpcWeaponOverrides = {
	/** a training-dummy feel: weak, slow and telegraphed. Everything not listed keeps the generated easy values */
	fists_easy: {
		moves: {
			light: { damage: 5, bleedChance: 0, fractureChance: 0, blockcast: FIST_BOX },
			heavy: { damage: 12, bleedChance: 0.03, fractureChance: 0.03, blockcast: FIST_BOX },
		},
		movesets: [
			{ combo: ["light"], weight: 6 },
			{ combo: ["light", "heavy"], weight: 3 },
			{ combo: ["heavy"], weight: 1 },
		],
		moveDelay: 0.9,
		movesetDelay: 1.6,
	},
};
