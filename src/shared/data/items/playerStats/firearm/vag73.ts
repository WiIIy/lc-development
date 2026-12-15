//src/shared/data/items/playerStats/guns/vag73.ts
import assets from "shared/assets";

const FIST_BOX = { size: new Vector3(3, 4, 1), distance: 3 };

const R = "anims/character/item/guns/vag73/right/";
const L = "anims/character/item/guns/vag73/left/";

export const VAG73_STATS: PlayerGunWeapon = {
	id: "Vag73", // must match the ITEM name (ALL_PISTOLS / ItemAssets), not the npc key "vag73"
	firearm: {
		damage: 20,
		headDamage: 35,
		range: 60,
		fireDelay: 0.25,
		spread: 5,
		focusSpread: 0.5,
		focusTime: 1.5,
		focusDamageMultiplier: 2,
		bleedChance: 0.1,
		fractureChance: 0.05,
		ballistics: { velocity: 100, maxDistance: 1000, gravity: new Vector3(0, -1, 0) },
	},
	shove: { damage: 7, bleedChance: 0, fractureChance: 0, blockcast: FIST_BOX, cooldown: 1.5, minHitDelay: 0.2 },
	block: { cooldown: 0.3 },
	parryStunDuration: 1.5,
	shoveStunDuration: 1.5,
	defaultArms: { shoot: "Right", shove: "Left", parry: "Right" },
	animationsRight: {
		idle: assets["anims/character/item/guns/vag73/right/vag73_idle.rbxm"],
		aim: assets["anims/character/item/guns/vag73/right/vag73_aim.rbxm"],
		focus: assets["anims/character/item/guns/vag73/right/vag73_focus.rbxm"],
		shoot: assets["anims/character/item/guns/vag73/right/vag73_shoot.rbxm"],
		reload: assets["anims/character/item/guns/vag73/vag73_reload.rbxm"],
		magOut: assets["anims/character/item/guns/vag73/right/vag73_magout.rbxm"], //added
		parry: assets["anims/character/item/guns/vag73/right/vag73_parry.rbxm"],
		// parry: assets[...], shove: assets[...],                      // TODO
	},
	animationsLeft: {
		idle: assets["anims/character/item/guns/vag73/left/vag73_idle_left.rbxm"],
		aim: assets["anims/character/item/guns/vag73/left/vag73_aim_left.rbxm"],
		focus: assets["anims/character/item/guns/vag73/left/vag73_focus_left.rbxm"],
		shoot: assets["anims/character/item/guns/vag73/left/vag73_shoot_left.rbxm"],
		reload: assets["anims/character/item/guns/vag73/vag73_reload.rbxm"], // no left version, reuse
		magOut: assets["anims/character/item/guns/vag73/left/vag73_magout_left.rbxm"], //added
		parry: assets["anims/character/item/guns/vag73/left/vag73_parry_left.rbxm"],
	},
	recoil: {
		climb: 2, // 1.4 degrees of pitch per shot
		climbSpread: 0.8, // 0.4 random yaw, degrees
		shake: 2, //0.6 default
		armKick: 5,
		aimMultiplier: 0.6,
		recoverDelay: 0.15,
		recoverRate: 5,
	},
};
