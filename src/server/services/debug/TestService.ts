//src/server/services/debug/TestService.ts
import { Service, OnStart } from "@flamework/core";
import { Players } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import { activeArmOf } from "shared/data/items/weldItems";
import { LIMB_OWNER } from "shared/utils/medical/limbOwner";
import { limbOf } from "shared/utils/medical/limbs";

const entityOf = (m: Model) => ref.find(Players.GetPlayerFromCharacter(m) ?? m);

@Service({})
export class TestService implements OnStart {
	onStart(): void {
		RemoteEvents.switchLeftArm.connect((player, target) => {
			const char = player.Character;
			if (char === undefined || !typeIs(target, "Instance") || !target.IsA("Model") || target === char) return;
			if (entityOf(target) === undefined) return;
			if (char.GetPivot().Position.sub(target.GetPivot().Position).Magnitude > 10) return;
			this.switchLeftArm(char, target);
		});
	}

	private weldLeftArm(torso: BasePart, arm: BasePart) {
		torso.FindFirstChild("Left Shoulder")?.Destroy();

		arm.Anchored = false;
		const motor = new Instance("Motor6D");
		motor.Name = "Left Shoulder";
		motor.Part0 = torso;
		motor.Part1 = arm;
		motor.C0 = new CFrame(-1, 0.5, 0).mul(CFrame.Angles(0, math.rad(-90), 0));
		motor.C1 = new CFrame(0.5, 0.5, 0).mul(CFrame.Angles(0, math.rad(-90), 0));
		motor.Parent = torso;
	}

	private setOwner(arm: BasePart, owner: Model) {
		let tag = arm.FindFirstChild(LIMB_OWNER) as ObjectValue | undefined;
		if (tag === undefined) {
			tag = new Instance("ObjectValue");
			tag.Name = LIMB_OWNER;
			tag.Parent = arm;
		}
		tag.Value = owner;
	}

	private ownerTagOf(arm: BasePart): Model | undefined {
		const tag = arm.FindFirstChild(LIMB_OWNER);
		return tag?.IsA("ObjectValue") && tag.Value?.IsA("Model") ? tag.Value : undefined;
	}

	private clearOwner(arm: BasePart) {
		arm.FindFirstChild(LIMB_OWNER)?.Destroy();
	}

	/** the arm actually attached to this character's torso right now */
	private currentLeftArm(model: Model): BasePart | undefined {
		const motor = model.FindFirstChild("Torso")?.FindFirstChild("Left Shoulder");
		if (motor?.IsA("Motor6D") && motor.Part1 !== undefined) return motor.Part1;
		limbOf(model, "Left Arm");
	}

	/** tag the arm with its holder, or clear the tag if it's back on its original model */
	private assignArm(arm: BasePart, holder: Model) {
		if (arm.Parent === holder) arm.FindFirstChild(LIMB_OWNER)?.Destroy();
		else this.setOwner(arm, holder);
	}

	private switchLeftArm(char: Model, target: Model) {
		const myTorso = char.FindFirstChild("Torso") as BasePart | undefined;
		const theirTorso = target.FindFirstChild("Torso") as BasePart | undefined;
		if (myTorso === undefined || theirTorso === undefined) return;

		const myArm = this.currentLeftArm(char);
		const theirArm = this.currentLeftArm(target);
		if (myArm === undefined || theirArm === undefined || myArm === theirArm) return;

		// cross-weld (default C0/C1, same order as before)
		this.weldLeftArm(myTorso, theirArm);
		this.weldLeftArm(theirTorso, myArm);

		// ownership follows the torso each arm is now attached to
		this.assignArm(theirArm, char);
		this.assignArm(myArm, target);

		this.rehomeLeftGrips(char);
		this.rehomeLeftGrips(target);
	}

	private rehomeLeftGrips(model: Model) {
		const arm = activeArmOf(model, "Left");
		if (arm === undefined) return;
		for (const child of model.GetChildren()) {
			if (!child.IsA("Model")) continue;
			const grip = child.FindFirstChild("handle")?.FindFirstChild("ItemGrip");
			if (grip?.IsA("Motor6D") && grip.Part0?.Name === "Left Arm" && grip.Part0 !== arm) {
				grip.Part0 = arm;
			}
		}
	}
}
