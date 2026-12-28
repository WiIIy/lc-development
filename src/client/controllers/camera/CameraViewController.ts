// src/client/controllers/CameraViewController.ts
import { Controller, OnRender, OnStart } from "@flamework/core";
import { subscribe } from "@rbxts/charm";
import { ContextActionService, Lighting, Players, UserInputService, Workspace } from "@rbxts/services";
import { beingTreatedBy, cameraViewAtom, isThirdPerson, medicalViewActive } from "client/clientAtoms";
import { closeCameras, cycleCamera, cameraOpenedAt } from "client/clientutils/camera/cameraActions";
import { clearAim } from "client/clientutils/guns/aimState";
import { hideUnhideAccessories } from "client/clientutils/visual/hideUnhideAccessories";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";
import { PAN_ATTRIBUTE, TABLET_NAME } from "shared/data/camera/cameraData";

const colorBoolean = false; // true = normal color, false = black and white
const CAMERA_FOV = 70;
const SINK = "CameraSinkMovement";
const SINK_KEYS = [Enum.KeyCode.W, Enum.KeyCode.A, Enum.KeyCode.S, Enum.KeyCode.D, Enum.KeyCode.Space];

@Controller({})
export class CameraViewController implements OnStart, OnRender {
	private active = false;
	private prevFov = 90;
	private anchored?: BasePart;
	private filter?: ColorCorrectionEffect;
	private gameRootWasEnabled = true;

	private shownPan = 0;
	private shownPart?: BasePart;

	onStart(): void {
		subscribe(cameraViewAtom, (view) => {
			const on = view !== undefined;
			if (on === this.active) return; // only switched cameras
			this.active = on;
			if (on) this.enter();
			else this.exit();
		});

		UserInputService.InputBegan.Connect((input, gp) => {
			// not while typing in chat
			if (gp || UserInputService.GetFocusedTextBox() !== undefined) return;
			if (cameraViewAtom() === undefined || os.clock() - cameraOpenedAt() < 0.2) return;

			if (input.KeyCode === Enum.KeyCode.Q) cycleCamera(-1);
			else if (input.KeyCode === Enum.KeyCode.E) cycleCamera(1);
			// deferred so InputController still sees us as "in camera" and ignores this X press
			else if (input.KeyCode === Enum.KeyCode.X) task.defer(closeCameras);
		});

		Players.LocalPlayer.CharacterRemoving.Connect(() => closeCameras());
	}

	onRender(dt: number): void {
		const view = cameraViewAtom();
		if (view === undefined) return;
		if (this.shouldClose()) return closeCameras();

		const part = view.current;
		const cam = Workspace.CurrentCamera!;
		cam.CameraType = Enum.CameraType.Scriptable;
		// just in front of the Front face, so the part itself never blocks the view
		const pan = (part.GetAttribute(PAN_ATTRIBUTE) as number | undefined) ?? 0;
		if (part !== this.shownPart) {
			this.shownPart = part;
			this.shownPan = pan; // snap when switching cameras
		} else {
			this.shownPan += (pan - this.shownPan) * (1 - math.exp(-12 * dt));
		}

		const front = part.CFrame.mul(new CFrame(0, 0, -part.Size.Z / 2 - 0.05)).Position;
		// yaw around world up, so a downward-angled camera doesn't roll its horizon
		cam.CFrame = new CFrame(front)
			.mul(CFrame.Angles(0, -math.rad(this.shownPan), 0))
			.mul(part.CFrame.Rotation);
		cam.FieldOfView = CAMERA_FOV;
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
		UserInputService.MouseIconEnabled = true;
	}

	private shouldClose(): boolean {
		const view = cameraViewAtom()!;
		if (view.current.Parent === undefined) return true;
		if (medicalViewActive() || beingTreatedBy() !== undefined) return true;

		const char = Players.LocalPlayer.Character;
		const hum = char?.FindFirstChildOfClass("Humanoid");
		if (char === undefined || hum === undefined || hum.Health <= 0) return true;

		return view.source === "tablet" && InventoryStore.getHotbarItemName() !== TABLET_NAME;
	}

	private enter() {
		const cam = Workspace.CurrentCamera!;
		this.prevFov = cam.FieldOfView;
		clearAim();
		hideUnhideAccessories(false); // you should see your own body on the feed

		const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root !== undefined && !root.Anchored) {
			root.AssemblyLinearVelocity = Vector3.zero;
			root.Anchored = true;
			this.anchored = root;
		}
		ContextActionService.BindActionAtPriority(SINK, () => Enum.ContextActionResult.Sink, false, 3000, ...SINK_KEYS);

		const gameRoot = this.gameRoot();
		if (gameRoot) {
			this.gameRootWasEnabled = gameRoot.Enabled;
			gameRoot.Enabled = false;
		}

		if (!colorBoolean) {
			const filter = new Instance("ColorCorrectionEffect");
			filter.Name = "CameraFeedFilter";
			filter.Saturation = -1;
			filter.Contrast = 0.1;
			filter.Parent = Lighting;
			this.filter = filter;
		}
	}

	private exit() {
		this.filter?.Destroy();
		this.filter = undefined;

		this.shownPart = undefined;

		const gameRoot = this.gameRoot();
		if (gameRoot) gameRoot.Enabled = this.gameRootWasEnabled;

		ContextActionService.UnbindAction(SINK);
		if (this.anchored) this.anchored.Anchored = false;
		this.anchored = undefined;

		// another system owns the camera and mouse now
		if (medicalViewActive() || beingTreatedBy() !== undefined) return;

		const cam = Workspace.CurrentCamera!;
		cam.FieldOfView = this.prevFov;
		cam.CameraType = isThirdPerson() ? Enum.CameraType.Custom : Enum.CameraType.Scriptable;
		UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter;
		UserInputService.MouseIconEnabled = getMouseIconEnabled();
		hideUnhideAccessories(!isThirdPerson());
	}

	private gameRoot() {
		return Players.LocalPlayer.FindFirstChild("PlayerGui")?.FindFirstChild("GameRoot") as ScreenGui | undefined;
	}
}
