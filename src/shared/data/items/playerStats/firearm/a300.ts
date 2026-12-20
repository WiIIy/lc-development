// A300 shotgun. damage/headDamage here are fallbacks, the loaded SHELL decides (shellStats.ts)
import assets from "shared/assets";
import { VAG73_STATS } from "./vag73";

export const A300_STATS: PlayerGunWeapon = {
	...VAG73_STATS,
	id: "A300",
	firearm: {
		...VAG73_STATS.firearm,
		damage: 9,
		headDamage: 14,
		fireDelay: 0.9,
		automatic: false,
		soundRadius: 90,
		ballistics: { velocity: 250, maxDistance: 1000, gravity: new Vector3(0, -1, 0) },
	},
	recoil: { climb: 5, climbSpread: 2, shake: 4, armKick: 9, aimMultiplier: 0.7, recoverDelay: 0.4, recoverRate: 3 },
	animationsRight: {
		aim: assets["anims/character/item/guns/a300/aim.rbxm"],
		focus: assets["anims/character/item/guns/a300/focus.rbxm"],
		idle: assets["anims/character/item/guns/a300/idle.rbxm"],
		parry: assets["anims/character/item/guns/a300/parry.rbxm"],
		magOut: assets["anims/character/item/guns/a300/magOut.rbxm"],

		//placeholders not used
		shoot: assets["anims/character/item/guns/vag73/right/vag73_shoot.rbxm"],
		reload: assets["anims/character/item/guns/vag73/vag73_reload.rbxm"],
	},
};
