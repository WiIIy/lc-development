import world from "../world";
import { component } from "shared/utils/ecs/componentUtil";

export const NpcCombatComponents = {
	/** THE divide. Present = reactive brain. Absent = non-reactive brain (default). */
	Reactive: world.entity(),

	// shared by both brains
	ActionRequest: component<ActionRequest>(),
	Attacking: component<ActiveAction>(),
	ActionLockedUntil: component<number>(),
	ParryState: component<ParryState>(),

	// non-reactive only
	ComboState: component<ComboState>(),

	// reactive only
	ReactiveDecision: component<ReactiveDecision>(),
	ReactiveMovement: component<SelfMovement>(),
	ReactiveGrants: component<ReactiveGrants>(),

	//Attacks
	MeleeAttacks: world.entity(),
	ExecuteAttack: component<string>(),
	QueuedAttacks: component<{ queued: string[]; executeNext?: number }>(),
	AttackOngoing: world.entity(),
	MovesetDelay: world.entity(),

	Parrying: world.entity(),
	Melee: world.entity(),

	//parrying
	RandomParrying: world.entity(), //strategy tag: roll once per incoming attack (swarm/easy enemies)
	PredictiveParrying: world.entity(), //strategy tag: reserved for the predictive system
	ParryConfig: component<Partial<ParryProfile>>(), //per-entity override of the parry profile
	IncomingThreat: component<Threat>(),
	ParryTimeline: component<ParryTimeline>(), //exists from decision until recovery ends; doubles as "busy parrying"
	ParryCooldown: component<number>(), //timestamp when the next parry attempt is allowed
	AttackTrack: component<AnimationTrack>(), //the swing currently playing, so a parry can stop it
	AttackHistory: component<AttackRecord[]>(), //on the attacker, ring buffer for predictive later

	ParryStackable: world.entity(),
	ParryStreak: component<number>(),

	Parried: world.entity(),

	Difficulty: component<"easy" | "normal" | "hard">(),
};
