//src/shared/data/items/playerStats/throwable/index.ts
import assets from "shared/assets";

export type ThrowAnims = { charge: string; hold: string; release: string; light?: string };
export const DEFAULT_THROW_DAMAGE = 8;

export interface ThrowStats {
	chargeTime: number; // seconds to max force
	minSpeed: number;
	maxSpeed: number;
	gravity: Vector3;
	damage: number; // at zero charge
	maxChargeMultiplier: number;
	headMultiplier: number;
	bleedChance: number; // at full charge
	fractureChance: number;
	embed: boolean;
	consumed: boolean; // consumed = never becomes a world item
	bounce: number; // 0..1 velocity kept after a non-embedded hit
	rotationOffset: CFrame;
	impact?: "firepool" | "stain";
	animationsRight: ThrowAnims;
	animationsLeft: ThrowAnims;
}

// PLACEHOLDERS: swap for the real animations once they are exported.
// The throw animation should have a "release" marker. Lighting animations need "light" and "off" markers.
const RIGHT: ThrowAnims = {
	charge: assets["anims/character/item/throwable/default/right/charge.rbxm"],
	hold: assets["anims/character/item/throwable/default/right/hold.rbxm"],
	release: assets["anims/character/item/throwable/default/right/throw.rbxm"],
};
const LEFT: ThrowAnims = {
	charge: assets["anims/character/item/throwable/default/left/charge.rbxm"],
	hold: assets["anims/character/item/throwable/default/left/hold.rbxm"],
	release: assets["anims/character/item/throwable/default/left/throw.rbxm"],
};

const MOLOTOV_RIGHT: ThrowAnims = {
	...RIGHT,
	light: assets["anims/character/item/throwable/molotov/lightMolotov.rbxm"],
};
const MOLOTOV_LEFT: ThrowAnims = {
	...LEFT,
	light: assets["anims/character/item/throwable/molotov/lightMolotov_left.rbxm"],
};

export const LIGHTER_ANIMS = {
	right: {
		open: assets["anims/character/item/throwable/lighter/openR.rbxm"],
		idle: assets["anims/character/item/throwable/lighter/holdR.rbxm"],
		close: assets["anims/character/item/throwable/lighter/closeR.rbxm"],
	},
	left: {
		open: assets["anims/character/item/throwable/lighter/openL.rbxm"],
		idle: assets["anims/character/item/throwable/lighter/holdL.rbxm"],
		close: assets["anims/character/item/throwable/lighter/closeL.rbxm"],
	},
};
// const LIGHTER_RIGHT: ThrowAnims: {}

const BASE: ThrowStats = {
	chargeTime: 1.8,
	minSpeed: 35,
	maxSpeed: 90,
	gravity: new Vector3(0, -35, 0),
	damage: 0,
	maxChargeMultiplier: 2,
	headMultiplier: 1.25,
	bleedChance: 0,
	fractureChance: 0,
	embed: false,
	consumed: false,
	bounce: 0.25,
	rotationOffset: new CFrame(),
	animationsRight: RIGHT,
	animationsLeft: LEFT,
};

export const THROWABLE_STATS: Record<string, ThrowStats | undefined> = {
	// 20 -> 40 full charge -> 50 full charge headshot
	Knife: {
		...BASE,
		chargeTime: 1.5,
		minSpeed: 50,
		maxSpeed: 120,
		gravity: new Vector3(0, -25, 0),
		damage: 20,
		bleedChance: 1,
		embed: true, //y 230
		rotationOffset: CFrame.Angles(math.rad(-30), math.rad(-180), math.rad(-90)),
	},
	Brick: { ...BASE, minSpeed: 25, maxSpeed: 65, damage: 15, fractureChance: 0.3 },
	Rat: { ...BASE, maxSpeed: 80 },
	Lighter: { ...BASE, chargeTime: 1 },
	Tablet: { ...BASE, chargeTime: 1 },
	Walkman: { ...BASE, damage: 4 },
	Molotov: {
		...BASE,
		minSpeed: 30,
		maxSpeed: 80,
		consumed: true,
		impact: "firepool",
		animationsRight: MOLOTOV_RIGHT,
		animationsLeft: MOLOTOV_LEFT,
	},
	Snowball: { ...BASE, chargeTime: 1.5, maxSpeed: 100, consumed: true, impact: "stain" },
};

/** Per-item overrides for registry-generated throwables. Edit THIS to tune thrown guns/melee. */
export const THROW_CONFIG: Record<string, { throwable?: boolean; damage?: number }> = {
	Hammer: { damage: 15 },
	// Fireaxe: { throwable: true },   // opt a OneHandedPenalty item in
	// Vag73: { throwable: false },    // opt an item out
};

//Weapons only (ALL_FIREARMS and ALL_MELEE_WEAPONS): Non-weapon "OneHanded" items in ITEM_METADATA—such as Bandage, Lighter, Walkman, Molotov, Rat, and Tablet—are not included in the generated candidate list. They only become throwable if they already have a manual entry in THROWABLE_STATS (like Molotov, Rat, Lighter, Walkman) or are explicitly opted in via THROW_CONFIG

/** Called once by itemRegistry with the eligible item names. Hand-written THROWABLE_STATS entries are never overwritten. */
export function registerGeneratedThrowables(candidates: readonly string[]) {
	for (const id of candidates) {
		const cfg = THROW_CONFIG[id];
		if (cfg?.throwable === false) continue;
		if (THROWABLE_STATS[id] !== undefined) continue;
		THROWABLE_STATS[id] = {
			...BASE,
			damage: cfg?.damage ?? DEFAULT_THROW_DAMAGE,
			embed: false, // bounces instead of sticking
			consumed: false,
		};
	}
}

export const isThrowable = (name: string) => THROWABLE_STATS[name] !== undefined;

export const STAIN_CONFIG = {
	size: new NumberRange(0.12, 0.35), // fraction of screen height
	holdTime: new NumberRange(1, 3),
	fadeTime: new NumberRange(1, 2),
	count: new NumberRange(2, 5),
};
