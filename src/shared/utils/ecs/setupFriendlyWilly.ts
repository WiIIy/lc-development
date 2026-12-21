// src/shared/utils/ecs/setupFriendlyWilly.ts
import { Players, Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import Components from "shared/components";
import world from "shared/world";
import { initMedicalStats } from "shared/utils/medical/medicalStats";
import { server } from "shared/network";
import Replecs from "@rbxts/replecs";
import { Entity, Id, Name, pair, TagDiscriminator } from "@rbxts/jecs";
import { ragdollCharacter } from "../npc/interaction/ragdollCharacter";
import { lockAccessoryHitboxes } from "../combat/fire/hitbox";

export const FRIENDLY_WILLY_NAME = "FriendlyWilly";
let template: Model | undefined; // pristine copy, taken before anything mutates/destroys it

/** Server-side. Mirrors setupEvilWilly's base components, then adds the medical set. No combat/ai components. */
export function setupFriendlyWilly(overrides: MedicalOverrides = {}): Model | undefined {
	let model: Model | undefined;
	if (template === undefined) {
		model = Workspace.Characters.FindFirstChild(FRIENDLY_WILLY_NAME) as Model | undefined;
		if (model === undefined) {
			warn(`[setupFriendlyWilly] Workspace.Characters.${FRIENDLY_WILLY_NAME} not found, medical dummy disabled`);
			return undefined;
		}
		template = model.Clone();
	} else {
		model = template.Clone();
		model.Name = FRIENDLY_WILLY_NAME;
		model.Parent = Workspace.Characters;
	}

	if (model === undefined) {
		warn(
			`[setupFriendlyWilly] Workspace.Characters.${FRIENDLY_WILLY_NAME} not found after 10s, medical dummy disabled`,
		);
		return undefined;
	}
	const hrp = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	model.PrimaryPart = hrp;
	lockAccessoryHitboxes(model);
	const humanoid = model.FindFirstChildOfClass("Humanoid");
	if (hrp === undefined || humanoid === undefined) {
		warn(`[setupFriendlyWilly] ${model.GetFullName()} needs a HumanoidRootPart and a Humanoid`);
		return undefined;
	}

	humanoid.BreakJointsOnDeath = false; // keep the joints so the ragdoll can take over

	humanoid.Died.Once(() => {
		if (!world.contains(entity)) return;
		world.add(entity, Components.Dead);
		ragdollCharacter(model as Parameters<typeof ragdollCharacter>[0]);

		// let other systems see Dead first, then wipe everything
		task.delay(0.5, () => {
			if (!world.contains(entity)) return;
			ref.delete(model);
			world.delete(entity);
		});
	});

	const entity = ref(model); // set before anything that looks the entity up by model
	server.set_networked(entity);
	server.set_reliable(entity, Components.Ally);
	server.set_reliable(entity, Components.Health);
	server.set_reliable(entity, Components.ActiveStatusEffects);

	server.set_reliable(entity, Components.BloodPressure);
	server.set_reliable(entity, Components.BloodVolume);
	server.set_reliable(entity, Components.Saturation);
	server.set_reliable(entity, Components.HealthRegenRate);

	if (!world.contains(entity) || humanoid.Health <= 0) return;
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
