// src/types/medicalStats.d.ts  (global declarations: no imports, no exports)

/** Convention: stats named *Multiplier / damageReduction are -1..1 with base 0. Consumers use (1 + value).
 *  Modifiers use `add` on those. `mult` is for stats with a real base, like speed or baseHealthRegen. */
type StatKey =
	| "baseHealthRegen" // HP per second
	| "healthRegenMultiplier"
	| "damageReduction"
	| "bleedChanceMultiplier"
	| "fractureChanceMultiplier"
	| "speed"
	| "meleeDmgMultiplier"
	| "bulletDmgMultiplier"
	| "reloadSpeedMultiplier"
	| "recoilReductionMultiplier"
	| "staminaAbsorptionMultiplier"
	| "staminaRegen" // per second
	| "fatigue" // 0-1 aim lag
	| "sickness" // 0-1
	| "brainFog"; // 0-1

type StatBlock = Record<StatKey, number>;

/** `source` is who owns it ("Titan", "debuff:Fracture"). Re-applying a source replaces all of its modifiers */
type StatModifier = {
	source: string;
	stat: StatKey;
	add?: number; // applied first
	mult?: number; // then (1 + sum of mults)
	expiresAt?: number; // os.clock() timestamp
};

type BloodPressureData = { systolic: number; diastolic: number };
type BloodVolumeData = { current: number; max: number }; // liters

type MedicalOverrides = {
	maxHealth?: number;
	health?: number;
	bloodVolume?: number; // liters
	bloodPressure?: BloodPressureData;
	saturation?: number; // 0-1
	stats?: Partial<StatBlock>;
};
