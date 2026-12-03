// src/shared/utils/ecs/setupFriendlyWilly.ts
import { Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import Components from "shared/components";
import world from "shared/world";
import { initMedicalStats } from "shared/utils/medical/medicalStats";
import { server } from "shared/network";
import Replecs from "@rbxts/replecs";
import { Entity, Id, Name, TagDiscriminator } from "@rbxts/jecs";

export const FRIENDLY_WILLY_NAME = "FriendlyWilly";

/** Server-side. Mirrors setupEvilWilly's base components, then adds the medical set. No combat/ai components. */
export function setupFriendlyWilly(overrides: MedicalOverrides = {}): Model | undefined {
	const model = Workspace.WaitForChild(FRIENDLY_WILLY_NAME, 10) as Model | undefined;
	if (model === undefined) {
		warn(`[setupFriendlyWilly] Workspace.${FRIENDLY_WILLY_NAME} not found after 10s, medical dummy disabled`);
		return undefined;
	}
	const hrp = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const humanoid = model.FindFirstChildOfClass("Humanoid");
	if (hrp === undefined || humanoid === undefined) {
		warn(`[setupFriendlyWilly] ${model.GetFullName()} needs a HumanoidRootPart and a Humanoid`);
		return undefined;
	}

	const entity = world.entity();
	ref.set(model, entity); // set before anything that looks the entity up by model
	server.set_networked(entity);
	server.set_reliable(entity, Components.Ally);
	server.set_reliable(entity, Components.Health);
	server.set_reliable(entity, Components.ActiveStatusEffects);

	task.delay(1, () => {
		world.set(entity, Name, model.Name);
		world.set(entity, Components.Model, model);
		world.set(entity, Components.Transform, hrp.CFrame); // TransformSystem keeps it following the basepart
		world.set(entity, Components.Basepart, hrp);
		world.set(entity, Components.Humanoid, humanoid);
		world.set(entity, Components.Ally, {
			displayName: "FriendlyWilly",
			subtitle: "Ally",
			highlightColor: new Color3(0.43, 0.24, 0.13),
		});
	});
	const animator = humanoid.FindFirstChildOfClass("Animator");
	if (animator !== undefined) world.set(entity, Components.Animator, animator);

	initMedicalStats(entity, overrides); // health, blood pressure/volume, saturation, stats, regen
	return model;
}
