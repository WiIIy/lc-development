// src/client/clientutils/skills/hookVisuals.ts
import { Players, RunService, TweenService, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { HOOK } from "shared/data/skills/hookConfig";
import { skillAttribute } from "shared/data/skills/skillRegistry";
import { onHarpoonOut, onHarpoonBack } from "shared/utils/skills/hook/harpoonAnims";
import { stopSelfPull } from "shared/utils/skills/hook/selfPull";
import { limbOf } from "shared/utils/medical/limbs";

type Visual = { destroy: () => void; retract: (time: number, done: () => void) => void };
const active = new Map<number, Visual>();

function stop(userId: number) {
	active.get(userId)?.destroy();
	active.delete(userId);
}

function anchorPart(position: Vector3) {
	const part = new Instance("Part");
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Transparency = 1;
	part.Size = Vector3.one.mul(0.1);
	part.Position = position;
	part.Parent = Workspace.CurrentCamera;
	return part;
}

export function setupHookVisuals() {
	RemoteEvents.hookStart.connect((userId, target, offset, travel, side) => {
		stop(userId);
		const player = Players.GetPlayerByUserId(userId);
		const character = player?.Character;
		if (character === undefined || target === undefined) return;

		const findArm = () =>
			limbOf(character, `${side} Arm`) ?? (character.FindFirstChild("Torso") as BasePart | undefined);
		let arm = findArm()!;
		if (arm === undefined) return;
		if (player === Players.LocalPlayer && player.GetAttribute(skillAttribute("Harpoon")) === true) onHarpoonOut();

		const hand = () => arm.CFrame.PointToWorldSpace(new Vector3(0, -1, 0));
		const from = anchorPart(hand());
		const to = anchorPart(hand());
		const a0 = new Instance("Attachment");
		a0.Parent = from;
		const a1 = new Instance("Attachment");
		a1.Parent = to;
		const beam = new Instance("Beam");
		beam.Attachment0 = a0;
		beam.Attachment1 = a1;
		beam.FaceCamera = true;
		beam.Width0 = 0.12;
		beam.Width1 = 0.12;
		beam.Color = new ColorSequence(new Color3(0.08, 0.08, 0.08));
		beam.Parent = from;

		let started = os.clock();
		let back: { from: Vector3; time: number; done: () => void } | undefined;
		const connection = RunService.RenderStepped.Connect(() => {
			arm = findArm() ?? arm; // cut mid-hook
			if (arm.Parent === undefined) return stop(userId);
			from.Position = hand();
			if (back !== undefined) {
				const alpha = math.clamp((os.clock() - started) / back.time, 0, 1);
				const eased = TweenService.GetValue(alpha, Enum.EasingStyle.Cubic, HOOK.Harpoon.returnEasing);
				to.Position = back.from.Lerp(from.Position, eased);
				if (alpha >= 1) back.done();
				return;
			}
			if (target.Parent === undefined) return; // item was just collected, wait for hookStop
			const alpha = math.clamp((os.clock() - started) / math.max(travel, 0.01), 0, 1);
			to.Position = from.Position.Lerp(target.CFrame.PointToWorldSpace(offset), alpha);
		});

		active.set(userId, {
			destroy: () => {
				connection.Disconnect();
				from.Destroy();
				to.Destroy();
			},
			retract: (time, done) => {
				started = os.clock();
				back = { from: to.Position, time, done };
			},
		});
	});

	RemoteEvents.hookStop.connect((userId, retract, caught) => {
		const mine = userId === Players.LocalPlayer.UserId;
		if (mine) stopSelfPull();
		const finish = () => {
			stop(userId);
			if (mine) onHarpoonBack(caught);
		};
		const visual = active.get(userId);
		if (visual === undefined || retract <= 0) return finish();
		visual.retract(retract, finish);
	});
}