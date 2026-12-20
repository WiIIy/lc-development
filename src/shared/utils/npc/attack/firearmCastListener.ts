//src/shared/utils/npc/attack/firearmCastListener.ts
import { RunService } from "@rbxts/services";
import { FirearmCaster } from "shared/data/items/stats/guns/gunStats";
import { asShotOwner, createBulletHole } from "./firearmEffects";
import { DEFAULT_ROTATION_OFFSET } from "shared/data/npcs/stats/firearmCosmeticDefaults";

export type BulletData = {
	visualOnly?: boolean;
	projectile?: BasePart;
	cosmetics?: FirearmCosmetics;
	char: Model;
	owner?: number; // set on server casts of a player's shot
};

FirearmCaster.LengthChanged.Connect((cast, lastPoint, rayDir, displacement) => {
	const data = cast.UserData as BulletData;
	if (data.visualOnly !== true || data.projectile === undefined || data.projectile.Parent === undefined) return;
	const newPos = lastPoint.add(rayDir.mul(displacement));
	const offset = data.cosmetics?.bulletProjectileRotationOffset ?? DEFAULT_ROTATION_OFFSET;
	data.projectile.PivotTo(CFrame.lookAt(newPos, newPos.add(rayDir)).mul(offset));
});

FirearmCaster.RayHit.Connect((cast) => {
	const data = cast.UserData as BulletData;
	if (data.visualOnly !== true) return;
	data.projectile?.Destroy(); // hole now comes from the hitscan
});

FirearmCaster.CastTerminating.Connect((cast) => {
	const data = cast.UserData as BulletData;
	if (data.visualOnly === true) data.projectile?.Destroy();
});
