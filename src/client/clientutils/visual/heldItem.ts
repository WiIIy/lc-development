//src/client/clientutils/heldItem.ts
import { Players } from "@rbxts/services";
import { Entity, pair } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";
import { RemoteEvents } from "client/network";
import { ItemAssets } from "shared/data/items/modelassets";
import {
	HELD_HAND_ATTRIBUTE,
	CLIENT_CLONE_ATTRIBUTE,
	prepareItemModel,
	weldItemToHand,
	activeArmOf,
} from "shared/data/items/weldItems";
import assets from "shared/assets";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { ref } from "@willy/jecs-utils";
import { Wildcard } from "@rbxts/jecs";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { crutchHandOf, resolveHeldHand } from "shared/utils/medical/armState";
import { getMeleeStats } from "shared/data/items/playerStats/melee";
import { updateCrutchAnim } from "shared/utils/medical/crutchState";
import { ALL_FIREARMS } from "shared/data/items/all";
import { AKIMBO_ANIMS, getGunAnims } from "shared/data/items/playerStats/firearm";
import { getLocalPlayerEntity } from "../getLocalPlayerEntity";
import { checkLoadout, mainSwitchBlocked } from "../items/throwController";
import { beingTreatedBy, medicalViewActive } from "client/clientAtoms";
import { HELD_LIMB_ATTRIBUTE } from "shared/data/medical/amputationData";
import { playEquipSound } from "shared/data/items/equipSounds";

const PREDICTION_TIMEOUT = 1;
const HIDDEN_ATTRIBUTE = "LocallyHidden";

const UNIVERSAL_IDLE: { right: string; left?: string } = {
	right: assets["anims/character/holdingItem.rbxm"],
	left: assets["anims/character/holdingItem_left.rbxm"],
};

const gripArm = (m: Model) => (m.FindFirstChild("handle")?.FindFirstChild("ItemGrip") as Motor6D | undefined)?.Part0;

let idleCurrent: AnimationTrack | undefined;

let hand: Hand = "Right";
let localEntity: Entity | undefined;
let prediction: { name: string | undefined; expires: number } | undefined;
let held: { character: Model; name: string; hand: Hand; model: Model } | undefined;
let heldOff: { character: Model; name: string; hand: Hand; model: Model } | undefined;

const IDLE_AKIMBO = "idle_akimbo";
const isGun = (n: string | undefined) => n !== undefined && ALL_FIREARMS.includes(n);

type HeldGun = { hand: Hand; model: Model; name: string };
let heldGuns: HeldGun[] = [];

const heldListeners: (() => void)[] = [];
export const onHeldChanged = (fn: () => void) => {
	heldListeners.push(fn);
};

/** only names that have a model count; "fists" / "" = nothing in hand */
function normalize(name: string | undefined): string | undefined {
	return name !== undefined && ItemAssets[name] !== undefined ? name : undefined;
}

function rebuildHeldGuns() {
	const out: HeldGun[] = [];
	if (held && ALL_FIREARMS.includes(held.name)) out.push(held);
	if (
		heldOff &&
		Players.LocalPlayer.Character?.GetAttribute("OffhandRole") === "Akimbo" &&
		ALL_FIREARMS.includes(heldOff.name)
	)
		out.push(heldOff);
	heldGuns = out;
}

export const getHeldGuns = (): readonly HeldGun[] => heldGuns;

function getServerEquipped(e: Entity): string | undefined {
	return world.get(e, pair(Components.CurrentlyEquipped, Wildcard)) as string | undefined;
}

/** hotbar input calls this with the item name from your inventorySync data (undefined = empty slot) */
// 1. prediction re-evaluates itself when it expires
export function predictEquip(name: string | undefined) {
	prediction = { name: normalize(name), expires: os.clock() + PREDICTION_TIMEOUT };
	updateHeldItem();
	task.delay(PREDICTION_TIMEOUT + 0.05, updateHeldItem);
}

export function getHand(): Hand {
	return hand;
}

export function predictSlot(slotNumber: string) {
	if (mainSwitchBlocked()) return; // don't predict, don't unweld
	predictEquip(InventoryStore.getHotbarItemName(slotNumber));
}

export function toggleHand() {
	hand = hand === "Right" ? "Left" : "Right";
	Players.LocalPlayer.Character?.SetAttribute(HELD_HAND_ATTRIBUTE, hand); // local only, animations read it
	RemoteEvents.requestSetHand.fire(hand);
	updateHeldItem();
}

/** the server's copy of MY item is hidden locally, since the client clone replaces it */
function hideServerCopy(model: Model) {
	if (ItemAssets[model.Name] === undefined) return;
	if (model.GetAttribute(CLIENT_CLONE_ATTRIBUTE) === true) return;
	if (model.GetAttribute("MedicalProp") === true) return; // medical tool in the dragging hand, meant to be seen
	// if (model.GetAttribute("OffhandModel") === true) return;
	const hide = (d: Instance) => {
		if (d.IsA("BasePart") || d.IsA("ParticleEmitter")) d.LocalTransparencyModifier = 1;
		else if (d.IsA("PointLight") || d.IsA("SpotLight")) d.Brightness = 0;
		else if (d.IsA("Sound") && d.FindFirstAncestor("FirearmSounds") !== undefined) d.Volume = 0; // I play my own
	};
	model.GetDescendants().forEach(hide);
	model.DescendantAdded.Connect(hide); // parts can replicate after the model itself
}

export function watchCharacter(character: Model) {
	const handle = (child: Instance) => {
		if (!child.IsA("Model")) return;
		hideServerCopy(child);
		task.defer(checkLoadout);
	};
	character.GetChildren().forEach(handle);
	character.ChildAdded.Connect(handle);
	for (const attr of ["OffhandItem", "OffhandRole", "CrutchHand"]) {
		character.GetAttributeChangedSignal(attr).Connect(updateHeldItem);
	}
	const hookTorso = (torso: Instance) => {
		torso.ChildAdded.Connect((c) => {
			if (c.IsA("Motor6D") && (c.Name === "Left Shoulder" || c.Name === "Right Shoulder")) {
				task.defer(updateHeldItem);
			}
		});
	};
	const torso = character.FindFirstChild("Torso");
	if (torso) hookTorso(torso);
	else character.ChildAdded.Connect((c) => c.Name === "Torso" && hookTorso(c));
	updateHeldItem();
}

/** call every frame, it only rebuilds when something changed */
export function updateHeldItem() {
	if (beingTreatedBy() !== undefined) return;
	const character = Players.LocalPlayer.Character;
	const e = getLocalPlayerEntity();
	if (character === undefined || e === undefined) return;

	const serverName = normalize(getServerEquipped(e));
	let desired = serverName;
	if (prediction !== undefined) {
		if (os.clock() > prediction.expires || prediction.name === serverName) prediction = undefined;
		else desired = prediction.name;
	}

	const effectiveHand = resolveHeldHand(e, hand, crutchHandOf(character)); // limp right arm -> left
	updateCrutchAnim();
	if (character.GetAttribute(HELD_HAND_ATTRIBUTE) !== effectiveHand) {
		character.SetAttribute(HELD_HAND_ATTRIBUTE, effectiveHand);
	}

	syncHeldModel(character, desired, effectiveHand);
	syncOffhandModel(character, effectiveHand);

	// print(medicalViewActive(), beingTreatedBy())
	if (medicalViewActive() || beingTreatedBy() !== undefined) {
		stopIdleTrack(character, IDLE);
		stopIdleTrack(character, IDLE_OFF);
		stopIdleTrack(character, IDLE_AKIMBO);
		rebuildHeldGuns();
		return;
	}

	if (character.GetAttribute(HELD_LIMB_ATTRIBUTE) !== undefined) {
		stopIdleTrack(character, IDLE_OFF);
		stopIdleTrack(character, IDLE_AKIMBO);
		const id = effectiveHand === "Left" ? UNIVERSAL_IDLE.left! : UNIVERSAL_IDLE.right;
		playIdle(character, IDLE, id, Enum.AnimationPriority.Idle);
		rebuildHeldGuns();
		return;
	}

	// nothing in hand = fists, which have their own idle in PlayerMeleeWeaponStats
	const offRole = character.GetAttribute("OffhandRole");
	const gunGun = offRole === "Akimbo" && isGun(held?.name) && isGun(heldOff?.name);

	if (gunGun) {
		// one pose for both arms, so the two single-hand idles don't fight
		stopIdleTrack(character, IDLE);
		stopIdleTrack(character, IDLE_OFF);
		playIdle(character, IDLE_AKIMBO, AKIMBO_ANIMS.idle, Enum.AnimationPriority.Idle);
	} else {
		stopIdleTrack(character, IDLE_AKIMBO);
		playIdle(character, IDLE, getIdleId(desired ?? "fists", effectiveHand), Enum.AnimationPriority.Idle);
		if (heldOff !== undefined && offRole === "Akimbo") {
			playIdle(character, IDLE_OFF, getIdleId(heldOff.name, heldOff.hand), Enum.AnimationPriority.Movement);
		} else {
			stopIdleTrack(character, IDLE_OFF);
		}
	}
	rebuildHeldGuns();
	for (const fn of heldListeners) fn();
}

function getIdleId(itemName: string, handSide: Hand): string {
	const gun = getGunAnims(itemName, handSide);
	if (gun !== undefined) return gun.idle;
	const set = getMeleeStats(itemName).idle!;
	if (handSide === "Left") {
		if (set.left !== undefined) return set.left;
		warnOnce(`[heldItem] no left-hand idle for "${itemName}", using the right-hand pose`);
	}
	return set.right;
}

function stopIdle() {
	if (idleCurrent !== undefined) {
		idleCurrent.Stop();
		idleCurrent = undefined;
	}
}

const IDLE = "idle";
const IDLE_OFF = "idle_offhand";
const idleIds = new Map<string, string>(); // track name -> animation id currently playing

function playIdle(character: Model, name: string, id: string, priority: Enum.AnimationPriority) {
	if (idleIds.get(name) === id && AnimationUtils.isAnim(character, name, id)) return;
	AnimationUtils.stopAnim(character, name, undefined, 0.15);
	const track = AnimationUtils.loadAnim(character, name, id, 0.15, true);
	if (track === undefined) return;
	track.Priority = priority;
	idleIds.set(name, id);
}

function stopIdleTrack(character: Model, name: string) {
	if (!idleIds.has(name)) return;
	AnimationUtils.stopAnim(character, name, undefined, 0.15);
	idleIds.delete(name);
}

const warned = new Set<string>();
function warnOnce(msg: string) {
	if (warned.has(msg)) return;
	warned.add(msg);
	warn(msg);
}

function syncHeldModel(character: Model, desired: string | undefined, handSide: Hand) {
	const upToDate =
		held !== undefined &&
		held.character === character &&
		held.name === desired &&
		held.hand === handSide &&
		held.model.Parent === character &&
		gripArm(held.model) === activeArmOf(character, handSide);
	if (upToDate || (held === undefined && desired === undefined)) return;

	const isNewEquip = held === undefined || held.character !== character || held.name !== desired;
	held?.model.Destroy();
	held = undefined;
	if (desired === undefined) return;

	const clone = ItemAssets[desired]!.Clone();
	clone.SetAttribute(CLIENT_CLONE_ATTRIBUTE, true);
	prepareItemModel(clone);
	clone.Parent = character;
	if (!weldItemToHand(clone, character, handSide)) {
		clone.Destroy();
		return;
	}
	held = { character, name: desired, hand: handSide, model: clone };
	if (isNewEquip) playEquipSound(clone, desired);
}

function syncOffhandModel(character: Model, mainHand: Hand) {
	const role = character.GetAttribute("OffhandRole");
	const attr = character.GetAttribute("OffhandItem");
	const desired = role !== "None" && typeIs(attr, "string") && attr !== "" ? normalize(attr) : undefined;

	const crutch = crutchHandOf(character);
	const side: Hand = role === "Crutch" && crutch !== undefined ? crutch : mainHand === "Right" ? "Left" : "Right";

	const upToDate =
		heldOff !== undefined &&
		heldOff.character === character &&
		heldOff.name === desired &&
		heldOff.hand === side &&
		heldOff.model.Parent === character &&
		gripArm(heldOff.model) === activeArmOf(character, side);
	if (upToDate || (heldOff === undefined && desired === undefined)) return;

	const isNewEquip = heldOff === undefined || heldOff.character !== character || heldOff.name !== desired;
	heldOff?.model.Destroy();
	heldOff = undefined;
	if (desired === undefined) return;

	const clone = ItemAssets[desired]!.Clone();
	clone.SetAttribute(CLIENT_CLONE_ATTRIBUTE, true);
	prepareItemModel(clone);
	clone.Parent = character;
	if (!weldItemToHand(clone, character, side, role === "Crutch" ? "Crutch" : undefined)) {
		clone.Destroy();
		return;
	}
	heldOff = { character, name: desired, hand: side, model: clone };
	if (isNewEquip) playEquipSound(clone, desired);
}

export function resumeIdle() {
	const character = Players.LocalPlayer.Character;
	if (character !== undefined) {
		stopIdleTrack(character, IDLE);
		stopIdleTrack(character, IDLE_OFF);
		stopIdleTrack(character, IDLE_AKIMBO);
	}
	updateHeldItem();
}

export const getHeldItems = (): readonly HeldGun[] => {
	const out: HeldGun[] = [];
	if (held !== undefined) out.push(held);
	if (heldOff !== undefined && Players.LocalPlayer.Character?.GetAttribute("OffhandRole") === "Akimbo")
		out.push(heldOff);
	return out;
};

// export function getHeldGuns(): { hand: Hand; model: Model; name: string }[] {
// 	const out: { hand: Hand; model: Model; name: string }[] = [];
// 	if (held && ALL_FIREARMS.includes(held.name)) out.push(held);
// 	if (
// 		heldOff &&
// 		Players.LocalPlayer.Character?.GetAttribute("OffhandRole") === "Akimbo" &&
// 		ALL_FIREARMS.includes(heldOff.name)
// 	)
// 		out.push(heldOff);
// 	return out;
// }
