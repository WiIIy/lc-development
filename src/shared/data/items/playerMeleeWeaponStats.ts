// PLAYER melee stats. NPC stats stay in data/npcs/stats/weaponsData.ts, so each side tunes separately.
import assets from "shared/assets";
import { ANIMATION_IDS } from "../assetid/animationIDs";

export const DEFAULT_PARRY_STUN = 1.5;
export const DEFAULT_SHOVE_STUN = 1.5;
const DEFAULT_BOX = { size: new Vector3(3, 4, 1), distance: 3 };
const DEFAULT_MELEE = (id: string): PlayerMeleeWeapon => ({
	id,
	light: {
		damage: 12,
		bleedChance: 0.05,
		fractureChance: 0.05,
		blockcast: DEFAULT_BOX,
		cooldown: 0.6,
		minHitDelay: 0.1,
	},
	heavy: {
		damage: 25,
		bleedChance: 0.1,
		fractureChance: 0.1,
		blockcast: DEFAULT_BOX,
		cooldown: 1.0,
		minHitDelay: 0.15,
	},
	shove: { damage: 0, bleedChance: 0, fractureChance: 0, blockcast: DEFAULT_BOX, cooldown: 1.5, minHitDelay: 0 },
	block: { cooldown: 0.3 },
	animations: {
		light: assets["anims/character/item/fists/fistslight.rbxm"],
		heavy: assets["anims/character/item/fists/fistsheavy.rbxm"],
		shove: assets["anims/character/item/fists/fistsshove.rbxm"],
		block: assets["anims/character/item/fists/fistsblock.rbxm"],
	},
});

export function getMeleeStats(id: string): PlayerMeleeWeapon {
	return PlayerMeleeWeaponStats[id] ?? DEFAULT_MELEE(id);
}

const FIST_BOX = { size: new Vector3(3, 4, 1), distance: 3 };
const HAMMER_BOX = { size: new Vector3(3, 4, 1), distance: 3.5 };

export const PlayerMeleeWeaponStats: { [id: string]: PlayerMeleeWeapon } = {
	fists: {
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
		animations: {
			light: assets["anims/character/item/fists/fistslight.rbxm"], // marker: hit
			heavy: assets["anims/character/item/fists/fistsheavy.rbxm"], // marker: hit
			shove: assets["anims/character/item/fists/fistsshove.rbxm"], // marker: hit
			block: assets["anims/character/item/fists/fistsblock.rbxm"], // held pose
		},
		idle: { right: ANIMATION_IDS.actions.squared_up, left: ANIMATION_IDS.actions.squared_up },
	},

	Hammer: {
		id: "Hammer",
		light: {
			damage: 18,
			bleedChance: 0.1,
			fractureChance: 0.1,
			blockcast: HAMMER_BOX,
			cooldown: 0.6,
			minHitDelay: 0.1,
		},
		heavy: {
			damage: 35,
			bleedChance: 0.2,
			fractureChance: 0.25,
			blockcast: HAMMER_BOX,
			cooldown: 1.0,
			minHitDelay: 0.2,
		},
		shove: { damage: 0, bleedChance: 0, fractureChance: 0, blockcast: HAMMER_BOX, cooldown: 1.5, minHitDelay: 0 },
		block: { cooldown: 0.3 },
		idle: {
			right: assets["anims/character/item/hammer/hammeridle_right.rbxm"],
			left: assets["anims/character/item/hammer/hammeridle_left.rbxm"],
		},
		// animations: {
		// 	light: assets["anims/character/item/hammer/hammerlight.rbxm"],
		// 	heavy: assets["anims/character/item/hammer/hammerheavy.rbxm"],
		// 	shove: assets["anims/character/item/hammer/hammershove.rbxm"],
		// 	block: assets["anims/character/item/hammer/hammerblock.rbxm"],
		// },
		// animationsLeft: {
		// 	light: assets["anims/character/item/hammer/hammerlightleft.rbxm"],
		// 	heavy: assets["anims/character/item/hammer/hammerheavyleft.rbxm"],
		// 	shove: assets["anims/character/item/hammer/hammershoveleft.rbxm"],
		// 	block: assets["anims/character/item/hammer/hammerblockleft.rbxm"],
		// },
	},
};
