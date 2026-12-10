// src/shared/data/npcs/weaponsData/guns/vag73.ts
import assets from "shared/assets";
import { defineNpcWeapon } from "shared/utils/npc/attack/defineNpcWeapon";
import { FIST_BOX } from "../../stats/blockcasts";
import { ReplicatedStorage } from "@rbxts/services";

export const vag73Weapons = {
	vag73: defineNpcWeapon({
		id: "vag73",
		model: "Vag73",
		moves: {},
		movesets: [
			{ combo: ["shoot", "shoot"], weight: 6 },
			{ combo: ["focus"], weight: 2 },
			{ combo: ["shove"], weight: 1 }, // last resort, range-gated below
			//toadd: gunbash
		],
		moveDelay: 0.4,
		movesetDelay: 0.8,
		shoveBehavior: { reactionTime: 0.2, disableParryLength: 1.5, blockcast: FIST_BOX, range: 5, damage: 7, },
		firearm: {
			range: 60,
			magazine: 7,
			reserveAmmo: [7, 21],
			fireDelay: 0.25,
			spread: 5,
			burstDelay: 0.15,
			burst: [
				{ shots: 1, weight: 4 }, // 40%
				{ shots: 2, weight: 3 }, // 30%
				{ shots: 3, weight: 2 }, // 20%
				{ shots: 4, weight: 1 }, // 10%
			],
			damage: 20,
			headDamage: 35,
			reloadTime: 2,
			ballistics: { velocity: 100, maxDistance: 1000, gravity: new Vector3(0, -1, 0) },
			aim: { duration: [0.4, 1] },
			focus: {
				duration: [1.5, 2.5],
				spread: 0.5,
				damageMultiplier: 2,
				targetLossDelay: 0.5,
				burst: [
					{ shots: 1, weight: 1 },
					{ shots: 2, weight: 1 },
				],
			},
			cosmetics: {
				sounds: {
					fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Vag73.fire],
					reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Vag73.reload],
				},
				flashes: [ReplicatedStorage.LCAssets.effects.particles.Flash1],
				casings: [ReplicatedStorage.LCAssets.effects.casings[762]],
				casingForce: 18,
				bulletType: "7.62 NATO",
				tracers: [
					ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
					ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
				],
			},
		},
		reactive: {
			engageRange: 45,
			releaseRange: 55,
			preferredRange: [15, 30],
			rules: [
				{ when: ["advancing", "any"], responses: [{ movement: "backtrack", actions: ["shoot"], weight: 7 }] },
				{
					when: ["still", "any"],
					responses: [
						{ movement: "still", actions: ["focus"], weight: 5 },
						{ movement: "strafeleft", actions: ["shoot"], weight: 3 },
					],
				},
				{ when: ["any", "any"], responses: [{ movement: "still", actions: ["shoot"], weight: 6 }] },
			],
		},
		animations: {
			idle: assets["anims/character/item/guns/vag73/right/vag73_idle.rbxm"],
			aim: assets["anims/character/item/guns/vag73/right/vag73_aim.rbxm"],
			focus: assets["anims/character/item/guns/vag73/right/vag73_focus.rbxm"], // looped pose, code owns the length
			moves: {
				shoot: assets["anims/character/item/guns/vag73/right/vag73_shoot.rbxm"], // marker "fire"
				reload: assets["anims/character/item/guns/vag73/vag73_reload.rbxm"],
			},
		},
		leftHandChance: 0.1, // optional, defaults to 0.1
		leftAnimations: {
			idle: assets["anims/character/item/guns/vag73/left/vag73_idle_left.rbxm"],
			aim: assets["anims/character/item/guns/vag73/left/vag73_aim_left.rbxm"],
			focus: assets["anims/character/item/guns/vag73/left/vag73_focus_left.rbxm"],
			moves: {
				shoot: assets["anims/character/item/guns/vag73/left/vag73_shoot_left.rbxm"],
				reload: assets["anims/character/item/guns/vag73/vag73_reload.rbxm"], // no left version, reuse
			},
		},

	}),
};
