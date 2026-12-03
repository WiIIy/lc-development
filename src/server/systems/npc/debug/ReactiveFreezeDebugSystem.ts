// src/server/systems/npc/debug/ReactiveFreezeDebugSystem.ts
import { pair, Wildcard } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";

let lastPrint = 0;

export const ReactiveFreezeDebugSystem = {
	name: "ReactiveFreezeDebugSystem",
	system: () => {
		const now = os.clock();
		if (now - lastPrint < 1) return;
		lastPrint = now;

		for (const [e] of world.query(Components.Reactive)) {
			const lock = (world.get(e, Components.ActionLockedUntil) ?? 0) - now;
			print(
				`[Freeze ${e}] target=${world.has(e, pair(Components.Target, Wildcard))}`,
				`tt=${world.has(e, Components.TargetTransform)}`,
				`close=${world.has(e, Components.CloseQuarters)}`,
				`parried=${world.has(e, Components.Parried)}`,
				`stunned=${world.has(e, Components.Stunned)}`,
				`attacking=${world.get(e, Components.Attacking)?.action}`,
				`request=${world.has(e, Components.ActionRequest)}`,
				`lock=${math.max(lock, 0)}`,
				`move=${world.get(e, Components.ReactiveMovement)}`,
				`decision=${world.get(e, Components.ReactiveDecision)?.decidedKey}`,
                `melee=${world.has(e, Components.MeleeAttacks)}`,
                `weapon=${getNpcWeapon(e)?.id}`,
                `transform=${world.has(e, Components.Transform)}`,
                `equipped=${world.target(e, Components.CurrentlyEquipped)}`,
			);
		}
	},
};