import { Entity, pair, Wildcard } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";
import { getAmmo } from "shared/utils/npc/attack/npcFirearm";
import { endAction } from "./ActionExecutionSystem";
import { getNpcAnimations } from "shared/utils/npc/attack/getNpcAnimations";
import { AnimationUtils } from "shared/utils/visual/animationUtil";

/** empty magazine + reserve left: reload whenever he's in combat and free (both brains) */
export const FirearmReloadSystem = {
	name: "FirearmReloadSystem",
	system: () => {
		for (const [e] of world
			.query(Components.MeleeAttacks) // your combat toggle
			.with(pair(Components.Target, Wildcard))
			.without(Components.Attacking, Components.ActionRequest, Components.Stunned, Components.Dead)) {
			const weapon = getNpcWeapon(e);
			if (weapon?.firearm === undefined) continue;
			const [chambered, owned] = getAmmo(e);
			if (chambered === 0 && owned > 0) world.set(e, Components.ActionRequest, { action: "reload" });
		}
	},
};

/** focus is cancelled when the target has been unseen longer than targetLossDelay */
export const FirearmFocusSystem = {
	name: "FirearmFocusSystem",
	system: () => {
		const now = os.clock();
		for (const [e, active] of world.query(Components.Attacking)) {
			if (active.action !== "focus" || active.phase !== "pose") continue;
			const weapon = getNpcWeapon(e);
			const focus = weapon?.firearm?.focus;
			if (focus === undefined) continue;
			const seen = world.get(e, Components.LastSeen);
			if (seen === undefined || now - seen.time > focus.targetLossDelay) {
				endAction(e);
				world.set(e, Components.ActionLockedUntil, now + weapon!.moveDelay); // pursuit takes over
			}
		}
	},
};

const STANCE = "stance";
/** idle pose when not aggroed, aim pose when he has a target. Action tracks play over it */
export const StanceSystem = {
	name: "StanceSystem",
	system: () => {
		for (const [e] of world.query(Components.Animator)) {
			const weapon = getNpcWeapon(e);
			const model = world.get(e, Components.Basepart)?.Parent as Model | undefined;
			if (weapon === undefined || model === undefined) continue;

			const dead = world.has(e, Components.Dead);
			const aggro = world.target(e, Components.Target) !== undefined;
			const id = dead ? undefined : getNpcAnimations(e, weapon).idle;

			if (id === undefined) {
				AnimationUtils.stopAnim(model, STANCE, undefined, 0.2);
				continue;
			}

			if (!AnimationUtils.isAnim(model, STANCE, id)) {
				// a different idle (weapon swap) or a stopped track: clear the old one, start the right one
				AnimationUtils.stopAnim(model, STANCE, undefined, 0.2);
				AnimationUtils.loadAnim(model, STANCE, id, 0.2, true);
			}

			// aggro can change without the id changing
			const tracks = AnimationUtils.getAnims(model, STANCE) as unknown as ReadonlyMap<string, unknown> | undefined;
			const track = tracks?.get(id);
			if (track !== undefined) {
				(track as unknown as AnimationTrack).Priority = aggro
					? Enum.AnimationPriority.Movement
					: Enum.AnimationPriority.Idle;
			}
		}
	},
};