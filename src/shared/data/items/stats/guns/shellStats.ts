// shared/data/items/stats/guns/shellStats.ts (NEW) every number for A300 shells lives here
export type WoundEffect = "bullet" | "bleed" | "laceration" | "shrapnel" | "fracture";

export interface FireConfig {
	burnDuration: number; // burn given per pellet hit / to someone stepping on a bit
	bitChance: number;    // chance a pellet that lands on a surface leaves a fire bit
	bitLifetime: number;  // 12
	bitSize: number;      // 1 (studs)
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
	gravity?: number; // studs/s^2, pellets visibly drop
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
		id: "dragon", pattern: "rays", pellets: [9, 11], spread: 6, spreadBias: 0.5,
		damage: 5, headDamage: 7, range: 45, velocity: 120, gravity: 60,
		effects: {}, wearMultiplier: 1.5,
		fire: { burnDuration: 5, bitChance: 0.35, bitLifetime: 12, bitSize: 1 },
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
