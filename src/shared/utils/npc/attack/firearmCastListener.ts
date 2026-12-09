import { RunService } from "@rbxts/services";
import { FirearmCaster } from "shared/data/items/stats/gunStats";
import { createBulletHole } from "./firearmEffects";
import { DEFAULT_ROTATION_OFFSET } from "shared/data/npcs/stats/firearmCosmeticDefaults";

export type BulletData = {
	visualOnly?: boolean; // damage never comes from these casts
	projectile?: BasePart;
	cosmetics?: FirearmCosmetics;
	char: Model;
};

if (RunService.IsServer()) {
	FirearmCaster.LengthChanged.Connect((cast, lastPoint, rayDir, displacement) => {
		const data = cast.UserData as BulletData;
		if (data.visualOnly !== true || data.projectile === undefined || data.projectile.Parent === undefined) return;
		const newPos = lastPoint.add(rayDir.mul(displacement));
		const offset = data.cosmetics?.bulletProjectileRotationOffset ?? DEFAULT_ROTATION_OFFSET;
		data.projectile.PivotTo(CFrame.lookAt(newPos, newPos.add(rayDir)).mul(offset));
	});

	FirearmCaster.RayHit.Connect((cast, result) => {
		const data = cast.UserData as BulletData;
		if (data.visualOnly !== true) return; // not an npc visual cast
		createBulletHole(result, data.cosmetics);
		data.projectile?.Destroy();
	});

	FirearmCaster.CastTerminating.Connect((cast) => {
		const data = cast.UserData as BulletData;
		if (data.visualOnly === true) data.projectile?.Destroy();
	});
}
