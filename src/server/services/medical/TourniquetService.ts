// src/server/services/medical/TourniquetService.ts
import { Service, OnStart } from "@flamework/core";
import { Entity } from "@rbxts/jecs";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import world from "shared/world";
import { ITEM_ICON_MAP } from "shared/data/items/icons";
import { DEBUFF_DURATION } from "shared/data/medical/debuffRules";
import {
	hasLooseTourniquet,
	TOURNIQUET_MARGIN,
	TOURNIQUET_REQUIRES_ITEM,
	TOURNIQUET_Y_LIMIT,
} from "shared/data/medical/woundRules";
import { MedicalService } from "./MedicalService";
import { MedicalInterventionService } from "./MedicalInterventionService";
import { InventoryService } from "../inventory/InventoryService";

@Service({})
export class TourniquetService implements OnStart {
	constructor(
		private readonly medical: MedicalService,
		private readonly intervention: MedicalInterventionService,
		private readonly inventory: InventoryService,
	) {}

	onStart() {
		RemoteEvents.requestTourniquet.connect((p, bodyPart, y) => this.apply(p, bodyPart, y));
		RemoteEvents.requestRemoveTourniquet.connect((p) => this.remove(p));
	}

	private target(p: Player): Entity | undefined {
		return this.intervention.isHealing(p)
			? this.intervention.getPatientEntity(p)
			: this.medical.resolveTarget(p, "self");
	}

	private apply(healer: Player, bodyPart: string, y: number) {
		if (!typeIs(bodyPart, "string") || !typeIs(y, "number") || y !== y) return;
		const e = this.target(healer);
		if (e === undefined) return;
		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		// a badly placed one (not treated) can be moved, a working one can't
		const wound = list.find(
			(s) =>
				(s.id as string) === "ProfuseBleeding" &&
				(s.bodyPart as string) === bodyPart &&
				s.treated !== true &&
				s.wound !== undefined,
		);
		if (wound === undefined) return;

		let owned = wound.tourniquetOwned === true;
		if (!owned) {
			const slot = this.inventory.getProfile(healer)?.Data.Items.find((i) => i.name === "Tourniquet")?.slot;
			if (slot !== undefined) {
				this.inventory.takeOne(healer, slot, false);
				owned = true;
			} else if (TOURNIQUET_REQUIRES_ITEM) return;
		}

		const height = math.clamp(y, -TOURNIQUET_Y_LIMIT, TOURNIQUET_Y_LIMIT);
		const works = height >= wound.wound!.y + TOURNIQUET_MARGIN;
		const updated = list.map((s) =>
			s === wound
				? {
						...s,
						tourniquetY: height,
						tourniquetOwned: owned,
						treated: works,
						durationLeft: works ? undefined : s.durationLeft, // held until bandaged
					}
				: s,
		);

		const bleeding = list.some((s) => (s.id as string) === "Bleeding" && (s.bodyPart as string) === bodyPart);
		if (works && !bleeding) {
			updated.push({
				id: "Bleeding" as StatusEffect["id"],
				bodyPart: bodyPart as StatusEffect["bodyPart"],
				startTime: os.time(),
				type: "debuff",
				durationLeft: DEBUFF_DURATION.Bleeding,
				residual: true, // no wound dot, it's the same hole
			});
		}
		this.medical.writeEffects(e, updated, "external", healer);
	}

	/** Cancel button: takes off every tourniquet that hasn't been bandaged yet */
	private remove(healer: Player) {
		const e = this.target(healer);
		if (e === undefined) return;
		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		const loose = list.filter(hasLooseTourniquet);
		if (loose.size() === 0) return;
		const parts = new Set<string>(loose.map((s) => s.bodyPart as string));

		const updated = list
			.filter((s) => !(s.residual === true && parts.has(s.bodyPart as string)))
			.map((s) =>
				hasLooseTourniquet(s)
					? {
							...s,
							tourniquetY: undefined,
							tourniquetOwned: undefined,
							treated: false,
							startTime: os.time(),
							durationLeft: DEBUFF_DURATION.ProfuseBleeding,
						}
					: s,
			);
		this.medical.writeEffects(e, updated, "external", healer);

		for (const s of loose) {
			if (s.tourniquetOwned === true)
				this.inventory.addItemToProfile(healer, "Tourniquet", ITEM_ICON_MAP["Tourniquet"], undefined);
		}
	}
}
