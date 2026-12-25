// src/server/services/medical/BloodDrainService.ts
import { Service, OnStart } from "@flamework/core";
import { Entity } from "@rbxts/jecs";
import { RunService } from "@rbxts/services";
import world from "shared/world";
import Components from "shared/components";
import {
	BLEED_DRAIN,
	BLOOD_DRAIN_TICK,
	BLOOD_LOSS_DAMAGE,
	BLOOD_VOLUME_MAX,
	BLOOD_VOLUME_MIN,
} from "shared/data/medical/medicalDefaults";

/** Bleeding / ProfuseBleeding drain BloodVolume (liters). Treated effects don't drain. Below the floor you take HP damage. */
@Service({})
export class BloodDrainService implements OnStart {
	onStart(): void {
		const bleeders = world.query(Components.BloodVolume, Components.ActiveStatusEffects).without(Components.Dead).cached();
		let acc = 0;
		RunService.Heartbeat.Connect((dt) => {
			acc += dt;
			if (acc < BLOOD_DRAIN_TICK) return;
			const step = acc;
			acc = 0;

			const writes: [Entity, number, number][] = []; // entity, new volume, rate
			for (const [e, blood, effects] of bleeders) {
				let rate = 0;
				for (const s of effects) {
					if (s.treated === true) continue;
					rate += BLEED_DRAIN[s.id as DebuffId] ?? 0;
				}
				if (rate > 0 || blood.current <= BLOOD_VOLUME_MIN) {
					writes.push([e, math.max(0, blood.current - rate * step), rate]);
				}
			}

			for (const [e, volume] of writes) {
				const old = world.get(e, Components.BloodVolume);
				if (old !== undefined && old.current !== volume) {
					world.set(e, Components.BloodVolume, { current: volume, max: BLOOD_VOLUME_MAX });
					// keep the percent display in sync
					world.set(e, Components.Blood, { current: (volume / BLOOD_VOLUME_MAX) * 100, max: 100 });
				}
				if (volume <= BLOOD_VOLUME_MIN) {
					const humanoid = world.get(e, Components.Humanoid);
					if (humanoid !== undefined && humanoid.Health > 0) humanoid.TakeDamage(BLOOD_LOSS_DAMAGE * step);
				}
			}
		});
	}
}
