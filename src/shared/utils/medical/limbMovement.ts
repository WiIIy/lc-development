export interface LimbMovement {
	walk: number;
	run?: number;
} // run undefined = can't run

export function getLimbMovement(brokenLegs: number, crutches: number): LimbMovement {
	if (brokenLegs === 0) return { walk: 16, run: 20 };
	if (brokenLegs === 1) return crutches >= 1 ? { walk: 16 } : { walk: 13 };
	if (crutches >= 2) return { walk: 14 };
	if (crutches === 1) return { walk: 5 };
	return { walk: 9 }; // crawl
}
