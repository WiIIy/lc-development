// src/server/services/skills/hookServer.ts
import { RunService, TweenService, Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import { ServerContext } from "shared/ServerContext";
import { HOOK, NUDGE_STUDS, STOP_DISTANCE } from "shared/data/skills/hookConfig";
import { skillAttribute } from "shared/data/skills/skillRegistry";
import { isArmDisabled } from "shared/utils/medical/armState";
import { toolHand } from "shared/utils/medical/toolHand";
import { classifyHit, HookTarget } from "shared/utils/skills/hook/hookTarget";

type SelfPull = (part: BasePart, offset: Vector3, harpoon: boolean) => void;
/** retract = how long the hook takes to reel back, caught = something landed in your inventory */
type Session = { cleanups: (() => void)[]; retract: number; caught: boolean; hand: Hand };

const sessions = new Map<Player, Session>();
const readyAt = new Map<Player, number>();

export function endHook(player: Player) {
	const session = sessions.get(player);
	if (session === undefined) return;
	sessions.delete(player);
	for (const fn of session.cleanups) fn();
	RemoteEvents.hookStop.broadcast(player.UserId, session.retract, session.caught);
}

export function forgetHook(player: Player) {
	endHook(player);
	readyAt.delete(player);
}

/** ends only if this is still the same hook */
function finish(player: Player, session: Session) {
	if (sessions.get(player) === session) endHook(player);
}

export function useHook(player: Player, origin: Vector3, direction: Vector3, selfPull: SelfPull) {
	if (!typeIs(origin, "Vector3") || !typeIs(direction, "Vector3")) return;
	const harpoon = player.GetAttribute(skillAttribute("Harpoon")) === true;
	if (!harpoon && player.GetAttribute(skillAttribute("GrapplingHook")) !== true) return;

	if (sessions.has(player)) {
		if (!harpoon) endHook(player); // grapple toggle off
		return;
	}
	// small slack so latency doesn't eat a cast the client already animated
	if (os.clock() < (readyAt.get(player) ?? 0) - 0.1) return;

	const config = harpoon ? HOOK.Harpoon : HOOK.GrapplingHook;
	const character = player.Character;
	const root = character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const humanoid = character?.FindFirstChildOfClass("Humanoid");
	const entity = ref.find(player);
	if (character === undefined || root === undefined || entity === undefined) return;
	if (humanoid === undefined || humanoid.Health <= 0) return;
	const hand = toolHand(character);
	if (character.GetAttribute("CannotUseItems") === true || hand === undefined) return;
	if (!(origin.sub(root.Position).Magnitude < 25) || !(direction.Magnitude > 0.5)) return;
	readyAt.set(player, os.clock() + config.cooldown);

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [character];
	const hit = Workspace.Raycast(origin, direction.Unit.mul(config.range), params);
	if (hit === undefined) return;
	const distance = hit.Position.sub(root.Position).Magnitude;
	if (distance > config.range) return;
	const target = classifyHit(hit.Instance);
	if (target === undefined || (harpoon && target.kind === "surface")) return;

	const offset = target.part.CFrame.PointToObjectSpace(hit.Position);
	const travel = config.travelTime(distance);
	const returnTime = harpoon ? math.max(HOOK.Harpoon.minReturn, travel * HOOK.Harpoon.returnRatio) : 0;
	const session: Session = { cleanups: [], retract: returnTime, caught: false, hand };
	sessions.set(player, session);

	//set hooking, disables other actions
	character.SetAttribute("Hooking", true);
	session.cleanups.push(() => character.SetAttribute("Hooking", undefined));

	task.delay(config.fireDelay, () => {
		if (sessions.get(player) !== session) return;
		RemoteEvents.hookStart.broadcast(player.UserId, target.part, offset, travel, hand);

		task.delay(travel, () => {
			if (sessions.get(player) !== session) return;
			if (target.part.Parent === undefined || humanoid.Health <= 0) return endHook(player);

			if (target.behavior === "anchor") {
				selfPull(target.part, offset, harpoon);
				if (harpoon) task.delay(distance / config.selfSpeed + 0.1, () => finish(player, session));
			} else if (harpoon && target.kind === "item" && target.behavior === "full") {
				reelItem(player, session, root, target, returnTime);
			} else {
				pullTarget(player, session, root, target, harpoon);
			}
		});
	});

	const died = humanoid.Died.Connect(() => endHook(player));
	session.cleanups.push(() => died.Disconnect());
}

/** harpoon + item: eased over a fixed time, so it doesn't depend on physics or animations */
function reelItem(player: Player, session: Session, root: BasePart, target: HookTarget, time: number) {
	const instance = target.instance as PVInstance;
	const parts = instance.GetDescendants().filter((d): d is BasePart => d.IsA("BasePart"));
	if (instance.IsA("BasePart")) parts.push(instance);
	for (const part of parts) part.Anchored = true;

	// make the pivot sit on the handle, not wherever the model was first spawned
	if (instance.IsA("Model") && instance.PrimaryPart === undefined) instance.PrimaryPart = target.part;

	const start = instance.GetPivot();
	
	const full = target.behavior === "full";
	const started = os.clock();
	let connection: RBXScriptConnection | undefined;

	const release = () => {
		connection?.Disconnect();
		for (const part of parts) if (part.Parent !== undefined) part.Anchored = false;
	};
	session.cleanups.push(release);

	connection = RunService.Heartbeat.Connect(() => {
		if (instance.Parent === undefined) return finish(player, session);
		const alpha = math.clamp((os.clock() - started) / time, 0, 1);
		const eased = TweenService.GetValue(alpha, Enum.EasingStyle.Cubic, HOOK.Harpoon.returnEasing);

		const away = start.Position.sub(root.Position);
		const pull = math.min(NUDGE_STUDS, math.max(0, away.Magnitude - STOP_DISTANCE));
		// full = into your hand (tracks you while moving), nudge = a few studs closer
		const goal = full
			? root.CFrame.PointToWorldSpace(new Vector3(session.hand === "Right" ? 1.5 : -1.5, 0, -1))
			: start.Position.sub(away.Unit.mul(pull));
		instance.PivotTo(start.Rotation.add(start.Position.Lerp(goal, eased)));
		if (alpha < 1) return;

		release();
		if (full) {
			session.retract = 0; // the hook came back with the item
			session.caught = collect(player, root, instance);
		}
		finish(player, session);
	});
}

/** grapple on anything, harpoon on npcs and ragdolls */
function pullTarget(player: Player, session: Session, root: BasePart, target: HookTarget, harpoon: boolean) {
	const part = target.part;
	const liveNpc = target.kind === "npc" && target.instance.GetAttribute("ragdolled") !== true;
	const speed = (harpoon ? HOOK.Harpoon : HOOK.GrapplingHook).targetSpeed;

	if (target.kind === "item") {
		for (const d of target.instance.GetDescendants()) if (d.IsA("BasePart")) d.Anchored = false;
		part.Anchored = false;
		part.CanCollide = true;
	}
	if (part.Anchored) return finish(player, session);
	if (part.CanSetNetworkOwnership()[0]) part.SetNetworkOwner(undefined);

	if (!liveNpc && (!harpoon || target.behavior !== "full")) {
		return winchTarget(player, session, root, target, harpoon);
	}

	let length = part.Position.sub(root.Position).Magnitude;
	const goal = target.behavior === "full" ? STOP_DISTANCE : math.max(STOP_DISTANCE, length - NUDGE_STUDS);

	const attachment = new Instance("Attachment");
	attachment.Parent = part;
	const align = new Instance("AlignPosition");
	align.Mode = Enum.PositionAlignmentMode.OneAttachment;
	align.Attachment0 = attachment;
	align.Position = part.Position;
	align.MaxVelocity = speed * 1.25;
	align.Responsiveness = 80;
	align.MaxForce = 1e7;
	if (liveNpc) {
		align.ForceLimitMode = Enum.ForceLimitMode.PerAxis;
		align.MaxAxesForce = new Vector3(1e7, 0, 1e7);
		target.instance.SetAttribute("Hooked", true);
	}
	align.Parent = part;

	let stopped = false;
	let connection: RBXScriptConnection | undefined;
	const stop = () => {
		if (stopped) return;
		stopped = true;
		connection?.Disconnect();
		align.Destroy();
		attachment.Destroy();
		if (liveNpc) target.instance.SetAttribute("Hooked", undefined);
		if (part.Parent !== undefined) part.AssemblyLinearVelocity = Vector3.zero;
	};
	session.cleanups.push(stop);

	connection = RunService.Heartbeat.Connect((dt) => {
		if (part.Parent === undefined) return finish(player, session);
		length = math.max(goal, length - speed * dt);
		const away = part.Position.sub(root.Position);
		if (away.Magnitude > 0.1) align.Position = root.Position.add(away.Unit.mul(length));
		if (length > goal || away.Magnitude > goal + 2) return;
		stop(); // the grapple stays attached until you unhook
		if (harpoon) finish(player, session);
	});

	if (harpoon) task.delay((length - goal) / speed + 0.5, () => finish(player, session));
}

/** true = it went into your hand / inventory. Otherwise it's dropped in front of you */
function collect(player: Player, root: BasePart, instance: PVInstance) {
	const inventory = ServerContext.InventoryService;
	const name = instance.Name;
	const items = () => inventory?.getProfile(player)?.Data.Items ?? [];

	// remember how many of this item each slot holds, to spot where the new one lands
	const before = new Map<string, number>();
	for (const item of items()) before.set(item.slot, item.name === name ? (item.amount ?? 1) : 0);

	if (inventory?.collectWorldItem(player, instance) !== true) {
		instance.PivotTo(root.CFrame.mul(new CFrame(0, 0, -4)));
		return false;
	}

	const got = items().find((i) => i.name === name && (i.amount ?? 1) > (before.get(i.slot) ?? 0));
	// hotbar slots are "H1".."H7". Backpack ("B") items are not equipped
	if (got !== undefined && got.slot.sub(1, 1) === "H") {
		inventory.setCurrentSlotInProfile(player, got.slot.sub(2));
	}
	return true;
}

/** a real winch for items and ragdolls, so they keep their weight, drag and swing */
function winchTarget(player: Player, session: Session, root: BasePart, target: HookTarget, harpoon: boolean) {
	const part = target.part;

	const rootAtt = new Instance("Attachment");
	rootAtt.Position = new Vector3(session.hand === "Right" ? 0.4 : -0.4, -0.5, 1);
	rootAtt.Parent = root;
	const targetAtt = new Instance("Attachment");
	targetAtt.Parent = part;

	const distance = targetAtt.WorldPosition.sub(rootAtt.WorldPosition).Magnitude;
	const full = target.behavior === "full";
	const goal = full ? STOP_DISTANCE : math.max(STOP_DISTANCE, distance - NUDGE_STUDS);

	const rope = new Instance("RopeConstraint");
	rope.Attachment0 = targetAtt;
	rope.Attachment1 = rootAtt;
	rope.Length = distance;
	rope.Restitution = 0;
	rope.WinchEnabled = true;
	rope.WinchTarget = goal;
	rope.WinchSpeed = harpoon ? 40 : HOOK.GrapplingHook.targetSpeed; // 40 = harpoon yank speed
	rope.WinchForce = 1e9;
	rope.Visible = false;
	rope.Parent = part;

	let stopped = false;
	let connection: RBXScriptConnection | undefined;
	const stop = () => {
		if (stopped) return;
		stopped = true;
		connection?.Disconnect();
		rope.Destroy();
		rootAtt.Destroy();
		targetAtt.Destroy();
		// stop a yanked item from sliding well past the 6 studs
		if (harpoon && part.Parent !== undefined) part.AssemblyLinearVelocity = part.AssemblyLinearVelocity.mul(0.2);
	};
	session.cleanups.push(stop);

	connection = RunService.Heartbeat.Connect(() => {
		if (part.Parent === undefined) return finish(player, session);
		if (full || rope.Length > goal + 0.1 || rope.CurrentDistance > goal + 0.5) return;
		stop();
		if (harpoon) finish(player, session); // reel the hook back
	});

	// harpoon never lingers, even if the item snags on something
	if (harpoon) task.delay(0.6, () => finish(player, session));
}