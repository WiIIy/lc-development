//src/shared/data/npcs/weaponsData/melee/knife.ts
import assets from "shared/assets";
import { defineNpcWeapon } from "shared/utils/npc/attack/defineNpcWeapon";
import { KNIFE_BOX } from "../../stats/blockcasts";

export const knifeWeapons = {
	knife: defineNpcWeapon({
		id: "knife",
		model: "Knife",
		moves: {
			light: { damage: 12, bleedChance: 0.3, fractureChance: 0, blockcast: KNIFE_BOX, range: 6 },
			heavy: { damage: 25, bleedChance: 0.5, fractureChance: 0.05, blockcast: KNIFE_BOX, range: 6 },
		},
		movesets: [
			{ combo: ["light", "light", "heavy"], weight: 5 },
			{ combo: ["heavy"], weight: 2 },
		],
		moveDelay: 0.25,
		movesetDelay: 0.5,
		reactive: {
			rules: [
				{ when: ["any", "any"], responses: [{ movement: "advance", actions: ["light", "heavy"], weight: 10 }] },
			],
		},
		animations: {
			moves: {
				light: assets["anims/character/item/melee/fists/fistslight.rbxm"],
				heavy: assets["anims/character/item/melee/fists/fistsheavy.rbxm"],
			}, // placeholder paths
		},
	}),
};
