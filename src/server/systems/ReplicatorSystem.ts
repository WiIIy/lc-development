//src/server/systems/ReplicatorSystem.ts
import type { World } from "@rbxts/jecs";
import { NetworkRoutes } from "shared/network";
import Log from "@rbxts/log";
import { Phase, timePassed } from "@rbxts/planck";
import { Phases } from "@rbxts/planck-runservice";

import { scheduler } from "shared/scheduler";
import { replicator } from "shared/world";

let replicatorReady = false;

function setupReplicator(_world: World): void {
	if (replicatorReady) return;

	if (replicator.server.inited) {
		replicatorReady = true;
		return;
	}
	const { server } = replicator;
	server.init();
}

function handleInitialSync(_world: World): void {
	const { server } = replicator;
	if (!server.inited) return; // request arrived before init, client must retry
	for (const [_, player] of NetworkRoutes.ReplecsInitialSyncRoute.query()) {
		const plr = player as Player;

		server.mark_player_ready(plr); // activate first
		const [buf, variants] = server.get_full(plr); // now includes Willy

		NetworkRoutes.ReplecsInitialSyncRoute.send({ buf, variants: variants ?? [] } as unknown as buffer).to(plr);
		Log.Debug(`[Network] Sent full snapshot to ${plr.Name}`);
	}
}

function updateReliableReplicator(_world: World): void {
	const { server } = replicator;

	// for (const [_, player] of NetworkRoutes.ReplecsInitialSyncRoute.query()) {
	// 	const plr = player as Player;

	// 	const [buf, variants] = server.get_full(plr);

	// 	// Pack exactly like the reliable route for consistency
	// 	const payload = { buf: buf as unknown, variants: (variants || []) as unknown };
	// 	NetworkRoutes.ReplecsInitialSyncRoute.send(payload as unknown as buffer).to(plr);

	// 	server.mark_player_ready(plr);
	// 	Log.Debug(`[Network] Sent full snapshot to ${plr.Name}`);
	// }

	// Handle standard component updates (This can stay throttled at 10Hz)
	for (const [player, buf, variants] of server.collect_updates()) {
		if (!server.is_player_ready(player)) continue;
		const payload = { buf: buf as unknown, variants: (variants || []) as unknown };
		NetworkRoutes.ReplecsReliableRoute.send(payload as unknown as buffer).to(player);
	}
}

function updateUnreliableReplicator(_world: World): void {
	const { server } = replicator;
	assert(server.inited === true, "Replicator server not initialized");
	for (const [player, buf, variants] of server.collect_unreliable()) {
		const payload = { buf: buf as unknown as unknown, variants: (variants || []) as unknown };
		// Log.Debug(
		// 	`[Network] Sending unreliable update to ${tostring(player)}; payload=${tostring(
		// 		payload,
		// 	)} variants=${tostring(variants)}`,
		// );
		NetworkRoutes.ReplecsUnreliableRoute.send(payload as unknown as buffer).to(player);
	}
}

scheduler.addSystem(setupReplicator, Phases.PreUpdate).addSystem(
	{
		name: "updateReliableReplicator (server)",
		runConditions: [timePassed(1 / 10)],
		system: updateReliableReplicator,
	},
	Phases.PostUpdate as unknown as Phase,
);

scheduler.addSystem(
	{
		name: "updateUneliableReplicator (server)",
		runConditions: [timePassed(1 / 30)],
		system: updateUnreliableReplicator,
	},
	Phases.PostUpdate as unknown as Phase,
);

scheduler.addSystem(handleInitialSync, Phases.PostUpdate as unknown as Phase);
