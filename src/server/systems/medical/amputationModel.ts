// A clothed copy of a body with no accessories. Severed limbs stay parented here, so they keep
// the owner's shirt / pants / colors no matter what happens to the owner.
import { Workspace } from "@rbxts/services";
import { AMPUTATION_MODEL, AMPUTATION_STASIS } from "shared/data/medical/amputationModelData";

const BODY = ["HumanoidRootPart", "Torso", "Head", "Right Arm", "Left Arm", "Right Leg", "Left Leg"];

function folder(parent: Instance, name: string): Instance {
	const found = parent.FindFirstChild(name);
	if (found !== undefined) return found;
	const made = new Instance("Folder");
	made.Name = name;
	made.Parent = parent;
	return made;
}

export function buildAmputationModel(source: Model): Model {
	const model = new Instance("Model");
	model.Name = source.Name;
	model.SetAttribute(AMPUTATION_MODEL, true);
	model.ModelStreamingMode = Enum.ModelStreamingMode.Persistent;

	for (const name of BODY) {
		const original = source.FindFirstChild(name);
		if (!original?.IsA("BasePart")) continue;
		const part = original.Clone();
		for (const d of part.GetDescendants()) {
			if (
				d.IsA("JointInstance") ||
				d.IsA("WeldConstraint") ||
				d.IsA("Constraint") ||
				d.IsA("Sound") ||
				d.IsA("ParticleEmitter") ||
				d.IsA("Light") ||
				d.IsA("ObjectValue")
			)
				d.Destroy();
			else if (d.IsA("Decal")) d.Transparency = 1; // the face
		}
		part.Transparency = 1;
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CFrame = AMPUTATION_STASIS;
		part.Parent = model;
	}

	const humanoid = new Instance("Humanoid");
	humanoid.RequiresNeck = false;
	humanoid.BreakJointsOnDeath = false;
	humanoid.EvaluateStateMachine = false;
	humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None;
	humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff;
	humanoid.Parent = model;

	for (const c of source.GetChildren()) {
		if (c.IsA("Clothing") || c.IsA("ShirtGraphic") || c.IsA("BodyColors") || c.IsA("CharacterMesh")) {
			c.Clone().Parent = model;
		}
	}

	model.Parent = folder(folder(Workspace, "Containers"), "AmputationModels");
	return model;
}