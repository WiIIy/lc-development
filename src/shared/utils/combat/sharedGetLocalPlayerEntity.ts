// src/shared/utils/combar/sharedGetLocalPlayerEntity.ts
import { Players } from "@rbxts/services";
import { Entity } from "@rbxts/jecs";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { NetworkRoutes } from "shared/network";

const lp = Players.LocalPlayer;

let lastRequestTime = 0;
let attempts = 0;

function requestResync(): void {
	if (!game.IsLoaded()) return;
	const now = os.clock();
	if (now - lastRequestTime < math.min(2 + attempts, 10)) return;
	attempts++;
	lastRequestTime = now;
	NetworkRoutes.ReplecsInitialSyncRoute.send({ request: true } as unknown as buffer);
}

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
