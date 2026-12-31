//src/server/services/medical/MedicalInterventionService.ts
import { Service, OnStart, OnTick } from "@flamework/core";
import { Entity } from "@rbxts/jecs";
import { Players, Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import { SETTING_ATTR } from "shared/data/settings/clientSettings";

const MAX_START_DIST = 8;
const MAX_DIST = 15;
const QUIT_DEBOUNCE = 4;
const PROMPT_TIMEOUT = 10;
const DUMMY = "FriendlyWilly";

const TICK_INTERVAL = 0.25;
const CHECK_INTERVAL = 0.5;
const POSE_LIMBS = new Set<string>(["Right Arm", "Left Arm", "Right Leg", "Left Leg"]);

interface Session {
	healer: Player;
	model: Model;
	patient?: Player;
}
const rootOf = (m: Model) => m.FindFirstChild("HumanoidRootPart") as BasePart | undefined;

@Service({})
export class MedicalInterventionService implements OnStart, OnTick {
	private sessions = new Map<Player, Session>(); // by healer
	private lockedUntil = new Map<string, number>(); // `${healer}:${patient}` after the patient quits
	private checkAccum = 0;
	private pending = new Map<Player, { healer: Player; model: Model; expires: number }>(); // by patient
	private tickAccum = 0;

	onStart() {
		RemoteEvents.requestMedicalIntervention.connect((healer, model) => this.request(healer, model));
		RemoteEvents.requestEndIntervention.connect((player) => {
			const asHealer = this.sessions.get(player);
			if (asHealer !== undefined) return this.end(asHealer, false);
			for (const [, s] of this.sessions) if (s.patient === player) return this.end(s, true);
		});
		Players.PlayerRemoving.Connect((p) => {
			const asPatient = this.pending.get(p);
			if (asPatient !== undefined) RemoteEvents.medicalInterventionStatus.fire(asPatient.healer, "denied");
			this.pending.delete(p);
			for (const [patient, req] of [...this.pending]) if (req.healer === p) this.pending.delete(patient);
			for (const [, s] of [...this.sessions]) if (s.healer === p || s.patient === p) this.end(s, false);
		});

		//response to healer
		RemoteEvents.respondMedicalIntervention.connect((patient, healer, accept) => {
			const p = this.pending.get(patient);
			if (p === undefined || p.healer !== healer) return;
			this.pending.delete(patient);
			if (accept !== true) this.lock(healer, patient);
			if (accept !== true || !this.begin({ healer, model: p.model, patient })) {
				RemoteEvents.medicalInterventionStatus.fire(healer, "denied");
			}
		});
		RemoteEvents.requestPatientPose.connect((healer, limb) => {
			const s = this.sessions.get(healer);
			if (s?.patient === undefined) return;
			if (limb !== undefined && (!typeIs(limb, "string") || !POSE_LIMBS.has(limb))) return;
			RemoteEvents.patientPose.fire(s.patient, limb);
		});

		RemoteEvents.requestPatientPose.connect((healer, limb) => {
			const s = this.sessions.get(healer);
			if (s === undefined) return;
			if (limb !== undefined && (!typeIs(limb, "string") || !POSE_LIMBS.has(limb))) return;
			s.model.SetAttribute("PosedLimb", limb); // works for players and the dummy
		});
	}

	onTick(dt: number): void {
		if (this.sessions.size() === 0 && this.pending.size() === 0) return; // idle
		this.tickAccum += dt;
		if (this.tickAccum < TICK_INTERVAL) return;
		this.tickAccum = 0;

		const now = os.clock();
		for (const [patient, req] of [...this.pending]) {
			if (now < req.expires) continue;
			this.pending.delete(patient);
			RemoteEvents.medicalInterventionStatus.fire(req.healer, "timeout");
			RemoteEvents.medicalInterventionPromptClosed.fire(patient);
		}

		for (const [, s] of [...this.sessions]) {
			const a = s.healer.Character !== undefined ? rootOf(s.healer.Character) : undefined;
			const b = rootOf(s.model);
			if (a === undefined || b === undefined || a.Position.sub(b.Position).Magnitude > MAX_DIST)
				this.end(s, false);
		}
	}

	/** entity the healer's treatments land on, or undefined when they aren't in a session */
	public getPatientEntity(healer: Player): Entity | undefined {
		const s = this.sessions.get(healer);
		if (s === undefined) return undefined;
		return s.patient !== undefined ? ref.find(s.patient) : ref.find(s.model);
	}

	public isHealing(healer: Player) {
		return this.sessions.has(healer);
	}

	private request(healer: Player, model: Model) {
		// print("request", healer.Name, model.GetFullName());
		if (!typeIs(model, "Instance") || !model.IsA("Model") || this.sessions.has(healer)) return;
		const root = healer.Character?.PrimaryPart,
			target = model.PrimaryPart;
		if (root === undefined || target === undefined || root.Position.sub(target.Position).Magnitude > MAX_START_DIST)
			return;

		const patient = Players.GetPlayerFromCharacter(model);
		if (patient === undefined) {
			// NPCs have no consent to ask for
			const isDummy = model.Name === DUMMY && model.Parent === Workspace.FindFirstChild("Characters");
			const isWandAlly = model.GetAttribute("NpcCategory") === "ally" && model.IsDescendantOf(Workspace);
			if (isDummy || isWandAlly) this.begin({ healer, model });
			return;
		}
		if (patient === healer || this.pending.has(patient) || this.isBusy(patient)) return;
		const left = (this.lockedUntil.get(`${healer.UserId}:${patient.UserId}`) ?? 0) - os.clock();
		if (left > 0) {
			RemoteEvents.medicalInterventionCooldown.fire(healer, patient.UserId, left);
			return;
		}

		if (patient.GetAttribute(SETTING_ATTR.medicalIntervention) === "given") {
			this.begin({ healer, model, patient });
			return;
		}
		this.pending.set(patient, { healer, model, expires: os.clock() + PROMPT_TIMEOUT });
		RemoteEvents.medicalInterventionPrompt.fire(patient, healer);
		RemoteEvents.medicalInterventionStatus.fire(healer, "pending");
		task.delay(PROMPT_TIMEOUT, () => {
			if (this.pending.get(patient)?.healer === healer) this.pending.delete(patient);
		});
	}

	private isBusy(p: Player) {
		if (this.sessions.has(p)) return true;
		for (const [, s] of this.sessions) if (s.patient === p) return true;
		return false;
	}

	private begin(s: Session): boolean {
		if (this.sessions.has(s.healer) || (s.patient !== undefined && this.isBusy(s.patient))) return false;
		this.sessions.set(s.healer, s);
		RemoteEvents.medicalInterventionStarted.fire(s.healer, s.model, s.healer);
		if (s.patient) RemoteEvents.medicalInterventionStarted.fire(s.patient, s.model, s.healer);
		return true;
	}

	private end(s: Session, byPatient: boolean) {
		if (this.sessions.get(s.healer) !== s) return;
		this.sessions.delete(s.healer);
		if (byPatient && s.patient) if (byPatient && s.patient) this.lock(s.healer, s.patient);
		s.model.SetAttribute("PosedLimb", undefined);
		RemoteEvents.medicalInterventionEnded.fire(s.healer);
		if (s.patient) RemoteEvents.medicalInterventionEnded.fire(s.patient);
	}

	private lock(healer: Player, patient: Player) {
		this.lockedUntil.set(`${healer.UserId}:${patient.UserId}`, os.clock() + QUIT_DEBOUNCE);
		RemoteEvents.medicalInterventionCooldown.fire(healer, patient.UserId, QUIT_DEBOUNCE);
	}
}
