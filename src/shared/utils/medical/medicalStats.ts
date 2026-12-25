// src/shared/utils/medical/medicalStats.ts
import { Entity } from "@rbxts/jecs";
import Components from "shared/components";
import world from "shared/world";
import {
	BASE_STATS,
	BLOOD_VOLUME_MAX,
	BLOOD_VOLUME_MIN,
	DEFAULT_BLOOD_PRESSURE,
	DEFAULT_MAX_HEALTH,
	DEFAULT_SATURATION,
	MAX_REGEN_RATE,
	REGEN_BLOCKING_DEBUFFS,
	SATURATION_REGEN_MAX,
	SATURATION_REGEN_MIN,
	STAT_LIMITS,
} from "shared/data/medical/medicalDefaults";

/** final = (base + sum(add)) * (1 + sum(mult)), then clamped to STAT_LIMITS */
export function resolveStats(base: StatBlock, modifiers: StatModifier[]): StatBlock {
	const add: Partial<Record<StatKey, number>> = {};
	const mult: Partial<Record<StatKey, number>> = {};
	for (const modifier of modifiers) {
		if (modifier.add !== undefined) add[modifier.stat] = (add[modifier.stat] ?? 0) + modifier.add;
		if (modifier.mult !== undefined) mult[modifier.stat] = (mult[modifier.stat] ?? 0) + modifier.mult;
	}

	const result: StatBlock = { ...base };
	for (const [key, baseValue] of pairs(base)) {
		const stat = key as StatKey;
		let value = (baseValue + (add[stat] ?? 0)) * (1 + (mult[stat] ?? 0));
		const limits = STAT_LIMITS[stat];
		if (limits !== undefined) value = math.clamp(value, limits[0], limits[1]);
		result[stat] = value;
	}
	return result;
}

/** Replaces every modifier owned by `source`. Pass `duration` (seconds) for timed ones. Marks stats dirty. */
export function applyModifiers(
	e: Entity,
	source: string,
	modifiers: Omit<StatModifier, "source" | "expiresAt">[],
	duration?: number,
) {
	if (!world.has(e, Components.BaseStats)) {
		warn(`[medicalStats] applyModifiers("${source}"): entity ${e} has no BaseStats, call initMedicalStats first`);
		return;
	}
	const expiresAt = duration !== undefined ? os.clock() + duration : undefined;
	const kept = (world.get(e, Components.StatModifiers) ?? []).filter((m) => m.source !== source);
	for (const modifier of modifiers) kept.push({ ...modifier, source, expiresAt });
	world.set(e, Components.StatModifiers, kept);
	world.add(e, Components.StatsDirty);
}

export function removeModifiers(e: Entity, source: string) {
	const current = world.get(e, Components.StatModifiers);
	if (current === undefined) return;
	world.set(
		e,
		Components.StatModifiers,
		current.filter((m) => m.source !== source),
	);
	world.add(e, Components.StatsDirty);
}

/** HP per second. 0 when blocked by a debuff or when blood volume is at the floor */
export function computeRegenRate(
	stats: StatBlock,
	blood: BloodVolumeData,
	saturation: number,
	effects: StatusEffect[] | undefined,
): number {
	const blocking = REGEN_BLOCKING_DEBUFFS as string[];
	for (const effect of effects ?? []) if (effect.treated !== true && blocking.includes(effect.id)) return 0;

	const vascular = math.clamp((blood.current - BLOOD_VOLUME_MIN) / (BLOOD_VOLUME_MAX - BLOOD_VOLUME_MIN), 0, 1);
	const nourishment =
		SATURATION_REGEN_MIN + (SATURATION_REGEN_MAX - SATURATION_REGEN_MIN) * math.clamp(saturation, 0, 1);
	return math.clamp(stats.baseHealthRegen * (1 + stats.healthRegenMultiplier) * nourishment * vascular,0,MAX_REGEN_RATE,);
}

/** Gives any entity (player or npc) the full medical set. Defaults come from medicalDefaults.ts */
export function initMedicalStats(e: Entity, overrides: MedicalOverrides = {}) {
	const maxHealth = overrides.maxHealth ?? DEFAULT_MAX_HEALTH;
	const health = { current: overrides.health ?? maxHealth, max: maxHealth };
	const base: StatBlock = { ...BASE_STATS, ...overrides.stats };

	world.set(e, Components.Health, health);
	const humanoid = world.get(e, Components.Humanoid);
	if (humanoid !== undefined) {
		humanoid.MaxHealth = health.max;
		humanoid.Health = health.current;
	}

	world.set(e, Components.BloodPressure, overrides.bloodPressure ?? { ...DEFAULT_BLOOD_PRESSURE });
	world.set(e, Components.BloodVolume, { current: overrides.bloodVolume ?? BLOOD_VOLUME_MAX, max: BLOOD_VOLUME_MAX });
	world.set(e, Components.Saturation, overrides.saturation ?? DEFAULT_SATURATION);

	world.set(e, Components.BaseStats, base);
	world.set(e, Components.StatModifiers, []);
	world.set(e, Components.FinalStats, resolveStats(base, []));

	if (!world.has(e, Components.ActiveStatusEffects)) world.set(e, Components.ActiveStatusEffects, []);
	world.add(e, Components.PassiveRegen);
}