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
} from "shared/data/items/weldItems";
import assets from "shared/assets";
import { getMeleeStats, PlayerMeleeWeaponStats } from "shared/data/items/playerMeleeWeaponStats";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { ref } from "@willy/jecs-utils";
import { Wildcard } from "@rbxts/jecs";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { resolveHeldHand } from "shared/utils/medical/armState";

const PREDICTION_TIMEOUT = 1;
const HIDDEN_ATTRIBUTE = "LocallyHidden";

const UNIVERSAL_IDLE: { right: string; left?: string } = {
	right: assets["anims/character/holdingItem.rbxm"],
	// left: assets["anims/character/holdingItemLeft.rbxm"],
};

let idleCurrent: AnimationTrack | undefined;

let hand: Hand = "Right";
let localEntity: Entity | undefined;
let prediction: { name: string | undefined; expires: number } | undefined;
let held: { character: Model; name: string; hand: Hand; model: Model } | undefined;

/** only names that have a model count; "fists" / "" = nothing in hand */
function normalize(name: string | undefined): string | undefined {
	return name !== undefined && ItemAssets[name] !== undefined ? name : undefined;
}

function getLocalEntity(): Entity | undefined {
	return ref.find(Players.LocalPlayer);
}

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
	const hide = (d: Instance) => {
		if (d.IsA("BasePart")) d.LocalTransparencyModifier = 1;
	};
	model.GetDescendants().forEach(hide);
	model.DescendantAdded.Connect(hide); // parts can replicate after the model itself
}

export function watchCharacter(character: Model) {
	const handle = (child: Instance) => {
		if (child.IsA("Model")) hideServerCopy(child);
	};
	character.GetChildren().forEach(handle);
	character.ChildAdded.Connect(handle);
	updateHeldItem();
}

/** call every frame, it only rebuilds when something changed */
export function updateHeldItem() {
	const character = Players.LocalPlayer.Character;
	const e = getLocalEntity();
	if (character === undefined || e === undefined) return;

	const serverName = normalize(getServerEquipped(e));
	let desired = serverName;
	if (prediction !== undefined) {
		if (os.clock() > prediction.expires || prediction.name === serverName) prediction = undefined;
		else desired = prediction.name;
	}

	const effectiveHand = resolveHeldHand(e, hand); // limp right arm -> left
	if (character.GetAttribute(HELD_HAND_ATTRIBUTE) !== effectiveHand) {
		character.SetAttribute(HELD_HAND_ATTRIBUTE, effectiveHand);
	}

	syncHeldModel(character, desired, effectiveHand);
	// nothing in hand = fists, which have their own idle in PlayerMeleeWeaponStats
	playIdle(character, getIdleId(desired ?? "fists", effectiveHand));
}

function getIdleId(itemName: string, handSide: Hand): string {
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
let idleId: string | undefined;

function playIdle(character: Model, id: string) {
	if (idleId === id && AnimationUtils.isAnim(character, IDLE, id)) return;
	AnimationUtils.stopAnim(character, IDLE, undefined, 0.15);
	const track = AnimationUtils.loadAnim(character, IDLE, id, 0.15, true);
	if (track === undefined) return;
	track.Priority = Enum.AnimationPriority.Idle;
	idleId = id;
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
		held.model.Parent === character;
	if (upToDate || (held === undefined && desired === undefined)) return;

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
}
