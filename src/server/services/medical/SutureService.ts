// src/server/services/medical/SutureService.ts
import { Service, OnStart } from "@flamework/core";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import world from "shared/world";
import { DEBUFF_DURATION } from "shared/data/medical/debuffRules";
import { makeWound } from "shared/data/medical/woundData";
import {
	canSuture,
	SUTURE_HEAL_DURATION,
	SUTURE_KIT_ITEM,
	SUTURE_PASS_ACCURACY,
	SUTURE_REQUIRES_ITEM,
} from "shared/data/medical/sutureData";
import { MedicalService } from "./MedicalService";
import { MedicalInterventionService } from "./MedicalInterventionService";
import { InventoryService } from "../inventory/InventoryService";

@Service({})
export class SutureService implements OnStart {
	constructor(
		private readonly medical: MedicalService,
		private readonly intervention: MedicalInterventionService,
		private readonly inventory: InventoryService,
	) {}

	onStart() {
		RemoteEvents.requestSuture.connect((p, bodyPart, accuracy) => this.suture(p, bodyPart, accuracy));
	}

	private suture(healer: Player, bodyPart: string, accuracy: number) {
		if (!typeIs(bodyPart, "string") || !typeIs(accuracy, "number") || accuracy !== accuracy) return;
		if (SUTURE_REQUIRES_ITEM) {
			const kit = this.inventory.getProfile(healer)?.Data.Items.find((i) => i.name === SUTURE_KIT_ITEM);
			if (kit === undefined) return;
		}
		const e = this.intervention.isHealing(healer)
			? this.intervention.getPatientEntity(healer)
			: this.medical.resolveTarget(healer, "self");
		if (e === undefined) return;

		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		const wound = list.find((s) => canSuture(s) && (s.bodyPart as string) === bodyPart);
		if (wound === undefined) return;

		const now = os.time();
		const updated = list.map((s) =>
			s === wound
				? { ...s, treated: true, sutured: true, startTime: now, durationLeft: SUTURE_HEAL_DURATION }
				: s,
		);

		if (math.clamp(accuracy, 0, 1) < SUTURE_PASS_ACCURACY) {
			const bleed: StatusEffect = {
				id: "Bleeding" as StatusEffect["id"],
				bodyPart: bodyPart as StatusEffect["bodyPart"],
				startTime: now,
				type: "debuff",
				durationLeft: DEBUFF_DURATION.Bleeding,
				wound: makeWound("Bleeding", bodyPart as DebuffBodyPart), // own dot, so it can be bandaged
			};
			// one Bleeding per limb: a bandaged one reopens, an open one stays as it is
			const i = updated.findIndex((s) => (s.id as string) === "Bleeding" && (s.bodyPart as string) === bodyPart);
			if (i === -1) updated.push(bleed);
			else if (updated[i].treated === true) updated[i] = bleed;
		}

		this.medical.writeEffects(e, updated, "external", healer);
		this.medical.emit(
			`SUTURE by ${healer.Name} on ${bodyPart.upper()} (${math.floor(math.clamp(accuracy, 0, 1) * 100)}%)`,
		);
	}
}
