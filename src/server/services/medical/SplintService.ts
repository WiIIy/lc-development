// src/server/services/medical/SplintService.ts
import { Service, OnStart, OnTick } from "@flamework/core";
import { Entity, Name } from "@rbxts/jecs";
import { Players } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import world from "shared/world";
import { ITEM_ICON_MAP } from "shared/data/items/icons";
import { isSideWounded, isUnsecured, SPLINT_REQUIRES_ITEM } from "shared/data/medical/splintData";
import { MedicalService } from "./MedicalService";
import { InventoryService } from "../inventory/InventoryService";
import { MedicalInterventionService } from "./MedicalInterventionService";

const isSplintable = (s: StatusEffect) => (s.id as string) === "Fracture" || (s.id as string) === "Splint";
const LIMBS = new Set<string>(["Left Arm", "Right Arm", "Left Leg", "Right Leg"]);
const SIDES = new Set<string>(["Front", "Left", "Right"]);

interface Pending {
	healer: Player;
	patient: Entity;
	bodyPart: string;
	item?: Entity; // the splint taken from the healer's inventory, if any
}

/** "drop" = it falls off, "return" = healer pressed Cancel */
type Outcome = "drop" | "return";

@Service({})
export class SplintService implements OnStart, OnTick {
	private pending: Pending[] = [];
	private accum = 0;

	constructor(
		private readonly medical: MedicalService,
		private readonly intervention: MedicalInterventionService,
		private readonly inventory: InventoryService,
	) {}

	onStart() {
		RemoteEvents.requestPlaceSplint.connect((p, bodyPart, side) => this.place(p, bodyPart, side));
		RemoteEvents.requestAbortSplint.connect((p, cancelled) =>
			this.abort(p, cancelled === true ? "return" : "drop"),
		);
		Players.PlayerRemoving.Connect((p) => this.abort(p, "drop"));
	}

	onTick(dt: number) {
		if (this.pending.size() === 0) return;
		this.accum += dt;
		if (this.accum < 0.25) return;
		this.accum = 0;

		this.pending = this.pending.filter((p) => {
			const effect = this.effectOf(p);
			if (effect === undefined) {
				this.giveBack(p, "return"); // fracture expired or was cleared mid-application
				return false;
			}
			if (effect.treated === true) {
				this.consume(p);
				return false;
			}
			const hum = p.healer.Character?.FindFirstChildOfClass("Humanoid");
			if (hum === undefined || hum.Health <= 0) {
				this.fallOff(p);
				return false;
			}
			return true;
		});
	}

	private effectOf(p: Pending): StatusEffect | undefined {
		if (!world.contains(p.patient)) return undefined;
		return world
			.get(p.patient, Components.ActiveStatusEffects)
			?.find((s) => isSplintable(s) && (s.bodyPart as string) === p.bodyPart && s.splintSide !== undefined);
	}

	private place(healer: Player, bodyPart: string, side: string) {
		if (!typeIs(bodyPart, "string") || !typeIs(side, "string") || !LIMBS.has(bodyPart) || !SIDES.has(side)) return;
		const e = this.intervention.isHealing(healer)
			? this.intervention.getPatientEntity(healer)
			: this.medical.resolveTarget(healer, "self");
		if (e === undefined) return;

		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		const onLimb = (s: StatusEffect) => (s.bodyPart as string) === bodyPart;
		const fractured = list.some((s) => onLimb(s) && (s.id as string) === "Fracture");

		const fits = (s: StatusEffect) =>
			onLimb(s) && (s.id as string) === "Fracture" && s.treated !== true && s.splintSide === undefined;
		const canPlace = fractured ? list.some(fits) : !list.some((s) => onLimb(s) && (s.id as string) === "Splint");
		if (!canPlace) return;

		const slot = this.inventory.getProfile(healer)?.Data.Items.find((i) => i.name === "Splint")?.slot;
		const item = slot !== undefined ? this.inventory.takeOne(healer, slot, true) : undefined;
		if (item === undefined && SPLINT_REQUIRES_ITEM) return;

		const splintSide = side as "Front" | "Left" | "Right";
		let updated: StatusEffect[];
		if (fractured) {
			// a real splint replaces any useless one on this limb
			updated = list
				.filter((s) => !(onLimb(s) && (s.id as string) === "Splint"))
				.map((s) => (fits(s) ? { ...s, splintSide, durationLeft: undefined } : s));
		} else {
			updated = [
				...list,
				{
					id: "Splint" as StatusEffect["id"],
					bodyPart: bodyPart as StatusEffect["bodyPart"],
					startTime: os.time(),
					type: "debuff",
					splintSide,
					wound: { side: "Front", y: -0.2, deep: true }, // gives it a dot to bandage
				},
			];
		}

		const hasPain = list.some((s) => (s.id as string) === "Pain" && (s.bodyPart as string) === bodyPart);
		if (isSideWounded(list, bodyPart, side) && !hasPain) {
			// tagged for later, does nothing yet
			updated.push({
				id: "Pain" as StatusEffect["id"],
				bodyPart: bodyPart as StatusEffect["bodyPart"],
				startTime: os.time(),
				type: "debuff",
				durationLeft: 60,
			});
		}

		this.pending.push({ healer, patient: e, bodyPart, item });
		this.medical.writeEffects(e, updated, "external", healer);
	}

	private abort(healer: Player, outcome: Outcome) {
		this.pending = this.pending.filter((p) => {
			if (p.healer !== healer) return true;
			const effect = this.effectOf(p);
			if (effect !== undefined && !isUnsecured(effect)) {
				this.consume(p); // secured just before the view closed
				return false;
			}
			if (effect !== undefined) {
				if (outcome === "drop") this.fallOff(p);
				else this.takeOff(p, "return");
			} else this.giveBack(p, "return");
			return false;
		});
	}

	private fallOff(p: Pending) {
		this.takeOff(p, "drop");
	}

	/** removes the splint from the limb, then hands the item back */
	private takeOff(p: Pending, outcome: Outcome) {
		const position = this.rootCFrame(p); // read before anything changes
		const list = world.get(p.patient, Components.ActiveStatusEffects) ?? [];
		const mine = (s: StatusEffect) => isSplintable(s) && (s.bodyPart as string) === p.bodyPart && isUnsecured(s);
		const updated = list
			.filter((s) => !(mine(s) && (s.id as string) === "Splint"))
			.map((s) => (mine(s) ? { ...s, splintSide: undefined } : s));
		this.medical.writeEffects(p.patient, updated, "external", p.healer);
		this.giveBack(p, outcome, position);
	}

	private rootCFrame(p: Pending): CFrame | undefined {
		const model = world.contains(p.patient)
			? (world.get(p.patient, Components.Humanoid)?.Parent as Model | undefined)
			: undefined;
		return (model ?? p.healer.Character)?.PrimaryPart?.CFrame;
	}

	private giveBack(p: Pending, outcome: Outcome, at = this.rootCFrame(p)) {
		if (outcome === "return") {
			if (p.item === undefined) return; // testing splint that was never owned
			if (this.inventory.addItemToProfile(p.healer, "Splint", ITEM_ICON_MAP["Splint"], p.item)) return;
		}
		// dropped, or inventory full
		let item = p.item;
		if (item === undefined) {
			item = world.entity();
			world.set(item, Name, "Splint");
		}
		this.inventory.dropEntityInWorld(item, at !== undefined ? at.mul(new CFrame(0, 0.5, -3)) : new CFrame());
	}

	private consume(p: Pending) {
		if (p.item !== undefined && world.contains(p.item)) world.delete(p.item);
	}

	/** splint used on a healthy limb: the item is gone, nothing else happens */
	private waste(healer: Player) {
		const slot = this.inventory.getProfile(healer)?.Data.Items.find((i) => i.name === "Splint")?.slot;
		if (slot === undefined) return;
		const item = this.inventory.takeOne(healer, slot, true);
		if (item !== undefined && world.contains(item)) world.delete(item);
	}
}
