// src/shared/utils/ecs/spawnNpc.ts  (server only)
import { ReplicatedStorage, Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { equipNpcWeapon } from "./setupEvilWilly";

export const NPC_WEAPON_ATTRIBUTE = "NpcWeaponId";
export const NPC_DIFFICULTY_ATTRIBUTE = "NpcDifficulty";

export function getEnemyContainer(): Folder {
	let containers = Workspace.FindFirstChild("Containers") as Folder | undefined;
	if (containers === undefined) {
		containers = new Instance("Folder");
		containers.Name = "Containers";
		containers.Parent = Workspace;
	}
	let folder = containers.FindFirstChild("EnemyContainer") as Folder | undefined;
	if (folder === undefined) {
		folder = new Instance("Folder");
		folder.Name = "EnemyContainer";
		folder.Parent = containers;
	}
	return folder;
}

export function spawnNpc(weaponId: string, difficulty: string, cframe: CFrame): Model | undefined {
	const characters = ReplicatedStorage.FindFirstChild("LCAssets")?.FindFirstChild("characters");
	const template = characters?.FindFirstChild("base") as Model | undefined;
	if (template === undefined) {
		warn("[spawnNpc] ReplicatedStorage.LCAssets.characters.base is missing");
		return undefined;
	}

	const model = template.Clone();
	model.Name = `${weaponId}_${difficulty}`;
	model.SetAttribute(NPC_WEAPON_ATTRIBUTE, weaponId);
	model.SetAttribute(NPC_DIFFICULTY_ATTRIBUTE, difficulty);

	const humanoid = model.FindFirstChildOfClass("Humanoid")!;
	humanoid.BreakJointsOnDeath = false;
	let animator = humanoid.FindFirstChildOfClass("Animator");
	if (animator === undefined) {
		animator = new Instance("Animator");
		animator.Parent = humanoid;
	}

	const root = model.FindFirstChild("HumanoidRootPart") as BasePart;
	model.PrimaryPart = root;
	root.Anchored = false;
	model.PivotTo(cframe);
	model.Parent = getEnemyContainer(); // parent before equipping, so the weapon can weld
	if (root.CanSetNetworkOwnership()[0]) root.SetNetworkOwner(undefined);

	const e = world.entity();
	ref.set(model, e);
	model.AddTag("Enemy");
	world.set(e, Components.Transform, root.CFrame);
	world.set(e, Components.Basepart, root);
	world.set(e, Components.NeckJoint, model.FindFirstChild("Torso")?.FindFirstChild("Neck") as Motor6D);
	world.set(e, Components.RootJoint, root.FindFirstChild("RootJoint") as Motor6D);
	world.set(e, Components.Humanoid, humanoid);
	world.set(e, Components.Animator, animator);
	world.set(e, Components.Health, { current: 100, max: 100 });
	world.set(e, Components.Difficulty, difficulty as never);

	//behavior
	world.add(e, Components.Tracking);
	world.add(e, Components.BodyTracking);
	world.add(e, Components.Attacks);
	world.add(e, Components.Reactive);
	world.add(e, Components.Pathfinding);
	equipNpcWeapon(e, weaponId);
	return model;
}

export function deleteNpc(model: Model) {
	const e = ref.find(model);
	if (e !== undefined) {
		const item = world.target(e, Components.CurrentlyEquipped);
		if (item !== undefined) world.delete(item);
		world.delete(e); // entity first, so OnRemove hooks still see the model
		ref.delete(model);
	}
	model.Destroy();
}
