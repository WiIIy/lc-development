import assets from "shared/assets";

const SLEDGE_BOX = { size: new Vector3(3, 4, 1), distance: 5.5 };

export const SLEDGEHAMMER_STATS: PlayerMeleeWeapon = {
	id: "Sledgehammer",
	light: {
		damage: 18,
		bleedChance: 0.1,
		fractureChance: 0.1,
		blockcast: SLEDGE_BOX,
		cooldown: 0.6,
		minHitDelay: 0.1,
	},
	heavy: {
		damage: 35,
		bleedChance: 0.2,
		fractureChance: 0.25,
		blockcast: SLEDGE_BOX,
		cooldown: 1.0,
		minHitDelay: 0.2,
	},
	shove: { damage: 0, bleedChance: 0, fractureChance: 0, blockcast: SLEDGE_BOX, cooldown: 1.5, minHitDelay: 0 },
	block: { cooldown: 0.3 },
	idle: {
		right: assets["anims/character/item/melee/hammer/hammeridle_right.rbxm"],
		left: assets["anims/character/item/melee/hammer/hammeridle_left.rbxm"],
	},
	animations: {
		block: assets["anims/character/item/melee/sledgehammer/parry.rbxm"],
	},
	animationsLeft: {
		// 	light: assets["anims/character/item/hammer/hammerlightleft.rbxm"],
		// 	heavy: assets["anims/character/item/hammer/hammerheavyleft.rbxm"],
		// 	shove: assets["anims/character/item/hammer/hammershoveleft.rbxm"],
		block: assets["anims/character/item/melee/sledgehammer/parry.rbxm"],
	},
};
