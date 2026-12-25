// shared/data/items/stats/guns/playerFirearmCosmetics.ts
import { ReplicatedStorage } from "@rbxts/services";
import { PLACEHOLDER_BLTH_ICON } from "../../icons";

export const DEFAULT_FIREARM_SOUNDS = {
	reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.A300.reload],
	empty: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.A300.empty],
};

export const PLAYER_FIREARM_COSMETICS: Record<string, FirearmCosmetics> = {
	Vag73: {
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
		bulletHoles: [PLACEHOLDER_BLTH_ICON],
	},
	R50: {
		sounds: {
			fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.R50.fire],
			reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Vag73.reload],
		},
		flashes: [ReplicatedStorage.LCAssets.effects.particles.Flash1],
		casings: [ReplicatedStorage.LCAssets.effects.casings[762]],
		casingForce: 18,
		bulletType: ".50 BMG",
		tracers: [
			ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
			ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
		],
		bulletHoles: [PLACEHOLDER_BLTH_ICON],
	},
	A300: {
		sounds: {
			fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.A300.fire],
			reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Vag73.reload],
			//todo, add pump, add reload, add empty
		},
		flashes: [ReplicatedStorage.LCAssets.effects.particles.Flash1],
		casings: [ReplicatedStorage.LCAssets.effects.casings[762]],
		casingForce: 18,
		bulletType: "Shells",
		tracers: [
			ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
			ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
		],
		bulletHoles: [PLACEHOLDER_BLTH_ICON],
	},
	M10: {
		sounds: {
			fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.M10.fire],
			reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.A300.empty],
			//todo, add pump, add reload, add empty
		},
		flashes: [ReplicatedStorage.LCAssets.effects.particles.Flash1],
		casings: [ReplicatedStorage.LCAssets.effects.casings[762]],
		casingForce: 18,
		bulletType: ".45 ACP",
		tracers: [
			ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
			ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
		],
		bulletHoles: [PLACEHOLDER_BLTH_ICON],
	},

	Serpent: {
		sounds: {
			fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Serpent.fire],
			reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Vag73.reload],
			//todo, add pump, add reload, add empty
		},
		flashes: [ReplicatedStorage.LCAssets.effects.particles.Flash1],
		casings: [ReplicatedStorage.LCAssets.effects.casings[762]],
		casingForce: 18,
		bulletType: "5.56 NATO",
		tracers: [
			ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
			ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
		],
		bulletHoles: [PLACEHOLDER_BLTH_ICON],
	},

	Taurus: {
		sounds: {
			fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Taurus.fire],
			reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Vag73.reload],
			//todo, add pump, add reload, add empty
		},
		flashes: [
			ReplicatedStorage.LCAssets.effects.particles.Flash1,
			ReplicatedStorage.LCAssets.effects.particles.Incen,
		],
		casings: [ReplicatedStorage.LCAssets.effects.casings[762]],
		casingForce: 18,
		bulletType: "5.56 NATO",
		tracers: [
			ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
			ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
		],
		bulletHoles: [PLACEHOLDER_BLTH_ICON],
	},

	Flare: {},
};
