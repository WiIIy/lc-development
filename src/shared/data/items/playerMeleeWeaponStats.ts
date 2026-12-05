// PLAYER melee stats. NPC stats stay in data/npcs/stats/weaponsData.ts, so each side tunes separately.
import assets from "shared/assets";
import { ANIMATION_IDS } from "../assetid/animationIDs";
import { ALL_MELEE_WEAPONS } from "./all";
import { Entity } from "@rbxts/jecs";
import { isArmDisabled } from "shared/utils/medical/armState";

export const DEFAULT_PARRY_STUN = 1.5;
export const DEFAULT_SHOVE_STUN = 1.5;
const DEFAULT_BOX = { size: new Vector3(3, 4, 1), distance: 3 };
const NO_HIT = { damage: 0, bleedChance: 0, fractureChance: 0, blockcast: DEFAULT_BOX, cooldown: 0, minHitDelay: 0 };

const DEFAULT_ITEM = (id: string): PlayerMeleeWeapon => ({
	id,
	canAttack: false,
	light: NO_HIT,
	heavy: NO_HIT,
	shove: NO_HIT,
	block: { cooldown: 0.3 },
	animations: {},
	idle: { right: assets["anims/character/holdingItem.rbxm"], left: assets["anims/character/holdingItem_left.rbxm"] },
});

const PLACEHOLDER_ANIMATIONS: Record<Hand, MoveAnimSet> = {
	Right: {
		light: assets["anims/character/item/fists/fistslight.rbxm"],
		heavy: assets["anims/character/item/fists/fistsheavy.rbxm"],
		shove: assets["anims/character/item/fists/fistsshove_right.rbxm"],
		block: assets["anims/character/item/fists/fistsblock.rbxm"],
	},
	Left: {
		light: assets["anims/character/item/fists/fistslight_left.rbxm"],
		heavy: assets["anims/character/item/fists/fistsheavy_left.rbxm"],
		shove: assets["anims/character/item/fists/fistsshove.rbxm"],
		block: assets["anims/character/item/fists/fistsblock.rbxm"],
	},
};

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
	animations: PLACEHOLDER_ANIMATIONS.Right,
	animationsLeft: PLACEHOLDER_ANIMATIONS.Left,
	idle: { right: assets["anims/character/holdingItem.rbxm"], left: assets["anims/character/holdingItem_left.rbxm"] },
});

export function getMeleeStats(id: string): PlayerMeleeWeapon {
	const explicit = PlayerMeleeWeaponStats[id];
	if (explicit !== undefined) return explicit;
	// registered as melee but no stats yet -> default melee, anything else -> carry-only item
	if ((ALL_MELEE_WEAPONS as readonly string[]).includes(id)) {
		// print("THIS IS A MELEE");
		return DEFAULT_MELEE(id);
	}
	// print("THIS IS AN ITEM");
	return DEFAULT_ITEM(id);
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
		defaultArms: { light: "Right", heavy: "Right", shove: "Left" },
		animations: {
			light: assets["anims/character/item/fists/fistslight.rbxm"], // Default: right arm, marker = hit
			heavy: assets["anims/character/item/fists/fistsheavy.rbxm"], // Default: right arm, marker= hit
			shove: assets["anims/character/item/fists/fistsshove.rbxm"], // Default: left arm
			block: assets["anims/character/item/fists/fistsblock.rbxm"], // both arms, same for every stance, held pose
		},
		animationsLeft: {
			// LeftOnly: light, heavy and shove all on the left arm
			light: assets["anims/character/item/fists/fistslight_left.rbxm"],
			heavy: assets["anims/character/item/fists/fistsheavy_left.rbxm"],
			shove: assets["anims/character/item/fists/fistsshove.rbxm"], // already left, reuse
		},
		animationsRight: {
			// RightOnly: light, heavy and shove all on the right arm
			light: assets["anims/character/item/fists/fistslight.rbxm"],
			heavy: assets["anims/character/item/fists/fistsheavy.rbxm"],
			shove: assets["anims/character/item/fists/fistsshove_right.rbxm"],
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

/** placeholder clips for weapons that have stats but no clips of their own (e.g. Hammer). Carry-only items get none. */
function getFallbackAnimations(stats: PlayerMeleeWeapon, arm: Hand): MoveAnimSet | undefined {
	return stats.canAttack === false ? undefined : PLACEHOLDER_ANIMATIONS[arm];
}

/** parry clip is shared by every stance, so no left/right variants */
export function resolveBlockAnimation(stats: PlayerMeleeWeapon): string | undefined {
	return stats.animations?.block ?? getFallbackAnimations(stats, "Right")?.block;
}

/** every clip this weapon can play, for preloading */
export function getAllAnimationIds(stats: PlayerMeleeWeapon): string[] {
	const ids: string[] = [];
	const keys: (keyof MoveAnimSet)[] = ["light", "heavy", "shove", "block"];
	const sets = [
		stats.animations,
		stats.animationsLeft,
		stats.animationsRight,
		getFallbackAnimations(stats, "Right"),
		getFallbackAnimations(stats, "Left"),
	];
	for (const set of sets) {
		if (set === undefined) continue;
		for (const key of keys) {
			const id = set[key];
			if (id !== undefined) ids.push(id);
		}
	}
	return ids;
}

export function resolveMoveAnimation(
	stats: PlayerMeleeWeapon,
	move: MoveName,
	playerEntity: Entity,
	heldHand: Hand | undefined,
): { animation: string | undefined; arm: Hand } {
	const leadArm: Hand = heldHand ?? stats.defaultArms?.[move] ?? "Right";
	const otherArm: Hand = leadArm === "Right" ? "Left" : "Right";

	let arm = leadArm;
	// both arms free: if the lead arm is limp, the other arm does the move
	if (heldHand === undefined && isArmDisabled(playerEntity, leadArm) && !isArmDisabled(playerEntity, otherArm)) {
		arm = otherArm;
	}

	// lead arm doing its own move bare-handed = the Default set, otherwise the arm-only set
	const useDefaultSet = heldHand === undefined && arm === leadArm;
	const set = useDefaultSet ? stats.animations : arm === "Left" ? stats.animationsLeft : stats.animationsRight;

	let animation = set?.[move];
	// a weapon's own `animations` are right-arm clips, so only the right arm may fall back to them
	if (animation === undefined && arm === "Right") animation = stats.animations?.[move];
	// last resort: the placeholder for THIS arm
	animation ??= getFallbackAnimations(stats, arm)?.[move];
	return { animation, arm };
}
