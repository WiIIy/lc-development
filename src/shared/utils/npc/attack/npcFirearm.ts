// src/shared/utils/npc/attack/npcFirearm.ts
import { Entity } from "@rbxts/jecs";
import { Players, Workspace } from "@rbxts/services";
import world from "shared/world";
import Components from "shared/components";
import { FirearmBehavior, FirearmCaster } from "shared/data/items/stats/guns/gunStats";
import { ref } from "@willy/jecs-utils";
import { canDamage } from "shared/data/settings/settingRules";
import { applyNpcDamage } from "./damagePlayerTarget";
import { createBulletVisual, ejectCasing, findAnchor, playFirearmSound, spawnMuzzleEffects } from "./firearmEffects";

const ROOT_EYE = new Vector3(0, 1.5, 0); // hitscan starts here, not at the (noncollide) gun

function entityOfCharacter(model: Model): Entity | undefined {
	const player = Players.GetPlayerFromCharacter(model);
	return ref.find(player ?? model);
}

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
	const handlePart = handle !== undefined && handle.IsA("BasePart") ? handle : undefined;
	const muzzleCF = handlePart !== undefined ? findAnchor(handlePart, "muzzle") : undefined;
	const cosmetics = f.cosmetics;

	if (handlePart !== undefined) {
		playFirearmSound(handlePart, "fire");
		if (muzzleCF !== undefined) spawnMuzzleEffects(handlePart, muzzleCF, cosmetics);
		ejectCasing(handlePart, cosmetics);
	}

	// a focus shot fired after the target slipped away goes where it was last seen, so it misses
	const seen = world.get(e, Components.LastSeen);
	const liveEnough = seen !== undefined && os.clock() - seen.time < 0.3;
	const aimAt = (liveEnough && targetTransform !== undefined ? targetTransform : seen?.pos ?? targetTransform)?.Position;
	if (aimAt === undefined) return true;

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [root.Parent!];

	const eye = root.Position.add(ROOT_EYE);
	const spread = math.rad(focused ? f.focus?.spread ?? f.spread : f.spread);
	const jitter = () => (math.random() * 2 - 1) * spread;
	const mult = focused ? f.focus?.damageMultiplier ?? 1 : 1;
	const aimPoint = aimAt.add(new Vector3(0, 0.5, 0));

	for (const offset of f.muzzleOffsets ?? [Vector3.zero]) {
		// 1. HITREG: root -> target. Weapons and arms are noncollide, so a gun in a wall can't block this
		const direction = CFrame.lookAt(eye, aimPoint).mul(CFrame.Angles(jitter(), jitter(), 0)).LookVector;
		const result = Workspace.Raycast(eye, direction.mul(f.ballistics.maxDistance), params);
		const hitPosition = result?.Position ?? eye.add(direction.mul(f.ballistics.maxDistance));

		if (result !== undefined) {
			const model = result.Instance.FindFirstAncestorOfClass("Model");
			const humanoid = model?.FindFirstChildOfClass("Humanoid");
			const target = model !== undefined ? entityOfCharacter(model) : undefined;
			if (humanoid !== undefined && target === undefined) {
				// warn(`[npcFirearm] hit ${model!.Name} but it has no entity (ref.find failed)`);
			}
			if (humanoid !== undefined && target !== undefined && canDamage(e, target)) {
				const base = result.Instance.Name === "Head" ? f.headDamage : f.damage;
				applyNpcDamage(e, target, humanoid, base * mult, focused ? "focusShot" : "shot", weapon.id);
			}
			// bullet holes go here later, using result.Position / result.Normal
		}

		// 2. VISUAL: muzzle -> hitscan landing
		if (muzzleCF === undefined) continue;
		const origin = muzzleCF.PointToWorldSpace(offset);
		const toHit = hitPosition.sub(origin);
		if (toHit.Magnitude < 0.1) continue;
		const visualDir = toHit.Unit;

		FirearmBehavior.RaycastParams = params;
		FirearmBehavior.MaxDistance = toHit.Magnitude + 1;
		FirearmBehavior.Acceleration = Vector3.zero;
		FirearmBehavior.CosmeticBulletTemplate = undefined; // we move our own projectile in LengthChanged
		FirearmBehavior.CosmeticBulletContainer = undefined;

		const projectile = createBulletVisual(origin, visualDir, cosmetics);
		const cast = FirearmCaster.Fire(origin, visualDir, visualDir.mul(f.ballistics.velocity), FirearmBehavior);
		cast.UserData = { visualOnly: true, projectile, cosmetics, char: root.Parent } as BulletData;
	}
	return true;
}

