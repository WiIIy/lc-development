import { ReplicatedStorage } from "@rbxts/services";
import { IMAGE_IDS } from "shared/data/assetid/ImageIDs";

export const SHELL_COSMETICS: Partial<Record<AmmoType, Partial<FirearmCosmetics>>> = {
	dragon: {
		tracers: [
			ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
			ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
			ReplicatedStorage.LCAssets.effects.trails.fireParticle,
		],
		bulletHoles: [IMAGE_IDS.bulleHoles.default],
	},
	buck: {
		tracers: [
			ReplicatedStorage.LCAssets.effects.trails.bulletFlash,
			ReplicatedStorage.LCAssets.effects.trails.bulletTrail,
		],
		bulletHoles: [IMAGE_IDS.bulleHoles.default],
	},
	flechette: {
		bulletHoleModel: ReplicatedStorage.LCAssets.effects.casings.Flechette,
		bulletHoleRotationOffset: CFrame.Angles(90, 0, 0), // tune this
	},
};
