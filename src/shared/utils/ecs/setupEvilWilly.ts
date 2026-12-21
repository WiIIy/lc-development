// src/shared/utils/ecs/setupEvilWilly.ts
import { Workspace } from "@rbxts/services";
import { Id, pair, Wildcard, Entity } from "@rbxts/jecs";
import Components from "shared/components";
import world from "shared/world";
import { ref } from "@willy/jecs-utils";
import { getNpcWeapon } from "../npc/attack/getNpcWeapon";
import { setupWeaponLoadout } from "../npc/attack/npcHeldWeapon";
import { lockAccessoryHitboxes } from "../combat/fire/hitbox";

const DEFAULT_CONFIG: EvilWillyConfig = {
	components: [],
	health: { current: 100, max: 100 },
	difficulty: "normal",
	weaponId: "fists",
};

let template: Model | undefined; // pristine copy, taken before anything touches the first model

/** swaps CurrentlyEquipped: old pair + old item entity out, new in */
export function equipNpcWeapon(e: Entity, weaponId: string) {
	let item = world.target(e, Components.CurrentlyEquipped);
	if (item === undefined) {
		item = world.entity();
		world.add(item, Components.Melee);
	}
	world.set(e, pair(Components.CurrentlyEquipped, item) as Id<string>, weaponId);
	world.remove(e, Components.Attacking); // drop a half-played action from the old weapon

	const weapon = getNpcWeapon(e);
	print("equip", weaponId, "weapon found:", weapon !== undefined, "model:", weapon?.model);
	if (weapon !== undefined) setupWeaponLoadout(e, item, weapon);
}

export function setupEvilWilly(config: EvilWillyConfig = DEFAULT_CONFIG) {
	let model: Model;
	if (template === undefined) {
		model = Workspace.Characters.EvilWilly as Model;
		template = model.Clone();
	} else {
		model = template.Clone();
		model.Name = "EvilWilly";
		model.Parent = Workspace.Characters;
	}

	const entity = world.entity();
	ref.set(model, entity);
	model.AddTag("Enemy");

	const humanoid = model.FindFirstChildOfClass("Humanoid")!;
	humanoid.BreakJointsOnDeath = false;

	lockAccessoryHitboxes(model);

	const hrp = model.FindFirstChild("HumanoidRootPart") as BasePart;
	world.set(entity, Components.Transform, hrp.CFrame);
	world.set(entity, Components.Basepart, hrp);
	world.set(entity, Components.NeckJoint, model.FindFirstChild("Torso")?.FindFirstChild("Neck") as Motor6D);
	world.set(entity, Components.RootJoint, hrp.FindFirstChild("RootJoint") as Motor6D);
	world.set(entity, Components.Humanoid, humanoid);
	world.set(entity, Components.Animator, model.FindFirstChild("Humanoid")?.FindFirstChild("Animator") as Animator);
	world.set(entity, Components.Health, { current: config.health.current, max: config.health.max });
	world.set(entity, Components.Difficulty, config.difficulty);
	equipNpcWeapon(entity, config.weaponId);

	for (const component of config.components) world.add(entity, component);
	return model;
}
