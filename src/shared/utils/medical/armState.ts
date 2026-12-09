//src/shared/utils/medical/armStatse.ts
import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";

export const ARM_DISABLING = new Set<string>(["Fracture", "ProfuseBleeding", "Unsalvageable"]);

export function isArmDisabled(playerEntity: Entity, hand: Hand): boolean {
	const armName = hand === "Right" ? "Right Arm" : "Left Arm";
	const effects = world.get(playerEntity, Components.ActiveStatusEffects) ?? [];
	return effects.some((s) => ARM_DISABLING.has(s.id as string) && (s.bodyPart as string) === armName);
}

/** preferred hand, unless it's limp and the other arm works. Both limp = keep preferred. */
export function resolveHeldHand(playerEntity: Entity, preferred: Hand): Hand {
	const other: Hand = preferred === "Right" ? "Left" : "Right";
	if (isArmDisabled(playerEntity, preferred) && !isArmDisabled(playerEntity, other)) return other;
	return preferred;
}
