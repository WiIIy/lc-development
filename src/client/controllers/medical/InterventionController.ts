import { Controller, OnRender, OnStart } from "@flamework/core";
import { subscribe } from "@rbxts/charm";
import { ContextActionService, Players, UserInputService, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import {
	beingTreatedBy,
	cameraViewAtom,
	interventionCandidate,
	interventionCooldown,
	interventionHold,
	interventionPatient,
	interventionRequestFrom,
	interventionStatus,
	isThirdPerson,
	medicalViewActive,
	playerListAtom,
} from "client/clientAtoms";
import Make from "@rbxts/make";
import { LimbPoser } from "client/clientutils/medical/limbPose";
import { resumeIdle } from "client/clientutils/visual/heldItem";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";
import { hideUnhideAccessories } from "client/clientutils/visual/hideUnhideAccessories";
import { getHighlightColor } from "shared/data/settings/clientSettings";
import { ownerModelOf } from "shared/utils/medical/limbOwner";

export let lastRespondAt = 0;
const HOLD_TIME = 1.5;
const PENDING_MAX = 15; // seconds. Keep this a bit longer than the server's prompt timeout;
const REACH = 8;
const FALLBACK_COLOR = Color3.fromRGB(120, 220, 140); // dummy and unknown

/** player -> the color they set (from the replicated player list), ally dummy -> its Ally.highlightColor */
function highlightColorFor(model: Model): Color3 {
	const plr = Players.GetPlayerFromCharacter(model);
	const entry = playerListAtom().find((p) =>
		plr !== undefined
			? p.username === plr.Name || p.name === plr.DisplayName || p.name === plr.Name
			: p.name === model.Name || p.username === model.Name,
	);
	if (entry !== undefined) return entry.highlightColor;
	return plr !== undefined ? getHighlightColor(plr) : FALLBACK_COLOR;
}

/** the player character or dummy under the crosshair, if any. Exported so the tap-Y handler can step aside */
export function getInterventionCandidate(): Model | undefined {
	const cam = Workspace.CurrentCamera;
	const me = Players.LocalPlayer.Character;
	if (!cam || !me) return undefined;
	const params = new RaycastParams();
	params.FilterDescendantsInstances = [me];
	params.FilterType = Enum.RaycastFilterType.Exclude;
	const hit = Workspace.Raycast(cam.CFrame.Position, cam.CFrame.LookVector.mul(REACH), params);
	const model = hit !== undefined ? ownerModelOf(hit.Instance) : undefined;
	if (model === undefined || model === me || model.FindFirstChildOfClass("Humanoid") === undefined) return undefined;
	if (
		Players.GetPlayerFromCharacter(model) !== undefined ||
		model.Name === "FriendlyWilly" ||
		model.GetAttribute("NpcCategory") === "ally"
	)
		return model;
	return undefined;
}
export const isBeingTreated = () => beingTreatedBy() !== undefined;

export function cooldownLeft(model: Model | undefined): number {
	const cd = interventionCooldown();
	if (cd === undefined || model === undefined) return 0;
	const plr = Players.GetPlayerFromCharacter(model);
	if (plr === undefined || plr.UserId !== cd.userId) return 0;
	return math.max(0, cd.until - os.clock());
}

let statusToken = 0;
const setStatus = (status: "pending" | "denied" | "timeout" | undefined) => {
	statusToken++;
	const mine = statusToken;
	interventionStatus(status);
	if (status === undefined) return;
	if (status === "pending") {
		// failsafe: the server never answered, so time out locally
		task.delay(PENDING_MAX, () => {
			if (statusToken === mine) setStatus("timeout");
		});
		return;
	}
	task.delay(3, () => {
		if (statusToken === mine) interventionStatus(undefined);
	});
};

@Controller({})
export class InterventionController implements OnStart, OnRender {
	private holdStart?: number;
	private holdTarget?: Model;
	private prevMin = 0.5;
	private prevMax = 12;

	private accum = 0;
	private hl = Make("Highlight", {
		Name: "InterventionHighlight",
		FillTransparency: 1,
		OutlineColor: Color3.fromRGB(120, 220, 140),
		OutlineTransparency: 0,
		DepthMode: Enum.HighlightDepthMode.Occluded,
	});

	private poser = new LimbPoser();
	private lockConns: RBXScriptConnection[] = [];
	private lockedRoot?: BasePart;

	private updateCandidate() {
		const busy = medicalViewActive() || isBeingTreated() || interventionPatient() || cameraViewAtom() !== undefined;
		const can = busy ? undefined : getInterventionCandidate();

		if (can !== undefined) {
			// refreshed every poll, so a color change while looking at them shows up too
			this.hl.OutlineColor = highlightColorFor(can);
		}
		if (can !== undefined)
			if (can === interventionCandidate())
				// print(
				// 	can.Name,
				// 	playerListAtom().map((p) => `${p.name}|${p.username}`),
				// );
				return;
		interventionCandidate(can);
		this.hl.Adornee = can;
		this.hl.Parent = can !== undefined ? Workspace : undefined;
	}

	onStart() {
		UserInputService.InputBegan.Connect((inp, gp) => {
			if (gp) return;
			const k = inp.KeyCode;

			// patient answering a prompt
			const req = interventionRequestFrom();
			if (req !== undefined && (k === Enum.KeyCode.Y || k === Enum.KeyCode.N)) {
				this.respond(req, k === Enum.KeyCode.Y);
				return;
			}
			if (k !== Enum.KeyCode.Y) return;

			// print("interventioncontroller");
			if (isBeingTreated()) {
				// print("end fire");
				RemoteEvents.requestEndIntervention.fire();
				return;
			}

			// print(interventionPatient(), medicalViewActive());
			if (interventionPatient() !== undefined || medicalViewActive()) return;

			const target = interventionCandidate();
			// print(target);
			if (target !== undefined) {
				this.holdStart = os.clock();
				this.holdTarget = target;
			}
		});

		// print("Y", interventionCandidate(), medicalViewActive(), interventionPatient());

		UserInputService.InputEnded.Connect((inp) => {
			if (inp.KeyCode === Enum.KeyCode.Y) this.cancelHold();
		});

		RemoteEvents.medicalInterventionPrompt.connect((healer) => interventionRequestFrom(healer));
		RemoteEvents.medicalInterventionStarted.connect((patient, healer) => {
			interventionRequestFrom(undefined);
			setStatus(undefined);
			if (healer === Players.LocalPlayer) {
				interventionPatient(patient);
				medicalViewActive(true);
			} else {
				beingTreatedBy(healer);
				this.thirdPerson(true);
				this.lockPatient(true);
			}
		});
		RemoteEvents.medicalInterventionEnded.connect(() => {
			if (interventionPatient() !== undefined) {
				interventionPatient(undefined);
				medicalViewActive(false);
			}
			if (beingTreatedBy() !== undefined) {
				beingTreatedBy(undefined);
				this.thirdPerson(false);
				this.lockPatient(false);
				resumeIdle();
			}
		});

		RemoteEvents.medicalInterventionCooldown.connect((userId, seconds) =>
			interventionCooldown({ userId, until: os.clock() + seconds }),
		);

		RemoteEvents.medicalInterventionStatus.connect((status) => setStatus(status));

		// RemoteEvents.medicalInterventionStatus.connect((status) => {
		// 	statusToken++;
		// 	interventionStatus(status);
		// 	if (status === "pending") return; // stays until the server answers
		// 	const mine = statusToken;
		// 	task.delay(3, () => {
		// 		if (statusToken === mine) interventionStatus(undefined);
		// 	});
		// });
		RemoteEvents.medicalInterventionPromptClosed.connect(() => interventionRequestFrom(undefined));
		// healer leaving the view by any means ends the session
		subscribe(medicalViewActive, (a) => {
			if (!a && interventionPatient() !== undefined) RemoteEvents.requestEndIntervention.fire();
		});
		// RemoteEvents.patientPose.connect((limb) => this.poser.select(limb));
	}

	onRender(dt: number) {
		this.accum += dt;
		if (this.accum >= 0.1) {
			this.accum = 0;
			this.updateCandidate();
		}

		if (this.holdStart === undefined) return;
		if (interventionCandidate() !== this.holdTarget) return this.cancelHold();
		const t = (os.clock() - this.holdStart) / HOLD_TIME;
		interventionHold(math.min(t, 1));
		if (t >= 1) {
			// print("firing request", this.holdTarget);
			RemoteEvents.requestMedicalIntervention.fire(this.holdTarget!);
			this.cancelHold();
		}
	}

	private cancelHold() {
		this.holdStart = undefined;
		this.holdTarget = undefined;
		interventionHold(0);
	}

	private respond(healer: Player, accept: boolean) {
		// interventionRequestFrom(undefined);
		lastRespondAt = os.clock();
		RemoteEvents.respondMedicalIntervention.fire(healer, accept);
		// defer so UIHandler's Y handler still sees the pending request this frame and steps aside
		task.defer(() => interventionRequestFrom(undefined));
	}

	/** patient's over-the-shoulder view. Replace with your camera script's own third-person toggle if it has one */
	private thirdPerson(on: boolean) {
		const p = Players.LocalPlayer;
		if (on) {
			this.prevMin = p.CameraMinZoomDistance;
			this.prevMax = p.CameraMaxZoomDistance;
			p.CameraMode = Enum.CameraMode.Classic;
			p.CameraMinZoomDistance = 9;
			p.CameraMaxZoomDistance = 9;
		} else {
			p.CameraMinZoomDistance = this.prevMin;
			p.CameraMaxZoomDistance = this.prevMax;
			p.CameraMode = Enum.CameraMode.LockFirstPerson;
		}
	}

	private lockPatient(on: boolean) {
		const char = Players.LocalPlayer.Character;
		if (on) {
			if (char === undefined) return;
			const animator = char.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
			if (animator !== undefined) {
				for (const t of animator.GetPlayingAnimationTracks()) t.Stop(0.15); // hurt, idle, anything
				this.lockConns.push(animator.AnimationPlayed.Connect((t) => t.Stop(0.15)));
			}
			const root = char.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
			if (root !== undefined) {
				root.AssemblyLinearVelocity = Vector3.zero;
				root.Anchored = true;
				this.lockedRoot = root;
			}
			ContextActionService.BindActionAtPriority(
				"InterventionSink",
				() => Enum.ContextActionResult.Sink,
				false,
				3000,
				Enum.KeyCode.W,
				Enum.KeyCode.A,
				Enum.KeyCode.S,
				Enum.KeyCode.D,
				Enum.KeyCode.Space,
			);
			this.poser.bind(char.FindFirstChild("Torso"));
			UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
			UserInputService.MouseIconEnabled = true;
			hideUnhideAccessories(false);
		} else {
			for (const c of this.lockConns) c.Disconnect();
			this.lockConns.clear();
			if (this.lockedRoot !== undefined) this.lockedRoot.Anchored = false;
			this.lockedRoot = undefined;
			ContextActionService.UnbindAction("InterventionSink");
			this.poser.release();
			UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter;
			UserInputService.MouseIconEnabled = getMouseIconEnabled();
			hideUnhideAccessories(!isThirdPerson());
		}
	}
}
