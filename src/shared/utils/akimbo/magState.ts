// shared/utils/akimbo/magState.ts (REPLACES)
import { Entity } from "@rbxts/jecs";

export interface MagState {
	out: boolean;
	cocking: boolean;
	fillToken: number;
	/** multi ammo guns only: type of every loaded round, index 0 fires first */
	loaded: AmmoType[];
}
const states = new Map<Entity, MagState>();

export function getMag(e: Entity): MagState {
	let s = states.get(e);
	if (s === undefined) {
		s = { out: false, cocking: false, fillToken: 0, loaded: [] };
		states.set(e, s);
	}
	return s;
}
/** keeps the queue the same length as ChamberedAmmo (pads with `fill`, trims the end) */
export function normalizeLoaded(m: MagState, count: number, fill: AmmoType) {
	while (m.loaded.size() < count) m.loaded.push(fill);
	while (m.loaded.size() > count) m.loaded.pop();
}
export const isMagOutEntity = (e: Entity) => states.get(e)?.out === true;
export const isCockingEntity = (e: Entity) => states.get(e)?.cocking === true;
export const nextShellOf = (e: Entity): AmmoType | undefined => states.get(e)?.loaded[0];
export const clearMag = (e: Entity) => states.delete(e);
