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

const LEG_DISABLING = new Set<string>(["Fracture", "Unsalvageable"]);

/** which side's leg is broken (right wins if both, then the crutch is simply on that side) */
export function getBrokenLegSide(playerEntity: Entity): Hand | undefined {
	const effects = world.get(playerEntity, Components.ActiveStatusEffects) ?? [];
	const has = (part: string) => effects.some((s) => LEG_DISABLING.has(s.id as string) && (s.bodyPart as string) === part);
	if (has("Right Leg")) return "Right";
	if (has("Left Leg")) return "Left";
	return undefined;
}

export const CRUTCH_HAND_ATTRIBUTE = "CrutchHand";
export function crutchHandOf(character: Model): Hand | undefined {
	const v = character.GetAttribute(CRUTCH_HAND_ATTRIBUTE);
	return v === "Right" || v === "Left" ? v : undefined;
}

/** crutchHand wins: the item hand is whatever arm the crutch isn't on */
export function resolveHeldHand(playerEntity: Entity, preferred: Hand, crutchHand?: Hand): Hand {
	if (crutchHand !== undefined) return crutchHand === "Right" ? "Left" : "Right";
	const other: Hand = preferred === "Right" ? "Left" : "Right";
	if (isArmDisabled(playerEntity, preferred) && !isArmDisabled(playerEntity, other)) return other;
	return preferred;
}