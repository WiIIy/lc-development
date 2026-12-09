// src/shared/utils/npc/attack/npcFirearm.ts
import { Entity } from "@rbxts/jecs";
import { Workspace } from "@rbxts/services";
import world from "shared/world";
import Components from "shared/components";
import { FirearmBehavior, FirearmCaster } from "shared/data/items/stats/gunStats";

export function getAmmo(e: Entity): [number, number] {
	const item = world.target(e, Components.CurrentlyEquipped);
	const chambered = item !== undefined ? (world.get(item, Components.ChamberedAmmo) ?? 0) : 0;
	return [chambered, world.get(e, Components.NpcOwnedAmmo) ?? 0];
}

export function finishReload(e: Entity, weapon: NpcWeapon) {
	const item = world.target(e, Components.CurrentlyEquipped);
	if (item === undefined || weapon.firearm === undefined) return;
	const [chambered, owned] = getAmmo(e);
	const take = math.min(weapon.firearm.magazine - chambered, owned);
	world.set(item, Components.ChamberedAmmo, chambered + take);
	world.set(e, Components.NpcOwnedAmmo, owned - take);
}

export function fireNpcShot(e: Entity, weapon: NpcWeapon, focused: boolean): boolean {
	const f = weapon.firearm;
	const item = world.target(e, Components.CurrentlyEquipped);
	const root = world.get(e, Components.Basepart);
	const targetTransform = world.get(e, Components.TargetTransform);
	if (f === undefined || item === undefined || root === undefined) return false;

	const [chambered] = getAmmo(e);
	if (chambered <= 0) return false;
	world.set(item, Components.ChamberedAmmo, chambered - 1);

	const handle = world.get(item, Components.ItemModel)?.FindFirstChild("handle");
	const muzzle = handle?.FindFirstChild("Muzzle") as Attachment | undefined;
	if (muzzle === undefined) return true; // ammo spent, nothing to fire from

	// a focus shot fired after the target slipped away goes where it was last seen, so it misses
	const seen = world.get(e, Components.LastSeen);
	const liveEnough = seen !== undefined && os.clock() - seen.time < 0.3;
	const aimAt = (liveEnough && targetTransform !== undefined ? targetTransform : seen?.pos ?? targetTransform)?.Position;
	if (aimAt === undefined) return true;

	const origin = muzzle.WorldPosition;
	const spread = math.rad(focused ? f.focus?.spread ?? f.spread : f.spread);
	const jitter = () => (math.random() * 2 - 1) * spread;
	const direction = CFrame.lookAt(origin, aimAt.add(new Vector3(0, 0.5, 0))).mul(CFrame.Angles(jitter(), jitter(), 0)).LookVector;

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [root.Parent!];
	FirearmBehavior.RaycastParams = params;
	FirearmBehavior.MaxDistance = f.ballistics.maxDistance;
	FirearmBehavior.Acceleration = f.ballistics.gravity;

	const mult = focused ? f.focus?.damageMultiplier ?? 1 : 1;
	for (const offset of f.muzzleOffsets ?? [Vector3.zero]) {
		const cast = FirearmCaster.Fire(
			muzzle.WorldCFrame.PointToWorldSpace(offset),
			direction,
			direction.mul(f.ballistics.velocity),
			FirearmBehavior,
		);
		cast.UserData = {
			firearmName: weapon.model,
			// npc numbers only. Check which field names your hit listener reads and match them
			settings: { DAMAGE: f.damage * mult, HEAD_DAMAGE: f.headDamage * mult, MAX_DISTANCE: f.ballistics.maxDistance },
			char: root.Parent,
			origin,
			isNPC: true,
		};
	}
	return true;
}
