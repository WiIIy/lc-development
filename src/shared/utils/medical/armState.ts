//src/shared/utils/medical/armState.ts
import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";
import { BASE_STATS } from "shared/data/medical/medicalDefaults";
import { getLimbMovement } from "./limbMovement";
import { applyModifiers } from "./medicalStats";

export const ARM_DISABLING = new Set<string>([
	"Fracture",
	"ProfuseBleeding",
	"Unsalvageable",
	"Amputated",
	"Unintegrated",
]);

const ARMS = ["Left Arm", "Right Arm"] as const;
const LEGS = ["Left Leg", "Right Leg"] as const;

const active = (e: Entity) => (world.get(e, Components.ActiveStatusEffects) ?? []).filter((s) => s.treated !== true);

export function isArmDisabled(playerEntity: Entity, hand: Hand): boolean {
	const armName = hand === "Right" ? "Right Arm" : "Left Arm";
	const effects = world.get(playerEntity, Components.ActiveStatusEffects) ?? [];
	return effects.some((s) => ARM_DISABLING.has(s.id as string) && (s.bodyPart as string) === armName);
}

const LEG_DISABLING = new Set<string>(["Fracture", "Unsalvageable", "Amputated", "Unintegrated"]);

/** which side's leg is broken (right wins if both, then the crutch is simply on that side) */
export function getBrokenLegSide(playerEntity: Entity): Hand | undefined {
	const effects = world.get(playerEntity, Components.ActiveStatusEffects) ?? [];
	const has = (part: string) =>
		effects.some((s) => LEG_DISABLING.has(s.id as string) && (s.bodyPart as string) === part);
	if (has("Right Leg")) return "Right";
	if (has("Left Leg")) return "Left";
	return undefined;
}

export function getBrokenLegCount(playerEntity: Entity): number {
	const effects = world.get(playerEntity, Components.ActiveStatusEffects) ?? [];
	let n = 0;
	for (const part of LEGS) {
		if (effects.some((s) => LEG_DISABLING.has(s.id as string) && (s.bodyPart as string) === part)) n++;
	}
	return n;
}

export function applyLimbMovement(e: Entity, character: Model, crutches: number) {
	const m = getLimbMovement(getBrokenLegCount(e), crutches);
	applyModifiers(e, "limb", [{ stat: "speed", add: m.walk - BASE_STATS.speed }]);
	character.SetAttribute("CanRun", m.run !== undefined);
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

export function isVegetative(e: Entity): boolean {
	return (world.get(e, Components.ActiveStatusEffects) ?? []).some((s) => (s.id as string) === "Vegetative");
}
/** hands useless: can still take things into the inventory, can't use any */
export function cannotUseItems(e: Entity): boolean {
	return isVegetative(e) || (isArmDisabled(e, "Right") && isArmDisabled(e, "Left"));
}
