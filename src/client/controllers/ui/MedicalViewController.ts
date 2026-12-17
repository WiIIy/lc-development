// src/client/controllers/MedicalViewController.ts
import { Controller, OnRender, OnStart } from "@flamework/core";
import { subscribe } from "@rbxts/charm";
import Make from "@rbxts/make";
import { ContextActionService, Players, UserInputService, Workspace } from "@rbxts/services";
import { medicalViewActive, medicalSitting } from "client/clientAtoms";
import { medicalCam, handReleaseListeners, getMedicalDefaultPitch } from "client/clientutils/medicalViewState";
import { predictEquip, predictSlot } from "client/clientutils/heldItem";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { RemoteEvents } from "client/network";
import { MEDICAL_ANIMS } from "shared/data/medical/medicalAnimations";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";
import { getOriginalJointC0s } from "../visual/HeadMovementController";

// ---- camera tuning ----
const CAM_OFFSET = new Vector3(0, 1, -1); // body space, relative to the head. +Y up, +Z behind
const CAM_FOV = 90;

// ---- look zones ----
const TOP_ZONE = 0.1;
const CORNER_ZONE = 0.2;
const LOOK_FORWARD_PITCH = math.rad(-10);
const SIDE_LOOK_YAW = math.rad(30);
const HAND_LEAN_YAW = math.rad(10);
const CAM_SMOOTH = 6;

// ---- arm tuning ----
const ARM_LENGTH = 1.5; // R6: joint is 0.5 below the arm top, tip is 1.5 further down
const SHOULDER_SHIFT_MAX = 1;
const HAND_PLANE_DROP = 0.5; // hand plane sits this far below the shoulder
const ARM_SMOOTH = 14;
const HANDLE_SIZE = 44;

const HEAD_MAX_PITCH = math.rad(80);
const HEAD_MAX_YAW = math.rad(70);
const REPLICATION_RATE = 0.1;
const SINK_KEYS = [Enum.KeyCode.W, Enum.KeyCode.A, Enum.KeyCode.S, Enum.KeyCode.D];

type Joints = {
	root: BasePart;
	torso: BasePart;
	neck: Motor6D;
	right: Motor6D;
	left: Motor6D;
	origNeck: CFrame;
	origRight: CFrame;
	origLeft: CFrame;
};

type Handle = { gui: BillboardGui; frame: Frame; tip: Attachment };

@Controller({})
export class MedicalViewController implements OnStart, OnRender {
	private track?: AnimationTrack;
	private joints?: Joints;
	private activeHand?: Hand;
	private sinceSent = 0;
	private warned = new Set<string>();
	private prevFov = 90;
	private handles = new Map<Hand, Handle>();
	private connections: RBXScriptConnection[] = [];
	
	private activeButton?: Enum.UserInputType;
	private pinned = new Map<Hand, Vector3>(); // torso-space target of held arms
	private lastTarget = new Map<Hand, Vector3>(); // last world target while dragging

	// private prevWalkSpeed = 16; 
	private prevJumpPower = 50; private prevUseJumpPower = true;

	onStart(): void {
		subscribe(medicalViewActive, (active) => (active ? this.enter() : this.exit()));
		subscribe(medicalSitting, () => {
			if (medicalViewActive()) this.playPose();
		});
		Players.LocalPlayer.CharacterRemoving.Connect(() => medicalViewActive(false));
	}

	// ---------- API ----------
	beginHandDrag(hand: Hand, button: Enum.UserInputType = Enum.UserInputType.MouseButton1): boolean {
		if (!medicalViewActive()) return false;
		if (this.activeHand !== undefined && this.activeHand !== hand) return false;
		this.activeHand = hand;
		this.activeButton = button;
		if (button === Enum.UserInputType.MouseButton1) this.pinned.delete(hand); // left grab releases a hold
		const h = this.handles.get(hand);
		if (h) h.frame.BackgroundTransparency = 0.3;
		return true;
	}
	endHandDrag(pin = false) {
		const hand = this.activeHand;
		if (hand !== undefined) {
			const h = this.handles.get(hand);
			if (h) h.frame.BackgroundTransparency = 0.7;
			const last = this.lastTarget.get(hand);
			if (pin && last && this.joints) this.pinned.set(hand, this.joints.torso.CFrame.PointToObjectSpace(last));
		}
		this.activeHand = undefined;
		this.activeButton = undefined;
	}
	getActiveHand() {
		return this.activeHand;
	}

	// ---------- enter / exit ----------
	private enter() {
		const char = Players.LocalPlayer.Character;
		const root = char?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const torso = char?.FindFirstChild("Torso") as BasePart | undefined;
		if (!char || !root || !torso) return medicalViewActive(false);

		const neck = torso.FindFirstChild("Neck") as Motor6D;
		const right = torso.FindFirstChild("Right Shoulder") as Motor6D;
		const left = torso.FindFirstChild("Left Shoulder") as Motor6D;
		const orig = getOriginalJointC0s();
		this.joints = {
			root, torso, neck, right, left,
			origNeck: orig.neck ?? neck.C0,
			origRight: orig.right ?? right.C0,
			origLeft: orig.left ?? left.C0,
		};

		const hum = char.FindFirstChildOfClass("Humanoid");
		if (hum) {
			// this.prevWalkSpeed = hum.WalkSpeed;
			this.prevJumpPower = hum.JumpPower;
			this.prevUseJumpPower = hum.UseJumpPower;
			// hum.WalkSpeed = 0;
			hum.UseJumpPower = true;
			hum.JumpPower = 0;
		}
		root.AssemblyLinearVelocity = Vector3.zero;
		root.AssemblyAngularVelocity = Vector3.zero;
		root.Anchored = true;   // in enter()

		// camera
		const cam = Workspace.CurrentCamera!;
		this.prevFov = cam.FieldOfView;
		medicalCam.offset = CAM_OFFSET;
		medicalCam.fov = CAM_FOV;
		medicalCam.yaw = 0;
		medicalCam.pitch = getMedicalDefaultPitch(medicalSitting());

		// empty hands on the client too (the server does the real unequip)
		predictEquip(undefined);

		// pose first so this.track exists, then kill everything else
		this.playPose();
		const animator = char.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
		if (animator) {
			this.stopOthers(animator);
			// item idles / skills can start new tracks that key the arms
			this.connections.push(
				animator.AnimationPlayed.Connect((t) => {
					if (t !== this.track) t.Stop(0.1);
				}),
			);
		}

		UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
		UserInputService.MouseIconEnabled = true;
		ContextActionService.BindActionAtPriority(
			"MedicalSinkMovement",
			() => Enum.ContextActionResult.Sink,
			false,
			3000,
			...SINK_KEYS,
		);

		this.makeHandle("Right", char.FindFirstChild("Right Arm") as BasePart);
		this.makeHandle("Left", char.FindFirstChild("Left Arm") as BasePart);

		this.connections.push(
			UserInputService.InputEnded.Connect((inp) => {
				const hand = this.activeHand;
				if (hand === undefined || inp.UserInputType !== this.activeButton) return;
				const pos = UserInputService.GetMouseLocation();
				for (const l of handReleaseListeners) l(hand, pos);
				this.endHandDrag(inp.UserInputType === Enum.UserInputType.MouseButton2);
			}),
		);

		this.activeHand = undefined;
		RemoteEvents.setMedicalView.fire(true, medicalSitting());
	}

	private exit() {
		this.track?.Stop(0.2);
		this.track = undefined;
		this.activeHand = undefined;
		this.joints = undefined;
		for (const c of this.connections) c.Disconnect();
		this.connections.clear();
		for (const [, h] of this.handles) {
			h.gui.Destroy();
			h.tip.Destroy();
		}
		this.handles.clear();

		this.pinned.clear();
		this.lastTarget.clear();
		this.activeButton = undefined;

		const hum = Players.LocalPlayer.Character?.FindFirstChildOfClass("Humanoid");
		if (hum) {
			// hum.WalkSpeed = this.prevWalkSpeed;
			hum.UseJumpPower = this.prevUseJumpPower;
			hum.JumpPower = this.prevJumpPower;
		}

		const char = Players.LocalPlayer.Character;
		const root = char?.FindFirstChild("HumanoidRootPart") as BasePart;
		root.Anchored = false;   // in enter()

		ContextActionService.UnbindAction("MedicalSinkMovement");
		UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter;
		UserInputService.MouseIconEnabled = getMouseIconEnabled();
		const cam = Workspace.CurrentCamera;
		if (cam) cam.FieldOfView = this.prevFov;

		predictSlot(tostring(InventoryStore.getCurrentSlot())); // bring the held item back
		RemoteEvents.setMedicalView.fire(false, false);
	}

	private stopOthers(animator: Animator) {
		for (const t of animator.GetPlayingAnimationTracks()) {
			if (t !== this.track) t.Stop(0.1);
		}
	}

	private playPose() {
		const char = Players.LocalPlayer.Character;
		const animator = char?.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
		if (!animator) return;

		this.track?.Stop(0.2);
		this.track = undefined;

		const id = medicalSitting() ? MEDICAL_ANIMS.sitting : MEDICAL_ANIMS.standing;
		if (id === "") {
			if (!this.warned.has("anim")) warn("[Medical] pose animation id is a placeholder");
			this.warned.add("anim");
		} else {
			const anim = Make("Animation", { AnimationId: id });
			const track = animator.LoadAnimation(anim);
			track.Priority = Enum.AnimationPriority.Action4;
			track.Looped = true;
			this.track = track; // assigned BEFORE Play so AnimationPlayed doesn't stop it
			track.Play(0.2);
		}
		RemoteEvents.setMedicalView.fire(true, medicalSitting());
	}

	// ---------- drag handles ----------
	private makeHandle(hand: Hand, arm: BasePart) {
		const tip = Make("Attachment", { Name: "MedicalHandTip", Position: new Vector3(0, -1, 0), Parent: arm });
		const gui = Make("BillboardGui", {
			Name: `MedicalHandle${hand}`,
			Adornee: tip,
			AlwaysOnTop: true,
			MaxDistance: math.huge,
			Size: UDim2.fromOffset(HANDLE_SIZE, HANDLE_SIZE),
			Active: true,
			ResetOnSpawn: false,
			Parent: Players.LocalPlayer.WaitForChild("PlayerGui"),
		});
		const frame = Make("Frame", {
			Size: UDim2.fromScale(1, 1),
			BackgroundColor3: new Color3(1, 1, 1),
			BackgroundTransparency: 0.7,
			Active: true,
			Parent: gui,
		});
		Make("UICorner", { CornerRadius: new UDim(1, 0), Parent: frame });
		Make("UIStroke", { Thickness: 3, Color: new Color3(1, 1, 1), Parent: frame });

		frame.InputBegan.Connect((inp) => {
			if (
				inp.UserInputType === Enum.UserInputType.MouseButton1 ||
				inp.UserInputType === Enum.UserInputType.MouseButton2
			)
				this.beginHandDrag(hand, inp.UserInputType);
		});
		this.handles.set(hand, { gui, frame, tip });
	}

	// ---------- per frame ----------
	onRender(dt: number): void {
		const j = this.joints;
		if (!medicalViewActive() || !j) return;
		const cam = Workspace.CurrentCamera!;

		UserInputService.MouseBehavior = Enum.MouseBehavior.Default;

		const mouse = UserInputService.GetMouseLocation();
		const vp = cam.ViewportSize;
		const nx = mouse.X / vp.X;
		const ny = mouse.Y / vp.Y;

		let targetYaw = 0;
		let targetPitch = getMedicalDefaultPitch(medicalSitting());

		if (this.activeHand !== undefined) {
			// dragging: lean slightly toward the cursor, never look up
			targetYaw = -(nx - 0.5) * 2 * HAND_LEAN_YAW;
		} else if (ny < TOP_ZONE) {
			targetPitch = LOOK_FORWARD_PITCH;
			if (nx < CORNER_ZONE) targetYaw = SIDE_LOOK_YAW;
			else if (nx > 1 - CORNER_ZONE) targetYaw = -SIDE_LOOK_YAW;
			else targetYaw = 0;
		}

		const camAlpha = 1 - math.exp(-CAM_SMOOTH * dt);
		medicalCam.yaw += (targetYaw - medicalCam.yaw) * camAlpha;
		medicalCam.pitch += (targetPitch - medicalCam.pitch) * camAlpha;

		const armAlpha = 1 - math.exp(-ARM_SMOOTH * dt);

		// neck follows the camera
		const look = cam.CFrame.LookVector;
		const Local = j.root.CFrame.VectorToObjectSpace(look);
		// neck follows the camera targets (NOT the camera's look vector: that flips past -90°)
		const pitch = math.clamp(medicalCam.pitch, -HEAD_MAX_PITCH, HEAD_MAX_PITCH);
		const yaw = math.clamp(medicalCam.yaw, -HEAD_MAX_YAW, HEAD_MAX_YAW);
		const neckTarget = new CFrame(j.origNeck.Position)
			.mul(CFrame.Angles(0, yaw, 0))
			.mul(CFrame.Angles(pitch, 0, 0))
			.mul(j.origNeck.Rotation);
		j.neck.C0 = j.neck.C0.Lerp(neckTarget, armAlpha);

		// arms
		j.right.C0 = j.right.C0.Lerp(this.armTarget("Right", j, cam, mouse), armAlpha);
		j.left.C0 = j.left.C0.Lerp(this.armTarget("Left", j, cam, mouse), armAlpha);

		this.sinceSent += dt;
		if (this.sinceSent >= REPLICATION_RATE) {
			this.sinceSent = 0;
			RemoteEvents.neckMovement.fire(j.neck.C0, j.right.C0, j.left.C0);
		}

		const [, bodyYaw] = j.torso.CFrame.ToOrientation();
		const bodyRot = CFrame.Angles(0, bodyYaw, 0);
		const origin = j.torso.Position.add(new Vector3(0, 1.5, 0)).add(bodyRot.VectorToWorldSpace(medicalCam.offset));
		cam.CameraType = Enum.CameraType.Scriptable;
		cam.CFrame = new CFrame(origin).mul(CFrame.Angles(0, bodyYaw + medicalCam.yaw, 0)).mul(CFrame.Angles(medicalCam.pitch, 0, 0));
		cam.FieldOfView = medicalCam.fov;
	}

	/** One-bone IK. Returns the C0 that makes the arm's hand tip point at the cursor. */
	private armTarget(hand: Hand, j: Joints, cam: Camera, mouse: Vector2): CFrame {
		
		const origC0 = hand === "Right" ? j.origRight : j.origLeft;
		const pinnedLocal = this.pinned.get(hand);
		if (this.activeHand !== hand && pinnedLocal === undefined) return origC0;

		// if (this.activeHand !== hand) return origC0;
		

		const joint = hand === "Right" ? j.right : j.left;
		const c1 = joint.C1;
		const torsoCF = j.torso.CFrame;
		const jointWorld = torsoCF.mul(origC0); // shoulder frame at rest
		const restArm = jointWorld.mul(c1.Inverse()); // arm CFrame at rest
		const shoulder = jointWorld.Position;

		// cursor -> point on a horizontal "hand plane"
		const ray = cam.ViewportPointToRay(mouse.X, mouse.Y);
		const planeY = shoulder.Y - HAND_PLANE_DROP;
		let target: Vector3;
		if (this.activeHand === hand) {
			const ray = cam.ViewportPointToRay(mouse.X, mouse.Y);
			const planeY = shoulder.Y - HAND_PLANE_DROP;
			if (ray.Direction.Y < -0.01) {
				const t = math.clamp((planeY - ray.Origin.Y) / ray.Direction.Y, 0, 40);
				target = ray.Origin.add(ray.Direction.mul(t));
			} else {
				target = ray.Origin.add(ray.Direction.mul(8));
			}
			this.lastTarget.set(hand, target);
		} else {
			target = torsoCF.PointToWorldSpace(pinnedLocal!);
		}

		const toTarget = target.sub(shoulder);
		const dist = toTarget.Magnitude;
		if (dist < 0.05) return origC0;
		const dir = toTarget.div(dist);

		// shoulder leans toward the target only when it's out of reach
		const shift = math.clamp(dist - ARM_LENGTH, 0, SHOULDER_SHIFT_MAX);
		const pivot = shoulder.add(dir.mul(shift));

		// rotate the rest pose so the hand direction (arm -Y) points at the target
		const restDir = restArm.VectorToWorldSpace(new Vector3(0, -1, 0));
		const axis = restDir.Cross(dir);
		let delta = CFrame.identity;
		if (axis.Magnitude > 1e-4) {
			delta = CFrame.fromAxisAngle(axis.Unit, math.acos(math.clamp(restDir.Dot(dir), -1, 1)));
		} else if (restDir.Dot(dir) < 0) {
			delta = CFrame.fromAxisAngle(torsoCF.RightVector, math.pi);
		}
		const orient = delta.mul(restArm.Rotation);

		// put the shoulder point of the arm on `pivot`, then solve back for C0
		const armPos = pivot.sub(orient.VectorToWorldSpace(c1.Position));
		const armCF = new CFrame(armPos).mul(orient);
		return torsoCF.Inverse().mul(armCF).mul(c1);
	}
}