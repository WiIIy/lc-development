import { ReplicatedStorage } from "@rbxts/services";
import { PLACEHOLDER_BLTH_ICON } from "../../icons";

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
			fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.R50.fire1],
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
			fire: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.A300.shoot],
			reload: [ReplicatedStorage.LCAssets.sounds.ItemSounds.Firearm.Vag73.reload],
			//todo, add pump, add reload, add empty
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
	// M10 etc: add as you make their assets
};
