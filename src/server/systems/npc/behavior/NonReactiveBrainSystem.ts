// NON-REACTIVE (default): picks a weighted moveset and walks through it.
// Reads nothing about what the target is doing. Parry and shove are ordinary combo steps.
import { pair, Wildcard } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { OUT_OF_RANGE_OVERRIDE } from "shared/data/npcs/stats/combatDefaults";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";
import { actionRange, emptyGunActions, flatDistance, isCapable, isFree, isOutOfAmmo, needsReload, pickWeighted } from "shared/utils/npc/attack/combatRules";

const stunned = world.query(Components.ComboState).with(Components.Stunned).without(Components.Player).cached();
const becameReactive = world.query(Components.ComboState).with(Components.Reactive).cached();
const combatOff = world.query(Components.ComboState).without(Components.Attacks).without(Components.Player).cached();
const lostTarget = world.query(Components.ComboState).without(pair(Components.Target, Wildcard)).without(Components.Player).cached();

const brains = world
	.query(Components.Transform, Components.TargetTransform)
	.with(Components.Attacks, pair(Components.Target, Wildcard))
	.without(Components.Reactive)
	.cached();

function freshCombo(weaponId: string): ComboState {
	return { weaponId, movesetIndex: -1, step: 0, inFlight: false, readyAt: 0 };
}

function dropMoveset(combo: ComboState, readyAt: number) {
	combo.movesetIndex = -1;
	combo.step = 0;
	combo.outOfRangeSince = undefined;
	combo.readyAt = readyAt;
}

/** only movesets whose first step is possible now. `excluded` is skipped unless nothing else exists */
function chooseMoveset(movesets: MovesetEntry[], usable: (action: string) => boolean, excluded: number): number {
	const open: number[] = [];
	for (let i = 0; i < movesets.size(); i++) {
		if (i !== excluded && usable(movesets[i].combo[0])) open.push(i);
	}
	if (open.size() === 0 && excluded >= 0 && usable(movesets[excluded].combo[0])) return excluded;
	return pickWeighted(open, (i) => movesets[i].weight ?? 1) ?? -1;
}

export const NonReactiveBrainSystem = {
	name: "NonReactiveBrainSystem",
	system: () => {
		const now = os.clock();
		for (const [e] of stunned) world.remove(e, Components.ComboState); // a stagger breaks the combo
		for (const [e] of becameReactive) world.remove(e, Components.ComboState);
		for (const [e] of combatOff) world.remove(e, Components.ComboState);
		for (const [e] of lostTarget) world.remove(e, Components.ComboState);

		for (const [e, transform, targetTransform] of brains) {
			const weapon = getNpcWeapon(e);
			if (weapon === undefined) continue;

			const empty = isOutOfAmmo(e, weapon);
			const movesets: MovesetEntry[] = empty
				? emptyGunActions(weapon).map((action) => ({ combo: [action] }))
				: weapon.movesets;
			// a different key resets the combo, so an old movesetIndex never points into the new list
			const comboKey = empty ? `${weapon.id}:empty` : weapon.id;

			let combo = world.get(e, Components.ComboState);
			if (combo === undefined || combo.weaponId !== comboKey) {
				combo = freshCombo(comboKey);
				world.set(e, Components.ComboState, combo);
			}

			// the step we asked for is over (finished, interrupted or refused)
			if (combo.inFlight) {
				if (world.has(e, Components.Attacking) || world.has(e, Components.ActionRequest)) continue;
				combo.inFlight = false;
				combo.step += 1;
				const moveset = movesets[combo.movesetIndex];
				if (moveset === undefined || combo.step >= moveset.combo.size()) {
					dropMoveset(combo, now + weapon.movesetDelay);
				} else {
					combo.readyAt = now + weapon.moveDelay;
				}
			}
			if (now < combo.readyAt || !isFree(e, now)) continue;

			if (needsReload(e, weapon)) {
				world.set(e, Components.ActionRequest, { action: "reload" });
				continue;
			}

			const distance = flatDistance(transform.Position, targetTransform.Position);
			const usable = (action: string) =>
				isCapable(e, weapon, action, now) && (action !== "parry" || distance <= actionRange(weapon, action));

			if (combo.movesetIndex < 0) {
				combo.movesetIndex = chooseMoveset(movesets, usable, -1);
				combo.step = 0;
				if (combo.movesetIndex < 0) continue;
			}

			const action = movesets[combo.movesetIndex].combo[combo.step];
			if (!usable(action)) {
				dropMoveset(combo, now + weapon.moveDelay); // e.g. parry on timeout mid-combo
				continue;
			}

			if (distance > actionRange(weapon, action)) {
				combo.outOfRangeSince ??= now;
				if (now - combo.outOfRangeSince > OUT_OF_RANGE_OVERRIDE) {
					combo.movesetIndex = chooseMoveset(movesets, usable, combo.movesetIndex);
					combo.step = 0;
					combo.outOfRangeSince = undefined;
				}
				continue;
			}

			combo.outOfRangeSince = undefined;
			combo.inFlight = true;
			world.set(e, Components.ActionRequest, { action });
		}
	},
};
