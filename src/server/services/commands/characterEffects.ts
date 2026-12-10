// src/server/services/commands/characterEffects.ts
// Effects are remembered per player and re-applied on respawn.
import { Players, ReplicatedStorage, RunService } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";

export type Effect = "invisible" | "invincible" | "frog" | "timeout";

const active = new Map<Player, Set<Effect>>();
const timeouts = new Map<Player, number>(); // os.clock() when it ends
const nextHop = new Map<Player, number>();
const invisibleHooks = new Map<Player, RBXScriptConnection>();

const FROG_NAME = "CommandFrog";
const ORIGINAL = "CmdTransparency";

export function hasEffect(player: Player, effect: Effect): boolean {
	return active.get(player)?.has(effect) === true;
}

function parts(player: Player) {
	const character = player.Character;
	const humanoid = character?.FindFirstChildOfClass("Humanoid");
	const root = character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	if (character === undefined || humanoid === undefined || root === undefined) return undefined;
	return { character, humanoid, root };
}

function hide(item: Instance, hidden: boolean) {
	if (!item.IsA("BasePart") && !item.IsA("Decal")) return;
	if (item.FindFirstAncestor(FROG_NAME) !== undefined) return;
	const original = item.GetAttribute(ORIGINAL) as number | undefined;
	if (hidden) {
		if (original === undefined) item.SetAttribute(ORIGINAL, item.Transparency);
		item.Transparency = 1;
	} else if (original !== undefined) {
		item.Transparency = original;
		item.SetAttribute(ORIGINAL, undefined);
	}
}

/** the body is hidden while invisible OR a frog */
function refreshVisibility(player: Player) {
	const p = parts(player);
	if (p === undefined) return;
	const hidden = hasEffect(player, "invisible") || hasEffect(player, "frog");
	invisibleHooks.get(player)?.Disconnect();
	invisibleHooks.delete(player);
	for (const item of p.character.GetDescendants()) hide(item, hidden);
	// things equipped later get hidden too
	if (hidden) invisibleHooks.set(player, p.character.DescendantAdded.Connect((item) => hide(item, true)));
	p.humanoid.DisplayDistanceType = hasEffect(player, "invisible")
		? Enum.HumanoidDisplayDistanceType.None
		: Enum.HumanoidDisplayDistanceType.Viewer;

	// the frog itself also disappears when invisible
	for (const item of p.character.FindFirstChild(FROG_NAME)?.GetDescendants() ?? []) {
		if (item.IsA("BasePart") && item.Name !== "HumanoidRootPart") {
			item.Transparency = hasEffect(player, "invisible") ? 1 : 0;
		}
	}
}

function setInvincible(player: Player, on: boolean) {
	const p = parts(player);
	if (p === undefined) return;
	// infinite health survives any source that goes through the Humanoid, one-shots included
	p.humanoid.MaxHealth = on ? math.huge : 100;
	p.humanoid.Health = p.humanoid.MaxHealth;
	const e = ref.find(player);
	if (e !== undefined) world.set(e, Components.Health, { current: 100, max: 100 });
}

function setFrog(player: Player, on: boolean) {
	const p = parts(player);
	if (p === undefined) return;
	p.character.FindFirstChild(FROG_NAME)?.Destroy();

	if (!on) {
		p.humanoid.WalkSpeed = 16;
		p.humanoid.JumpPower = 0; // your client setup disables jumping
		if (!p.root.Anchored && p.root.CanSetNetworkOwnership()[0]) p.root.SetNetworkOwner(player);
		return;
	}

	const assets = ReplicatedStorage.FindFirstChild("LCAssets")?.FindFirstChild("characters");
	const template = assets?.FindFirstChild("frog") as Model | undefined;
	if (template === undefined) return warn("[frog] ReplicatedStorage.LCAssets.characters.frog is missing");

	const frog = template.Clone();
	frog.Name = FROG_NAME;
	frog.FindFirstChildOfClass("Humanoid")?.Destroy(); // visual only, the player's humanoid does the moving
	const [box, size] = frog.GetBoundingBox();
	const pivotToCenter = box.Position.sub(frog.GetPivot().Position);
	const feet = p.root.Position.sub(new Vector3(0, 3, 0)); // R6: soles are 3 studs under the root
	const center = feet.add(new Vector3(0, size.Y / 2, 0));
	frog.PivotTo(new CFrame(center.sub(pivotToCenter)).mul(p.root.CFrame.Rotation));

	for (const item of frog.GetDescendants()) {
		if (!item.IsA("BasePart")) continue;
		item.Anchored = false;
		item.CanCollide = false;
		item.Massless = true;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = p.root;
		weld.Part1 = item;
		weld.Parent = item;
	}
	frog.Parent = p.character;
	p.humanoid.WalkSpeed = 0;
	p.humanoid.JumpPower = 0;
}

function apply(player: Player, effect: Effect, on: boolean) {
	if (effect === "invincible") setInvincible(player, on);
	if (effect === "frog") setFrog(player, on);
	if (effect === "invisible" || effect === "frog") refreshVisibility(player);
	if (effect === "timeout") {
		const p = parts(player);
		if (p !== undefined) p.root.Anchored = on;
	}
}

export function setEffect(player: Player, effect: Effect, on: boolean) {
	let set = active.get(player);
	if (set === undefined) {
		set = new Set<Effect>();
		active.set(player, set);
	}
	if (on) set.add(effect);
	else set.delete(effect);
	apply(player, effect, on);
}

export function timeout(player: Player, seconds: number) {
	timeouts.set(player, os.clock() + seconds);
	setEffect(player, "timeout", true);
}

export function releaseTimeout(player: Player) {
	timeouts.delete(player);
	setEffect(player, "timeout", false);
}

export function startCharacterEffects() {
	const watch = (player: Player) => {
		player.CharacterAdded.Connect((character) => {
			character.WaitForChild("Humanoid");
			character.WaitForChild("HumanoidRootPart");
			task.wait(1); // let StartupService finish setting the character up
			for (const effect of active.get(player) ?? new Set<Effect>()) apply(player, effect, true);
		});
	};
	Players.PlayerAdded.Connect(watch);
	for (const player of Players.GetPlayers()) watch(player);

	Players.PlayerRemoving.Connect((player) => {
		active.delete(player);
		timeouts.delete(player);
		nextHop.delete(player);
		invisibleHooks.get(player)?.Disconnect();
		invisibleHooks.delete(player);
	});

	RunService.Heartbeat.Connect(() => {
		const now = os.clock();
		for (const [player, ends] of timeouts) {
			if (now >= ends) releaseTimeout(player);
		}
		for (const [player] of active) {
			if (!hasEffect(player, "frog") || now < (nextHop.get(player) ?? 0)) continue;
			nextHop.set(player, now + 1 + math.random() * 2.5);
			const p = parts(player);
			if (p === undefined || p.root.Anchored || p.humanoid.Health <= 0) continue;
			// the server owns the physics, so the player's input does nothing
			if (p.root.CanSetNetworkOwnership()[0]) p.root.SetNetworkOwner(undefined);
			const angle = math.random() * math.pi * 2;
			p.humanoid.ChangeState(Enum.HumanoidStateType.Jumping);
			p.root.AssemblyLinearVelocity = new Vector3(math.cos(angle) * 16, 35, math.sin(angle) * 16);
		}
	});
}
