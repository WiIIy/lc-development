export interface LimbMovement {
	walk: number;
	run?: number;
} // run undefined = can't run

export function getLimbMovement(brokenLegs: number, crutches: number): LimbMovement {
	if (brokenLegs === 0) return { walk: 16, run: 20 };
	if (brokenLegs === 1) return { walk: crutches >= 1 ? 16 : 13 };
	if (crutches >= 2) return { walk: 14 };
	return { walk: crutches === 1 ? 5 : 3 };
}
