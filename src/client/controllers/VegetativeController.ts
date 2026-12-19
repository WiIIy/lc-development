import { Controller, OnRender } from "@flamework/core";
import { ContextActionService, Players } from "@rbxts/services";

const SINK = [Enum.KeyCode.W, Enum.KeyCode.A, Enum.KeyCode.S, Enum.KeyCode.D, Enum.KeyCode.Space];
const TURN_SPEED = math.rad(90);

@Controller({})
export class VegetativeController implements OnRender {
	private active = false;
	private nextMove = 0;
	private nextTurn = 0;
	private turnLeft = 0;
	private dir = Vector3.zero;

	onRender(dt: number) {
		const char = Players.LocalPlayer.Character;
		const hum = char?.FindFirstChildOfClass("Humanoid");
		const root = char?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const on = char?.GetAttribute("Vegetative") === true && hum !== undefined && root !== undefined;
		if (on !== this.active) {
			this.active = on;
			if (on) ContextActionService.BindActionAtPriority("VegetativeSink", () => Enum.ContextActionResult.Sink, false, 3000, ...SINK);
			else ContextActionService.UnbindAction("VegetativeSink");
		}
		if (!on || hum === undefined || root === undefined) return;

		// someone is leading you by the hand: follow them, stop 3 studs behind
		const guideId = char!.GetAttribute("GuidedBy");
		const guideRoot = typeIs(guideId, "number") ? Players.GetPlayerByUserId(guideId)?.Character?.PrimaryPart : undefined;
		if (guideRoot !== undefined) {
			const d = guideRoot.Position.sub(root.Position);
			const flat = new Vector3(d.X, 0, d.Z);
			hum.Move(flat.Magnitude > 3 ? flat.Unit : Vector3.zero, false);
			return;
		}

		const now = os.clock();
		if (now >= this.nextMove) {
			this.nextMove = now + 1 + math.random() * 2.5;
			if (math.random() < 0.35) this.dir = Vector3.zero; // sometimes just stand
			else { const a = math.random() * math.pi * 2; this.dir = new Vector3(math.cos(a), 0, math.sin(a)); }
		}
		hum.Move(this.dir, false);

		if (now >= this.nextTurn) { // occasional turn in place
			this.nextTurn = now + 4 + math.random() * 6;
			this.turnLeft = (math.random() - 0.5) * 2 * math.rad(150);
		}
		const step = math.clamp(this.turnLeft, -TURN_SPEED * dt, TURN_SPEED * dt);
		this.turnLeft -= step;
		root.CFrame = root.CFrame.mul(CFrame.Angles(0, step, 0));
	}
}