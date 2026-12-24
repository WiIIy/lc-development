//src/client/controllers/ViewmodelController.ts
import { Controller, OnRender, OnStart } from "@flamework/core";
import { Entity } from "@rbxts/jecs";
import { promiseR6 } from "@rbxts/promise-character";
import { Players, UserInputService, Workspace } from "@rbxts/services";
import { beingTreatedBy, interventionPatient, isThirdPerson, medicalViewActive } from "client/clientAtoms";
import { applyAim } from "client/clientutils/guns/aimRig";
import { hideUnhideAccessories, registerAccessory, watchCharacter } from "client/clientutils/hideUnhideAccessories";
import { medicalCam } from "client/clientutils/medical/medicalViewState";
import { compensateRecoil, getArmKick, stepRecoil } from "client/clientutils/guns/recoil";

export let localPlayerEntity: Entity | undefined;

@Controller({})
export class ViewmodelController implements OnStart, OnRender {
	private cam: Camera = Workspace.CurrentCamera!;
	private character?: Model;
	private head?: BasePart;
	private torso?: BasePart;
	private connections: RBXScriptConnection[] = [];
	private bindToken = 0; // invalidates in-flight binds when a newer character spawns
	private yaw = 0;
	private pitch = 0;
	private readonly fov = 90;

	private armBase = new Map<Motor6D, CFrame>();
	// private lARm ?: BasePart;

	private cleanupWatch?: () => void;


	onStart(): void {
		const player = Players.LocalPlayer;
		player.CharacterAdded.Connect((character) => this.bindCharacter(character));
		if (player.Character) this.bindCharacter(player.Character);

		UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter;
	}

	private unbind() {
		this.cleanupWatch?.();
		this.cleanupWatch = undefined;

		for (const c of this.connections) c.Disconnect();
		this.connections.clear();
		this.character = undefined;
		this.head = undefined;
		this.torso = undefined;
		this.armBase.clear();
	}

	private async bindCharacter(character: Model) {
		this.unbind(); // stop onRender from touching the dead character
		const token = ++this.bindToken;
		const player = Players.LocalPlayer;

		// 1. wait for every R6 part, then for accessories/appearance to finish loading
		const r6 = await promiseR6(character);
		if (token !== this.bindToken) return;

		if (!player.HasAppearanceLoaded()) player.CharacterAppearanceLoaded.Wait();
		if (token !== this.bindToken || !character.IsDescendantOf(Workspace)) return;

		// 2. attach to the NEW character
		this.cam = Workspace.CurrentCamera!;
		this.cam.FieldOfView = this.fov;
		this.cam.CameraSubject = r6.Humanoid;

		this.character = character;
		this.head = r6.Head;
		this.torso = r6.Torso;
		// this.lARm = r6["Left Arm"]

		const [, startYaw] = r6.HumanoidRootPart.CFrame.ToOrientation();
		this.yaw = startYaw;
		this.pitch = 0;

		this.cleanupWatch = watchCharacter(character);
		for (const child of character.GetChildren()) this.checkChild(child);

		this.applyArmOffset(r6.Torso); // shoulder joints are recreated on every respawn
		hideUnhideAccessories(!isThirdPerson());
	}

	onRender(dt: number): void {
		const head = this.head;
		const torso = this.torso;
		// const lArm = this.lARm;
		// if (lArm){
		// 	lArm.LocalTransparencyModifier = 0.5;
		// }
		
		if (head === undefined || torso === undefined || head.Parent === undefined) return;

		// ViewmodelController.ts: update the medical branch (import medicalCam only, drop MEDICAL_CAM_OFFSET)

		if (beingTreatedBy() !== undefined) {
			// patient: normal third-person orbit camera
			if (this.cam.CameraType !== Enum.CameraType.Custom) {
				this.cam.CameraSubject = this.character?.FindFirstChildOfClass("Humanoid");
				this.cam.CameraType = Enum.CameraType.Custom;
			}
			head.LocalTransparencyModifier = 0;
			torso.LocalTransparencyModifier = 0;
			return;
		}

		if (medicalViewActive()) {

			if (interventionPatient() !== undefined) {
				head.LocalTransparencyModifier = 0;
				torso.LocalTransparencyModifier = 0;
				return;
			}
			if (this.cam.CameraType !== Enum.CameraType.Scriptable) this.cam.CameraType = Enum.CameraType.Scriptable;
			head.LocalTransparencyModifier = 1;
			torso.LocalTransparencyModifier = 0;
			const [, bodyYaw] = torso.CFrame.ToOrientation();
			const bodyRot = CFrame.Angles(0, bodyYaw, 0);
			const origin = head.Position.add(bodyRot.VectorToWorldSpace(medicalCam.offset));
			this.cam.CFrame = new CFrame(origin)
				.mul(CFrame.Angles(0, bodyYaw + medicalCam.yaw, 0))
				.mul(CFrame.Angles(medicalCam.pitch, 0, 0));
			this.cam.FieldOfView = medicalCam.fov;
			return;
		}

		// re-apply every frame: the default camera / wall proximity resets LocalTransparencyModifier
		// hideUnhideAccessories(!isThirdPerson());

		if (isThirdPerson()) {
			if (this.cam.CameraType !== Enum.CameraType.Custom) this.cam.CameraType = Enum.CameraType.Custom;
			head.LocalTransparencyModifier = 0;
			torso.LocalTransparencyModifier = 0;
			return;
		}

		if (this.cam.CameraType !== Enum.CameraType.Scriptable) this.cam.CameraType = Enum.CameraType.Scriptable;
		head.LocalTransparencyModifier = 1;
		torso.LocalTransparencyModifier = 1;

		const mouseDelta = UserInputService.GetMouseDelta();
		this.yaw -= mouseDelta.X * 0.003;
		this.pitch = math.clamp(this.pitch - mouseDelta.Y * 0.003, math.rad(-85), math.rad(85));

		// recoil: pulling down against the climb pays off the debt
		if (mouseDelta.Y > 0) compensateRecoil(mouseDelta.Y * 0.003);
		const rec = stepRecoil(dt);
		this.pitch = math.clamp(this.pitch + rec.pitch, math.rad(-85), math.rad(85));
		this.yaw += rec.yaw;

		const rotation = CFrame.Angles(0, this.yaw, 0).mul(CFrame.Angles(this.pitch, 0, 0));
		this.cam.CFrame = new CFrame(head.Position).mul(rotation).mul(new CFrame(0, 0.1, 0)).mul(rec.shake);
		const aimed = applyAim(this.cam.CFrame, this.character!, dt); // onRender gets dt from Flamework
		this.cam.CFrame = aimed.cframe;
		this.cam.FieldOfView = aimed.fov;
	}

	checkChild(child: Instance) {
		if (!child.IsA("Accessory")) return;
		const handle = child.FindFirstChild("Handle");
		if (
			handle &&
			(handle.FindFirstChild("HatAttachment") ||
				handle.FindFirstChild("FaceFrontAttachment") ||
				handle.FindFirstChild("HairAttachment") ||
				handle.FindFirstChild("BodyFrontAttachment") ||
				handle.FindFirstChild("FaceCenterAttachment"))
		) {
			registerAccessory(child);
		}
	}

	applyArmOffset(torso: BasePart) {
		for (const name of ["Right Shoulder", "Left Shoulder", "RightShoulder", "LeftShoulder"]) {
			const joint = torso.FindFirstChild(name) as Motor6D | undefined;
			if (joint) {
				const c0 = joint.C0;
				joint.C0 = new CFrame(c0.X, c0.Y - 0.5, c0.Z).mul(c0.Rotation);
			}
		}
	}

	private applyArmKick(torso: BasePart) {
		for (const hand of ["Left", "Right"] as Hand[]) {
			const joint = torso.FindFirstChild(hand === "Right" ? "Right Shoulder" : "Left Shoulder") as Motor6D | undefined;
			if (joint === undefined) continue;
			let base = this.armBase.get(joint);
			if (base === undefined) { base = joint.C0; this.armBase.set(joint, base); } // after applyArmOffset
			joint.C0 = base.mul(CFrame.Angles(0, 0, math.rad(getArmKick(hand))));
		}
	}

}