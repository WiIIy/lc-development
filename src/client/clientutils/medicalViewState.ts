// src/client/clientutils/medicalViewState.ts (replace)
export const MEDICAL_DEFAULT_PITCH = math.rad(-100);
export const medicalCam = {
	yaw: 0,
	pitch: MEDICAL_DEFAULT_PITCH,
	offset: new Vector3(0, 5, 1.5), // overwritten by MedicalViewController.enter
	fov: 70,
};
/** the later medical list UI subscribes here to know where a hand was released */
export const handReleaseListeners: ((hand: Hand, screenPos: Vector2) => void)[] = [];
