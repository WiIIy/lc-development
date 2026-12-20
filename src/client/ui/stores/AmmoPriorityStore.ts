// client/ui/stores/AmmoPriorityStore.ts
// order of the ammo list = load priority (top loads first)
import { atom } from "@rbxts/charm";
import { RemoteEvents } from "client/network";
import { AMMO_TYPES, isShell } from "shared/data/items/stats/guns/ammoTypes";

export const ammoOrderAtom = atom<AmmoType[]>([...AMMO_TYPES]);

/** moves a shell one step up (-1) or down (+1) among the shells and tells the server */
export function moveAmmo(t: AmmoType, dir: -1 | 1) {
	const order = [...ammoOrderAtom()];
	const i = order.indexOf(t);
	if (i === -1) return;
	let j = i + dir;
	while (j >= 0 && j < order.size() && !isShell(order[j])) j += dir;
	if (j < 0 || j >= order.size()) return;
	const other = order[j];
	order[j] = t;
	order[i] = other;
	ammoOrderAtom(order);
	RemoteEvents.requestSetAmmoPriority.fire(order);
}
