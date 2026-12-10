// The ONLY code that plays combat animations. It does not know or care which brain asked.
import { Entity, OnRemove, pair, Wildcard } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { MoveCallbacks } from "shared/data/npcs/stats/moveCallbacks";
import {
	DEFAULT_COMBAT_ANIMATIONS,
	DEFAULT_LOWER_GUN_REACTION_TIME,
	MAX_ACTION_SECONDS,
	PARRY_CHAIN_WINDOW,
	PARRY_FADE_IN,
	PARRY_FADE_OUT,
	PARRY_RELEASE_BUFFER,
} from "shared/data/npcs/stats/combatDefaults";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";
import { actionRange, flatDistance, isCapable, isFree, pickWeighted } from "shared/utils/npc/attack/combatRules";
import { finishReload, getAmmo } from "shared/utils/npc/attack/npcFirearm";
import { getNpcAnimations } from "shared/utils/npc/attack/getNpcAnimations";

const POSE_PRIORITY = Enum.AnimationPriority.Movement;
const SHOT_PRIORITY = Enum.AnimationPriority.Movement;
const AIM_ACTIONS = new Set(["shoot", "focus"]);
const SINGLE_SHOT: BurstOption[] = [{ shots: 1, weight: 1 }];

type Runtime = { track: AnimationTrack; extra?: AnimationTrack; connections: RBXScriptConnection[]; fadeOut: number; isParry: boolean };
const HOLD_ACTIONS = new Set(["parry", "reload"]);
function isAimPose(active: ActiveAction): boolean {
	return AIM_ACTIONS.has(active.action) && active.phase === "pose";
}

function shouldLowerGun(e: Entity, weapon: NpcWeapon, now: number): boolean {
	const seen = world.get(e, Components.LastSeen);
	if (seen === undefined) return true;
	if (!world.contains(seen.target) || world.has(seen.target, Components.Dead)) return true; // dead: no waiting
	const delay = weapon.firearm?.lowerGunReactionTime ?? DEFAULT_LOWER_GUN_REACTION_TIME;
	return now - seen.time >= delay;
}

function rollBurst(weapon: NpcWeapon, action: string): number {
	const f = weapon.firearm!;
	const Table = action === "focus" ? (f.focus?.burst ?? SINGLE_SHOT) : f.burst;
	return pickWeighted(Table, (o) => o.weight)?.shots ?? 1;
}


function holdDuration(weapon: NpcWeapon, action: string): number {
	if (action === "parry") {
		const b = weapon.parryBehavior!;
		return b.minLength + math.random() * (b.maxLength - b.minLength);
	}
	if (action === "focus") {
		const [lo, hi] = weapon.firearm!.focus!.duration;
		return lo + math.random() * (hi - lo);
	}
	return weapon.firearm!.reloadTime;
}

// Roblox handles stay here, so cleanup never depends on reading a component while it is being removed
const runtimes = new Map<Entity, Runtime>();
let lastToken = 0;

// one track per npc per animation, reused. Loading a new one per action piles tracks up on the Animator
const trackCache = new Map<Entity, Map<string, AnimationTrack>>();

function describe(track: AnimationTrack): string {
	return `time=${track.TimePosition} length=${track.Length} playing=${track.IsPlaying} looped=${track.Looped}`;
}

function loadTrack(e: Entity, animationId: string): AnimationTrack | undefined {
	let tracks = trackCache.get(e);
	const cached = tracks?.get(animationId);
	if (cached !== undefined) return cached;

	const animator = world.get(e, Components.Animator);
	if (animator === undefined) {
		warn(`[ActionExecution] entity ${e} has no Animator`);
		return undefined;
	}
	const animation = new Instance("Animation");
	animation.AnimationId = animationId;
	const [ok, result] = pcall(() => animator.LoadAnimation(animation));
	if (!ok) {
		warn(`[ActionExecution] could not load "${animationId}": ${result}`);
		return undefined;
	}
	const track = result as AnimationTrack;
	if (tracks === undefined) {
		tracks = new Map<string, AnimationTrack>();
		trackCache.set(e, tracks);
	}
	tracks.set(animationId, track);
	return track;
}

function animationFor(e: Entity, weapon: NpcWeapon, action: string): string | undefined {
	const anims = getNpcAnimations(e, weapon);
	let id: string | undefined;
	if (action === "parry") id = anims.parry ?? DEFAULT_COMBAT_ANIMATIONS.parry;
	else if (action === "shove") id = anims.shove ?? DEFAULT_COMBAT_ANIMATIONS.shove;
	else id = anims.moves[action];
	return id === "" ? undefined : id;
}

function isCurrent(e: Entity, token: number): boolean {
	return world.contains(e) && world.get(e, Components.Attacking)?.token === token;
}

/** safe to call any time. The OnRemove hook below does the actual cleanup */
export function endAction(e: Entity): void {
	world.remove(e, Components.Attacking);
}

/** natural completion: end it and apply the pause between moves */
function finishAction(e: Entity, active: ActiveAction, now: number) {
	const weapon = getNpcWeapon(e);
	let lock = weapon?.moveDelay ?? 0;
	// a caught parry never gets here (playerCombat removes it), so reaching the end means it caught nothing
	if (active.action === "parry") lock += weapon?.parryBehavior?.recovery ?? 0;
	endAction(e);
	world.set(e, Components.ActionLockedUntil, now + lock);
}

function startAction(e: Entity, weapon: NpcWeapon, action: string, now: number): boolean {
	if (AIM_ACTIONS.has(action)) {
		const state = world.get(e, Components.ParryState);
		if (state !== undefined) state.streak = 0;
		return startAim(e, weapon, action, now);
	}

	const animationId = animationFor(e, weapon, action);
	if (animationId === undefined) {
		warn(`[ActionExecution] weapon "${weapon.id}" has no animation for "${action}"`);
		return false;
	}
	const callback = HOLD_ACTIONS.has(action) ? undefined : MoveCallbacks[action];

	if (!HOLD_ACTIONS.has(action) && callback === undefined) {
		warn(`[ActionExecution] no MoveCallbacks entry for "${action}" (weapon "${weapon.id}")`);
		return false;
	}
	const track = loadTrack(e, animationId);
	if (track === undefined) return false;

	lastToken += 1;
	const token = lastToken;
	const runtime: Runtime = { track, connections: [], fadeOut: 0.1, isParry: action === "parry" };
	let expiresAt = now + MAX_ACTION_SECONDS;
	track.Priority = Enum.AnimationPriority.Action;

	if (HOLD_ACTIONS.has(action)) {
		expiresAt = now + holdDuration(weapon, action);
		track.Looped = action !== "reload";
		runtime.fadeOut = PARRY_FADE_OUT;
	} else {
		const move = callback!;
		let fired = false;
		track.Looped = false;
		runtime.connections.push(
			track.GetMarkerReachedSignal(move.marker).Connect(() => {
				if (fired || !isCurrent(e, token)) return;
				fired = true;
				// print(`[ActionExecution] "${action}" marker: ${describe(track)}`);
				move.run({ entity: e, moveName: action, weapon });
			}),
			track.DidLoop.Connect(() => {
				if (!isCurrent(e, token)) return;
				// warn(`[ActionExecution] "${action}" animation is looping. Turn Looped off and re-export it`);
				finishAction(e, world.get(e, Components.Attacking)!, os.clock());
			}),
			track.Ended.Connect(() => {
				// IsPlaying: a late Ended from the previous play of this reused track
				if (!isCurrent(e, token) || track.IsPlaying) return;
				if (!fired) warn(`[ActionExecution] "${action}" ended without reaching marker "${move.marker}"`);
				finishAction(e, world.get(e, Components.Attacking)!, os.clock());
			}),
		);
	}

	runtimes.set(e, runtime);
	world.set(e, Components.Attacking, { token, action, weaponId: weapon.id, expiresAt });

	if (action === "parry") {
		const state = world.get(e, Components.ParryState);
		world.set(e, Components.ParryState, { streak: (state?.streak ?? 0) + 1, readyAt: math.huge, chainUntil: 0 });
		world.add(e, Components.Parrying);
		track.Play(PARRY_FADE_IN);
	} else {
		const state = world.get(e, Components.ParryState);
		if (state !== undefined) state.streak = 0; // any other action breaks the streak. The timeout stays
		track.Play();
	}
	if (action === "reload") {
		const target = weapon.firearm?.reloadTime ?? 0;
		// Length can be 0 until the animation has loaded; fall back to normal speed
		track.AdjustSpeed(target > 0 && track.Length > 0 ? track.Length / target : 1);
	}
	return true;
}

world.set(Components.Attacking, OnRemove, (e: Entity) => {
	const runtime = runtimes.get(e);
	if (runtime === undefined) return;
	runtimes.delete(e);
	for (const connection of runtime.connections) connection.Disconnect(); // before Stop, so Ended can't re-enter
	runtime.track.Stop(runtime.fadeOut);
	runtime.extra?.Stop(runtime.fadeOut);;
	if (runtime.isParry && world.contains(e)) world.remove(e, Components.Parrying);
});

/** true once the target has left parry range (applies to both brains) */
function parryOutOfRange(e: Entity): boolean {
	const weapon = getNpcWeapon(e);
	const transform = world.get(e, Components.Transform);
	const targetTransform = world.get(e, Components.TargetTransform);
	if (weapon === undefined || transform === undefined || targetTransform === undefined) return false;
	const distance = flatDistance(transform.Position, targetTransform.Position);
	return distance > actionRange(weapon, "parry") + PARRY_RELEASE_BUFFER;
}

function startAim(e: Entity, weapon: NpcWeapon, action: string, now: number): boolean {
	const f = weapon.firearm;
	const anims = getNpcAnimations(e, weapon);
	const poseId = action === "focus" ? (anims.focus ?? anims.moves["focus"]) : anims.aim; // 3. startAim: tolerate focus living in either place
	const range = action === "focus" ? f?.focus?.duration : f?.aim.duration;
	if (f === undefined || poseId === undefined || range === undefined || animationFor(e, weapon, "shoot") === undefined) {
		warn(`[ActionExecution] weapon "${weapon.id}" is missing the "${action}" pose, aim duration or shoot animation`);
		return false;
	}
	const pose = loadTrack(e, poseId);
	if (pose === undefined) return false;

	lastToken += 1;
	pose.Looped = true;
	pose.Priority = POSE_PRIORITY;
	pose.Play(0.15);
	runtimes.set(e, { track: pose, connections: [], fadeOut: 0.15, isParry: false });
	world.set(e, Components.Attacking, {
		token: lastToken,
		action,
		weaponId: weapon.id,
		phase: "pose",
		expiresAt: now + range[0] + math.random() * (range[1] - range[0]),
	});
	return true;
}

function beginShot(e: Entity, active: ActiveAction, weapon: NpcWeapon, now: number) {
	const runtime = runtimes.get(e)!;
	const shotId = animationFor(e, weapon, "shoot");
	const shot = shotId !== undefined ? loadTrack(e, shotId) : undefined;
	if (shot === undefined) return finishAction(e, active, now);

	const token = active.token;
	const moveName = active.action === "focus" ? "focusShoot" : "shoot";
	shot.Looped = false;
	shot.Priority = SHOT_PRIORITY; // same as the pose: it only moves the gun, so they don't fight
	runtime.extra = shot;
	runtime.connections.push(
		shot.GetMarkerReachedSignal("fire").Connect(() => {
			if (!isCurrent(e, token)) return;
			MoveCallbacks[moveName].run({ entity: e, moveName, weapon });
		}),
	);
	// the pose keeps looping underneath. tickBurst replays the shot track
	world.set(e, Components.Attacking, {
		...active,
		phase: "fire",
		shotsLeft: rollBurst(weapon, active.action),
		nextShotAt: now,
		expiresAt: now + MAX_ACTION_SECONDS, // safety net only
	});
}

function tickBurst(e: Entity, active: ActiveAction, now: number) {
	const shot = runtimes.get(e)?.extra;
	if (shot === undefined || now >= active.expiresAt) return finishAction(e, active, now);

	if ((active.shotsLeft ?? 0) > 0) {
		if (now < (active.nextShotAt ?? 0)) return;
		if (getAmmo(e)[0] <= 0) {
			active.shotsLeft = 0; // click: out of rounds, drop the rest of the burst
			active.endsAt = now;
			return;
		}
		shot.Stop(0); // restart from the top, Play() on a playing track does not
		shot.Play(0.05);
		active.shotsLeft! -= 1;
		active.nextShotAt = now + (getNpcWeapon(e)?.firearm?.burstDelay ?? 0.15);
		if (active.shotsLeft === 0) active.endsAt = now + shot.Length; // let the last one finish
		return;
	}
	if (now >= (active.endsAt ?? 0)) finishAction(e, active, now); // lowers the arm
}


const lostTarget = world.query(Components.Attacking).without(Components.Player, pair(Components.Target, Wildcard)).cached();

const acting = world.query(Components.Attacking).without(Components.Player).cached();
const parryIdle = world.query(Components.ParryState).without(Components.Attacking, Components.Player).cached();
const requests = world.query(Components.ActionRequest).without(Components.Player).cached();

/** ends actions: parry length reached, stun/death, target or combat lost, weapon swapped, stuck animation */
export const ActionLifecycleSystem = {
	name: "ActionLifecycleSystem",
	system: () => {
		const now = os.clock();

		for (const [e, tracks] of trackCache) {
			if (world.contains(e)) continue;
			for (const [, track] of tracks) track.Destroy();
			trackCache.delete(e);
		}

		// only actions this executor started: players may carry Attacking too, managed by their WCS skills
		for (const [e, active] of lostTarget) {
			if (runtimes.has(e) && active.action !== "reload") endAction(e); //reload runs independently
		}

		for (const [e, active] of acting) {
			if (!runtimes.has(e)) continue;
			if (
				world.has(e, Components.Dead) ||
				world.has(e, Components.Stunned) ||
				world.has(e, Components.Parried) ||
				!world.has(e, Components.Attacks) ||
				getNpcWeapon(e)?.id !== active.weaponId
			) {
				endAction(e);
			} else if (active.action === "parry" && parryOutOfRange(e)) {
				finishAction(e, active, now); // lower the guard, the parry timeout starts as usual
			} else if (isAimPose(active) && shouldLowerGun(e, getNpcWeapon(e)!, now)) {
				finishAction(e, active, now); // lowers the gun, applies moveDelay
			} else if (active.phase === "fire") {
				tickBurst(e, active, now);
			} else if (now >= active.expiresAt) {
				const weapon = getNpcWeapon(e);
				if (AIM_ACTIONS.has(active.action) && active.phase === "pose" && weapon !== undefined) {
					beginShot(e, active, weapon, now);
				} else if (active.action === "reload") {
					finishReload(e, weapon!);
					finishAction(e, active, now);
				} else {
					if (!HOLD_ACTIONS.has(active.action)) {
						const track = runtimes.get(e)!.track;
						warn(`[ActionLifecycle] "${active.action}" timed out on ${e}: ${describe(track)}`);
						finishAction(e, active, now);
					}
				}
			}
		}

		// parry bookkeeping runs off state, so it also covers parries that were interrupted
		for (const [e, state] of parryIdle) {
			if (state.readyAt !== math.huge) continue;
			const timeout = getNpcWeapon(e)?.parryBehavior?.timeout ?? 0;
			state.readyAt = now + timeout;
			state.chainUntil = now + PARRY_CHAIN_WINDOW;
		}

		for (const [e, active] of lostTarget) {
			if (!runtimes.has(e)) continue;
			if (active.action === "reload") continue;
			const weapon = getNpcWeapon(e);
			// target already dropped by TargetSettingSystem, but the npc still gets its reaction time
			if (weapon !== undefined && isAimPose(active) && !shouldLowerGun(e, weapon, now)) continue;
			endAction(e);
		}

	},
};

/** consumes every request the same frame. Accepted or dropped, nothing is ever queued */
export const ActionExecutionSystem = {
	name: "ActionExecutionSystem",
	system: () => {
		const now = os.clock();
		for (const [e, request] of requests) {
			world.remove(e, Components.ActionRequest);
			const weapon = getNpcWeapon(e);
			if (weapon === undefined || !isFree(e, now) || !isCapable(e, weapon, request.action, now)) continue;
			if (!startAction(e, weapon, request.action, now)) {
				world.set(e, Components.ActionLockedUntil, now + 1); // don't spam the warning every frame
			}
		}
	},
};
