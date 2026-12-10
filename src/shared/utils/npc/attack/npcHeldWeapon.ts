import { Debris, Workspace } from "@rbxts/services";
import { Entity, Id, OnAdd, pair } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";
import { ref } from "@willy/jecs-utils";
import { ItemAssets } from "shared/data/items/modelassets";
import { HELD_HAND_ATTRIBUTE, prepareItemModel, weldItemToHand } from "shared/data/items/weldItems";
import { getNpcWeapon } from "./getNpcWeapon";
import { installFirearmSounds } from "./firearmEffects";

export const EQUIPPED_CLONE_ATTRIBUTE = "EquippedClone";

function rollHand(weapon: NpcWeapon): Hand {
	if (weapon.leftAnimations === undefined) return "Right"; // no left animations = never left
	return math.random() < (weapon.leftHandChance ?? 0.1) ? "Left" : "Right";
}

export function detachHeldModel(item: Entity) {
	world.get(item, Components.ItemModel)?.Destroy();
	world.remove(item, Components.ItemModel);
}

/** called by equipNpcWeapon after the item entity is set up */
export function setupWeaponLoadout(e: Entity, item: Entity, weapon: NpcWeapon) {
	// ammo
	const f = weapon.firearm;
	if (f !== undefined) {
		world.set(item, Components.ChamberedAmmo, math.random(1, f.magazine));
		world.set(e, Components.NpcOwnedAmmo, math.random(f.reserveAmmo[0], f.reserveAmmo[1]));
	} else {
		world.remove(e, Components.NpcOwnedAmmo);
	}

	// model
	detachHeldModel(item);
	const character = world.get(e, Components.Basepart)?.Parent;
	const template = weapon.model !== undefined ? ItemAssets[weapon.model] : undefined;
	if (template === undefined || character === undefined) return;

	const hand = rollHand(weapon);
	const model = template.Clone();
	model.SetAttribute(EQUIPPED_CLONE_ATTRIBUTE, true); // the models.ts monitor leaves it alone
	prepareItemModel(model);
	model.Parent = character;
	if (!weldItemToHand(model, character as Model, hand)) {
		model.Destroy();
		warn(`[npcHeldWeapon] could not weld "${weapon.model}" (missing handle or arm?)`);
		return;
	}
	const handle = model.FindFirstChild("handle");
	if (weapon.firearm !== undefined && handle?.IsA("BasePart")) installFirearmSounds(handle, weapon.firearm.cosmetics);
	character.SetAttribute(HELD_HAND_ATTRIBUTE, hand);
	world.set(e, Components.NpcHand, hand); // new component<Hand>()
	ref.set(model, item);
	world.set(item, Components.ItemModel, model);
}

const EMPTY_GUN_LIFETIME = 10;

/** an empty gun is just scenery: let it fall, then Debris removes it. No entity, no WorldItem */
function discardAsDebris(item: Entity, model: Model) {
	const character = model.Parent;
	// cut the joints that tie the gun to the arm, keep the ones inside the gun
	for (const joint of character?.GetDescendants() ?? []) {
		if (!joint.IsA("JointInstance") && !joint.IsA("WeldConstraint")) continue;
		const inside0 = joint.Part0?.IsDescendantOf(model) === true;
		const inside1 = joint.Part1?.IsDescendantOf(model) === true;
		if (inside0 !== inside1) joint.Destroy();
	}
	model.Parent = Workspace;
	for (const part of model.GetDescendants()) {
		if (!part.IsA("BasePart")) continue;
		part.Anchored = false;
		if (part.Name === "handle") part.CanCollide = true;
	}
	Debris.AddItem(model, EMPTY_GUN_LIFETIME);
	ref.delete(model);
	world.remove(item, Components.ItemModel);
	world.delete(item);
}

/** drops the held weapon the same way a player drop does: tags flip, models.ts spawns the world model */
world.set(Components.Dead, OnAdd, (e: Entity) => {
	if (world.has(e, Components.Player)) return; // players are handled by the inventory path
	const item = world.target(e, Components.CurrentlyEquipped);
	const weapon = getNpcWeapon(e);
	if (item === undefined || weapon?.model === undefined) return;

	const held = world.get(item, Components.ItemModel);
	const root = world.get(e, Components.Basepart);
	if (weapon.firearm !== undefined && (world.get(item, Components.ChamberedAmmo) ?? 0) <= 0) {
		world.remove(e, pair(Components.CurrentlyEquipped, item) as Id);
		if (held) discardAsDebris(item, held);
		else world.delete(item);
		return;
	}
	const cf = held?.PrimaryPart?.CFrame ?? root?.CFrame.mul(new CFrame(0, 0.5, -2)) ?? new CFrame();

	detachHeldModel(item);
	world.remove(e, pair(Components.CurrentlyEquipped, item) as Id);
	if (math.random() > (weapon.dropChance ?? 1)) {
		world.delete(item);
		return;
	}
	world.add(item, Components.WorldItem);
	world.set(item, Components.Transform, cf); // ChamberedAmmo stays on the item, so the gun drops with its rounds
});
