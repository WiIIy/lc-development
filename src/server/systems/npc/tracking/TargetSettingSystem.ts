import { scheduler } from "shared/scheduler";
import world from "shared/world";
import { Entity, Id, Name, OnRemove, pair, Tag, TagDiscriminator, w, Wildcard } from "@rbxts/jecs";
import { Components } from "shared/components";
import Make from "@rbxts/make";
import { Players, TextChatService, Workspace } from "@rbxts/services";
import { getEnemyContainer } from "shared/utils/ecs/spawnNpc";
import { ref } from "@willy/jecs-utils";
import { setDescendantsNetworkOwner } from "shared/utils/world/setDescendant";
import { MEMORY_STOP, APPROACH_TIMEOUT } from "../pathing/MemorySystem";
import { resetPathState } from "../utils/resetPathState";
import { clearTarget } from "../utils/clearTarget";

const LOSS_GRACE = 0.3; // failed checks must persist this long before the target is dropped (two ticks)
const UPPER_BODY = new Vector3(0, 2, 0);

const trackerRemoved = world.query(pair(Components.Target, Wildcard)).without(Components.Tracking).cached();
const targetRemoved = world.query(Components.TargetTransform).without(pair(Components.Target, Wildcard)).cached();

const playerQuery = world.query(Components.Transform, Components.Player).cached();
let timer = 0;

const distSq = (a: Vector3, b: Vector3) => {
	const d = a.sub(b);
	return d.Dot(d);
};

function clearRay(eye: Vector3, to: Vector3): boolean {
	return Workspace.Raycast(eye, to.sub(eye), params) === undefined;
}


function setTarget(e: Entity, newTarget: Entity) {
	clearTarget(e);
	world.add(e, pair(Components.Target as Entity, newTarget) as Id<TagDiscriminator>);

	// reacquired: cancel any memory behavior, pursuit will write a fresh PathGoal
	world.remove(e, Components.MemoryState);
	world.remove(e, Components.PathGoal);
	world.remove(e, Components.TargetState);

	const plr = world.get(newTarget, Components.Player);
	const model = world.get(e, Components.Basepart)?.Parent;
	const t = world.get(newTarget, Components.Transform);

	if (t) world.set(e, Components.LastSeen, { pos: t, time: os.clock(), target: newTarget, visible: true });

	if (plr && model) setDescendantsNetworkOwner(model as Model, undefined); //do NOT set it to client. its choppy and ugly
}

function loseTarget(e: Entity, reason: LossReason, lost: Entity, now: number) {
	clearTarget(e);

	// server takes the npc back (setDescendantsNetworkOwner must accept undefined = server)
	const model = world.get(e, Components.Basepart)?.Parent;
	if (model) setDescendantsNetworkOwner(model as Model, undefined);

	resetPathState(e); // ditch the old path

	const seen = world.get(e, Components.LastSeen);
	if (reason === "gone" || seen === undefined || seen.target !== lost) {
		world.remove(e, Components.PathGoal);
		return;
	}

	const hasMemory = world.has(e, Components.PathingMemory);
	world.set(e, Components.PathGoal, {
		position: seen.pos.Position,
		stopDistance: MEMORY_STOP,
		once: !hasMemory, // no memory: walk to last known, then idle
		expiresAt: now + APPROACH_TIMEOUT,
	});
	if (hasMemory) {
		world.set(e, Components.MemoryState, {
			phase: "Approach",
			lostAt: now,
			phaseAt: now,
			lastSeenPos: seen.pos.Position,
			target: lost,
		});
	}
	// print(reason)
}

function updateOmniscient(
	e: Entity, transform: CFrame, root: BasePart,
	candidates: [Entity, Vector3][], now: number,
) {
	const pos = transform.Position;
	const current = world.target(e, Components.Target);

	// nearest living player, no range, no FOV, no raycast
	let best: Entity | undefined;
	let bestSq = math.huge;
	let currentSq = math.huge; // stays huge if current is dead/gone
	for (const [pe, pPos] of candidates) {
		const dsq = distSq(pPos, pos);
		if (pe === current) currentSq = dsq;
		if (dsq < bestSq) { best = pe; bestSq = dsq; }
	}

	if (best === undefined) {
		// nobody alive: the only way an omniscient npc loses its target
		if (current !== undefined) loseTarget(e, "gone", current, now);
		return;
	}

	const keep = current !== undefined && currentSq !== math.huge;
	const clearlyCloser = keep && best !== current && bestSq < currentSq * SWITCH_RATIO * SWITCH_RATIO;
	if (!keep || clearlyCloser) setTarget(e, best);

	// awareness is free, but *facing* needs real line of sight
	const target = world.target(e, Components.Target)!;
	const t = world.get(target, Components.Transform);
	if (t === undefined) return;

	const eye = pos.add(EYE_OFFSET);
	const visible = clearRay(eye, t.Position) || clearRay(eye, t.Position.add(UPPER_BODY));
	world.set(e, Components.LastSeen, { pos: t, time: visible ? now : (world.get(e, Components.LastSeen)?.time ?? 0), target, visible });
}


const normalQuery = world.query(Components.Transform, Components.Basepart)
	.with(Components.Tracking).without(Components.Omniscient).cached();
const omniscientQuery = world.query(Components.Transform, Components.Basepart)
	.with(Components.Tracking, Components.Omniscient).cached();


const SIGHT_RANGE = 80;
const FOV_COS = math.cos(math.rad(75));
const EYE_OFFSET = new Vector3(0, 1.5, 0);
const SWITCH_RATIO = 0.7;
const RETARGET_INTERVAL = 0.25;

type Sight = "visible" | "wall" | "fov" | "range";
type LossReason = Sight | "gone";

const params = new RaycastParams();
params.FilterType = Enum.RaycastFilterType.Exclude;

function sight(eye: Vector3, forward: Vector3, targetPos: Vector3, dsq: number): Sight {
	if (dsq > SIGHT_RANGE * SIGHT_RANGE) return "range";
	if (forward.Dot(targetPos.sub(eye).Unit) < FOV_COS) return "fov";
	return clearRay(eye, targetPos) || clearRay(eye, targetPos.add(UPPER_BODY)) ? "visible" : "wall";
}


let queue: Entity[] = [];
let cursor = 0;

function updateTargeting(e: Entity, candidates: [Entity, Vector3][], now: number) {
	const transform = world.get(e, Components.Transform);
	const root = world.get(e, Components.Basepart);
	if (transform === undefined || root === undefined) return;

	if (world.has(e, Components.Omniscient)) {
		updateOmniscient(e, transform, root, candidates, now);
		return;
	}

	const pos = transform.Position;
	const eye = pos.add(EYE_OFFSET);
	const forward = transform.LookVector;

	const current = world.target(e, Components.Target);
	let best: Entity | undefined;
	let bestSq = math.huge;
	let currentSq = math.huge;
	// "gone" = current target isn't a candidate (dead/disconnected/friendly), never reaches sight()
	let currentSight: LossReason | undefined = current !== undefined ? "gone" : undefined;

	for (const [pe, pPos] of candidates) {
		const dsq = distSq(pPos, pos);
		if (pe !== current && dsq >= bestSq) continue;

		const s = sight(eye, forward, pPos, dsq);
		if (pe === current) {
			currentSq = dsq;
			currentSight = s;
		}
		if (s === "visible" && dsq < bestSq) {
			best = pe;
			bestSq = dsq;
		}
	}

	if (current === undefined) {
		if (best !== undefined) setTarget(e, best);
		return;
	}

	if (currentSight === "visible") {
		const t = world.get(current, Components.Transform);
		if (t) world.set(e, Components.LastSeen, { pos: t, time: now, target: current, visible: true });

		const clearlyCloser = best !== undefined && best !== current && bestSq < currentSq * SWITCH_RATIO * SWITCH_RATIO;
		if (clearlyCloser) setTarget(e, best!);
		return;
	}

	// current target not visible
	if (best !== undefined) {
		setTarget(e, best);
		return;
	}
	const seen = world.get(e, Components.LastSeen);
	if (currentSight !== "gone" && seen !== undefined && seen.target === current && now - seen.time < LOSS_GRACE) {
		if (seen.visible) world.set(e, Components.LastSeen, { ...seen, visible: false });
		return;
	}
	loseTarget(e, currentSight!, current, now);
}

/** every npc is still checked once per RETARGET_INTERVAL, but a slice per frame instead of all at once */
export const TargetSettingSystem = {
	name: "TargetSettingSystem",
	system: () => {
		const dt = scheduler.getDeltaTime();
		timer += dt;
		if (cursor >= queue.size()) {
			if (timer < RETARGET_INTERVAL) return;
			timer = 0;
			queue = [];
			cursor = 0;
			for (const [e] of omniscientQuery) queue.push(e);
			for (const [e] of normalQuery) queue.push(e);
		}
		if (queue.size() === 0) return;

		const now = os.clock();
		const friendlyToAll = TextChatService.GetAttribute("FriendlyToHostiles") === true;
		const candidates: [Entity, Vector3][] = [];
		const ignored: Instance[] = [getEnemyContainer()]; // other npcs never block sight
		const others = Workspace.FindFirstChild("Characters");
		if (others) ignored.push(others);

		for (const [pe, transform, player] of playerQuery) {
			const model = world.get(pe, Components.Basepart)?.Parent;
			if (model) ignored.push(model);
			const humanoid = world.get(pe, Components.Humanoid);
			if (humanoid && humanoid.Health <= 0) continue;
			if (friendlyToAll || player.GetAttribute("FriendlyToHostiles") === true) continue;
			if (player.GetAttribute("Invisible") === true) continue;
			candidates.push([pe, transform.Position]);
		}
		params.FilterDescendantsInstances = ignored;

		const batch = math.ceil((queue.size() * dt) / RETARGET_INTERVAL);
		for (let i = 0; i < batch && cursor < queue.size(); i++) {
			const e = queue[cursor++];
			if (world.contains(e) && world.has(e, Components.Tracking)) updateTargeting(e, candidates, now);
		}
	},
};

const targeting = world.query(pair(Components.Target, Wildcard)).cached();

export const TargetTransformTrackingSystem = {
	name: "TargetTransformTrackingSystem",
	system: () => {
		for (const [e] of targeting) {
			const plr = world.target(e, Components.Target);
			if (plr === undefined) continue;
			const t = world.get(plr, Components.Transform);
			if (t === undefined) continue;
			if (world.get(e, Components.TargetTransform) !== t) world.set(e, Components.TargetTransform, t);
		}
	},
};

export const TargetTransformCleanupSystem = {
	name: "TargetTransformCleanupSystem",
	system: () => {
		for (const [e] of trackerRemoved) {
			clearTarget(e);
		}

		for (const [e] of targetRemoved) {
			world.remove(e, Components.TargetTransform);
			// const neck = world.get(e, Components.NeckJoint) as Motor6D;
			// if (!neck){print("no neck component");return}
			// 	neck.C0 = new CFrame(0, 1, 0, -1, 0, 0, 0, 0, 1, 0, 1, 0);
		}

	},
};

world.set(Components.SightTracking, OnRemove, (e) => {
	const neck = world.get(e, Components.NeckJoint) as Motor6D;
	if (neck) neck.C0 = new CFrame(0, 1, 0, -1, 0, 0, 0, 0, 1, 0, 1, 0);
});
