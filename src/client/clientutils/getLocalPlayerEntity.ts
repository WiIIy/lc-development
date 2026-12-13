// src/client/clientutils/getLocalPlayerEntity.ts
import { Players } from "@rbxts/services";
import { Entity } from "@rbxts/jecs";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { requestResync } from "client/systems/ReplicatorSystem";

const lp = Players.LocalPlayer;

export function getLocalPlayerEntity(): Entity | undefined {
	const cached = ref.find(lp);
	if (cached !== undefined && world.contains(cached)) return cached;

	for (const [e, uid] of world.query(Components.UserId)) {
		if (uid === lp.UserId) {
			ref.set(lp, e);
			return e;
		}
	}
	for (const [e, plr] of world.query(Components.Player)) {
		if (plr === lp) {
			ref.set(lp, e);
			return e;
		}
	}
	requestResync(); // throttled, see below
	return undefined;
}