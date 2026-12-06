// src/server/systems/medical/index.ts
import { Phases } from "@rbxts/planck-runservice";
import { scheduler } from "shared/scheduler";
import { HealthRegenSystem, StatResolveSystem } from "./MedicalSystems";
import { StaminaSystem } from "./StaminaSystem";

// order matters: resolve stats first so regen always reads fresh FinalStats
scheduler.addSystems(
	[
		StatResolveSystem,
		HealthRegenSystem,
		StaminaSystem,
		//
	],
	Phases.Update,
);
