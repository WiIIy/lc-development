// shared/data/items/stats/shellStats.ts (NEW) every number for A300 shells lives here
export type WoundEffect = "bullet" | "bleed" | "laceration" | "shrapnel" | "fracture";

export interface FireConfig {
	tickDamage: number; // burn damage per tick on a burning target
	tickInterval: number; // seconds between ticks
	duration: number; // seconds a target keeps burning after the last ignition
	bits: [number, number]; // min/max fire bits left on the ground
	bitLifetime: number; // seconds until a bit goes out
	bitRadius: number; // studs, anything inside is ignited
	bitTickDamage: number;
}

export interface ShellStats {
	id: AmmoType;
	pattern: "rays" | "cone" | "slug";
	pellets: [number, number]; // inclusive random range per shot
	spread: number; // degrees, half angle
	spreadBias: number; // exponent on the random radius: 0.5 even disk, <0.5 edge heavy (unpredictable), >1 centre heavy
	damage: number; // PER PELLET (cone: initial hit)
	headDamage: number;
	range: number; // studs, overrides the gun
	velocity: number; // visual bullet speed
	effects: Partial<Record<WoundEffect, number>>; // chance PER PELLET, 0..1
	coneAngle?: number; // cone only, degrees half angle
	fire?: FireConfig;
	stun?: number; // seconds, non-lethal rounds
	nonlethal?: boolean;
	wearMultiplier: number; // x wear per shot
}

export const SHELLS: Partial<Record<AmmoType, ShellStats>> = {
	buck: {
		id: "buck", pattern: "rays", pellets: [8, 9], spread: 4, spreadBias: 0.5,
		damage: 9, headDamage: 14, range: 90, velocity: 250,
		effects: { bullet: 0.15, bleed: 0.1 }, wearMultiplier: 1,
	},
	bird: {
		id: "bird", pattern: "rays", pellets: [14, 18], spread: 9, spreadBias: 0.5,
		damage: 4, headDamage: 6, range: 40, velocity: 220,
		effects: { bullet: 0.05, bleed: 0.04 }, wearMultiplier: 0.6,
	},
	flechette: {
		id: "flechette", pattern: "rays", pellets: [10, 12], spread: 8, spreadBias: 0.3,
		damage: 6, headDamage: 10, range: 100, velocity: 280,
		effects: { bleed: 0.3, laceration: 0.15, shrapnel: 0.1 }, wearMultiplier: 1.2,
	},
	dragon: {
		id: "dragon", pattern: "cone", pellets: [1, 1], spread: 0, spreadBias: 0.5,
		damage: 12, headDamage: 12, range: 22, velocity: 0, coneAngle: 22,
		effects: {}, wearMultiplier: 1.5,
		fire: { tickDamage: 6, tickInterval: 0.5, duration: 4, bits: [3, 4], bitLifetime: 5, bitRadius: 2.5, bitTickDamage: 5 },
	},
	beanbag: {
		id: "beanbag", pattern: "slug", pellets: [1, 1], spread: 0.5, spreadBias: 0.5,
		damage: 14, headDamage: 20, range: 140, velocity: 220,
		effects: { fracture: 0.1 }, stun: 0.8, nonlethal: true, wearMultiplier: 0.8,
	},
};

export const getShell = (t: string | undefined): ShellStats | undefined =>
	t === undefined ? undefined : SHELLS[t as AmmoType];

/** TODO: "bullet", "laceration" and "shrapnel" have no debuff of their own yet, they all roll as bleed for now */
export function effectChances(s: ShellStats) {
	const e = s.effects;
	const bleed = math.clamp((e.bleed ?? 0) + (e.laceration ?? 0) + (e.shrapnel ?? 0) + (e.bullet ?? 0), 0, 1);
	return { bleedChance: bleed, fractureChance: e.fracture ?? 0 };
}
