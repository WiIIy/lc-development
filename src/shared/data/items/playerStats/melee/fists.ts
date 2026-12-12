//src/shared/data/items/playerStats/melee/fists.ts
import assets from "shared/assets";
import { ANIMATION_IDS } from "shared/data/assetid/animationIDs";

const FIST_BOX = { size: new Vector3(3, 4, 1), distance: 3 };

export const FISTS_STATS: PlayerMeleeWeapon = {
	id: "fists",
	light: {
		damage: 10,
		bleedChance: 0.07,
		fractureChance: 0.07,
		blockcast: FIST_BOX,
		cooldown: 0.5,
		minHitDelay: 0.05,
	},
	heavy: {
		damage: 25,
		bleedChance: 0.15,
		fractureChance: 0.15,
		blockcast: FIST_BOX,
		cooldown: 0.7,
		minHitDelay: 0.1,
	},
	shove: { damage: 0, bleedChance: 0, fractureChance: 0, blockcast: FIST_BOX, cooldown: 1.5, minHitDelay: 0 },
	block: { cooldown: 0.2 },
	parryStunDuration: 1.5,
	shoveStunDuration: 1.5,
	defaultArms: { light: "Right", heavy: "Right", shove: "Left" },
	animations: {
		light: assets["anims/character/item/melee/fists/fistslight.rbxm"],
		heavy: assets["anims/character/item/melee/fists/fistsheavy.rbxm"],
		shove: assets["anims/character/item/melee/fists/fistsshove.rbxm"],
		block: assets["anims/character/item/melee/fists/fistsblock.rbxm"],
	},
	animationsLeft: {
		light: assets["anims/character/item/melee/fists/fistslight_left.rbxm"],
		heavy: assets["anims/character/item/melee/fists/fistsheavy_left.rbxm"],
		shove: assets["anims/character/item/melee/fists/fistsshove.rbxm"],
	},
	animationsRight: {
		light: assets["anims/character/item/melee/fists/fistslight.rbxm"],
		heavy: assets["anims/character/item/melee/fists/fistsheavy.rbxm"],
		shove: assets["anims/character/item/melee/fists/fistsshove_right.rbxm"],
	},
	idle: { right: ANIMATION_IDS.actions.squared_up, left: ANIMATION_IDS.actions.squared_up },
};
