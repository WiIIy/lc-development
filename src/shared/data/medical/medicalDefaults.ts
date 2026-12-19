// src/shared/data/medical/medicalDefaults.ts
// Every global design knob for medical lives here. Per-item/serum/debuff modifier tables go in their own files.

export const DEFAULT_MAX_HEALTH = 100;
export const DEFAULT_BLOOD_PRESSURE: BloodPressureData = { systolic: 120, diastolic: 80 };
export const DEFAULT_SATURATION = 0.5;
export const MAX_REGEN_RATE = 5; // HP/s, hard ceiling no matter what modifiers stack

export const BLOOD_VOLUME_MIN = 2.5; // liters. At or below this, vascular health is 0 and regen stops
export const BLOOD_VOLUME_MAX = 5.0;

// --- passive health regen ---
// rate = baseHealthRegen * (1 + healthRegenMultiplier) * nourishment * vascular
export const REGEN_TICK = 0.5; // seconds between regen writes (keeps replication cheap)
export const SATURATION_REGEN_MIN = 0.25; // regen factor at saturation 0 (not zero: there is no hunger state)
export const SATURATION_REGEN_MAX = 2; // regen factor at saturation 1
export const REGEN_BLOCKING_DEBUFFS: DebuffId[] = ["ProfuseBleeding"]; // no regen while any of these is active

// --- bleeding ---
export const BLEED_DRAIN: Partial<Record<DebuffId, number>> = {
	Bleeding: 0.012,
	ProfuseBleeding: 0.05,
	Laceration: 0.004,
	Bullet: 0.02,
	Shrapnel: 0.006,
};
export const BLOOD_DRAIN_TICK = 0.5; // seconds between drain writes
export const BLOOD_LOSS_DAMAGE = 1; // HP/s while blood volume is at or below BLOOD_VOLUME_MIN
export const TREATED_DURATION = 20; // seconds a bandaged wound lingers before it and the bandage go away
export const BANDAGE_SPIN_LAPS = 3;

export const BASE_STATS: StatBlock = {
	baseHealthRegen: 0.25,
	healthRegenMultiplier: 0,
	damageReduction: 0,
	bleedChanceMultiplier: 0,
	fractureChanceMultiplier: 0,
	speed: 16,
	meleeDmgMultiplier: 0,
	bulletDmgMultiplier: 0,
	reloadSpeedMultiplier: 0,
	recoilReductionMultiplier: 0,
	staminaAbsorptionMultiplier: 0,
	staminaRegen: 10,
	fatigue: 0,
	aimClimbReductionMultiplier: 0, //final climb multiplier = gun value * (1 - stat)
};

const SIGNED: [number, number] = [-1, 1];
const UNIT: [number, number] = [0, 1];

/** final values are clamped to these. Stats not listed are unclamped */
export const STAT_LIMITS: Partial<Record<StatKey, [number, number]>> = {
	baseHealthRegen: [0, math.huge],
	healthRegenMultiplier: SIGNED,
	damageReduction: SIGNED,
	bleedChanceMultiplier: SIGNED,
	fractureChanceMultiplier: SIGNED,
	meleeDmgMultiplier: SIGNED,
	bulletDmgMultiplier: SIGNED,
	reloadSpeedMultiplier: SIGNED,
	recoilReductionMultiplier: SIGNED,
	staminaAbsorptionMultiplier: SIGNED,
	fatigue: UNIT,
	speed: [0, math.huge],
	staminaRegen: [0, math.huge],
};
