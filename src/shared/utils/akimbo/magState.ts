import { Entity } from "@rbxts/jecs";

export interface MagState {
	out: boolean;
	cocking: boolean;
	fillToken: number;
}
const states = new Map<Entity, MagState>();

export function getMag(e: Entity): MagState {
	let s = states.get(e);
	if (s === undefined) {
		s = { out: false, cocking: false, fillToken: 0 };
		states.set(e, s);
	}
	return s;
}
export const isMagOutEntity = (e: Entity) => states.get(e)?.out === true;
export const isCockingEntity = (e: Entity) => states.get(e)?.cocking === true;
export const clearMag = (e: Entity) => states.delete(e);
