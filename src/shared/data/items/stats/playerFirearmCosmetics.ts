import { ReplicatedStorage } from "@rbxts/services";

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
	},
	// M10 etc: add as you make their assets
};
