type BodyPart = "Head" | "Torso" | "Left Arm" | "Right Arm" | "Left Leg" | "Right Leg";

type WoundSide = "Front" | "Left" | "Right";
type WoundData = { side: WoundSide; y: number; deep?: boolean }; // y = limb-local height

type StatusEffect = {
	id: string; // "Bleeding", "Fracture", "Blindness"
	bodyPart?: BodyPart | "Left Eye" | "Right Eye"; // Optional location
	startTime?: number; // For timers
	durationLeft?: number; //seconds
	type: "debuff" | "buff"; //controls whether theyre displayed on the first row of status displays or the 2nd
	wound?: WoundData;
	treated?: boolean; // bandaged: stops draining, expires after TREATED_DURATION
	splintSide?: "Front" | "Left" | "Right"; // on StatusEffect

	tourniquetY?: number;
	tourniquetOwned?: boolean;
	secured?: boolean; // tourniquet bandaged
	covered?: boolean; // bandaged, but not treated
	residual?: boolean; // the Bleeding left behind by a tourniquet
	sutured?: boolean;
	//if durationleft variable exists it will display with a ui corner radius (circular status icons indicate that it's timed)
};
