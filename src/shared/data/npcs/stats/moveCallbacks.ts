// Universal: a callback knows nothing about a specific weapon, it gets the numbers passed in.
// Animation loading and cleanup live in ActionExecutionSystem, once, for every move.
// New move: add data + animation to the weapon, and ONE line here if the name is new.
import { Entity } from "@rbxts/jecs";
import { registerMeleeHit } from "shared/utils/npc/attack/registerMeleeHit";
import { castAtTarget } from "shared/utils/npc/attack/castAtTarget";
import { breakPlayerParry } from "shared/utils/combat/playerCombat";
import { DEFAULT_DISABLE_PARRY_LENGTH, DEFAULT_SHOVE_DAMAGE } from "./combatDefaults";
import Components from "shared/components";
import { fireNpcShot } from "shared/utils/npc/attack/npcFirearm";
import world from "shared/world";
import { pickWeighted } from "shared/utils/npc/attack/combatRules";
import { applyNpcDamage } from "shared/utils/npc/attack/damagePlayerTarget";

export type MoveContext = { entity: Entity; moveName: string; weapon: NpcWeapon };
export type MoveCallback = { marker: string; run: (context: MoveContext) => void };

const SINGLE_SHOT: BurstOption[] = [{ shots: 1, weight: 1 }];

const meleeStrike: MoveCallback = {
	marker: "hit",
	run: ({ entity, moveName, weapon }) => {
		const move = weapon.moves[moveName];
		if (move === undefined) {
			warn(`[meleeStrike] weapon "${weapon.id}" has no data for move "${moveName}"`);
			return;
		}
		// print(`[${moveName}] ${registerMeleeHit(entity, moveName, move, weapon.id)}`);
		registerMeleeHit(entity, moveName, move, weapon.id);
	},
};

const shoveStrike: MoveCallback = {
	marker: "hit",
	run: ({ entity, weapon }) => {
		const shove = weapon.shoveBehavior;
		if (shove === undefined) return;
		const contact = castAtTarget(entity, shove.blockcast);
		if (contact === undefined) return;

		const wasParrying = world.has(contact.target, Components.Parrying); // read before the break
		breakPlayerParry(contact.target, shove.disableParryLength ?? DEFAULT_DISABLE_PARRY_LENGTH);
		if (wasParrying) return; // a parrying player only loses the parry

		applyNpcDamage(
			entity,
			contact.target,
			contact.humanoid,
			shove.damage ?? DEFAULT_SHOVE_DAMAGE,
			"shove",
			weapon.id,
		);
	},
};

const firearmShot: MoveCallback = {
	marker: "fire",
	run: ({ entity, moveName, weapon }) => {
		if (weapon.firearm === undefined) return;
		fireNpcShot(entity, weapon, moveName === "focusShoot");
	},
};

export const MoveCallbacks: { [name: string]: MoveCallback } = {
	light: meleeStrike,
	heavy: meleeStrike,
	shove: shoveStrike,
	shoot: firearmShot,
	focusShoot: firearmShot,
};
