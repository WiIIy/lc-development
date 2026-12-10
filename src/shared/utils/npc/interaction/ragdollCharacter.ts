//src/shared/utils/npc/interaction/ragdollCharacter.ts
import Make from "@rbxts/make";
import { promiseR6 } from "@rbxts/promise-character";
import { ANIMATION_IDS } from "shared/data/assetid/animationIDs";
import { INTERACTABLE_CHARACTERS } from "shared/data/world/npcs";
import { AnimationUtils } from "../../visual/animationUtil";

const noCollide = (a: BasePart, b: BasePart) => Make("NoCollisionConstraint", { Part0: a, Part1: b, Parent: a });

const REQUIRED_ATTACHMENTS: ReadonlyArray<{ partName: string; attachmentName: string }> = [
	{ partName: "Left Arm", attachmentName: "LeftGripAttachment" },
	{ partName: "Right Arm", attachmentName: "RightGripAttachment" },
	{ partName: "Left Leg", attachmentName: "LeftFootAttachment" },
	{ partName: "Right Leg", attachmentName: "RightFootAttachment" },
	{ partName: "HumanoidRootPart", attachmentName: "RootAttachment" },
];

function ensureRequiredAttachments(model: Model) {
	for (const { partName, attachmentName } of REQUIRED_ATTACHMENTS) {
		const part = model.FindFirstChild(partName);
		if (part && part.IsA("BasePart") && !part.FindFirstChild(attachmentName)) {
			Make("Attachment", {
				Name: attachmentName,
				Parent: part,
			});
		}
	}
}

function ensureHumanoidDescription(model: Model) {
	const humanoid = model.FindFirstChildOfClass("Humanoid");
	if (humanoid && !humanoid.FindFirstChildOfClass("HumanoidDescription")) {
		Make("HumanoidDescription", {
			Parent: humanoid,
		});
	}
}

export async function ragdollCharacter(model: Model) {
	const accessoryParts: BasePart[] = [];

	ensureRequiredAttachments(model);
	ensureHumanoidDescription(model);
	const rigR6 = await promiseR6(model);

	if (rigR6.Torso.FindFirstChildWhichIsA("WeldConstraint")){
		const a = rigR6.Torso.FindFirstChildWhichIsA("WeldConstraint")?.Destroy();
	}

	const upperBodyParts: BasePart[] = [rigR6.Torso, rigR6.Head, rigR6["Right Arm"], rigR6["Left Arm"]];
	// rigR6.FindFirstChild("Right Arm Collide Part")?.Destroy();
	// rigR6.FindFirstChild("Left Arm Collide Part")?.Destroy();

	const waistCenterAttachment = rigR6.Torso.WaistCenterAttachment;
	rigR6.Humanoid.PlatformStand = true;
	rigR6.Humanoid.ChangeState("Physics");

	const waistRightAttachment = waistCenterAttachment.Clone();
	waistRightAttachment.Name = "WaistRightAttachment";
	waistRightAttachment.Position = new Vector3(0.5, -1, 0);
	waistRightAttachment.Parent = rigR6.Torso;

	const waistLeftAttachment = waistCenterAttachment.Clone();
	waistLeftAttachment.Name = "WaistLeftAttachment";
	waistLeftAttachment.Position = new Vector3(-0.5, -1, 0);
	waistLeftAttachment.Parent = rigR6.Torso;

	const leftFootAttachment = rigR6["Left Leg"].LeftFootAttachment;
	const leftThighAttachment = leftFootAttachment.Clone();
	leftThighAttachment.Name = "LeftThighAttachment";
	leftThighAttachment.Parent = rigR6["Left Leg"];
	leftThighAttachment.Position = new Vector3(0, 1, 0);

	const rightFootAttachment = rigR6["Right Leg"].RightFootAttachment;
	const rightThighAttachment = rightFootAttachment.Clone();
	rightThighAttachment.Name = "RightThighAttachment";
	rightThighAttachment.Parent = rigR6["Right Leg"];
	rightThighAttachment.Position = new Vector3(0, 1, 0);

	const faceCenterAttachment = rigR6.Head.FaceCenterAttachment;
	const headBottomAttachment = faceCenterAttachment.Clone();
	headBottomAttachment.Name = "HeadBottomAttachment";
	headBottomAttachment.Parent = rigR6.Head;
	headBottomAttachment.Position = new Vector3(0, -0.5, 0);

	model.GetChildren().forEach((child) => {
		if (child.IsA("BasePart")) {
			child.CanCollide = true;
		}
	});

	const waist2rleg = Make("BallSocketConstraint", {
		Enabled: true,
		Attachment0: waistRightAttachment,
		Attachment1: rightThighAttachment,
		Parent: rigR6.Torso,

		LimitsEnabled: true,
		UpperAngle: 45,

		TwistLimitsEnabled: true,
		TwistLowerAngle: -30,
		TwistUpperAngle: 30,
	});
	const waist2lleg = Make("BallSocketConstraint", {
		Enabled: true,
		Attachment0: waistLeftAttachment,
		Attachment1: leftThighAttachment,
		Parent: rigR6.Torso,

		LimitsEnabled: true,
		UpperAngle: 45,

		TwistLimitsEnabled: true,
		TwistLowerAngle: -30,
		TwistUpperAngle: 30,
	});

	const torso2rarm = Make("BallSocketConstraint", {
		Enabled: true,
		Attachment0: rigR6.Torso.RightCollarAttachment,
		Attachment1: rigR6["Right Arm"].RightShoulderAttachment,
		Parent: rigR6.Torso,

		LimitsEnabled: true,
		UpperAngle: 80, // was 100
		Restitution: 0, // no bounce

		TwistLimitsEnabled: true,
		TwistLowerAngle: -45,
		TwistUpperAngle: 45,
	});
	const torso2larm = Make("BallSocketConstraint", {
		Enabled: true,
		Attachment0: rigR6.Torso.LeftCollarAttachment,
		Attachment1: rigR6["Left Arm"].LeftShoulderAttachment,
		Parent: rigR6.Torso,

		LimitsEnabled: true,
		UpperAngle: 80, // was 100
		Restitution: 0, // no bounce

		TwistLimitsEnabled: true,
		TwistLowerAngle: -45,
		TwistUpperAngle: 45,
	});
	const torso2head = Make("BallSocketConstraint", {
		Enabled: true,
		Attachment0: rigR6.Torso.NeckAttachment,
		Attachment1: headBottomAttachment,
		Parent: rigR6.Torso,

		LimitsEnabled: true,
		UpperAngle: 38,

		TwistLimitsEnabled: true,
		TwistLowerAngle: -30,
		TwistUpperAngle: 30,
	});

	noCollide(rigR6["Right Arm"], rigR6.Torso);
	noCollide(rigR6["Left Arm"], rigR6.Torso);
	noCollide(rigR6["Right Leg"], rigR6.Torso);
	noCollide(rigR6["Left Leg"], rigR6.Torso);
	noCollide(rigR6.Head, rigR6.Torso);
	noCollide(rigR6["Right Leg"], rigR6["Left Leg"]);
	noCollide(rigR6["Right Arm"], rigR6["Left Arm"]);

	model.GetDescendants().forEach((descendant) => {
		if (descendant.IsA("Motor6D")) {
			descendant.Enabled = false;
			return;
		}
		if (descendant.Name === "HumanoidRootPart" && descendant.IsA("BasePart")) {
			descendant.CanCollide = false;
			return;
		}
		if (descendant.IsA("BasePart") && descendant.FindFirstAncestorOfClass("Accessory")) {
			descendant.CanCollide = true;
			accessoryParts.push(descendant);
			return;
		}
	});

	//accessory doesnt collide with self
	for (const part of accessoryParts) {
		for (const upperPart of upperBodyParts) {
			noCollide(part, upperPart);
		}
	}

	//accessory doesnt collide with each other
	for (let i = 0; i < accessoryParts.size(); i++) {
		const partA = accessoryParts[i];
		for (const upperPart of upperBodyParts) {
			noCollide(partA, upperPart);
		}
		for (let j = i + 1; j < accessoryParts.size(); j++) {
			noCollide(partA, accessoryParts[j]);
		}
	}

	//disable interaction cause they are DEAD
	if (model.GetAttribute("dialogue") !== undefined) {
		model.SetAttribute("dialogue", undefined);
	}
	if (INTERACTABLE_CHARACTERS.includes(model.Name)) {
		model.Name = model.Name + "dead";
	}

	// print("ragdoll done");
	AnimationUtils.preloadAnimations(model, [ANIMATION_IDS.noitem.carried]);
	model.SetAttribute("ragdolled", true);
}
