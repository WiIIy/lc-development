//src/shared/utils/npc/attack/damagePlayerTarget.ts
import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { ServerContext } from "shared/ServerContext";
import { reportDamage } from "shared/utils/combat/killFeed";
import { damageNpc } from "shared/utils/combat/damage";

/** the single path for an npc hurting a target: kill feed credit, Health component, Humanoid.
 *  `source` is only for logs, e.g. "light", "shove", "shot" */
export function applyNpcDamage(
	attacker: Entity,
	target: Entity,
	humanoid: Humanoid,
	amount: number,
	source: string,
	weaponId?: string,
): boolean {
	if (amount <= 0) return false;
	if (world.has(target, Components.Dead)) return false;
	// /invincible: no damage, no kill credit, nothing
	if (humanoid.Parent?.GetAttribute("Invincible") === true) return false;

	const victimPlayer = world.get(target, Components.Player);

	// non-player victims: damageNpc owns Health, Humanoid, kill feed and Dead
	if (victimPlayer === undefined) {
		const model = humanoid.Parent;
		if (model?.IsA("Model")) {
			const remaining = damageNpc(target, model, amount, { attacker, item: weaponId });
			if (remaining !== undefined) {
				// print(`[${source}] ${model.Name} took ${amount}`);
			}
			return remaining !== undefined;
		}
	}

	// player victims: unchanged
	const attackerName = world.get(attacker, Components.Basepart)?.Parent?.Name ?? "UnknownNpc";
	ServerContext.StatCounterService?.markDamageSource(victimPlayer!, attackerName);
	reportDamage(target, { attacker, item: weaponId });

	const health = world.get(target, Components.Health);
	if (health !== undefined) {
		world.set(target, Components.Health, {
			current: math.max(0, health.current - amount),
			max: health.max,
		});
	}
	humanoid.TakeDamage(amount);
	// print(`[${source}] ${humanoid.Parent?.Name ?? "target"} took ${amount}`);
	return true;
}
