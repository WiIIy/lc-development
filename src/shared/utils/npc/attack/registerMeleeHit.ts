//src/shared/utils/npc/attack/registerMeleehit.ts
import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { castAtTarget } from "./castAtTarget";
import { rollStatusEffects } from "shared/utils/combat/damage";
import { onPlayerParried } from "shared/utils/combat/playerCombat";
import { ServerContext } from "shared/ServerContext";
import { reportDamage } from "shared/utils/combat/killFeed";
import { applyNpcDamage } from "./damagePlayerTarget";

export type MeleeHitResult = "miss" | "parried" | "hit";

export function registerMeleeHit(e: Entity, moveName: string, move: WeaponMove, weaponId?: string): MeleeHitResult {
	const contact = castAtTarget(e, move.blockcast);
	if (contact === undefined) return "miss";
	if (world.has(contact.target, Components.Parrying)) {
		onPlayerParried(contact.target, e);
		return "parried";
	}
	applyNpcDamage(e, contact.target, contact.humanoid, move.damage, moveName, weaponId);
	rollStatusEffects(contact.target, move, contact.part.Name);
	return "hit";
}
