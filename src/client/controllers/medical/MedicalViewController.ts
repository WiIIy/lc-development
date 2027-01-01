// src/client/controllers/MedicalViewController.ts
import { Controller, OnRender, OnStart } from "@flamework/core";
import { subscribe } from "@rbxts/charm";
import Make from "@rbxts/make";
import { ContextActionService, GuiService, Players, UserInputService, Workspace } from "@rbxts/services";
import {
	medicalViewActive,
	medicalSitting,
	activeStatusEffectsAtom,
	medicalLookAround,
	medicalResetNonce,
	bandageSpinAtom,
	medicalDragItem,
	interventionPatient,
	isThirdPerson,
	unsecuredAtom,
	tourniquetBusyAtom,
	sutureBusyAtom,
	stumpAtom,
	medicalWarningAtom,
	severedLimbItemsAtom,
	sawAtom,
} from "client/clientAtoms";
import { medicalCam, handReleaseListeners, getMedicalDefaultPitch } from "client/clientutils/medical/medicalViewState";
import { predictEquip, predictSlot, resumeIdle } from "client/clientutils/visual/heldItem";
import { getLocalPlayerEntity } from "client/clientutils/getLocalPlayerEntity";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { RemoteEvents } from "client/network";
import { MEDICAL_ANIMS } from "shared/data/medical/medicalAnimations";
import { BANDAGE_SPIN_LAPS } from "shared/data/medical/medicalDefaults";
import { woundLocal } from "shared/data/medical/woundData";
import { isArmDisabled } from "shared/utils/medical/armState";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";
import { getOriginalJointC0s } from "../visual/HeadMovementController";
import world from "shared/world";
import Components from "shared/components";
import { Entity } from "@rbxts/jecs";
import { hideUnhideAccessories } from "client/clientutils/visual/hideUnhideAccessories";
import { limbFaceAt, resetSplintWarning } from "client/clientutils/medical/splintClient";
import { isUnsecured, SPLINT_WRAP_LAPS } from "shared/data/medical/splintData";
import { TourniquetTool } from "client/clientutils/medical/TourniquetTool";
import { bandageLaps, canBandage, unbandagedWarning, woundLabel } from "shared/data/medical/woundRules";
import { SutureTool } from "client/clientutils/medical/SutureTool";
import { canSuture } from "shared/data/medical/sutureData";
import { SawTool } from "client/clientutils/medical/SawTool";
import { jointFrames, LIMB_NAMES, limbNameOf, limbOf, stumpCFrame } from "shared/utils/medical/limbs";
import { limbParts } from "shared/utils/medical/limbs";
import { BONESAW_TRAVEL, LIMB_DRAG_PREFIX } from "shared/data/medical/amputationData";
import { ownerModelOf } from "shared/utils/medical/limbOwner";
import { ref } from "@willy/jecs-utils";
import { RIG_VERSION } from "shared/data/medical/amputationModelData";

// ---- camera tuning ----
const CAM_OFFSET = new Vector3(0, 1, -1);
const CAM_FOV = 90;

// ---- look around ----
const LOOK_FORWARD_PITCH = math.rad(-10);
const SIDE_LOOK_YAW = math.rad(30);
const SIDE_ZONE = 0.15; // screen fraction on the left/right that turns you
const HAND_LEAN_YAW = math.rad(10);
const CAM_SMOOTH = 6;

const HOVER_RADIUS = 14; // px, add near the other wound constants

// ---- arm tuning ----
const ARM_LENGTH = 1.5;
const SHOULDER_SHIFT_MAX = 1;
const HAND_PLANE_DROP = 0.5;
const ARM_SMOOTH = 14;
const HANDLE_SIZE = 44;
const DRAG_THRESHOLD = 6; // px before a press on the circle becomes a drag instead of a click
const SAW_REACH = 0.6; // studs the arm slides each way

const sawStroke = (joint: Motor6D, c0: CFrame) => {
	const d = ((sawAtom()?.offset ?? 0) / BONESAW_TRAVEL) * SAW_REACH;
	const t = joint.Transform;
	return c0.mul(t).mul(new CFrame(0, d, 0)).mul(t.Inverse()); // -Y points to the hand
};

// right click cycle: front -> right -> front -> left -> front
const ROLL_STEPS = [0, math.rad(90), 0, math.rad(-90)];
const LIMBS = ["Right Arm", "Left Arm", "Right Leg", "Left Leg"];
const LEG_JOINTS: Record<string, string> = { "Right Leg": "Right Hip", "Left Leg": "Left Hip" };

// lowers raised arms: the shoulder axis sits SHOULDER_DROP studs lower and the arm tilts down by ARM_TILT
// (0 = level, ~0.4 = about 22 degrees down). Raise either to uncover more of the screen.
const SHOULDER_DROP = 0.5;
const ARM_TILT = 0.3;

const JOINT_OF: Record<string, string> = {
	"Right Arm": "Right Shoulder", "Left Arm": "Left Shoulder",
	"Right Leg": "Right Hip", "Left Leg": "Left Hip",
};

const NO_EFFECTS: StatusEffect[] = []; // one shared table, so the "changed?" check below doesn't fire every frame

const LEG_LIMBS = new Set<string>(["Right Leg", "Left Leg"]);

// ---- wounds / bandage ----
const FACING_MIN = 0.15; // marker hidden when its face turns away from the camera
const DROP_RADIUS = 40; // px from the wound point an item can be dropped
const SPIN_MIN_R = 30;
const SPIN_MAX_R = 150;
const WOUND_COLOR = Color3.fromRGB(200, 40, 40);
const TREATED_COLOR = Color3.fromRGB(70, 190, 110);

const HEAD_MAX_PITCH = math.rad(80);
const HEAD_MAX_YAW = math.rad(70);
const REPLICATION_RATE = 0.1;
const SINK_KEYS = [Enum.KeyCode.W, Enum.KeyCode.A, Enum.KeyCode.S, Enum.KeyCode.D, Enum.KeyCode.Space];

type Joints = {
	root: BasePart;
	torso: BasePart;
	neck: Motor6D;
	right?: Motor6D;
	left?: Motor6D;
	origNeck: CFrame;
	origRight: CFrame;
	origLeft: CFrame;
};

type Handle = { gui: BillboardGui; frame: Frame; tip: Attachment };

type Marker = {
	key: string;
	limb: string;
	part: BasePart;
	effect: StatusEffect;
	position: Vector3;
	normal: Vector3;
	gui: ScreenGui;
	dot: Frame;
	att: Attachment;
	label: TextLabel;
	screen: Vector2;
	visible: boolean;
	joint?: Motor6D;
	hovered: boolean;
};

type Spin = { key: string; item: string; total: number; last?: number; goal: number; };
const BANDAGE_TARGETS = new Set<string>(["Bleeding", "ProfuseBleeding", "Laceration"]);
const EXTRACT_TARGETS = new Set<string>(["Bullet", "Shrapnel"]);

@Controller({})
export class MedicalViewController implements OnStart, OnRender {
	private track?: AnimationTrack;
	private joints?: Joints;
	private sinceSent = 0;
	private warned = new Set<string>();
	private prevFov = 90;
	private handles = new Map<Hand, Handle>();
	private connections: RBXScriptConnection[] = [];
	private prevJumpPower = 50;
	private prevUseJumpPower = true;

	// arm state
	private preferredMain: Hand = "Right"; // last good arm the player picked
	private pressHand?: Hand; // circle currently pressed
	private pressPos = Vector2.zero;
	private activeHand?: Hand; // circle currently being dragged
	private held = new Map<Hand, Vector3>(); // torso-space point each arm stays at when not following the mouse
	private rollStep = new Map<Hand, number>();

	// limb selection / wounds
	private selectedLimb?: string;
	private highlight?: Highlight;
	private markers = new Map<string, Marker>();
	private spin?: Spin;

	// legs roll through their hip's C1, so the pose animation can't fight it
	private legJoints = new Map<string, { joint: Motor6D; origC1: CFrame }>();
	private legStep = new Map<string, number>();
	private legAngle = new Map<string, number>();

	private patient?: Model;
	private lastEffects?: StatusEffect[];

	private prop?: Model;
	private propItem?: string;

	private patientEnt?: Entity;

	// private poser = new LimbPoser();
	private kneelTrack?: AnimationTrack; // loaded once per session, reused for every leg selection
	private kneeling = false;

	private tourniquet = new TourniquetTool();
	private suture = new SutureTool();

	private saw = new SawTool();
	private rigDirty = false;

	private sawingHand?: Hand;
	private healerSaw?: { joint: Motor6D; rest: CFrame };

	private hiddenBody = new Set<BasePart>(); //so foreign limbs also get hidden

	onStart(): void {
		subscribe(medicalViewActive, (active) => (active ? this.enter() : this.exit()));
		subscribe(medicalSitting, () => { if (medicalViewActive() && this.patient === undefined) this.playPose(); });
		subscribe(medicalResetNonce, () => this.resetArms());
		subscribe(activeStatusEffectsAtom, () => {
			if (medicalViewActive() && this.patient === undefined) this.syncWounds(); // patient effects are polled in onRender
		});
		subscribe(medicalDragItem, () => this.refreshProp());
		Players.LocalPlayer.CharacterRemoving.Connect(() => medicalViewActive(false));
	}

	// ---------- API ----------
	beginHandDrag(hand: Hand, _button: Enum.UserInputType = Enum.UserInputType.MouseButton1): boolean {
		if (!medicalViewActive()) return false;
		this.pressHand = hand;
		this.pressPos = UserInputService.GetMouseLocation();
		return true;
	}
	endHandDrag() {
		if (this.activeHand !== undefined) {
			const h = this.handles.get(this.activeHand);
			if (h) h.frame.BackgroundTransparency = 0.7;
		}
		this.pressHand = undefined;
		this.activeHand = undefined;
	}
	getActiveHand() {
		return this.activeHand;
	}

	/** which arm follows the mouse. Preferred if it works, else the other one, else nobody */
	private getMainArm(): Hand | undefined {
		const e = getLocalPlayerEntity();
		if (e === undefined) return this.preferredMain;
		const other: Hand = this.preferredMain === "Right" ? "Left" : "Right";
		if (!isArmDisabled(e, this.preferredMain)) return this.preferredMain;
		if (!isArmDisabled(e, other)) return other;
		return undefined;
	}

	private resetArms() {
		this.held.clear();
		this.rollStep.clear();
		this.legStep.clear();
		this.preferredMain = "Right";
		this.endHandDrag();
	}

	// ---------- enter / exit ----------
	private enter() {
		this.patient = interventionPatient();
		// print("medical enter, patient =", this.patient);
		if (this.patient !== undefined) return this.enterPatient();

		const char = Players.LocalPlayer.Character;
		const root = char?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const torso = char?.FindFirstChild("Torso") as BasePart | undefined;
		if (!char || !root || !torso) return medicalViewActive(false);

		const neck = torso.FindFirstChild("Neck") as Motor6D;
		const right = torso.FindFirstChild("Right Shoulder") as Motor6D | undefined;
		const left = torso.FindFirstChild("Left Shoulder") as Motor6D | undefined;
		const orig = getOriginalJointC0s();
		this.joints = {
			root, torso, neck, right, left,
			origNeck: orig.neck ?? neck.C0,
			origRight: orig.right ?? right?.C0 ?? jointFrames("Right Arm")[0],
			origLeft: orig.left ?? left?.C0 ?? jointFrames("Left Arm")[0],
		};

		this.legJoints.clear();
		this.legStep.clear();
		this.legAngle.clear();
		for (const [limb, jointName] of pairs(LEG_JOINTS)) {
			const hip = torso.FindFirstChild(jointName) as Motor6D | undefined;
			if (hip !== undefined) this.legJoints.set(limb as string, { joint: hip, origC1: hip.C1 });
		}

		const hum = char.FindFirstChildOfClass("Humanoid");
		if (hum) {
			this.prevJumpPower = hum.JumpPower;
			this.prevUseJumpPower = hum.UseJumpPower;
			hum.UseJumpPower = true;
			hum.JumpPower = 0;
		}
		root.AssemblyLinearVelocity = Vector3.zero;
		root.AssemblyAngularVelocity = Vector3.zero;
		root.Anchored = true;

		const cam = Workspace.CurrentCamera!;
		this.prevFov = cam.FieldOfView;
		medicalCam.offset = CAM_OFFSET;
		medicalCam.fov = CAM_FOV;
		medicalCam.yaw = 0;
		medicalCam.pitch = getMedicalDefaultPitch(medicalSitting());

		predictEquip(undefined);

		this.playPose();
		const animator = char.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
		if (animator) {
			this.stopOthers(animator);
			this.connections.push(
				animator.AnimationPlayed.Connect((t) => {
					if (t !== this.track) t.Stop(0.1);
				}),
			);
		}

		UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
		UserInputService.MouseIconEnabled = true;
		ContextActionService.BindActionAtPriority("MedicalSinkMovement", () => Enum.ContextActionResult.Sink, false, 3000, ...SINK_KEYS);

		this.resetArms();
		medicalLookAround(false);
		medicalDragItem(undefined);
		this.buildHandles();
		this.watchRig(torso);
		this.syncWounds();

		this.bindClicks();
		RemoteEvents.setMedicalView.fire(true, medicalSitting());
	}

	private exit() {
		RemoteEvents.requestAbortSplint.fire(false); // anything unsecured falls off
		unsecuredAtom(undefined);
		this.tourniquet.reset();
		this.suture.reset();
		this.saw.reset();
		this.stepHealerSaw(0);
		stumpAtom(undefined);
		this.rigDirty = false;

		resetSplintWarning();
		this.patientEnt = undefined;
		const mine = this.patient === undefined; // set in enter(), still valid even if interventionPatient() was cleared first
		const char = Players.LocalPlayer.Character;

		// ---- shared teardown ----
		for (const [, lj] of this.legJoints) lj.joint.C1 = lj.origC1; // own legs or the patient's limbs
		this.legJoints.clear();
		this.legStep.clear();
		this.legAngle.clear();

		this.setKneel(false);
		this.kneelTrack?.Destroy();
		this.kneelTrack = undefined;

		for (const c of this.connections) c.Disconnect();
		this.connections.clear();
		for (const [, h] of this.handles) { h.gui.Destroy(); h.tip.Destroy(); }
		this.handles.clear();
		this.clearMarkers();
		this.highlight?.Destroy();
		this.highlight = undefined;
		this.selectedLimb = undefined;
		this.spin = undefined;
		bandageSpinAtom(undefined);
		medicalDragItem(undefined);
		medicalLookAround(false);
		this.held.clear();
		this.rollStep.clear();
		this.pressHand = undefined;
		this.activeHand = undefined;

		// ---- own medical view vs. healing someone else ----
		const root = char?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root) root.Anchored = false; // both cases anchored the root

		if (mine) {
			this.track?.Stop(0.2);
			this.track = undefined;
			this.joints = undefined;
			const hum = char?.FindFirstChildOfClass("Humanoid");
			if (hum) { hum.UseJumpPower = this.prevUseJumpPower; hum.JumpPower = this.prevJumpPower; }
			predictSlot(tostring(InventoryStore.getCurrentSlot()));
			RemoteEvents.setMedicalView.fire(false, false);
		}

		// ---- input, camera, props ----
		ContextActionService.UnbindAction("MedicalSinkMovement");
		UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter;
		UserInputService.MouseIconEnabled = getMouseIconEnabled();
		const cam = Workspace.CurrentCamera;
		if (cam) cam.FieldOfView = this.prevFov;

		this.propItem = undefined;
		RemoteEvents.requestMedicalProp.fire(undefined, "Right"); // drop the server-side prop
		this.patient = undefined;
		this.lastEffects = undefined;

		// ---- visuals last, once state is fully reset ----
		this.hideOwnBody(false);
		hideUnhideAccessories(!isThirdPerson());
		resumeIdle(); // once, for both cases
	}

	private stopOthers(animator: Animator) {
		for (const t of animator.GetPlayingAnimationTracks()) {
			if (t !== this.track) t.Stop(0.1);
		}
	}

	private playPose() {
		if (this.patient !== undefined) return; // belt and braces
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
			this.track = track;
			track.Play(0.2);
		}
		RemoteEvents.setMedicalView.fire(true, medicalSitting());
	}

	// ---------- drag handles (only shown on the arm that ISN'T following the mouse) ----------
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
			if (inp.UserInputType === Enum.UserInputType.MouseButton1) this.beginHandDrag(hand, inp.UserInputType);
		});
		this.handles.set(hand, { gui, frame, tip });
	}

	/** clicked circle: that arm becomes the one following the mouse, if it's in working order */
	private promote(hand: Hand) {
		const e = getLocalPlayerEntity();
		if (e === undefined || isArmDisabled(e, hand)) return;
		this.preferredMain = hand; // the old main stays where it is (held)
	}

	// ---------- limb selection ----------
	private selectAtMouse() {
		if (this.spin !== undefined) return;
		const char = this.viewChar();
		const cam = Workspace.CurrentCamera;
		if (!char || !cam) return;
		const mouse = UserInputService.GetMouseLocation();
		const ray = cam.ViewportPointToRay(mouse.X, mouse.Y);
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Include;
		// only the four limbs can be hit, so accessories, held items and the torso never block the ray
		// const limbParts: Instance[] = [];
		// for (const name of LIMBS) {
		// const part = char.FindFirstChild(name);
		// if (part !== undefined) limbParts.push(part);
		// }
		params.FilterDescendantsInstances = limbParts(char);
		const hit = Workspace.Raycast(ray.Origin, ray.Direction.mul(200), params);
		this.setSelected(limbNameOf(hit?.Instance));
	}

	private setSelected(limb: string | undefined) {
		this.selectedLimb = limb;
		this.applyPatientPose(limb); // add this line
		this.highlight?.Destroy();
		this.highlight = undefined;
		if (limb === undefined) return;

		if (this.patient === undefined) {
			if (limb === "Right Arm") this.freeMouseFrom("Right");
			else if (limb === "Left Arm") this.freeMouseFrom("Left");
		}
		const char = this.viewChar();
		const part = char !== undefined ? limbOf(char, limb) : undefined;

		if (!part) return;

		this.highlight = Make("Highlight", {
			Adornee: part,
			FillColor: new Color3(1, 1, 1),
			FillTransparency: 0.9,
			OutlineColor: new Color3(1, 1, 1),
			OutlineTransparency: 0.55,
			DepthMode: Enum.HighlightDepthMode.AlwaysOnTop,
			Parent: part,
		});
	}


	/** the selected arm stops following the mouse if the other arm can take over */
	private freeMouseFrom(selected: Hand) {
		const e = getLocalPlayerEntity();
		if (e === undefined || this.getMainArm() !== selected) return;
		const other: Hand = selected === "Right" ? "Left" : "Right";
		if (isArmDisabled(e, other)) return; // no good arm to swap to, leave it
		this.preferredMain = other;
	}

	private rotateSelected() {
		const sel = this.selectedLimb;
		if (sel !== undefined && this.legJoints.has(sel)) {
			this.legStep.set(sel, ((this.legStep.get(sel) ?? 0) + 1) % ROLL_STEPS.size());
			return;
		}
		const hand: Hand | undefined = sel === "Right Arm" ? "Right" : sel === "Left Arm" ? "Left" : undefined;
		if (hand === undefined) return;
		this.rollStep.set(hand, ((this.rollStep.get(hand) ?? 0) + 1) % ROLL_STEPS.size());
	}

	// ---------- wounds ----------
	private clearMarkers() {
		for (const [, m] of this.markers) {
			m.gui.Destroy();
			m.att.Destroy();
		}
		this.markers.clear();
	}

	private syncWounds() {
		this.clearMarkers();
		const char = this.viewChar();

		if (!medicalViewActive() || !char) return;
		for (const s of this.effects()) {
			if (s.wound === undefined || s.bodyPart === undefined) continue;
			const torso = char.FindFirstChild("Torso");
			const jointName = JOINT_OF[s.bodyPart as string];
			const joint = jointName !== undefined ? (torso?.FindFirstChild(jointName) as Motor6D | undefined) : undefined;

			const part = limbOf(char, s.bodyPart as string);
			if (!part) continue;
			const [position, normal] = woundLocal(s.wound);
			const key = `${s.id}|${s.bodyPart}`;
			const att = Make("Attachment", { Name: "WoundPoint", Position: position, Parent: part });

			const gui = Make("ScreenGui", {
				Name: "WoundMarker",
				IgnoreGuiInset: true, // matches GetMouseLocation and WorldToViewportPoint
				DisplayOrder: 10,
				ResetOnSpawn: false,
				Parent: Players.LocalPlayer.WaitForChild("PlayerGui"),
			});
			const dot = Make("Frame", {
				AnchorPoint: new Vector2(0.5, 0.5),
				Size: UDim2.fromOffset(16, 16),
				BackgroundColor3: s.treated === true ? TREATED_COLOR : WOUND_COLOR,
				Parent: gui,
			});
			Make("UICorner", { CornerRadius: new UDim(1, 0), Parent: dot });
			Make("UIStroke", { Thickness: 2, Color: new Color3(1, 1, 1), Parent: dot });
			const label = Make("TextLabel", {
				AnchorPoint: new Vector2(0, 0.5),
				Position: new UDim2(0, 20, 0.5, 0),
				Size: UDim2.fromOffset(80, 16),
				BackgroundTransparency: 1,
				TextXAlignment: Enum.TextXAlignment.Left,
				TextColor3: s.treated === true ? TREATED_COLOR : Color3.fromRGB(255, 90, 90),
				TextStrokeTransparency: 0.4,
				TextSize: 9,
				Text: woundLabel(s),
				Visible: false,
				Parent: dot,
			});

			const marker: Marker = {
				key, limb: s.bodyPart, part, effect: s, position, normal, gui, att, label,
				screen: Vector2.zero, visible: false, hovered: false, dot: dot
			};

			// TEMP debug: a sphere drawn by the engine at the exact wound point
			// Make("SphereHandleAdornment", {
			// 	Adornee: part,
			// 	CFrame: new CFrame(position),
			// 	Radius: 0.08,
			// 	Color3: new Color3(0, 1, 1),
			// 	AlwaysOnTop: true,
			// 	ZIndex: 1,
			// 	Parent: att, // removed along with the marker
			// });
			// print(s.id, s.bodyPart, "wound", s.wound.side, s.wound.y, "local", position, "size", part.Size);

			// const debugGui = Make("ScreenGui", {
			// 	Name: "WoundDebug",
			// 	IgnoreGuiInset: true, // same coordinate space as GetMouseLocation
			// 	DisplayOrder: 100,
			// 	Parent: gui, // destroyed along with the marker
			// });
			// debugGui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
			// gui.Destroying.Once(() => debugGui.Destroy());
			// const debugDot = Make("Frame", {
			// 	Name: "Point",
			// 	AnchorPoint: new Vector2(0.5, 0.5),
			// 	Size: UDim2.fromOffset(6, 6),
			// 	BackgroundColor3: new Color3(0, 1, 0),
			// 	Parent: debugGui,
			// });

			dot.MouseEnter.Connect(() => (marker.hovered = true));
			dot.MouseLeave.Connect(() => (marker.hovered = false));
			this.markers.set(key, marker);
		}
	}

	private updateMarkers(cam: Camera, mouse: Vector2) {
		const camPos = cam.CFrame.Position;
		let hovered: Marker | undefined;
		let hoveredDist = HOVER_RADIUS;

		for (const [, m] of this.markers) {
			// const j = m.joint;
			// const cf = j !== undefined && j.Part0 !== undefined
			// 	? j.Part0.CFrame.mul(j.C0).mul(j.Transform).mul(j.C1.Inverse())
			// 	: m.part.CFrame;
			// const wp = cf.PointToWorldSpace(m.position);
			// const wn = cf.VectorToWorldSpace(m.normal);

			//more accurate hitbox
			const wp = m.att.WorldPosition; // exactly where the dot is drawn
			const wn = m.part.CFrame.VectorToWorldSpace(m.normal);
			const [vp, onScreen] = cam.WorldToViewportPoint(wp);
			m.screen = new Vector2(vp.X, vp.Y);
			const [topLeft] = GuiService.GetGuiInset();
			const origin = m.gui.AbsolutePosition.add(topLeft); // gui's origin in viewport space
			m.dot.Position = UDim2.fromOffset(m.screen.X - origin.X, m.screen.Y - origin.Y);
			m.visible = onScreen && (m.effect.wound?.deep === true || wn.Dot(camPos.sub(wp).Unit) > FACING_MIN);
			m.gui.Enabled = m.visible && !this.suture.isActive() && !this.saw.isActive()


			// const debugGui = Players.LocalPlayer.FindFirstChild("PlayerGui")?.GetChildren()
			// 	.find((c) => c.Name === "WoundDebug");
			// const debugDot = debugGui?.FindFirstChild("Point") as Frame | undefined;
			// if (debugDot) debugDot.Position = UDim2.fromOffset(m.screen.X, m.screen.Y);

			if (m.visible) {
				const d = m.screen.sub(mouse).Magnitude;
				if (d < hoveredDist) {
					hovered = m;
					hoveredDist = d;
				}
			}
		}

		// only the nearest dot shows its label, so overlapping wounds don't stack text.
		// the dot being bandaged keeps its label while you spin.
		for (const [, m] of this.markers) {
			m.label.Visible = m === hovered || this.spin?.key === m.key;
		}
	}

	// ---------- bandage minigame ----------
	private dropItem(mouse: Vector2) {
		const item = medicalDragItem();
		medicalDragItem(undefined);
		if (item === undefined || this.spin !== undefined) return;
		if (tourniquetBusyAtom() || this.suture.isActive() || this.saw.isActive()) return;
		if (item === "Tourniquet") {
			resetSplintWarning();
			this.tourniquet.start();
			this.refreshProp();
			return;
		}
		if (item === "Splint") {
			const char = this.viewChar();
			const face = char !== undefined ? limbFaceAt(char, mouse) : undefined;
			if (face !== undefined) {
				resetSplintWarning(); // a new splint earns a new warning
				RemoteEvents.requestPlaceSplint.fire(face[0], face[1]);
			}
			this.refreshProp();
			return;
		}

		if (item === "Bonesaw") {
			const limb = this.limbAt(mouse);
			if (limb !== undefined) this.saw.start(limb);
			return this.refreshProp();
		}
		if (item === "Stem") {
			const limb = this.limbAt(mouse);
			if (limb !== undefined && this.effects().some((s) => s.id === "Unintegrated" && s.bodyPart === limb))
				RemoteEvents.requestApplyStem.fire(limb);
			return this.refreshProp();
		}
		if (item.find(LIMB_DRAG_PREFIX, 1, true)[0] === 1) {
			this.dropLimb(item.sub(LIMB_DRAG_PREFIX.size() + 1), mouse);
			return this.refreshProp();
		}

		if (item !== "Bandage" && item !== "Pincers" && item !== "Suture") return;
		let best: Marker | undefined;
		let bestDist = DROP_RADIUS;
		for (const [, m] of this.markers) {
			const fits =
				item === "Bandage"
					? canBandage(m.effect)
					: item === "Suture"
						? canSuture(m.effect)
						: m.effect.treated !== true && EXTRACT_TARGETS.has(m.effect.id as string);
			if (!m.visible || !fits) continue;
			const d = m.screen.sub(mouse).Magnitude;
			if (d < bestDist) { best = m; bestDist = d; }
		}
		if (best === undefined) return;
		if (item === "Bandage") this.spin = { key: best.key, item, total: 0, goal: bandageLaps(best.effect) };
		else if (item === "Suture") this.suture.start(best.key, best.effect.bodyPart as string);
		else RemoteEvents.requestTreatWound.fire(item, best.effect.id as string, best.effect.bodyPart as string);
		this.refreshProp();
	}

	private cancelSpin() {
		this.spin = undefined;
		bandageSpinAtom(undefined);
		this.refreshProp();
	}

	private stepSpin(mouse: Vector2) {
		const s = this.spin;
		if (s === undefined) return;
		const m = this.markers.get(s.key);
		if (m === undefined || !canBandage(m.effect) || !m.visible) return this.cancelSpin();

		const d = mouse.sub(m.screen);
		const dist = d.Magnitude;
		if (dist >= SPIN_MIN_R && dist <= SPIN_MAX_R) {
			const a = math.atan2(d.Y, d.X);
			if (s.last !== undefined) {
				const delta = ((a - s.last + math.pi) % (2 * math.pi)) - math.pi;
				s.total += math.abs(delta); // direction doesn't matter
			}
			s.last = a;
		} else {
			s.last = undefined;
		}

		const laps = s.total / (2 * math.pi);
		bandageSpinAtom({ x: m.screen.X, y: m.screen.Y, laps, goal: s.goal });
		if (laps >= s.goal) {
			RemoteEvents.requestTreatWound.fire(s.item, m.effect.id, m.effect.bodyPart as string);
			this.cancelSpin();
		}
	}

	// ---------- per frame ----------
	onRender(dt: number): void {
		if (!medicalViewActive()) return;

		if (this.rigDirty) this.rebuildRig();

		unsecuredAtom(unbandagedWarning(this.effects()));

		const cam = Workspace.CurrentCamera!;
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
		const mouse = UserInputService.GetMouseLocation();

		const viewed = this.viewChar();
		if (viewed !== undefined) this.tourniquet.step(viewed, mouse);

		this.stepSuture(mouse);

		this.saw.step(mouse);
		this.refreshProp();
		this.updateStump();

		if (this.patient !== undefined) {
			this.stepHealerSaw(dt);
			return this.renderPatient(cam, mouse, dt);
		}

		if (this.patient !== undefined) return this.renderPatient(cam, mouse, dt);

		const j = this.joints;
		if (!j) return;
		const vp = cam.ViewportSize;
		const nx = mouse.X / vp.X;
		const look = medicalLookAround();

		// press on a circle becomes a drag once the mouse moves far enough
		if (this.pressHand !== undefined && this.activeHand === undefined && mouse.sub(this.pressPos).Magnitude > DRAG_THRESHOLD) {
			this.activeHand = this.pressHand;
			const h = this.handles.get(this.activeHand);
			if (h) h.frame.BackgroundTransparency = 0.3;
		}

		let targetYaw = 0;
		let targetPitch = getMedicalDefaultPitch(medicalSitting());
		if (look) {
			targetPitch = LOOK_FORWARD_PITCH;
			if (nx < SIDE_ZONE) targetYaw = SIDE_LOOK_YAW;
			else if (nx > 1 - SIDE_ZONE) targetYaw = -SIDE_LOOK_YAW;
		} else if (this.activeHand !== undefined) {
			targetYaw = -(nx - 0.5) * 2 * HAND_LEAN_YAW;
		}

		const camAlpha = 1 - math.exp(-CAM_SMOOTH * dt);
		medicalCam.yaw += (targetYaw - medicalCam.yaw) * camAlpha;
		medicalCam.pitch += (targetPitch - medicalCam.pitch) * camAlpha;

		const armAlpha = 1 - math.exp(-ARM_SMOOTH * dt);

		const pitch = math.clamp(medicalCam.pitch, -HEAD_MAX_PITCH, HEAD_MAX_PITCH);
		const yaw = math.clamp(medicalCam.yaw, -HEAD_MAX_YAW, HEAD_MAX_YAW);
		const neckTarget = new CFrame(j.origNeck.Position)
			.mul(CFrame.Angles(0, yaw, 0))
			.mul(CFrame.Angles(pitch, 0, 0))
			.mul(j.origNeck.Rotation);
		j.neck.C0 = j.neck.C0.Lerp(neckTarget, armAlpha);

		// arms: the main arm follows the mouse, a dragged circle arm follows it too, everyone else stays put
		const main = this.getMainArm();
		const tightening = this.tourniquet.isPlaced() || this.suture.isActive() || this.saw.isActive();
		for (const [hand, h] of this.handles) h.gui.Enabled = hand !== main && !tightening;
		const follows = (hand: Hand) =>
			!look && !tightening && (this.activeHand !== undefined ? hand === this.activeHand : hand === main);

		//keep saw on hand during minigame
		const sawHand = this.sawHand();
		if (this.sawingHand !== undefined && sawHand === undefined) this.held.delete(this.sawingHand); // let go
		this.sawingHand = sawHand;
		const sawPoint = cam.ViewportSize.div(2); // fixed: the arm no longer chases the mouse
		const pose = (hand: Hand) => {
			if (hand !== sawHand) return this.armTarget(hand, j, cam, mouse, follows(hand));
			const base = this.armTarget(hand, j, cam, sawPoint, true);
			const joint = hand === "Right" ? j.right : j.left;
			return joint !== undefined ? sawStroke(joint, base) : base;
		};

		if (j.right) j.right.C0 = j.right.C0.Lerp(pose("Right"), armAlpha);
		if (j.left) j.left.C0 = j.left.C0.Lerp(pose("Left"), armAlpha);

		// legs: ease the roll in/out through the hip's C1
		for (const [limb, lj] of this.legJoints) {
			const target = ROLL_STEPS[this.legStep.get(limb) ?? 0];
			const cur = this.legAngle.get(limb) ?? 0;
			const Next = cur + (target - cur) * armAlpha;
			this.legAngle.set(limb, Next);
			lj.joint.C1 = CFrame.Angles(0, -Next, 0).mul(lj.origC1);
		}

		this.sinceSent += dt;
		if (this.sinceSent >= REPLICATION_RATE) {
			this.sinceSent = 0;
			RemoteEvents.neckMovement.fire(j.neck.C0, j.right?.C0, j.left?.C0);
		}

		const [, bodyYaw] = j.torso.CFrame.ToOrientation();
		const bodyRot = CFrame.Angles(0, bodyYaw, 0);
		const head = j.torso.Parent!.FindFirstChild("Head") as BasePart;
		const origin = head.Position.add(bodyRot.VectorToWorldSpace(medicalCam.offset));
		cam.CameraType = Enum.CameraType.Scriptable;
		cam.CFrame = new CFrame(origin).mul(CFrame.Angles(0, bodyYaw + medicalCam.yaw, 0)).mul(CFrame.Angles(medicalCam.pitch, 0, 0));
		cam.FieldOfView = medicalCam.fov;

		task.defer(() => this.updateMarkers(cam, mouse));
		this.stepSpin(mouse);
	}

	/** One-bone IK. Returns the C0 that makes the arm's hand tip point at the target, rolled to show the chosen side. */
	private armTarget(hand: Hand, j: Joints, cam: Camera, mouse: Vector2, following: boolean): CFrame {
		const origC0 = hand === "Right" ? j.origRight : j.origLeft;
		const step = this.rollStep.get(hand) ?? 0;
		const heldLocal = this.held.get(hand);
		if (!following && heldLocal === undefined && step === 0) return origC0; // untouched arm

		const joint = hand === "Right" ? j.right : j.left;
		if (joint === undefined) return origC0;
		const torsoCF = j.torso.CFrame;
		const jointWorld = torsoCF.mul(origC0);
		const restArm = jointWorld.mul(joint.C1.Inverse());
		const shoulder = jointWorld.Position.sub(new Vector3(0, SHOULDER_DROP, 0)); // lowered shoulder axis
		const restDir = restArm.VectorToWorldSpace(new Vector3(0, -1, 0));

		let target: Vector3;
		if (following) {
			const ray = cam.ViewportPointToRay(mouse.X, mouse.Y);
			const planeY = shoulder.Y - HAND_PLANE_DROP;
			if (ray.Direction.Y < -0.01) {
				const t = math.clamp((planeY - ray.Origin.Y) / ray.Direction.Y, 0, 40);
				target = ray.Origin.add(ray.Direction.mul(t));
			} else {
				target = ray.Origin.add(ray.Direction.mul(8));
			}
			this.held.set(hand, torsoCF.PointToObjectSpace(target)); // stays here once it stops following
		} else if (heldLocal !== undefined) {
			target = torsoCF.PointToWorldSpace(heldLocal);
		} else {
			target = shoulder.add(restDir.mul(ARM_LENGTH)); // at rest but rolled
		}

		const toTarget = target.sub(shoulder);
		const dist = toTarget.Magnitude;
		if (dist < 0.05) return origC0;
		const dir = toTarget.div(dist).add(new Vector3(0, -ARM_TILT, 0)).Unit; // tilt raised arms down

		const shift = math.clamp(dist - ARM_LENGTH, 0, SHOULDER_SHIFT_MAX);
		const pivot = shoulder.add(dir.mul(shift));

		const axis = restDir.Cross(dir);
		let delta = CFrame.identity;
		if (axis.Magnitude > 1e-4) {
			delta = CFrame.fromAxisAngle(axis.Unit, math.acos(math.clamp(restDir.Dot(dir), -1, 1)));
		} else if (restDir.Dot(dir) < 0) {
			delta = CFrame.fromAxisAngle(torsoCF.RightVector, math.pi);
		}
		// roll about the arm's own long axis: +90 brings the +X side up, -90 the -X side (front -> right -> front -> left)
		const orient = delta.mul(restArm.Rotation).mul(CFrame.Angles(0, ROLL_STEPS[step], 0));

		const armPos = pivot.sub(orient.VectorToWorldSpace(joint.C1.Position));
		const armCF = new CFrame(armPos).mul(orient);
		return torsoCF.Inverse().mul(armCF).mul(joint.C1);
	}

	private viewChar() { return this.patient ?? Players.LocalPlayer.Character; }

	private patientEntity(): Entity | undefined {
		const p = this.patient;
		if (p === undefined) return undefined;
		if (this.patientEnt !== undefined && world.contains(this.patientEnt)) return this.patientEnt;

		this.patientEnt = undefined;
		const plr = Players.GetPlayerFromCharacter(p);
		if (plr !== undefined) {
			for (const [e, uid] of world.query(Components.UserId)) {
				if (uid === plr.UserId) { this.patientEnt = e; break; }
			}
		} else {
			this.patientEnt = ref.find(p) as Entity | undefined;
		}
		// if (plr !== undefined) {
		// 	for (const [e, uid] of world.query(Components.UserId)) {
		// 		if (uid === plr.UserId) { this.patientEnt = e; break; }
		// 	}
		// } else {
		// 	for (const [e] of world.query(Components.Ally)) {
		// 		if (world.get(e, Components.Model) === p) {
		// 			this.patientEnt = e;
		// 			break;
		// 		}
		// 	}
		// }
		return this.patientEnt;
	}

	private effects(): StatusEffect[] {
		if (this.patient === undefined) return activeStatusEffectsAtom();
		const e = this.patientEntity();
		// if (e){
		// 	print(e, world.get(e, Components.ActiveStatusEffects))
		// }
		return (e !== undefined ? world.get(e, Components.ActiveStatusEffects) : undefined) ?? NO_EFFECTS;
	}

	private refreshProp() {
		const sawHand = this.sawHand();
		const raw = this.saw.isActive() ? "Bonesaw" : this.suture.isActive() ? "Suture" : this.spin?.item ?? medicalDragItem();
		const isLimb = raw?.find(LIMB_DRAG_PREFIX, 1, true)[0] === 1;
		const item = isLimb || (this.saw.isActive() && sawHand === undefined) ? undefined : raw;
		const hand = sawHand ?? this.getMainArm() ?? "Right";
		const key = item !== undefined ? `${item}|${hand}` : undefined;
		if (key === this.propItem) return;
		this.propItem = key;
		RemoteEvents.requestMedicalProp.fire(item, hand);
	}

	private bindClicks() {
		this.connections.push(
			UserInputService.InputBegan.Connect((inp, gp) => {
				if (gp) return;

				if (tourniquetBusyAtom()) {
					if (inp.UserInputType === Enum.UserInputType.MouseButton1) this.tourniquet.click();
					else if (inp.UserInputType === Enum.UserInputType.MouseButton2) this.tourniquet.reset();
					return;
				}

				if (this.saw.isActive()) {
					if (inp.UserInputType === Enum.UserInputType.MouseButton2) this.saw.reset();
					return;
				}

				if (this.suture.isActive()) {
					if (inp.UserInputType === Enum.UserInputType.MouseButton1) this.suture.click(UserInputService.GetMouseLocation());
					else if (inp.UserInputType === Enum.UserInputType.MouseButton2) {
						this.suture.reset(); // RMB cancels
						this.refreshProp();
					}
					return;
				}

				if (inp.UserInputType === Enum.UserInputType.MouseButton1) this.selectAtMouse();
				else if (inp.UserInputType === Enum.UserInputType.MouseButton2) {
					if (this.spin !== undefined) this.cancelSpin();
					else this.rotateSelected();
				}
			}),
			UserInputService.InputEnded.Connect((inp) => {
				if (inp.UserInputType !== Enum.UserInputType.MouseButton1) return;
				const pos = UserInputService.GetMouseLocation();
				const hand = this.pressHand;
				if (hand !== undefined) {
					if (this.activeHand !== undefined) for (const l of handReleaseListeners) l(hand, pos);
					else this.promote(hand);
					this.endHandDrag();
				}
				if (medicalDragItem() !== undefined) this.dropItem(pos);
			}),
		);
	}

	/** no anchoring, no pose, no joints, no setMedicalView: you stay put and keep what you're holding */
	private enterPatient() {
		this.patientEnt = undefined;
		this.legJoints.clear();
		this.legStep.clear();
		this.legAngle.clear();
		const pTorso = this.patient!.FindFirstChild("Torso");

		if (pTorso !== undefined) this.watchRig(pTorso);

		if (pTorso !== undefined) {
			// this.poser.bind(pTorso);
			const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
			if (root !== undefined) {
				root.AssemblyLinearVelocity = Vector3.zero;
				root.Anchored = true; // healer can't move either
			}

			for (const [limb, jointName] of pairs(JOINT_OF)) {
				const joint = pTorso.FindFirstChild(jointName) as Motor6D | undefined;
				if (joint !== undefined) this.legJoints.set(limb as string, { joint, origC1: joint.C1 });
			}
		}

		const cam = Workspace.CurrentCamera!;
		this.prevFov = cam.FieldOfView;
		this.lastEffects = undefined;
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
		UserInputService.MouseIconEnabled = true;
		ContextActionService.BindActionAtPriority("MedicalSinkMovement", () => Enum.ContextActionResult.Sink, false, 3000, ...SINK_KEYS);
		this.resetArms();
		medicalLookAround(false);

		medicalCam.yaw = 0;
		medicalCam.pitch = 0;

		medicalDragItem(undefined);


		const animator = Players.LocalPlayer.Character?.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
		if (animator !== undefined) {
			this.stopOthers(animator);
			this.connections.push(
				animator.AnimationPlayed.Connect((t) => {
					if (t !== this.kneelTrack) t.Stop(0.1);
				}),
			);
		}

		this.hideOwnBody(true)
		this.bindClicks();
		this.syncWounds();
	}

	private renderPatient(cam: Camera, mouse: Vector2, dt: number) {
		this.hideOwnBody(true);
		const patient = this.patient!;
		const root = patient.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root === undefined || patient.Parent === undefined) { medicalViewActive(false); return; }

		const [, yaw] = root.CFrame.ToOrientation();
		// look around: mouse in the left/right zone swings the camera 45 degrees around the patient
		const look = medicalLookAround();
		const nx = mouse.X / cam.ViewportSize.X;
		let targetYaw = 0;
		if (look) {
			if (nx < SIDE_ZONE) targetYaw = math.rad(45);
			else if (nx > 1 - SIDE_ZONE) targetYaw = -math.rad(45);
		}
		medicalCam.yaw += (targetYaw - medicalCam.yaw) * (1 - math.exp(-CAM_SMOOTH * dt));

		const facing = new CFrame(root.Position).mul(CFrame.Angles(0, yaw + medicalCam.yaw, 0));
		const eye = facing.mul(new CFrame(0, 2.2, -4)).Position; // in front of them, a bit above chest height
		cam.CameraType = Enum.CameraType.Scriptable;
		cam.CFrame = CFrame.lookAt(eye, root.Position.add(new Vector3(0, 0.5, 0)));
		cam.FieldOfView = 70;
		cam.FieldOfView = 70;

		const fx = this.effects();
		if (fx !== this.lastEffects) { // the replicated list is a new table whenever it changes
			this.lastEffects = fx;
			this.syncWounds();
		}

		const alpha = 1 - math.exp(-ARM_SMOOTH * dt);
		for (const [limb, lj] of this.legJoints) {
			const target = ROLL_STEPS[this.legStep.get(limb) ?? 0];
			const cur = this.legAngle.get(limb) ?? 0;
			const Next = cur + (target - cur) * alpha;
			this.legAngle.set(limb, Next);
			lj.joint.C1 = CFrame.Angles(0, -Next, 0).mul(lj.origC1);
		}

		// this.poser.step(dt);

		// const eye = torso.CFrame.mul(new CFrame(0, 3.2, -3.5)).Position; // above and in front of the patient
		// cam.CameraType = Enum.CameraType.Scriptable;
		// cam.CFrame = CFrame.lookAt(eye, torso.Position.add(new Vector3(0, 0.3, 0)));
		// cam.FieldOfView = 70;
		this.updateMarkers(cam, mouse);
		this.stepSpin(mouse);
	}

	private applyPatientPose(limb: string | undefined) {
		if (this.patient === undefined) return;
		// this.poser.select(limb); // healer's view of the patient
		RemoteEvents.requestPatientPose.fire(limb); // patient's own view
		this.setKneel(limb !== undefined && LEG_LIMBS.has(limb));
	}

	private setKneel(on: boolean) {
		if (on === this.kneeling) return;
		this.kneeling = on;
		if (!on) {
			this.kneelTrack?.Stop(0.25);
			return;
		}
		if (this.kneelTrack === undefined) {
			const animator = Players.LocalPlayer.Character?.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
			const id = MEDICAL_ANIMS.kneel;
			if (animator === undefined || id === "") {
				if (!this.warned.has("kneel")) warn("[Medical] kneel animation id is a placeholder");
				this.warned.add("kneel");
				this.kneeling = false;
				return;
			}
			const track = animator.LoadAnimation(Make("Animation", { AnimationId: id }));
			track.Priority = Enum.AnimationPriority.Action4;
			track.Looped = true;
			this.kneelTrack = track;
		}
		this.kneelTrack.Play(0.25);
	}

	/** everything on my body: my own parts, plus donor / held limbs that are only jointed to me */
	private bodyParts(char: Model): Set<BasePart> {
		const found = new Set<BasePart>();
		const queue = char.GetDescendants().filter((d): d is BasePart => d.IsA("BasePart"));

		while (queue.size() > 0) {
			const part = queue.pop()!;
			if (found.has(part)) continue;

			const prop = part.FindFirstAncestorWhichIsA("Model");
			if (prop !== undefined && prop !== char && prop.GetAttribute("MedicalProp") === true) continue; // keep the bandage visible

			// my old limb worn or held by someone else isn't part of my body
			const owner = ownerModelOf(part);
			if (part.IsDescendantOf(char) && owner !== char) continue;

			found.add(part);

			// follow motors outward to foreign limbs (torso -> donor limb, arm -> held limb)
			for (const joint of part.GetJoints()) {
				if (!joint.IsA("Motor6D") || joint.Part0 !== part) continue;
				const other = joint.Part1;
				if (other !== undefined && !other.IsDescendantOf(char)) queue.push(other);
			}
		}
		return found;
	}

	private hideOwnBody(hide: boolean) {
		const char = Players.LocalPlayer.Character;
		const current = hide && char !== undefined ? this.bodyParts(char) : new Set<BasePart>();

		// restore anything that left my body (dropped, amputated) or everything on exit
		for (const part of this.hiddenBody) {
			if (!current.has(part)) part.LocalTransparencyModifier = 0;
		}
		for (const part of current) part.LocalTransparencyModifier = 1;
		this.hiddenBody = current;
	}

	private stepSuture(mouse: Vector2) {
		const key = this.suture.getKey();
		if (key === undefined) return;
		const m = this.markers.get(key);
		// Cancel button, or the wound went away mid-game
		if (!sutureBusyAtom()) this.suture.reset();
		else if (this.suture.isReattach()) this.suture.step(mouse);
		else if (m === undefined || !canSuture(m.effect)) this.suture.reset();
		else this.suture.step(mouse);

		if (!this.suture.isActive()) this.refreshProp();
	}

	private buildHandles() {
		for (const [, h] of this.handles) { h.gui.Destroy(); h.tip.Destroy(); }
		this.handles.clear();
		const char = this.viewChar();
		if (char === undefined) return;
		for (const hand of ["Right", "Left"] as Hand[]) {
			const arm = limbOf(char, `${hand} Arm`);
			if (arm !== undefined) this.makeHandle(hand, arm);
		}
	}

	private watchRig(torso: Instance) {
		const mark = (c: Instance) => { if (c.IsA("Motor6D") && c.Name !== "Neck") this.rigDirty = true; };
		this.connections.push(
			torso.ChildAdded.Connect(mark),
			torso.ChildRemoved.Connect(mark),
			torso.GetAttributeChangedSignal(RIG_VERSION).Connect(() => (this.rigDirty = true)),
		);
	}

	private rebuildRig() {
		this.rigDirty = false;
		const torso = this.viewChar()?.FindFirstChild("Torso");
		if (torso === undefined) return;
		for (const [, lj] of this.legJoints) lj.joint.C1 = lj.origC1;
		this.legJoints.clear();
		this.legAngle.clear();
		this.legStep.clear();
		const names = this.patient === undefined ? LEG_JOINTS : JOINT_OF;
		for (const [limb, jointName] of pairs(names)) {
			const joint = torso.FindFirstChild(jointName) as Motor6D | undefined;
			if (joint !== undefined) this.legJoints.set(limb as string, { joint, origC1: joint.C1 });
		}
		if (this.patient === undefined && this.joints !== undefined) {
			this.joints.right = torso.FindFirstChild("Right Shoulder") as Motor6D | undefined;
			this.joints.left = torso.FindFirstChild("Left Shoulder") as Motor6D | undefined;
			this.held.clear();
			this.buildHandles();
		}
		this.setSelected(undefined);
		this.syncWounds();
	}

	private limbAt(mouse: Vector2): string | undefined {
		const char = this.viewChar();
		const cam = Workspace.CurrentCamera;
		if (!char || !cam) return undefined;
		const ray = cam.ViewportPointToRay(mouse.X, mouse.Y);
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Include;
		params.FilterDescendantsInstances = limbParts(char);
		return limbNameOf(Workspace.Raycast(ray.Origin, ray.Direction.mul(200), params)?.Instance);
	}

	private limbKindOf(itemName: string) {
		return LIMB_NAMES.find((n) => itemName.find(n, 1, true)[0] !== undefined);
	}

	private stumpScreen(limb: string): Vector2 | undefined {
		const char = this.viewChar();
		const cf = char !== undefined ? stumpCFrame(char, limb) : undefined;
		if (cf === undefined) return undefined;
		const [p] = Workspace.CurrentCamera!.WorldToViewportPoint(cf.Position);
		return new Vector2(p.X, p.Y);
	}

	private missing(limb: string) {
		return this.effects().some((s) => s.id === "Amputated" && s.bodyPart === limb);
	}

	private updateStump() {
		const drag = medicalDragItem();
		const item = severedLimbItemsAtom().find((l) => LIMB_DRAG_PREFIX + l.id === drag);
		const kind = item !== undefined ? this.limbKindOf(item.name) : undefined;
		stumpAtom(kind !== undefined && this.missing(kind) ? this.stumpScreen(kind) : undefined);
	}

	private dropLimb(id: string, mouse: Vector2) {
		const item = severedLimbItemsAtom().find((l) => l.id === id);
		const kind = item !== undefined ? this.limbKindOf(item.name) : undefined;
		if (item === undefined || kind === undefined || !this.missing(kind)) return;
		if (item.name.find("Necrotic", 1, true)[0] === 1) {
			medicalWarningAtom("this limb is necrotic");
			task.delay(3, () => medicalWarningAtom(undefined));
			return;
		}
		const at = this.stumpScreen(kind);
		if (at === undefined || at.sub(mouse).Magnitude > 70) return;
		this.suture.start(`reattach:${id}`, kind, () => RemoteEvents.requestReattach.fire(id));
	}

	private sawHand(): Hand | undefined {
		const limb = this.saw.getLimb();
		if (limb === undefined) return undefined;
		const main = this.getMainArm();
		if (this.patient !== undefined || main === undefined || limb !== `${main} Arm`) return main;
		const other: Hand = main === "Right" ? "Left" : "Right";
		const e = getLocalPlayerEntity();
		return e !== undefined && !isArmDisabled(e, other) ? other : undefined;
	}

	private stepHealerSaw(dt: number) {
		const torso = Players.LocalPlayer.Character?.FindFirstChild("Torso");
		const hand = this.sawHand();
		if (hand !== undefined && this.healerSaw === undefined) {
			const joint = torso?.FindFirstChild(`${hand} Shoulder`) as Motor6D | undefined;
			const orig = getOriginalJointC0s();
			if (joint) this.healerSaw = { joint, rest: (hand === "Right" ? orig.right : orig.left) ?? joint.C0 };
		}
		const s = this.healerSaw;
		if (s === undefined) return;

		const swing = (sawAtom()?.offset ?? 0) / BONESAW_TRAVEL;
		const axis = s.rest.VectorToObjectSpace(Vector3.xAxis);
		s.joint.C0 = hand !== undefined
			? sawStroke(s.joint, s.rest.mul(CFrame.fromAxisAngle(axis, math.rad(70))))
			: s.rest;

		this.sinceSent += dt;
		const neck = torso?.FindFirstChild("Neck") as Motor6D | undefined;
		if (neck && (hand === undefined || this.sinceSent >= REPLICATION_RATE)) {
			this.sinceSent = 0;
			const isRight = s.joint.Name === "Right Shoulder";
			RemoteEvents.neckMovement.fire(neck.C0, isRight ? s.joint.C0 : undefined, isRight ? undefined : s.joint.C0);
		}
		if (hand === undefined) this.healerSaw = undefined;
	}
}