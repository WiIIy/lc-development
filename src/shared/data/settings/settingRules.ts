//src/shared/data/settings/settingsRules.ts
import { Entity } from "@rbxts/jecs";
import Components from "shared/components";
import world from "shared/world";
import { getSetting } from "shared/data/settings/serverSettings";

/** players and allies are the "friendly" side */
export function isFriendly(e: Entity): boolean {
	// print("isfriendly?", world.has(e, Components.Player), world.has(e, Components.Ally))
	return world.has(e, Components.Player) || world.has(e, Components.Ally);
}

/** call this anywhere an attacker damages a victim (melee, guns, projectiles) */
export function canDamage(attacker: Entity, victim: Entity): boolean {
	if (attacker === victim) return false;
	if (isFriendly(attacker) && isFriendly(victim)) return getSetting("friendlyFire");
	return true;
}

/** a limb that really needs amputating is always allowed, anything else needs Malpractice */
export function canAmputate(e: Entity, bodyPart: string): boolean {
	const effects = world.get(e, Components.ActiveStatusEffects) ?? [];
	const needed = effects.some((s) => (s.id as string) === "Unsalvageable" && (s.bodyPart as string) === bodyPart);
	return needed || getSetting("malpractice");
}
