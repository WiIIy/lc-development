// src/client/clientutils/medicalViewState.ts
export const MEDICAL_PITCH_STANDING = math.rad(-100);
export const MEDICAL_PITCH_SITTING = math.rad(-65);

/** the later medical list UI subscribes here to know where a hand was released */
export const handReleaseListeners: ((hand: Hand, screenPos: Vector2) => void)[] = [];

export function getMedicalDefaultPitch(sitting: boolean): number {
	return sitting ? MEDICAL_PITCH_SITTING : MEDICAL_PITCH_STANDING;
}

export const medicalCam = {
	yaw: 0,
	pitch: MEDICAL_PITCH_STANDING,
	offset: new Vector3(0, 5, 1.5),
	fov: 70,
};