// src/client/clientutils/medical/TourniquetTool.ts
// aim (bar follows the mouse) -> click to put it on -> drag either end of the windlass to tighten
import { UserInputService, Workspace } from "@rbxts/services";
import { tourniquetBusyAtom, tourniquetSpinAtom } from "client/clientAtoms";
import { RemoteEvents } from "client/network";
import { TOURNIQUET_TIGHTEN_LAPS, TOURNIQUET_Y_LIMIT } from "shared/data/medical/woundRules";
import { limbParts } from "shared/utils/medical/limbs";

const LIMBS = ["Right Arm", "Left Arm", "Right Leg", "Left Leg"];
export const WINDLASS_SIZE = new Vector2(220, 40); // px
export const WINDLASS_GRIP = 0.3; // fraction of the bar, at each end, that can be grabbed
const DEAD_ZONE = 15; // px around the center, where the angle is too jumpy to count

export class TourniquetTool {
	private bar?: BoxHandleAdornment;
	private limb?: BasePart;
	private y = 0;
	private placed = false;
	private angle = 0; // how the bar is drawn, radians, clockwise positive
	private total = 0; // net spin: clockwise adds, counter-clockwise subtracts
	private last?: number; // mouse angle last frame, only set while dragging
	private pin = Vector2.zero; // screen position of the bar, fixed once placed

	
	start() {
		this.reset();
		tourniquetBusyAtom(true);
	}

	public isPlaced(){
		return this.placed;
	}

	reset() {
		this.bar?.Destroy();
		this.bar = undefined;
		this.limb = undefined;
		this.placed = false;
		this.angle = 0;
		this.total = 0;
		this.last = undefined;
		tourniquetSpinAtom(undefined);
		tourniquetBusyAtom(false);
	}

	click() {
		if (this.placed) return this.grab(UserInputService.GetMouseLocation());
		if (this.limb === undefined || this.bar === undefined) return;
		this.placed = true;
		this.pin = this.center(Workspace.CurrentCamera!);
		this.bar.Color3 = Color3.fromRGB(20, 20, 20);
		this.bar.Transparency = 0;
	}

	step(character: Model, mouse: Vector2) {
		if (!tourniquetBusyAtom()) {
			if (this.bar !== undefined) this.reset(); // Cancel button
			return;
		}
		const cam = Workspace.CurrentCamera!;
		if (!this.placed) return this.aim(cam, character, mouse);

		const center = this.pin;
		if (this.last !== undefined) this.drag(mouse.sub(center));

		const turns = math.floor(math.abs(this.total) / (2 * math.pi));
		tourniquetSpinAtom({ x: center.X, y: center.Y, angle: this.angle, turns, goal: TOURNIQUET_TIGHTEN_LAPS });

		if (turns >= TOURNIQUET_TIGHTEN_LAPS) {
			RemoteEvents.requestTourniquet.fire(this.limb!.Name, this.y);
			this.reset();
		}
	}

	private center(cam: Camera) {
		const [screen] = cam.WorldToViewportPoint(this.limb!.CFrame.PointToWorldSpace(new Vector3(0, this.y, 0)));
		return new Vector2(screen.X, screen.Y);
	}

	/** starts a drag if the press landed on either end of the bar, at its current rotation */
	private grab(mouse: Vector2) {
		const d = mouse.sub(this.pin);
		const along = d.X * math.cos(this.angle) + d.Y * math.sin(this.angle);
		const across = -d.X * math.sin(this.angle) + d.Y * math.cos(this.angle);
		const half = WINDLASS_SIZE.X / 2;
		const inner = half - WINDLASS_SIZE.X * WINDLASS_GRIP;
		if (math.abs(along) < inner || math.abs(along) > half || math.abs(across) > WINDLASS_SIZE.Y / 2) return;
		this.last = math.atan2(d.Y, d.X);
	}

	private drag(d: Vector2) {
		if (!UserInputService.IsMouseButtonPressed(Enum.UserInputType.MouseButton1)) {
			this.last = undefined; // let go: progress stays
			return;
		}
		if (d.Magnitude < DEAD_ZONE) return;
		const a = math.atan2(d.Y, d.X);
		const delta = ((a - this.last! + math.pi) % (2 * math.pi)) - math.pi;
		this.angle += delta;
		this.total += delta;
		this.last = a;
	}

	private aim(cam: Camera, character: Model, mouse: Vector2) {
		const ray = cam.ViewportPointToRay(mouse.X, mouse.Y);
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Include;
		
		const parts: Instance[] = [];
		for (const name of LIMBS) {
			const part = character.FindFirstChild(name);
			if (part !== undefined) parts.push(part);
		}
		params.FilterDescendantsInstances = limbParts(character);
		const hit = Workspace.Raycast(ray.Origin, ray.Direction.mul(200), params);
		if (hit === undefined) {
			this.limb = undefined;
			if (this.bar) this.bar.Visible = false;
			return;
		}
		const limb = hit.Instance as BasePart;
		this.limb = limb;
		this.y = math.clamp(limb.CFrame.PointToObjectSpace(hit.Position).Y, -TOURNIQUET_Y_LIMIT, TOURNIQUET_Y_LIMIT);
		if (this.bar === undefined) {
			this.bar = new Instance("BoxHandleAdornment");
			this.bar.Color3 = new Color3(1, 1, 1);
			this.bar.Transparency = 0.4;
			this.bar.Size = new Vector3(1.12, 0.18, 1.12);
		}
		this.bar.Adornee = limb;
		this.bar.CFrame = new CFrame(0, this.y, 0);
		this.bar.Parent = limb;
		this.bar.Visible = true;
	}
}