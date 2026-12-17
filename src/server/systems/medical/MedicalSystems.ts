// src/server/systems/medical/MedicalSystems.ts
import { Entity } from "@rbxts/jecs";
import Components from "shared/components";
import world from "shared/world";
import { scheduler } from "shared/scheduler";
import { REGEN_TICK } from "shared/data/medical/medicalDefaults";
import { computeRegenRate, resolveStats } from "shared/utils/medical/medicalStats";
import { setWalkSpeed } from "shared/utils/combat/stamina";

const modifierHolders = world.query(Components.StatModifiers).cached();
const dirtyStats = world.query(Components.BaseStats, Components.StatModifiers).with(Components.StatsDirty).cached();

/** drops expired modifiers, then recomputes FinalStats for every entity marked StatsDirty */
export const StatResolveSystem = {
	name: "StatResolveSystem",
	system: () => {
		const now = os.clock();

		const expired: Entity[] = [];
		for (const [e, modifiers] of modifierHolders) {
			if (modifiers.some((m) => m.expiresAt !== undefined && m.expiresAt <= now)) expired.push(e);
		}
		for (const e of expired) {
			const modifiers = world.get(e, Components.StatModifiers) ?? [];
			world.set(
				e,
				Components.StatModifiers,
				modifiers.filter((m) => m.expiresAt === undefined || m.expiresAt > now),
			);
			world.add(e, Components.StatsDirty);
		}

		const dirty: [Entity, StatBlock, StatModifier[]][] = [];
		for (const [e, base, modifiers] of dirtyStats) dirty.push([e, base, modifiers]);
		for (const [e, base, modifiers] of dirty) {
			world.set(e, Components.FinalStats, resolveStats(base, modifiers));
			world.remove(e, Components.StatsDirty);
		}

		for (const [e, base, modifiers] of dirty) {
			const final = resolveStats(base, modifiers);
			world.set(e, Components.FinalStats, final);
			setWalkSpeed(e, final.speed);
			// print("resolve", e, final.speed)
			world.remove(e, Components.StatsDirty);
		}
	},
};

const regenQuery = world
	.query(Components.Health, Components.FinalStats, Components.BloodVolume, Components.Saturation)
	.with(Components.PassiveRegen)
	.without(Components.Dead)
	.cached();

let timer = 0;

/** passive regen: baseHealthRegen * (1 + multiplier) * saturation factor * vascular factor, applied every REGEN_TICK */
export const HealthRegenSystem = {
	name: "HealthRegenSystem",
	system: () => {
		timer += scheduler.getDeltaTime();
		if (timer < REGEN_TICK) return;
		const dt = timer;
		timer = 0;

		for (const [e, health, stats, blood, saturation] of regenQuery) {
			const humanoid = world.get(e, Components.Humanoid);
			// the humanoid is the source of truth when there is one: other damage sources don't touch the Health component
			const current = humanoid !== undefined ? humanoid.Health : health.current;
			if (humanoid !== undefined && current <= 0) continue;

			const rate = computeRegenRate(stats, blood, saturation, world.get(e, Components.ActiveStatusEffects));
			if (world.get(e, Components.HealthRegenRate) !== rate) world.set(e, Components.HealthRegenRate, rate);
			if (rate <= 0 || current >= health.max) continue;

			const healed = math.min(health.max, current + rate * dt);
			world.set(e, Components.Health, { current: healed, max: health.max });
			if (humanoid !== undefined) humanoid.Health = healed;
		}
	},
};