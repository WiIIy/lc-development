//src/shared/data/items/playerStats/melee/index.ts
import assets from "shared/assets";
import { Entity } from "@rbxts/jecs";
import { isArmDisabled } from "shared/utils/medical/armState";
import { FISTS_STATS } from "./fists";
import { HAMMER_STATS } from "./hammer";
import { ALL_MELEE_WEAPONS } from "../../all";
import { KNIFE_STATS } from "./knife";
import { SLEDGEHAMMER_STATS } from "./sledgehammer";
import { BASEBALLBAT_STATS } from "./baseballbat";
import { FIREAXE_STATS } from "./fireaxe";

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
		light: assets["anims/character/item/melee/fists/fistslight.rbxm"],
		heavy: assets["anims/character/item/melee/fists/fistsheavy.rbxm"],
		shove: assets["anims/character/item/melee/fists/fistsshove_right.rbxm"],
		block: assets["anims/character/item/melee/fists/fistsblock.rbxm"],
	},
	Left: {
		light: assets["anims/character/item/melee/fists/fistslight_left.rbxm"],
		heavy: assets["anims/character/item/melee/fists/fistsheavy_left.rbxm"],
		shove: assets["anims/character/item/melee/fists/fistsshove.rbxm"],
		block: assets["anims/character/item/melee/fists/fistsblock.rbxm"],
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

export const PlayerMeleeWeaponStats: { [id: string]: PlayerMeleeWeapon } = {
	[FISTS_STATS.id]: FISTS_STATS,
	[HAMMER_STATS.id]: HAMMER_STATS,
	[KNIFE_STATS.id]: KNIFE_STATS,
	[SLEDGEHAMMER_STATS.id]: SLEDGEHAMMER_STATS,
	[BASEBALLBAT_STATS.id]: BASEBALLBAT_STATS,
	[FIREAXE_STATS.id]: FIREAXE_STATS,
};

export function getMeleeStats(id: string): PlayerMeleeWeapon {
	const explicit = PlayerMeleeWeaponStats[id];
	if (explicit !== undefined) return explicit;
	if ((ALL_MELEE_WEAPONS as readonly string[]).includes(id)) {
		return DEFAULT_MELEE(id);
	}
	return DEFAULT_ITEM(id);
}

function getFallbackAnimations(stats: PlayerMeleeWeapon, arm: Hand): MoveAnimSet | undefined {
	return stats.canAttack === false ? undefined : PLACEHOLDER_ANIMATIONS[arm];
}

//melee and gun can parry
export function resolveBlockAnimation(
	stats: PlayerMeleeWeapon | PlayerGunWeapon,
	hand: Hand = "Right",
	playerEntity?: Entity,
	heldHand?: Hand,
): string | undefined {
	if (!playerEntity) return;
	if ("firearm" in stats) {
		const set = hand === "Left" ? stats.animationsLeft : stats.animationsRight;
		return set.parry ?? stats.animationsRight.parry;
	}
	// same arm/set logic as the other moves
	return resolveMoveAnimation(stats, "block" as MoveName, playerEntity, heldHand).animation;
}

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
	if (
		playerEntity !== undefined &&
		heldHand === undefined &&
		isArmDisabled(playerEntity, leadArm) &&
		!isArmDisabled(playerEntity, otherArm)
	) {
		arm = otherArm;
	}

	const useDefaultSet = heldHand === undefined && arm === leadArm;
	const set = useDefaultSet ? stats.animations : arm === "Left" ? stats.animationsLeft : stats.animationsRight;

	let animation = set?.[move];
	if (animation === undefined && arm === "Right") animation = stats.animations?.[move];
	animation ??= getFallbackAnimations(stats, arm)?.[move];
	return { animation, arm };
}
