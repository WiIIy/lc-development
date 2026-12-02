import { NpcDifficultyModifiers } from "shared/data/npcs/stats/NpcDifficultyModifiers";
import { DEFAULT_RESPONSE_WEIGHT, MAX_RESPONSE_WEIGHT } from "shared/data/npcs/stats/combatDefaults";
import { validateNpcWeapon } from "../npc/attack/defineNpcWeapon";

const DIFFICULTIES = ["easy", "normal", "hard"] as const;

type Modifiers = typeof NpcDifficultyModifiers[typeof DIFFICULTIES[number]];
export type NpcWeaponOverrides = Record<string, Partial<NpcWeapon>>;

function scaleMovesDamage(moves: Record<string, WeaponMove>, multiplier: number): Record<string, WeaponMove> {
	const result: Record<string, WeaponMove> = {};
	for (const [name, move] of pairs(moves)) {
		result[name as string] = { ...move, damage: move.damage * multiplier };
	}
	return result;
}

/** an action is allowed unless it is parry/shove and the difficulty forbids it */
function isAllowed(action: string, mod: Modifiers): boolean {
	if (action === "parry") return mod.allowParry;
	if (action === "shove") return mod.allowShove;
	return true;
}

function scaleReactive(reactive: ReactiveBehavior | undefined, mod: Modifiers): ReactiveBehavior | undefined {
	if (reactive === undefined) return undefined;

	const rules: ReactiveRule[] = [];
	for (const rule of reactive.rules ?? []) {
		const responses: ReactiveResponse[] = [];
		for (const response of rule.responses) {
			const actions = response.actions.filter((action) => isAllowed(action, mod));
			// a response that existed only to parry/shove is dropped. Intentionally empty ones are kept
			if (actions.size() === 0 && response.actions.size() > 0) continue;

			const scaled = (response.weight ?? DEFAULT_RESPONSE_WEIGHT) * mod.reactiveWeightMult;
			responses.push({ ...response, actions, weight: math.min(MAX_RESPONSE_WEIGHT, scaled) });
		}
		if (responses.size() > 0) rules.push({ ...rule, responses });
	}
	return { ...reactive, rules };
}

function buildVariant(weapon: NpcWeapon, id: string, mod: Modifiers): NpcWeapon {
	return {
		...weapon,
		id,
		moves: scaleMovesDamage(weapon.moves, mod.damageMult),
		// movesets that need a forbidden action would fail validation, so they are removed
		movesets: weapon.movesets.filter((moveset) => moveset.combo.every((action) => isAllowed(action, mod))),
		moveDelay: weapon.moveDelay * mod.delayMultiplier,
		movesetDelay: weapon.movesetDelay * mod.delayMultiplier,
		parryBehavior:
			mod.allowParry && weapon.parryBehavior
				? {
						...weapon.parryBehavior,
						reactionTime: math.max(0.05, weapon.parryBehavior.reactionTime + mod.reactionTimeAdd),
				  }
				: undefined,
		shoveBehavior:
			mod.allowShove && weapon.shoveBehavior
				? {
						...weapon.shoveBehavior,
						reactionTime: math.max(0.05, weapon.shoveBehavior.reactionTime + mod.reactionTimeAdd),
				  }
				: undefined,
		reactive: scaleReactive(weapon.reactive, mod),
	};
}

/** "fists" -> fists_easy / fists_normal / fists_hard. A matching override patch is merged over the generated stats */
export function createDifficultyVariants(
	baseWeapons: Record<string, NpcWeapon>,
	overrides: NpcWeaponOverrides = {},
): Record<string, NpcWeapon> {
	const result: Record<string, NpcWeapon> = {};

	for (const [baseId, weapon] of pairs(baseWeapons)) {
		for (const difficulty of DIFFICULTIES) {
			const id = `${baseId}_${difficulty}`;
			const generated = buildVariant(weapon, id, NpcDifficultyModifiers[difficulty]);
			const patch = overrides[id];
			// id is forced last so a patch can never desync it from its key (ActionLifecycleSystem compares ids)
			result[id] = validateNpcWeapon(patch !== undefined ? { ...generated, ...patch, id } : generated);
		}
	}

	for (const [id] of pairs(overrides)) {
		assert(result[id as string] !== undefined, `[createDifficultyVariants] override "${id}" matches no variant`);
	}
	return result;
}
