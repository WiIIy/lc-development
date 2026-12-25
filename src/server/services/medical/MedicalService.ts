// src/server/services/medical/MedicalService.ts
import { Service, OnStart, OnTick } from "@flamework/core";
import { Entity, Name } from "@rbxts/jecs";
import { Players, Workspace } from "@rbxts/services";
import { observer, ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import world from "shared/world";
import { DEBUFF_DURATION, DEBUFF_IDS, DEBUFF_RULES, canAffect } from "shared/data/medical/debuffRules";
import { reconcileArms } from "server/systems/medical/DisableArm";
import { BLOOD_VOLUME_MAX, TREATED_DURATION } from "shared/data/medical/medicalDefaults";
import { OFFHAND_SLOT, EMPTY_ITEM_NAME, ALL_ITEMS } from "shared/data/items/all";
import { canBeCrutch } from "shared/data/items/itemRegistry";
import { cannotUseItems, getBrokenLegSide, isArmDisabled, isVegetative } from "shared/utils/medical/armState";
import { makeWound } from "shared/data/medical/woundData";
import { syncBandages } from "server/systems/medical/WoundBandages";
import { MedicalInterventionService } from "./MedicalInterventionService";
import { ItemAssets } from "shared/data/items/modelassets";
import { prepareItemModel, weldItemToHand } from "shared/data/items/weldItems";
import { EQUIPPED_CLONE_ATTRIBUTE } from "shared/utils/npc/attack/npcHeldWeapon";
import { InventoryService } from "../inventory/InventoryService";
import { syncSplints } from "server/systems/medical/SplintModels";
import { SPLINT_HEAL_DURATION, SPLINT_USELESS_DURATION } from "shared/data/medical/splintData";
import { canBandage, TOURNIQUET_HEAL_DURATION, BANDAGE_COVER_REDUCTION } from "shared/data/medical/woundRules";


const LOG_MAX = 50;
const POLL = 0.25;
const FRIENDLY_WILLY_NAME = "FriendlyWilly"; // the practice dummy model in Workspace

const GREEN = Color3.fromRGB(5, 97, 36);
const RED = Color3.fromRGB(111, 36, 37);

interface ButtonSelection {
	effect: DebuffId;
	bodyPart: DebuffBodyPart;
	target: MedicalTarget;
	player: Player; // needed to resolve the "self" target
}

function expand(bodyPart: DebuffBodyPart): DebuffBodyPart[] {
	return bodyPart === "Both Eyes" ? ["Left Eye", "Right Eye"] : [bodyPart];
}

function makeEffect(effect: DebuffId, bodyPart: DebuffBodyPart, duration?: number): StatusEffect {
	return {
		id: effect as StatusEffect["id"],
		bodyPart: bodyPart as StatusEffect["bodyPart"],
		startTime: os.time(),
		type: "debuff",
		durationLeft: duration,
		wound: makeWound(effect, bodyPart)
	};
}

const keyOf = (s: StatusEffect) => `${s.id}|${s.bodyPart ?? ""}`;

@Service({})
export class MedicalService implements OnStart, OnTick {
	private logEntries: MedicalLogEntry[] = [];
	/** last effect list we logged for each entity, so any write (ours or anyone else's) gets diffed once */
	private snapshots = new Map<Entity, StatusEffect[]>();

	private buttonSelections = new Map<BasePart, ButtonSelection>();
	private armStates = new Map<Entity, { Right: boolean; Left: boolean }>();

	private expiry = new Map<Entity, thread>();
	private writing = false;

	private props = new Map<Player, Model>();
	private static readonly BANDAGEABLE = new Set<string>(["Bleeding", "ProfuseBleeding", "Laceration"]);
	private static readonly EXTRACTABLE = new Set<string>(["Bullet", "Shrapnel"]);

	private guided = new Set<Model>();
	private guideAccum = 0;

	constructor(private readonly intervention: MedicalInterventionService,private readonly inventoryService: InventoryService) {}


	onStart(): void {
		RemoteEvents.requestMedicalAction.connect((player, action) => this.handle(player, action));
		RemoteEvents.requestMedicalLogHistory.connect((player) => {
			RemoteEvents.medicalLogHistory.fire(player, this.logEntries);
		});

		RemoteEvents.selectMedicalButton.connect((player, button, effect, bodyPart, target) => {
			const folder = Workspace.FindFirstChild("friendlyWillyButtons");
			if (folder === undefined || !button.IsDescendantOf(folder)) return; // only our buttons
			if (!canAffect(effect, bodyPart)) return;
			this.buttonSelections.set(button, { effect, bodyPart, target, player });
			this.refreshButtons();
		});

		
		RemoteEvents.requestToggleCrutch.connect((player, slot) => this.toggleCrutch(player, slot));

		RemoteEvents.requestTreatWound.connect((player, item, effect, bodyPart) => this.treatWound(player, item, effect, bodyPart));

		observer(world.query(Components.ActiveStatusEffects), (e) => {
			if (this.writing) return;
			const effects = world.get(e, Components.ActiveStatusEffects) ?? [];
			if (!this.snapshots.has(e)) { this.snapshots.set(e, effects); }
			else this.diffAndLog(e, effects, "external");
			this.scheduleExpiry(e, effects);
		});

		RemoteEvents.requestMedicalProp.connect((player, item, hand) => this.setProp(player, item, hand));

		Players.PlayerRemoving.Connect((p) => this.props.delete(p));
		RemoteEvents.requestGuide.connect((player, model, on) => this.guide(player, model, on));
	}

	onTick(dt: number): void {
		if (this.guided.size() === 0) return; // nothing guided, nothing to do
		this.guideAccum += dt;
		if (this.guideAccum < 0.5) return;
		this.guideAccum = 0;

		for (const model of [...this.guided]) {
			const id = model.GetAttribute("GuidedBy");
			if (model.Parent === undefined || id === undefined) { this.guided.delete(model); continue; }
			const guide = typeIs(id, "number") ? Players.GetPlayerByUserId(id)?.Character?.PrimaryPart : undefined;
			const me = model.PrimaryPart;
			if (guide === undefined || me === undefined || guide.Position.sub(me.Position).Magnitude > 20) {
				model.SetAttribute("GuidedBy", undefined); // guide left or wandered off
				this.guided.delete(model);
			}
		}
	}

	private refreshButtons() {
		const dead: BasePart[] = [];
		for (const [button, sel] of this.buttonSelections) {
			if (button.Parent === undefined) {
				dead.push(button);
				continue;
			}
			const e = this.resolveTarget(sel.player, sel.target, true);
			const effects = e !== undefined ? (world.get(e, Components.ActiveStatusEffects) ?? []) : [];
			const on = expand(sel.bodyPart).every((p) =>
				effects.some((s) => (s.id as string) === sel.effect && (s.bodyPart as string) === p),
			);
			button.SetAttribute("On", on);
			button.Color = on ? GREEN : RED;
		}
		for (const b of dead) this.buttonSelections.delete(b);
	}


	// ---------- logging ----------

	public emit(text: string) {
		const entry: MedicalLogEntry = { time: os.time(), text };
		this.logEntries.push(entry);
		if (this.logEntries.size() > LOG_MAX) this.logEntries.remove(0);
		RemoteEvents.medicalLogEntry.broadcast(entry);
	}

	private nameOf(e: Entity): string {
		const ally = world.get(e, Components.Ally);
		if (ally !== undefined) return ally.displayName;
		const plr = world.get(e, Components.Player);
		if (plr !== undefined) return plr.Name;
		return world.get(e, Name) ?? `entity ${e}`;
	}

	private diffAndLog(e: Entity, after: StatusEffect[], reason: ChangeReason, actor?: Player) {
		const before = this.snapshots.get(e) ?? [];
		this.snapshots.set(e, after);
		const name = this.nameOf(e);

		const beforeKeys = new Set(before.map(keyOf));
		const afterKeys = new Set(after.map(keyOf));

		for (const s of after) {
			if (beforeKeys.has(keyOf(s))) continue;
			const dur = s.durationLeft !== undefined ? ` for ${s.durationLeft} seconds` : " until treated";
			const by = actor !== undefined ? ` (inflicted by ${actor.Name})` : "";
			this.emit(`[${name}] has ${s.id} on ${(s.bodyPart ?? "body").upper()}${dur}${by}`);
		}
		for (const s of before) {
			if (afterKeys.has(keyOf(s))) continue;
			const label = `${s.id} (${(s.bodyPart ?? "body").upper()})`;

			if (actor !== undefined && reason !== "expired") {
				this.emit(`[${name}] ${label} removed by ${actor.Name}`);
			} else {
				this.emit(`[${name}] ${label} has been lifted`);
			}
		}

		this.refreshButtons()
	}

	/** every write in this service goes through here */
	public writeEffects(e: Entity, list: StatusEffect[], reason: ChangeReason, actor?: Player) {
		if (!this.snapshots.has(e)) this.snapshots.set(e, world.get(e, Components.ActiveStatusEffects) ?? []);
		this.writing = true;
		world.set(e, Components.ActiveStatusEffects, list); // observer runs inside this call and sees writing = true
		this.writing = false;
		reconcileArms(e);
		syncBandages(
			world.get(e, Components.Humanoid)?.Parent as Model | undefined,
			list.filter((s) => !(s.sutured === true && s.covered !== true)),
		);
		syncSplints(world.get(e, Components.Humanoid)?.Parent as Model | undefined, list);
		
		// const plr = world.get(e, Components.Player);
		this.afterEffectsChanged(e);
		this.diffAndLog(e, list, reason, actor);
		this.scheduleExpiry(e, list);
	}

	// ---------- actions ----------

	private handle(player: Player, action: MedicalAction) {
		const e = this.resolveTarget(player, action.target);
		if (e === undefined) return;

		switch (action.kind) {
			case "inflict":
				this.inflict(player, e, action.effect, action.bodyPart);
				break;
			case "remove":
				this.remove(player, e, action.effect, action.bodyPart);
				break;
			case "clear":
				this.writeEffects(e, [], "cleared", player);
				break;
			case "randomize":
				this.randomize(player, e);
				break;
			case "setStat":
				this.applyStat(e, action);
				break;
		}
	}

	private remove(player: Player, e: Entity, effect: DebuffId, bodyPart: DebuffBodyPart) {
		if (!canAffect(effect, bodyPart)) return;

		const parts = expand(bodyPart) as string[];
		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		const Next = list.filter((s) => !((s.id as string) === effect && parts.includes(s.bodyPart as string)));
		if (Next.size() === list.size()) return; // nothing was active

		// world.set(e, Components.ActiveStatusEffects, Next);
		// reconcileArms(e); // only matters for players, harmless for npcs without a Player component
		this.writeEffects(e, Next, "removed", player);
	}

	public resolveTarget(player: Player, target: MedicalTarget, quiet = false): Entity | undefined {
		if (target === "self") {
			const playerEntity = ref.find(player);
			if (playerEntity === undefined && !quiet) warn(`[MedicalService] no entity for ${player.Name}`);
			return playerEntity;
		}
		const model = Workspace.FindFirstChild("Characters")?.FindFirstChild(FRIENDLY_WILLY_NAME) as Model | undefined;
		const e = model !== undefined ? ref.find(model) : undefined;
		if (e === undefined && !quiet) warn(`[MedicalService] ${FRIENDLY_WILLY_NAME} has no entity yet`);
		return e;
	}

	private withEffect(list: StatusEffect[], effect: DebuffId, bodyPart: DebuffBodyPart, duration?: number) {
		const result = [...list];
		for (const part of expand(bodyPart)) {
			const exists = result.some((s) => (s.id as string) === effect && (s.bodyPart as string) === part);
			if (!exists) result.push(makeEffect(effect, part, duration));
		}
		return result;
	}

	private inflict(player: Player, e: Entity, effect: DebuffId, bodyPart: DebuffBodyPart, duration?: number) {
		if (!canAffect(effect, bodyPart)) {
			warn(`[MedicalService] "${effect}" can't affect "${bodyPart}", rejected`);
			return;
		}
		const current = world.get(e, Components.ActiveStatusEffects) ?? [];
		const parts = expand(bodyPart) as string[];
		const active = parts.every((p) =>
			current.some((s) => (s.id as string) === effect && (s.bodyPart as string) === p),
		);

		if (active) {
			// green button: toggle off
			const remaining = current.filter(
				(s) => !((s.id as string) === effect && parts.includes(s.bodyPart as string)),
			);
			this.writeEffects(e, remaining, "cleared", player);
			return;
		}
		this.writeEffects(
			e,
			this.withEffect(current, effect, bodyPart, duration ?? DEBUFF_DURATION[effect]),
			"external",
			player,
		);
	}

	private randomize(player: Player, e: Entity) {
		let list: StatusEffect[] = [];
		for (const effect of DEBUFF_IDS) {
			if (effect === "Vegetative" || math.random() < 0.5) continue;
			if (math.random() < 0.5) continue;
			const parts = DEBUFF_RULES[effect];
			list = this.withEffect(list, effect, parts[math.random(0, parts.size() - 1)], DEBUFF_DURATION[effect]);
		}
		if (list.size() === 0) {
			const effect = DEBUFF_IDS[math.random(0, DEBUFF_IDS.size() - 1)];
			const parts = DEBUFF_RULES[effect];
			list = this.withEffect(list, effect, parts[math.random(0, parts.size() - 1)], DEBUFF_DURATION[effect]);
		}
		this.writeEffects(e, list, "replaced", player);
	}

	/** Call from your item system when a bandage is used. */
	private treatWound(player: Player, item: string, effect: string, bodyPart: string) {
		if (!typeIs(item, "string") || !typeIs(effect, "string") || !typeIs(bodyPart, "string")) return;
		if (item !== "Bandage") return;
		const e = this.intervention.isHealing(player)
			? this.intervention.getPatientEntity(player)
			: this.resolveTarget(player, "self");
		if (e === undefined) return;
		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		const wound = list.find(
			(s) =>
				(s.id as string) === effect &&
				(s.bodyPart as string) === bodyPart &&
				(effect === "Splint" ? s.splintSide !== undefined && s.treated !== true : canBandage(s)),
		);
		if (wound === undefined) return;

		const now = os.time();
		let changed: StatusEffect;
		let secures = false;
		if (effect === "Bleeding") {
			changed = { ...wound, treated: true, startTime: now, durationLeft: TREATED_DURATION };
		} else if (effect === "Fracture") {
			changed = { ...wound, treated: true, startTime: now, durationLeft: SPLINT_HEAL_DURATION };
		} else if (effect === "Splint") {
			changed = { ...wound, treated: true, startTime: now, durationLeft: SPLINT_USELESS_DURATION };
		} else if (effect === "ProfuseBleeding" && wound.tourniquetY !== undefined && wound.treated === true) {
			secures = true;
			changed = { ...wound, secured: true, startTime: now, durationLeft: TOURNIQUET_HEAL_DURATION };
		} else {
			// laceration, or profuse without a working tourniquet: shorter, still bleeding
			const left = wound.durationLeft;
			changed = {
				...wound,
				covered: true,
				durationLeft: left !== undefined ? math.max(0, left - BANDAGE_COVER_REDUCTION) : undefined,
			};
		}

		const updated = list
			.filter((s) => !(secures && s.residual === true && (s.bodyPart as string) === bodyPart))
			.map((s) => (s === wound ? changed : s));
		this.writeEffects(e, updated, "external", player);
		this.emit(`[${this.nameOf(e)}] BANDAGE applied by ${player.Name} on ${bodyPart.upper()} (${effect})`);
	}

	private applyStat(e: Entity, input: Extract<MedicalAction, { kind: "setStat" }>) {
		const health = world.get(e, Components.Health);
		const humanoid = world.get(e, Components.Humanoid);


		switch (input.stat) {
			case "maxHealth": {
				if (health === undefined || input.value === undefined || input.value !== input.value) return;
				const max = math.clamp(input.value, 1, 10000);
				const current = math.min(health.current, max);
				world.set(e, Components.Health, { current, max });
				if (humanoid !== undefined) {
					humanoid.MaxHealth = max;
					humanoid.Health = current;
				}
				break;
			}
			case "health": {
				if (health === undefined  || input.value === undefined || input.value !== input.value) return;
				const current = math.clamp(input.value, 0, health.max);
				world.set(e, Components.Health, { current, max: health.max });
				if (humanoid !== undefined) humanoid.Health = current; // regen trusts the humanoid
				break;
			}
			case "bloodPressure":
				if (input.systolic !== input.systolic  || input.systolic=== undefined  || input.diastolic === undefined   || input.diastolic !== input.diastolic) return;
				world.set(e, Components.BloodPressure, {
					systolic: math.clamp(input.systolic, 40, 300),
					diastolic: math.clamp(input.diastolic, 20, 200),
				});
				break;
			case "bloodVolume":
				if (input.value !== input.value  || input.value === undefined) return;
				world.set(e, Components.BloodVolume, {
					current: math.clamp(input.value, 0, BLOOD_VOLUME_MAX),
					max: BLOOD_VOLUME_MAX,
				});
				break;
			case "saturation":
				if (input.value !== input.value || input.value === undefined) return;
				world.set(e, Components.Saturation, math.clamp(input.value, 0, 1));
				break;
		}
	}

	public toggleCrutch(player: Player, slot: string) {
		if (!typeIs(slot, "string")) return;
		const profile = this.inventoryService.getProfile(player);
		const pe = ref.find(player);
		if (!profile || pe === undefined) return;

		if (slot === OFFHAND_SLOT) { // unequip -> first free hotbar/backpack slot
			const free = profile.Data.Items.find((i) => i.name === EMPTY_ITEM_NAME && i.slot !== OFFHAND_SLOT);
			if (free) this.inventoryService.moveOrSwapItemInProfile(player, OFFHAND_SLOT, free.slot);
			return;
		}
		const item = profile.Data.Items.find((i) => i.slot === slot);
		if (!item || item.name === EMPTY_ITEM_NAME || !canBeCrutch(item.name)) return;
		if (getBrokenLegSide(pe) === undefined) return; // nothing to support
		this.inventoryService.moveOrSwapItemInProfile(player, slot, OFFHAND_SLOT);
	}

	private afterEffectsChanged(e: Entity) {
		const plr = world.get(e, Components.Player);
		const inv = this.inventoryService;

		const model = world.get(e, Components.Humanoid)?.Parent as Model | undefined;
		model?.SetAttribute("Vegetative", isVegetative(e));
		model?.SetAttribute("CannotUseItems", cannotUseItems(e));
		if (!isVegetative(e)) { model?.SetAttribute("GuidedBy", undefined); if (model) this.guided.delete(model); }

		if (plr === undefined || inv === undefined) return;
		const prev = this.armStates.get(e) ?? { Right: false, Left: false };
		const now = { Right: isArmDisabled(e, "Right"), Left: isArmDisabled(e, "Left") };
		this.armStates.set(e, now);
		for (const hand of ["Right", "Left"] as Hand[]) {
			if (!prev[hand] && now[hand]) inv.dropHeldOnArmBreak(plr, hand);
		}
		inv.syncClientInventory(plr);
	}


	private scheduleExpiry(e: Entity, list: StatusEffect[]) {
		const old = this.expiry.get(e);
		if (old !== undefined) task.cancel(old);
		const now = os.time();
		let Next = math.huge;
		for (const s of list)
			if (s.durationLeft !== undefined && s.startTime !== undefined)
				Next = math.min(Next, s.startTime + s.durationLeft - now);
		if (Next === math.huge) { this.expiry.delete(e); return; }
		this.expiry.set(e, task.delay(math.max(Next, 0) + 0.05, () => {
			this.expiry.delete(e);
			const cur = world.get(e, Components.ActiveStatusEffects) ?? [];
			const t = os.time();
			const alive = cur.filter((s) => s.durationLeft === undefined || s.startTime === undefined || t < s.startTime + s.durationLeft);
			if (alive.size() !== cur.size()) this.writeEffects(e, alive, "expired");
			else this.scheduleExpiry(e, cur);
		}));
	}

	private setProp(player: Player, item: string | undefined, hand: Hand) {
		this.props.get(player)?.Destroy();
		this.props.delete(player);
		const char = player.Character;
		if (item === undefined || char === undefined || !typeIs(item, "string") || (hand !== "Right" && hand !== "Left")) return;
		const template = ALL_ITEMS.includes(item) ? ItemAssets[item] : undefined;
		if (template === undefined) return;
		const model = template.Clone() as BaseItemModel;
		model.SetAttribute("MedicalProp", true); // replaces EQUIPPED_CLONE_ATTRIBUTE so it is visible in client medical view
		prepareItemModel(model);
		model.Parent = char;
		if (!weldItemToHand(model, char, hand)) { model.Destroy(); return; }
		this.props.set(player, model);
	}

	private guide(player: Player, model: Model, on: boolean) {
		if (!typeIs(model, "Instance") || !model.IsA("Model") || model.GetAttribute("Vegetative") !== true) return;
		const a = player.Character?.PrimaryPart, b = model.PrimaryPart;
		if (a === undefined || b === undefined || a.Position.sub(b.Position).Magnitude > 8) return;
		if (on) {
			if (model.GetAttribute("GuidedBy") === undefined) {
				model.SetAttribute("GuidedBy", player.UserId);
				this.guided.add(model);
			}
		} else if (model.GetAttribute("GuidedBy") === player.UserId) {
			model.SetAttribute("GuidedBy", undefined);
			this.guided.delete(model);
		}
	}
}
