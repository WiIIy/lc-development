// shared/data/items/stats/guns/magConfig.ts
export interface MagConfig {
	manual: boolean;
	fillDelay: number;
	shotgun: boolean;
}
export const MANUAL_BELOW = 10;
export const SHOTGUN_COCK_TIME = 0.6; // placeholder until the cock anim exists

const OVERRIDES: Record<string, Partial<MagConfig>> = {
	// A300: { shotgun: true },
	// M10: { fillDelay: 0.15 },
};

export function getMagConfig(name: string, capacity: number): MagConfig {
	const o = OVERRIDES[name];
	return {
		manual: o?.manual ?? capacity < MANUAL_BELOW,
		fillDelay: o?.fillDelay ?? 0.2,
		shotgun: o?.shotgun ?? false,
	};
}
