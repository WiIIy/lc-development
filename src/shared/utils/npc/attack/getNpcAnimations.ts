// shared/utils/npc/attack/getNpcAnimations.ts
import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";
import { DEFAULT_COMBAT_ANIMATIONS } from "shared/data/npcs/stats/combatDefaults";

/** left set when the held weapon is in the left hand, field by field falling back to the right set, then fists */
export function getNpcAnimations(e: Entity, weapon: NpcWeapon): NpcWeapon["animations"] {
	const base = weapon.animations;
	const left = world.get(e, Components.NpcHand) === "Left" ? weapon.leftAnimations : undefined;
	const moves: { [name: string]: string } = { ...base.moves, ...(left?.moves ?? {}) };
	return {
		moves,
		parry: left?.parry ?? base.parry,
		shove: left?.shove ?? base.shove,
		stagger: left?.stagger ?? base.stagger,
		idle: left?.idle ?? base.idle ?? DEFAULT_COMBAT_ANIMATIONS.idle,
		aim: left?.aim ?? base.aim,
		focus: left?.focus ?? base.focus,
	};
}
