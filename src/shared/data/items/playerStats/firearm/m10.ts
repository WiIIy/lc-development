// M10 smg, full auto, .45 ACP. TODO: own animations, currently the vag73 ones
import { VAG73_STATS } from "./vag73";

export const M10_STATS: PlayerGunWeapon = {
	...VAG73_STATS,
	id: "M10",
	firearm: {
		...VAG73_STATS.firearm,
		damage: 18,
		headDamage: 30,
		fireDelay: 0.075,
		automatic: true,
		soundRadius: 60,
		spread: 6,
		ballistics: { velocity: 150, maxDistance: 1000, gravity: new Vector3(0, -1, 0) },
	},
	recoil: {
		climb: 1.1,
		climbSpread: 1.2,
		shake: 1,
		armKick: 2.5,
		aimMultiplier: 0.6,
		recoverDelay: 0.12,
		recoverRate: 6,
	},
};
