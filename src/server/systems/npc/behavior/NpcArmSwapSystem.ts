// src/server/systems/npc/behavior/NpcArmSwapSystem.ts
import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";
import { HELD_HAND_ATTRIBUTE, weldItemToHand } from "shared/data/items/weldItems";
import { endAction } from "./ActionExecutionSystem";

const armName = (h: Hand) => (h === "Right" ? "Right Arm" : "Left Arm");

export const NpcArmSwapSystem = {
	name: "NpcArmSwapSystem",
	system: () => {
		for (const [e, fracture, hand] of world.query(Components.Fracture, Components.NpcHand)) {
			// rollStatusEffects stores the hit part name as limb
			if ((fracture.limb as string) !== armName(hand)) continue;

			const weapon = getNpcWeapon(e);
			const item = world.target(e, Components.CurrentlyEquipped);
			const model = item !== undefined ? world.get(item, Components.ItemModel) : undefined;
			const character = world.get(e, Components.Basepart)?.Parent as Model | undefined;
			if (weapon === undefined || model === undefined || character === undefined) continue;

			const other: Hand = hand === "Right" ? "Left" : "Right";
			if (weapon.leftAnimations === undefined && other === "Left") {
				warnOnce(e, `[NpcArmSwap] "${weapon.id}" has no leftAnimations, staying in the broken arm`);
				continue;
			}
			if (!weldItemToHand(model, character, other)) continue;

			endAction(e); // a half-played shot or reload belongs to the old arm
			character.SetAttribute(HELD_HAND_ATTRIBUTE, other);
			world.set(e, Components.NpcHand, other); // animationFor now reads the other set
		}
	},
};

const warned = new Set<Entity>();
function warnOnce(e: Entity, msg: string) {
	if (warned.has(e)) return;
	warned.add(e);
	warn(msg);
}
