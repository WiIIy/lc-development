// src/shared/components/medicalcomponents.ts
import world from "../world";
import { component } from "shared/utils/ecs/componentUtil";
 
export const MedicalComponents = {
	// moved here from PlayerComponents (delete it there)
	ActiveStatusEffects: component<StatusEffect[]>(),

	// vitals
	BloodPressure: component<BloodPressureData>(),
	BloodVolume: component<BloodVolumeData>(), // liters. NOTE: the old `Blood` (0-100) in PlayerComponents is legacy
	Saturation: component<number>(), // 0-1, how full you are. Raises regen

	// stats: base (data) -> modifiers (sources) -> final (derived). Systems read FinalStats only
	BaseStats: component<StatBlock>(),
	StatModifiers: component<StatModifier[]>(),
	FinalStats: component<StatBlock>(),
	StatsDirty: world.entity(), // tag: FinalStats needs recomputing (set by applyModifiers/removeModifiers)

	// passive regen. Remove the tag and the entity stops regenerating
	PassiveRegen: world.entity(),
	HealthRegenRate: component<number>(), // HP/s, written by HealthRegenSystem for UI/debug

	//Status Effect Tags,
	//Debuffs
	// Applicable to Both Player and Enemy
	Bleeding: component<{ startTime: number; severity: number; limb: string }>(),
	Shrapnel: component<{ startTime: number; severity: number; limb: string }>(),
	Fracture: component<{ startTime: number; severity: number; limb: string }>(),
	Burning: component<{ dps: number; endTime: number }>(),
	Sepsis: component<{ dps: number; endTime: number }>(),

	//Stun tags
	Cough: world.entity(),
	Concussion: world.entity(),
	Fell: world.entity(),

	//Persistent Debuffs
	HasBlindness: component<{ eye: Eye }>(),
	IsVegetable: world.entity(),
};
