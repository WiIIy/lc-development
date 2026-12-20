// Serpent (Gilboa Snake): two barrels, 5.56, 60 rounds (2 x 30). Fires BOTH barrels per pull.
// Needs anchors muzzle1/muzzle2 and eject1/eject2 on the handle (falls back to muzzle +-lateral).
import { VAG73_STATS } from "./vag73";

export const SERPENT_STATS: PlayerGunWeapon = {
	...VAG73_STATS,
	id: "Serpent",
	firearm: {
		...VAG73_STATS.firearm,
		damage: 22,
		headDamage: 40,
		fireDelay: 0.1,
		automatic: true,
		soundRadius: 70,
		muzzleLateral: [-0.35, 0.35], // studs left/right of the crosshair ray (one slightly left, one slightly right)
		baseSpreadAngle: 1.2, // degrees of random spread per barrel
		ballistics: { velocity: 180, maxDistance: 1000, gravity: new Vector3(0, -1, 0) },
	},
	recoil: { climb: 1.8, climbSpread: 1.5, shake: 2, armKick: 4, aimMultiplier: 0.6, recoverDelay: 0.2, recoverRate: 4 },
};