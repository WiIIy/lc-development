import { Controller, OnRender, OnStart } from "@flamework/core";
import { subscribe } from "@rbxts/charm";
import { Players, UserInputService, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import {
	beingTreatedBy,
	interventionCandidate,
	interventionHold,
	interventionPatient,
	interventionRequestFrom,
	interventionStatus,
	medicalViewActive,
} from "client/clientAtoms";
import Make from "@rbxts/make";

const HOLD_TIME = 2.5;
const REACH = 8;

/** the player character or dummy under the crosshair, if any. Exported so the tap-Y handler can step aside */
export function getInterventionCandidate(): Model | undefined {
	const cam = Workspace.CurrentCamera;
	const me = Players.LocalPlayer.Character;
	if (!cam || !me) return undefined;
	const params = new RaycastParams();
	params.FilterDescendantsInstances = [me];
	params.FilterType = Enum.RaycastFilterType.Exclude;
	const hit = Workspace.Raycast(cam.CFrame.Position, cam.CFrame.LookVector.mul(REACH), params);
	const model = hit?.Instance.FindFirstAncestorOfClass("Model");
	if (model === undefined || model.FindFirstChildOfClass("Humanoid") === undefined) return undefined;
	if (Players.GetPlayerFromCharacter(model) !== undefined || model.Name === "FriendlyWilly") return model;
	return undefined;
}
export const isBeingTreated = () => beingTreatedBy() !== undefined;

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
		DepthMode: Enum.HighlightDepthMode.Occluded,
	});

	private updateCandidate() {
		const busy = medicalViewActive() || isBeingTreated() || interventionPatient() !== undefined;
		const can = busy ? undefined : getInterventionCandidate();
		if (can === interventionCandidate()) return;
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
			if (healer === Players.LocalPlayer) {
				interventionPatient(patient);
				medicalViewActive(true); // the view controller reads interventionPatient() to pick its mode
			} else {
				beingTreatedBy(healer);
				this.thirdPerson(true);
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
			}
		});

		let statusToken = 0;

		RemoteEvents.medicalInterventionStatus.connect((status) => {
			statusToken++;
			interventionStatus(status);
			if (status === "pending") return; // stays until the server answers
			const mine = statusToken;
			task.delay(3, () => {
				if (statusToken === mine) interventionStatus(undefined);
			});
		});
		RemoteEvents.medicalInterventionPromptClosed.connect(() => interventionRequestFrom(undefined));
		// healer leaving the view by any means ends the session
		subscribe(medicalViewActive, (a) => {
			if (!a && interventionPatient() !== undefined) RemoteEvents.requestEndIntervention.fire();
		});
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
		interventionRequestFrom(undefined);
		RemoteEvents.respondMedicalIntervention.fire(healer, accept);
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
}
