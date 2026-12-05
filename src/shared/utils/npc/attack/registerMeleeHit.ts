import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { castAtTarget } from "./castAtTarget";
import { rollStatusEffects } from "shared/utils/combat/damage";
import { onPlayerParried } from "shared/utils/combat/playerCombat";
import { ServerContext } from "shared/ServerContext";
import { reportDamage } from "shared/utils/combat/killFeed";

export type MeleeHitResult = "miss" | "parried" | "hit";

export function registerMeleeHit(e: Entity, moveName: string, move: WeaponMove, weaponId?: string): MeleeHitResult {
	const contact = castAtTarget(e, move.blockcast);
	if (contact === undefined) return "miss";
	if (world.has(contact.target, Components.Parrying)) {
		onPlayerParried(contact.target, e); // stuns the npc
		return "parried";
	}
	// if (!canDamage(e, contact.target)) return "miss";
	// Remove that import unless you want NPC-vs-NPC or NPC-vs-ally protection. If you do, put this right after the parry check:

	// record who is about to hurt this target. Must happen BEFORE the damage, in case it kills them
	const victimPlayer = world.get(contact.target, Components.Player);
	if (victimPlayer !== undefined) {
		const attackerName = world.get(e, Components.Basepart)?.Parent?.Name ?? "UnknownNpc";
		ServerContext.StatCounterService?.markDamageSource(victimPlayer, attackerName); // e.g. "EvilWilly"
	}
	reportDamage(contact.target, { attacker: e, item: weaponId });

	const health = world.get(contact.target, Components.Health);
	if (health !== undefined) {
		world.set(contact.target, Components.Health, {
			current: math.max(0, health.current - move.damage),
			max: health.max,
		});
	}
	contact.humanoid.TakeDamage(move.damage);
	print(`[${moveName}] hit ${contact.model.Name} for ${move.damage}`);
	rollStatusEffects(contact.target, move, contact.part.Name);

	return "hit";
}
