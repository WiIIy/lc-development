//src/shared/utils/akimbo/shotFx.ts
import { FirearmBehavior, FirearmCaster } from "shared/data/items/stats/guns/gunStats";
import { BulletData } from "shared/utils/npc/attack/firearmCastListener"; // also registers the listeners
import { BULLET_CONTAINER, asShotOwner, createBulletVisual } from "shared/utils/npc/attack/firearmEffects";

export function launchVisualBullet(o: {
	character: Model;
	muzzle: Vector3;
	target: Vector3;
	cosmetics?: FirearmCosmetics;
	velocity: number;
	maxDistance: number;
	gravity: Vector3;
	owner?: number;
}) {
	const offset = o.target.sub(o.muzzle);
	if (offset.Magnitude < 0.1) return;
	const dir = offset.Unit;

	let projectile!: BasePart;
	asShotOwner(o.owner, () => (projectile = createBulletVisual(o.muzzle, dir, o.cosmetics)));

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [o.character, BULLET_CONTAINER];
	FirearmBehavior.RaycastParams = params;
	FirearmBehavior.MaxDistance = o.maxDistance;
	FirearmBehavior.Acceleration = o.gravity;

	const cast = FirearmCaster.Fire(o.muzzle, dir, dir.mul(o.velocity), FirearmBehavior);
	const data: BulletData = {
		visualOnly: true,
		projectile,
		cosmetics: o.cosmetics,
		char: o.character,
		owner: o.owner,
	};
	cast.UserData = data;
}
