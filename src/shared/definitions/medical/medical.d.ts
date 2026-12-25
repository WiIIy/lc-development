// src/types/medical.d.ts  (global declarations: no imports, no exports)

/** only the statuses that exist in the friendlyWillyButtons Debuff folder. Anything else is ignored for now */
type DebuffId =
	| "Bleeding"
	| "ProfuseBleeding"
	| "Fracture"
	| "Blindness"
	| "Unsalvageable"
	| "Laceration"
	| "Bullet"
	| "Shrapnel"
	| "Vegetative"
	| "Pain"
	| "Amputated"
	| "Unintegrated";

/** "Both Eyes" is a wire-only pseudo part: the server expands it into a Left Eye + Right Eye effect */
type DebuffBodyPart =
	| "Left Arm"
	| "Right Arm"
	| "Left Leg"
	| "Right Leg"
	| "Torso"
	| "Left Eye"
	| "Right Eye"
	| "Both Eyes";

type MedicalTarget = "self" | "npc";

type MedicalStatInput =
	| { stat: "health" | "maxHealth" | "bloodVolume" | "saturation"; value: number }
	| { stat: "bloodPressure"; systolic: number; diastolic: number };

type MedicalAction =
	| { kind: "inflict"; target: MedicalTarget; effect: DebuffId; bodyPart: DebuffBodyPart }
	| { kind: "remove"; target: MedicalTarget; effect: DebuffId; bodyPart: DebuffBodyPart }
	| { kind: "clear"; target: MedicalTarget }
	| { kind: "randomize"; target: MedicalTarget }
	| {
			kind: "setStat";
			target: MedicalTarget;
			stat: "health" | "maxHealth" | "bloodVolume" | "saturation" | "bloodPressure";
			value?: number;
			systolic?: number;
			diastolic?: number;
	  };

type MedicalLogEntry = {
	time: number; // os.time()
	text: string;
};

type ChangeReason = "expired" | "cleared" | "replaced" | "external" | "removed";

type KillLogEntry = { time: number; text: string };
