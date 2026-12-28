// client only: moves YOUR character (you own its physics)
import { Players, RunService } from "@rbxts/services";
import { HOOK, STOP_DISTANCE, UNHOOK_BOOST } from "shared/data/skills/hookConfig";

let cleanup: (() => void) | undefined;

export function stopSelfPull() {
	cleanup?.();
	cleanup = undefined;
}

export function startSelfPull(part: BasePart, offset: Vector3, harpoon: boolean) {
	stopSelfPull();
	const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	if (root === undefined || part.Parent === undefined) return;
	print(part.Parent)

	const rootAtt = new Instance("Attachment");
	rootAtt.Parent = root;

	if (!harpoon) {
		const anchor = new Instance("Attachment");
		anchor.Position = offset;
		anchor.Parent = part;

		const rope = new Instance("RopeConstraint");
		rope.Attachment0 = anchor;
		rope.Attachment1 = rootAtt;
		rope.Length = anchor.WorldPosition.sub(root.Position).Magnitude;
		rope.WinchEnabled = true;
		rope.WinchTarget = STOP_DISTANCE;
		rope.WinchSpeed = HOOK.GrapplingHook.selfSpeed;
		rope.WinchForce = 1e11;
		rope.Visible = false; // the beam is the visual
		rope.Parent = root;

		cleanup = () => {
			const velocity = root.AssemblyLinearVelocity;
			if (velocity.Magnitude > 1) root.AssemblyLinearVelocity = velocity.add(velocity.Unit.mul(UNHOOK_BOOST));
			rope.Destroy();
			anchor.Destroy();
			rootAtt.Destroy();
		};
		return;
	}

	const mover = new Instance("LinearVelocity");
	mover.Attachment0 = rootAtt;
	mover.RelativeTo = Enum.ActuatorRelativeTo.World;
	mover.MaxForce = 1e7;
	mover.VectorVelocity = Vector3.zero;
	mover.Parent = root;

	const started = os.clock();
	const connection = RunService.Heartbeat.Connect(() => {
		if (part.Parent === undefined) return stopSelfPull();
		const delta = part.CFrame.PointToWorldSpace(offset).sub(root.Position);
		if (delta.Magnitude <= STOP_DISTANCE + 1 || os.clock() - started > 1.2) return stopSelfPull();
		mover.VectorVelocity = delta.Unit.mul(HOOK.Harpoon.selfSpeed);
	});

	cleanup = () => {
		connection.Disconnect();
		mover.Destroy();
		rootAtt.Destroy();
		root.AssemblyLinearVelocity = root.AssemblyLinearVelocity.mul(0.25); // don't fly past
	};
}
