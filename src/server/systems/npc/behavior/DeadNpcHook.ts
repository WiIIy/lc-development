import { Entity, Id, Name, OnAdd, pair } from "@rbxts/jecs";
import Components from "shared/components";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";
import { detachHeldModel } from "shared/utils/npc/attack/npcHeldWeapon";
import { ragdollCharacter } from "shared/utils/npc/interaction/ragdollCharacter";
import world from "shared/world";

function dropHeldWeapon(e: Entity) {
	const item = world.target(e, Components.CurrentlyEquipped);
	const weapon = getNpcWeapon(e);
	if (item === undefined || weapon?.model === undefined) return;

	const root = world.get(e, Components.Basepart);
	const cf = root?.CFrame.mul(new CFrame(0, 0.5, -3)) ?? new CFrame();

	detachHeldModel(item);
	world.remove(e, pair(Components.CurrentlyEquipped, item) as Id);
	if (math.random() > (weapon.dropChance ?? 1)) {
		world.delete(item);
		return;
	}
	world.set(item, Name, weapon.model); // WorldItemService / ItemAssets look the model up by this
	world.add(item, Components.WorldItem);
	world.set(item, Components.Transform, cf); // ChamberedAmmo stays on the item
}

world.set(Components.Dead, OnAdd, (e: Entity) => {
	if (world.has(e, Components.Player)) return; // players use the inventory path
	const character = world.get(e, Components.Basepart)?.Parent;

	dropHeldWeapon(e); // first, so the held model is gone before the Motor6Ds get disabled
	if (character !== undefined && character.IsA("Model")) {
		ragdollCharacter(character).catch((err) => warn(`[npcDeath] ragdoll failed: ${err}`));
	}
});
