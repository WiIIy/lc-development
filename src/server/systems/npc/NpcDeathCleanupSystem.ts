// src/server/systems/npc/NpcDeathCleanupSystem.ts
import { Debris } from "@rbxts/services";
import { Entity } from "@rbxts/jecs";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import { Components } from "shared/components";
import { destroyNpcEntity, getEnemyContainer } from "shared/utils/ecs/spawnNpc";

const CLEANUP_DELAY = 0.5; // lets other systems react to Dead first
const CORPSE_LIFETIME = 30;

const dead = world.query(Components.Basepart).with(Components.Dead).without(Components.Player).cached();
const deadSince = new Map<Entity, number>();
let dirty = false;
let nextSweep = 0;

export const NpcDeathCleanupSystem = {
	name: "NpcDeathCleanupSystem",
	system: () => {
		const now = os.clock();
		const done: [Entity, Model][] = [];
		for (const [e, root] of dead) {
			const model = root.Parent as Model | undefined;
			// only spawned npcs; EvilWilly keeps its own respawn handling
			if (model === undefined || model.Parent !== getEnemyContainer()) continue;
			const since = deadSince.get(e);
			if (since === undefined) deadSince.set(e, now);
			else if (now - since >= CLEANUP_DELAY) done.push([e, model]);
		}
		// delete after iterating
		for (const [e, model] of done) {
			deadSince.delete(e);
			ref.delete(model);
			destroyNpcEntity(e);
			Debris.AddItem(model, CORPSE_LIFETIME);
			dirty = true;
		}

		// drop the empty archetypes deleted npcs leave behind
		if (dirty && now >= nextSweep) {
			dirty = false;
			nextSweep = now + 5;
			(world as unknown as { cleanup(this: unknown): void }).cleanup();
		}
	},
};

export function requestArchetypeCleanup() {
	dirty = true;
}