import { Service, OnStart, OnTick } from "@flamework/core";
import { Entity } from "@rbxts/jecs";
import { HttpService, Players } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import world from "shared/world";
import {
	BONESAW_REQUIRES_ITEM,
	HELD_LIMB_ATTRIBUTE,
	isLimbItemName,
	LIMB_FRESH_SECONDS,
	LIMB_ID,
	LIMB_PICKUP_RANGE,
	LIMB_STATE,
	limbItemName,
	STEM_REQUIRES_ITEM,
} from "shared/data/medical/amputationData";
import { AMPUTATION_STASIS } from "shared/data/medical/amputationModelData";
import { jointFrames, LIMB_JOINT, limbOf } from "shared/utils/medical/limbs";
import { HELD_HAND_ATTRIBUTE } from "shared/data/items/weldItems";
import { getItemIcon } from "shared/data/items/icons";
import { createEmptyItem } from "shared/utils/profile/createEmptyItem";
import { MedicalService } from "./MedicalService";
import { MedicalInterventionService } from "./MedicalInterventionService";
import { InventoryService } from "../inventory/InventoryService";
import { LIMB_OWNER } from "shared/utils/medical/limbOwner";
import { clearStubAccessories, makeStub, parkStub, refreshRig, restoreStub } from "server/systems/medical/amputeeRig";
import { buildAmputationModel } from "server/systems/medical/amputationModel";

const GRIP = "LimbGrip";
const COLLIDER = "LimbCollider";
const GRIP_C0 = new CFrame(0, -1, 0).mul(CFrame.Angles(math.rad(90), 0, 0));
const PALE = Color3.fromRGB(105, 110, 100);

interface LimbRecord {
	id: string;
	part: BasePart;
	kind: string;
	owner: string;
	source: Model; // the body it was originally cut from
	home: Model; // the amputation model it is parented to
	effects: StatusEffect[]; // debuffs frozen inside the limb
	state: "dropped" | "stored" | "held" | "attached";
	holder?: Player; // held / stored
	wearer?: Model; // attached
	necroticAt: number;
	necrotic: boolean;
	lastCFrame: CFrame;
}

@Service({})
export class LimbService implements OnStart, OnTick {
	private limbs = new Map<string, LimbRecord>();
	private hidden = new Map<Instance, number>(); // original transparency
	private bodies = new Map<Model, Model>(); // body -> its amputation model
	private sawing = new Map<Player, Model>(); // healer -> body being sawed
	private accum = 0;

	constructor(
		private readonly medical: MedicalService,
		private readonly intervention: MedicalInterventionService,
		private readonly inventory: InventoryService,
	) {
		// limb instances can't persist, so strip them from a loaded profile
		inventory.registerSessionStartListener((_player, profile) => {
			const items = profile.Data.Items;
			for (let i = 0; i < items.size(); i++) {
				if (isLimbItemName(items[i].name)) items[i] = createEmptyItem(items[i].slot, items[i].slotType);
			}
		});
		// a fresh body has all of its limbs
		inventory.registerCharacterReadyListener((player) => {
			const e = ref.find(player);
			if (e === undefined) return;
			const list = world.get(e, Components.ActiveStatusEffects) ?? [];
			const clean = list.filter((s) => s.id !== "Amputated" && s.id !== "Unintegrated");
			if (clean.size() !== list.size()) this.medical.writeEffects(e, clean, "external", player);
		});
	}

	onStart() {
		RemoteEvents.requestPrepareAmputation.connect((p, limb) => this.prepare(p, limb));
		RemoteEvents.requestCancelAmputation.connect((p) => this.cancel(p));
		RemoteEvents.requestAmputate.connect((p, limb) => this.amputate(p, limb));
		RemoteEvents.requestReattach.connect((p, id) => this.reattach(p, id));
		RemoteEvents.requestApplyStem.connect((p, limb) => this.applyStem(p, limb));
		RemoteEvents.requestPickUpLimb.connect((p, part) => this.pickUp(p, part));
		// re-weld on hand switch
		RemoteEvents.requestSetHand.connect((p) => task.defer(() => this.inventory.syncClientInventory(p)));
		this.inventory.registerSyncListener((p) =>
			task.defer(() => {
				this.refreshHeld(p);
				if (p.Character !== undefined) clearStubAccessories(p.Character); // item accessories get re-added
			}),
		);
		this.inventory.registerDropInterceptor((player, _e, slot) => {
			const item = this.inventory.getProfile(player)?.Data.Items.find((i) => i.slot === slot);
			const rec = item?.limbId !== undefined ? this.limbs.get(item.limbId) : undefined;
			if (rec === undefined) return false;
			this.inventory.removeItemFromProfile(player, slot);
			this.drop(rec, this.inFrontOf(player) ?? rec.lastCFrame);
			return true;
		});

		const watch = (p: Player) => p.CharacterRemoving.Connect((c) => this.bodyRemoving(c));
		Players.PlayerAdded.Connect(watch);
		Players.GetPlayers().forEach(watch);
		Players.PlayerRemoving.Connect((p) => this.cancel(p));
	}

	onTick(dt: number) {
		this.accum += dt;
		if (this.accum < 0.25) return;
		this.accum = 0;

		for (const [id, rec] of this.limbs) {
			if (rec.wearer !== undefined && rec.wearer.Parent === undefined) this.bodyRemoving(rec.wearer); // npcs
			if (!this.limbs.has(id)) continue;
			if (rec.part.Parent === undefined) {
				this.removeItem(rec);
				this.limbs.delete(id);
				continue;
			}
			if (rec.holder !== undefined) {
				const root = rec.holder.Character?.PrimaryPart;
				if (root !== undefined) rec.lastCFrame = root.CFrame;
				// covers every path that loses the item: killbind, arm break, leaving
				const has = this.inventory.getProfile(rec.holder)?.Data.Items.some((i) => i.limbId === id);
				if (has !== true) this.drop(rec, rec.lastCFrame);
			}
			if (!rec.necrotic && rec.state !== "attached" && os.clock() >= rec.necroticAt) this.rot(rec);
		}
		this.sweepModels();
	}

	// ---------- amputation models ----------
	private modelFor(body: Model): Model {
		let model = this.bodies.get(body);
		if (model === undefined || model.Parent === undefined) {
			model = buildAmputationModel(body);
			this.bodies.set(body, model);
		}
		return model;
	}

	/** a model lives while any of its limbs exists, or while someone is still sawing that body */
	private sweepModels() {
		for (const [body, model] of this.bodies) {
			let used = false;
			for (const [, rec] of this.limbs) if (rec.home === model) used = true;
			for (const [, sawed] of this.sawing) if (sawed === body) used = true;
			if (used) continue;
			model.Destroy();
			this.bodies.delete(body);
		}
	}

	// ---------- actions ----------
	private target(healer: Player): Entity | undefined {
		return this.intervention.isHealing(healer)
			? this.intervention.getPatientEntity(healer)
			: this.medical.resolveTarget(healer, "self");
	}

	private modelOf(e: Entity) {
		return world.get(e, Components.Humanoid)?.Parent as Model | undefined;
	}

	private slotOf(player: Player, name: string) {
		return this.inventory.getProfile(player)?.Data.Items.find((i) => i.name === name)?.slot;
	}

	/** everything both "start sawing" and "finish sawing" need, or undefined if this cut isn't allowed */
	private cutTarget(healer: Player, limb: string) {
		if (!typeIs(limb, "string") || LIMB_JOINT[limb] === undefined) return;
		if (BONESAW_REQUIRES_ITEM && this.slotOf(healer, "Bonesaw") === undefined) return;
		const e = this.target(healer);
		const character = e !== undefined ? this.modelOf(e) : undefined;
		if (e === undefined || character === undefined) return;
		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		if (list.some((s) => s.id === "Amputated" && (s.bodyPart as string) === limb)) return;
		const part = limbOf(character, limb);
		if (part === undefined) return;
		return { e, character, list, part };
	}

	private prepare(healer: Player, limb: string) {
		const cut = this.cutTarget(healer, limb);
		if (cut === undefined) return;
		this.sawing.set(healer, cut.character);
		// a reattached limb already lives in an amputation model
		if (cut.part.GetAttribute(LIMB_ID) === undefined) this.modelFor(cut.character);
	}

	private cancel(healer: Player) {
		if (this.sawing.delete(healer)) this.sweepModels();
	}

	private amputate(healer: Player, limb: string) {
		const cut = this.cutTarget(healer, limb);
		if (cut === undefined) return;
		const { e, character, list, part } = cut;

		// whatever that arm was holding falls first
		const patient = Players.GetPlayerFromCharacter(character);
		if (patient !== undefined && (limb === "Right Arm" || limb === "Left Arm")) {
			this.inventory.dropHeldOnArmBreak(patient, limb === "Right Arm" ? "Right" : "Left");
		}

		const id = part.GetAttribute(LIMB_ID) as string | undefined;
		let rec = id !== undefined ? this.limbs.get(id) : undefined;
		const at = part.CFrame;
		if (rec === undefined) {
			rec = this.release(character, part, limb);
			if (rec === undefined) return;
			makeStub(character, part, limb);
		}

		const onLimb = (s: StatusEffect) => (s.bodyPart as string) === limb;
		rec.effects = list.filter((s) => onLimb(s) && s.id !== "Unintegrated");
		rec.necroticAt = os.clock() + LIMB_FRESH_SECONDS;

		const updated = list.filter((s) => !onLimb(s));
		updated.push({
			id: "Amputated",
			bodyPart: limb as StatusEffect["bodyPart"],
			startTime: os.time(),
			type: "debuff",
		});

		this.drop(rec, at); // a reattached limb also restores the stub here
		refreshRig(character);
		this.sawing.delete(healer);
		this.medical.writeEffects(e, updated, "external", healer);
		if (patient !== undefined) this.inventory.syncClientInventory(patient);
	}

	/** takes the matching limb out of the amputation model and makes it a real, collidable limb */
	private release(body: Model, original: BasePart, kind: string): LimbRecord | undefined {
		const home = this.modelFor(body);
		const part = home.FindFirstChild(kind) as BasePart | undefined;
		if (part === undefined || part.GetAttribute(LIMB_ID) !== undefined) return undefined;

		const id = HttpService.GenerateGUID(false);
		part.SetAttribute(LIMB_ID, id);
		part.Color = original.Color;
		part.Transparency = original.Transparency;
		part.CanTouch = true;
		part.CFrame = original.CFrame;

		const collider = new Instance("Part");
		collider.Name = COLLIDER; // Humanoids force CanCollide off on limbs, so collide with a child instead
		collider.Size = part.Size;
		collider.Transparency = 1;
		collider.Massless = true;
		collider.CanCollide = false;
		collider.CFrame = part.CFrame;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = part;
		weld.Part1 = collider;
		weld.Parent = collider;
		collider.Parent = part;

		const rec: LimbRecord = {
			id,
			part,
			kind,
			owner: body.Name,
			source: body,
			home,
			effects: [],
			state: "dropped",
			necroticAt: 0,
			necrotic: false,
			lastCFrame: part.CFrame,
		};
		this.limbs.set(id, rec);
		return rec;
	}

	private pickUp(player: Player, instance: Instance) {
		if (!typeIs(instance, "Instance")) return;
		const part = instance.Name === COLLIDER ? instance.Parent : instance;
		const id = part?.GetAttribute(LIMB_ID) as string | undefined;
		const rec = id !== undefined ? this.limbs.get(id) : undefined;
		if (rec === undefined || rec.state !== "dropped") return;
		const root = player.Character?.PrimaryPart;
		if (root === undefined || root.Position.sub(rec.part.Position).Magnitude > LIMB_PICKUP_RANGE) return;

		const name = limbItemName(rec.kind, rec.owner, rec.necrotic);
		const icon = getItemIcon(name);
		rec.holder = player; // set first, adding the item syncs immediately
		this.store(rec);
		if (!this.inventory.addLimbItem(player, name, icon, rec.id)) this.drop(rec, rec.part.CFrame);
	}

	private reattach(healer: Player, id: string) {
		if (!typeIs(id, "string")) return;
		const rec = this.limbs.get(id);
		const item = this.inventory.getProfile(healer)?.Data.Items.find((i) => i.limbId === id);
		if (rec === undefined || item === undefined || rec.necrotic) return;
		const e = this.target(healer);
		const character = e !== undefined ? this.modelOf(e) : undefined;
		if (e === undefined || character === undefined) return;

		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		const missing = (s: StatusEffect) => s.id === "Amputated" && (s.bodyPart as string) === rec.kind;
		if (!list.some(missing)) return;

		// detach the record from the holder BEFORE the inventory syncs
		this.clearHeldAttribute(rec);
		rec.holder = undefined;
		if (!this.attach(rec, character)) return this.drop(rec, rec.lastCFrame);
		this.inventory.removeItemFromProfile(healer, item.slot);

		const updated = list.filter((s) => !missing(s));
		for (const s of rec.effects) updated.push({ ...s, startTime: os.time() });
		updated.push({
			id: "Unintegrated",
			bodyPart: rec.kind as StatusEffect["bodyPart"],
			startTime: os.time(),
			type: "debuff",
		});
		rec.effects = [];
		this.medical.writeEffects(e, updated, "external", healer);
		const patient = Players.GetPlayerFromCharacter(character);
		if (patient !== undefined) this.inventory.syncClientInventory(patient);
	}

	private applyStem(healer: Player, limb: string) {
		if (!typeIs(limb, "string") || LIMB_JOINT[limb] === undefined) return;
		const e = this.target(healer);
		if (e === undefined) return;
		const list = world.get(e, Components.ActiveStatusEffects) ?? [];
		const mine = (s: StatusEffect) => s.id === "Unintegrated" && (s.bodyPart as string) === limb;
		if (!list.some(mine)) return;

		const slot = this.slotOf(healer, "Stem");
		if (slot !== undefined) this.inventory.takeOne(healer, slot, false);
		else if (STEM_REQUIRES_ITEM) return;

		this.medical.writeEffects(e, list.filter((s) => !mine(s)), "external", healer);
		const model = this.modelOf(e);
		const patient = model !== undefined ? Players.GetPlayerFromCharacter(model) : undefined;
		if (patient !== undefined) this.inventory.syncClientInventory(patient);
	}

	// ---------- physical states ----------
	private clearJoints(rec: LimbRecord) {
		rec.part.FindFirstChild(GRIP)?.Destroy();
		const wearer = rec.wearer;
		rec.wearer = undefined;
		if (wearer !== undefined) {
			const joint = wearer.FindFirstChild("Torso")?.FindFirstChild(LIMB_JOINT[rec.kind]);
			if (joint?.IsA("Motor6D") && joint.Part1 === rec.part) joint.Destroy();
			restoreStub(wearer, rec.kind);
			refreshRig(wearer);
		}
		this.clearHeldAttribute(rec);
	}

	private clearHeldAttribute(rec: LimbRecord) {
		const character = rec.holder?.Character;
		if (character?.GetAttribute(HELD_LIMB_ATTRIBUTE) === rec.id) character.SetAttribute(HELD_LIMB_ATTRIBUTE, undefined);
	}

	private setState(rec: LimbRecord, state: LimbRecord["state"]) {
		rec.part.SetAttribute("LimbItemName", limbItemName(rec.kind, rec.owner, rec.necrotic));
		rec.state = state;
		rec.part.SetAttribute(LIMB_STATE, state === "attached" ? "attached" : "severed");
		const collider = rec.part.FindFirstChild(COLLIDER) as BasePart | undefined;
		if (collider !== undefined) {
			collider.CanCollide = state === "dropped";
			collider.CanQuery = state === "dropped";
		}

		const show = (d: Instance) => {
			if (d.Name === COLLIDER || !(d.IsA("BasePart") || d.IsA("Decal"))) return;
			if (state === "stored") {
				if (!this.hidden.has(d)) this.hidden.set(d, d.Transparency);
				d.Transparency = 1;
			} else {
				const original = this.hidden.get(d);
				if (original !== undefined) d.Transparency = original;
				this.hidden.delete(d);
			}
		};
		show(rec.part);
		rec.part.GetDescendants().forEach(show);
	}

	private setOwnerTag(part: BasePart, holder: Model | undefined) {
		part.FindFirstChild(LIMB_OWNER)?.Destroy();
		if (holder === undefined || part.Parent === holder) return;
		const tag = new Instance("ObjectValue");
		tag.Name = LIMB_OWNER;
		tag.Value = holder;
		tag.Parent = part;
	}

	private drop(rec: LimbRecord, at: CFrame) {
		this.clearJoints(rec);
		rec.holder = undefined;
		this.setState(rec, "dropped");
		this.setOwnerTag(rec.part, undefined);
		rec.part.CanQuery = true;
		rec.part.Massless = false;
		rec.part.Anchored = false;
		rec.part.CFrame = at;
		pcall(() => rec.part.SetNetworkOwner(undefined));
	}

	private store(rec: LimbRecord) {
		this.clearJoints(rec);
		this.setState(rec, "stored");
		rec.part.CanQuery = false;
		rec.part.Anchored = true;
		rec.part.CFrame = AMPUTATION_STASIS;
	}

	private refreshHeld(player: Player) {
		const profile = this.inventory.getProfile(player);
		if (profile === undefined) return;
		const current = profile.Data.Items.find((i) => i.slot === "H" + profile.Data.currentSlot);
		for (const [, rec] of this.limbs) {
			if (rec.holder !== player) continue;
			if (current?.limbId === rec.id && !this.inventory.isHeldHidden(player)) this.hold(rec, player);
			else if (rec.state === "held") this.store(rec);
		}
	}

	private hold(rec: LimbRecord, player: Player) {
		const character = player.Character;
		if (character === undefined) return;
		const preferred = character.GetAttribute(HELD_HAND_ATTRIBUTE) === "Left" ? "Left" : "Right";
		const arm = limbOf(character, `${preferred} Arm`);
		if (arm === undefined) return this.store(rec);

		this.clearJoints(rec);
		this.setState(rec, "held");
		this.setOwnerTag(rec.part, character);
		rec.part.CanQuery = true;
		rec.part.Massless = true;
		rec.part.Anchored = false;
		rec.part.CFrame = arm.CFrame.mul(GRIP_C0);
		const grip = new Instance("Motor6D");
		grip.Name = GRIP;
		grip.Part0 = arm;
		grip.Part1 = rec.part;
		grip.C0 = GRIP_C0;
		grip.Parent = rec.part;
		character.SetAttribute(HELD_LIMB_ATTRIBUTE, rec.id);
	}

	private attach(rec: LimbRecord, character: Model): boolean {
		const torso = character.FindFirstChild("Torso") as BasePart | undefined;
		if (torso === undefined) return false;
		this.clearJoints(rec);
		this.setState(rec, "attached");
		rec.wearer = character;
		this.setOwnerTag(rec.part, character);
		parkStub(character, rec.kind);

		const [c0, c1] = jointFrames(rec.kind);
		rec.part.Massless = false;
		rec.part.CanQuery = true;
		rec.part.Anchored = false;
		rec.part.CFrame = torso.CFrame.mul(c0).mul(c1.Inverse());
		const joint = new Instance("Motor6D");
		joint.Name = LIMB_JOINT[rec.kind];
		joint.Part0 = torso;
		joint.Part1 = rec.part;
		joint.C0 = c0;
		joint.C1 = c1;
		joint.Parent = torso;
		refreshRig(character);
		return true;
	}

	private rot(rec: LimbRecord) {
		rec.necrotic = true;
		rec.part.SetAttribute("LimbItemName", limbItemName(rec.kind, rec.owner, rec.necrotic));
		rec.part.Color = rec.part.Color.Lerp(PALE, 0.6);
		if (rec.holder === undefined) return;
		const item = this.inventory.getProfile(rec.holder)?.Data.Items.find((i) => i.limbId === rec.id);
		if (item === undefined) return;
		item.name = limbItemName(rec.kind, rec.owner, true);
		this.inventory.syncClientInventory(rec.holder);
	}

	private removeItem(rec: LimbRecord) {
		if (rec.holder === undefined) return;
		const item = this.inventory.getProfile(rec.holder)?.Data.Items.find((i) => i.limbId === rec.id);
		if (item !== undefined) this.inventory.removeItemFromProfile(rec.holder, item.slot);
	}

	private inFrontOf(player: Player) {
		return player.Character?.PrimaryPart?.CFrame.mul(new CFrame(0, 0.5, -4));
	}

	// ---------- a character is about to be destroyed ----------
	private bodyRemoving(body: Model) {
		for (const [id, rec] of this.limbs) {
			if (rec.wearer === body) {
				if (rec.source === body) {
					this.limbs.delete(id); // their own limb, dies with the body
					rec.part.Destroy();
				} else this.drop(rec, body.GetPivot()); // donor limb falls off the corpse
				continue;
			}
			// the holder's body is going: don't let the held limb fall through the world
			if (rec.state === "held" && rec.holder?.Character === body) this.store(rec);
		}
	}
}