// shared/data/items/stats/guns/recoilConfig.ts
import { GUN_STATS } from "../../playerStats/firearm";

export interface RecoilConfig {
	climb: number; // degrees the view rises per shot
	climbSpread: number; // random yaw drift per shot, +/- degrees
	shake: number; // camera shake, roughly peak degrees
	armKick: number; // arm kick, roughly peak degrees
	recoverDelay: number; // seconds after the last shot before the view settles back
	recoverRate: number; // fraction of the unrecovered climb returned per second
	aimMultiplier: number; // 0.6 = 40% less recoil while aiming, all recoil while aiming (shake, arm kick, climb)
	aimClimbMultiplier: number; // extra, climb only, while aiming
}

const DEFAULT_RECOIL: RecoilConfig = {
	climb: 0.8,
	climbSpread: 0.15,
	shake: 0.4,
	armKick: 2,
	recoverDelay: 0.12,
	recoverRate: 4,
	aimMultiplier: 0.6,
	aimClimbMultiplier: 0.5,
};

const OVERRIDES: Record<string, Partial<RecoilConfig>> = {
	Vag73: { climb: 0.9 },
	// M10: { climb: 0.5, shake: 0.25 },
};

export function getRecoilConfig(gunName: string): RecoilConfig {
	const override = GUN_STATS[gunName]?.recoil;
	return override === undefined ? DEFAULT_RECOIL : { ...DEFAULT_RECOIL, ...override };
}
