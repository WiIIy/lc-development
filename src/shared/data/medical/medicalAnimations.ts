// src/shared/data/medical/medicalAnimations.ts

import assets from "shared/assets";

// TODO: fill these in. Empty string = not made yet (controller just warns and skips).
export const MEDICAL_ANIMS = {
	standing: assets["anims/character/duck.rbxm"],
	sitting: assets["anims/character/sit.rbxm"], // ducking + sitting
};

export const MEDICAL_VIEW_ATTRIBUTE = "MedicalView"; // set on the character by the server
export const isInMedicalView = (char: Model) => char.GetAttribute(MEDICAL_VIEW_ATTRIBUTE) === true;
