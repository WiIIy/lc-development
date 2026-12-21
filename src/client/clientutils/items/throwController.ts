import { Players, RunService, TweenService, Workspace } from "@rbxts/services";
import { Character } from "@rbxts/wcs";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { isHoldingThrow } from "shared/sharedAtoms";
import { ALL_FIREARMS, ALL_MELEE_WEAPONS } from "shared/data/items/all";
import { ItemAssets } from "shared/data/items/modelassets";
import {
	activeArmOf,
	CLIENT_CLONE_ATTRIBUTE,
	HELD_HAND_ATTRIBUTE,
	prepareItemModel,
	weldItemToHand,
} from "shared/data/items/weldItems";
import { isThrowable, LIGHTER_ANIMS, STAIN_CONFIG, THROWABLE_STATS, ThrowAnims } from "shared/data/items/playerStats/throwable";
import { MeleeLight } from "shared/skills/base/light";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { launchVisual, setEffects, throwVelocity } from "shared/utils/throwable/projectile";
import { closeWalkmanMenu, setChargeBar, toggleWalkmanMenu, walkmanMenuHand } from "./throwUi";
import { MeleeHeavy } from "shared/skills";
import { watchLoadout } from "../watchLoadout";
import { setLighterCap } from "shared/utils/throwable/lighterCap";
import { jerrycanTilt } from "client/controllers/items/FireController";

const TAP_WINDOW = 0.25; // melee throwables: shorter than this is a light attack
const RELEASE_FALLBACK = 0.2; // used until the release animation has its "release" marker
const player = Players.LocalPlayer;
const LIGHTER_SLOT = "lighterIdle";
const LIGHTER_COOLDOWN = 1.3;
const lighterReadyAt = { main: 0, off: 0 };

type Target = { name: string; offhand: boolean };
type Pending = { tap: () => void; source: string; thread?: thread };
let pending: Pending | undefined;
let charging: { target: Target; source: string; started: number; track?: AnimationTrack; holding?: boolean } | undefined;
let releasing = false;

type LighterState = { toggling: boolean; gen: number; wasLit: boolean };
const lighter: Record<Hand, LighterState> = {
	Left: { toggling: false, gen: 0, wasLit: false },
	Right: { toggling: false, gen: 0, wasLit: false },
};
const idleSlot = (hand: Hand) => `lighterIdle_${hand}`;
const toggleSlot = (hand: Hand) => `lighterToggle_${hand}`;

const isGun = (n: string) => ALL_FIREARMS.includes(n);
const isMelee = (n: string) => (ALL_MELEE_WEAPONS as readonly string[]).includes(n);
const idle = () => charging === undefined && pending === undefined && !releasing && !isLighting();

function itemIn(offhand: boolean): string | undefined {
	if (!offhand) return InventoryStore.getHotbarItemName();
	const item = attribute("OffhandItem");
	return attribute("OffhandRole") === "Akimbo" && typeIs(item, "string") && item !== "" ? item : undefined;
}

function targetFor(offhand: boolean): Target | undefined {
	const name = itemIn(offhand);
	if (name === undefined || !isThrowable(name)) return undefined;
	if (name === "Molotov" && attribute(offhand ? "LitOff" : "LitMain") !== true) return undefined; // unlit = not throwable
	return { name, offhand };
}

export function mainSwitchBlocked(): boolean {
	return isLighting() || hasLitMolotov() || jerrycanTilt() > 0 ||
		(attribute("LitMain") === true && InventoryStore.getHotbarItemName() === "Lighter");
}

export const getThrowTarget = () => targetFor(false) ?? targetFor(true);

function startPending(source: string, tap: () => void, hold: () => void) {
	const p: Pending = { tap, source };
	pending = p;
	p.thread = task.delay(TAP_WINDOW, () => {
		if (pending !== p) return;
		pending = undefined;
		hold();
	});
}

function playLighterIdle(hand: Hand, id: string) {
	const character = player.Character;
	if (character === undefined) return;
	AnimationUtils.stopAnim(character, idleSlot(hand), undefined, 0.1);
	const track = AnimationUtils.loadAnim(character, idleSlot(hand), id, 0.1, true);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action;
}

function stopLighterIdle(hand: Hand) {
	if (player.Character !== undefined) AnimationUtils.stopAnim(player.Character, idleSlot(hand), undefined, 0.1);
}

const lighterIdlePlaying = (hand: Hand) =>
	player.Character !== undefined && AnimationUtils.getAnims(player.Character, idleSlot(hand)) !== undefined;

function resetLighter(hand: Hand) {
	const s = lighter[hand];
	s.wasLit = false;
	s.gen++;
	s.toggling = false;
	stopLighterIdle(hand);
}

const attribute = (name: string) => player.Character?.GetAttribute(name);

export const isLighting = () => attribute("LightingHand") !== undefined;
export const hasLitMolotov = () =>
	(attribute("LitMain") === true && InventoryStore.getHotbarItemName() === "Molotov") ||
	(attribute("LitOff") === true && attribute("OffhandItem") === "Molotov");

// export function getThrowTarget(): Target | undefined {
// 	const main = InventoryStore.getHotbarItemName();
// 	if (main === "Molotov" && attribute("LitMain") === true) return { name: main, offhand: false };
// 	if (attribute("OffhandItem") === "Molotov" && attribute("LitOff") === true) return { name: "Molotov", offhand: true };
// 	if (main !== undefined && main !== "Molotov" && isThrowable(main)) return { name: main, offhand: false };
// 	return undefined;
// }

let chargeConn: RBXScriptConnection | undefined;
function startChargeLoop() {
	chargeConn?.Disconnect();
	chargeConn = RunService.Heartbeat.Connect(() => {
		if (charging === undefined) {
			chargeConn?.Disconnect();
			chargeConn = undefined;
			return;
		}
		const stats = THROWABLE_STATS[charging.target.name]!;
		const t = math.clamp((os.clock() - charging.started) / stats.chargeTime, 0, 1);
		setChargeBar(t);
		const track = charging.track;
		if (track !== undefined && !charging.holding) {
			if (track.Length > 0 && track.Speed === 1) track.AdjustSpeed(track.Length / stats.chargeTime);
			if (t < 1 && track.Length > 0 && track.TimePosition >= track.Length - 0.03) track.AdjustSpeed(0);
			if (t >= 1) {
				charging.holding = true;
				play(animsFor(charging.target).hold, true);
			}
		}
	});
}

function handOf(offhand: boolean): Hand {
	const main = (attribute(HELD_HAND_ATTRIBUTE) as Hand | undefined) ?? "Right";
	return offhand ? (main === "Right" ? "Left" : "Right") : main;
}

function animsFor(target: Target): ThrowAnims {
	const stats = THROWABLE_STATS[target.name]!;
	return handOf(target.offhand) === "Left" ? stats.animationsLeft : stats.animationsRight;
}

function play(id: string, looped: boolean, slot = "throw"): AnimationTrack | undefined {
	const character = player.Character;
	if (character === undefined) return undefined;
	const track = AnimationUtils.loadAnim(character, slot, id, 0.1, looped);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action;
	return track;
}

const stopAnims = () => {
	if (player.Character !== undefined) AnimationUtils.stopAnim(player.Character, "throw", undefined, 0.1);
};

/** single mode, T */
export function pressThrow(wcs: Character, fromKey = false) {
	if (!idle()) return;

	if (fromKey) {
		// T: main hand item first, then offhand (targetFor(true) already requires Akimbo role)
		const target = targetFor(false) ?? targetFor(true);
		if (target !== undefined) beginCharge(target, "single");
		return;
	}
	const target = targetFor(false);
	if (target === undefined) return;
	if (isMelee(target.name)) {
		startPending(
			"single",
			() => wcs.GetSkillFromConstructor(MeleeHeavy)?.meleeHeavy(),
			() => beginCharge(target, "single"),
		);
	} else beginCharge(target, "single");
}

/** akimbo / util modes: tap and hold of the button for that physical hand */
export function pressHandUse(wcs: Character, hand: Hand) {
	if (!idle()) return;
	const offhand = hand !== handOf(false);
	const name = itemIn(offhand);

	if (name !== undefined && isThrowable(name) && !isMelee(name) && !isGun(name)) {
		const tap = () => {
			if (name === "Walkman") toggleWalkmanMenu(offhand);
			else if (name === "Lighter") {
				const key = offhand ? "off" : "main";
				if (os.clock() < lighterReadyAt[key]) return;
				lighterReadyAt[key] = os.clock() + LIGHTER_COOLDOWN;
				markLighterToggle(); // <- add, only after the cooldown check
				RemoteEvents.itemUse.fire(offhand);
			} else if (name === "Molotov") RemoteEvents.itemUse.fire(offhand);
		};
		startPending(hand, tap, () => {
			const t = targetFor(offhand);
			if (t !== undefined) beginCharge(t, hand);
		});
		return;
	}
	// fists or melee: tap = light, hold = heavy
	startPending(
		hand,
		() => wcs.GetSkillFromConstructor(MeleeLight)?.meleeLight(),
		() => wcs.GetSkillFromConstructor(MeleeHeavy)?.meleeHeavy(),
	);
}


function beginCharge(target: Target, source: string) {
	charging = { target, source, started: os.clock() };
	isHoldingThrow(true);
	RemoteEvents.throwStart.fire(target.offhand);

	const track = play(animsFor(target).charge, false);
	charging.track = track;
	charging.holding = false;
	const chargeTime = THROWABLE_STATS[target.name]!.chargeTime;
	if (track !== undefined && track.Length > 0) track.AdjustSpeed(track.Length / chargeTime);
	startChargeLoop();
}

export function releaseThrow(source: string) {
	if (pending !== undefined) {
		if (pending.source !== source) return;
		const p = pending;
		pending = undefined;
		if (p.thread !== undefined) task.cancel(p.thread);
		p.tap();
		return;
	}
	if (charging === undefined || charging.source !== source) return;

	const { target, started } = charging;
	const charge = math.clamp((os.clock() - started) / THROWABLE_STATS[target.name]!.chargeTime, 0, 1);
	charging = undefined;
	releasing = true;
	isHoldingThrow(false);
	setChargeBar(undefined);
	stopAnims();

	const track = play(animsFor(target).release, false);
	let done = false;
	const fire = () => {
		if (done) return;
		done = true;
		releasing = false;
		throwNow(target, charge);
		task.delay(0.3, stopAnims); // placeholders may loop
	};
	track?.GetMarkerReachedSignal("release").Once(fire);
	task.delay(RELEASE_FALLBACK, fire);
}

function throwNow(target: Target, charge: number) {
	const character = player.Character;
	const head = character?.FindFirstChild("Head") as BasePart | undefined;
	const camera = Workspace.CurrentCamera;
	if (character === undefined || head === undefined || camera === undefined) return;

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [character];
	const look = camera.CFrame.LookVector.mul(1000);
	const aim = Workspace.Raycast(camera.CFrame.Position, look, params)?.Position ?? camera.CFrame.Position.add(look);
	const direction = aim.sub(head.Position).Unit;

	const lit = attribute(target.offhand ? "LitOff" : "LitMain") === true;
	RemoteEvents.throwRelease.fire(direction, charge);
	launchVisual(player.UserId, target.name, head.Position, throwVelocity(target.name, direction, charge), lit);
	hideClone(handOf(target.offhand), 0.4);
}

export function cancelThrow() {
	if (pending?.thread !== undefined) task.cancel(pending.thread);
	pending = undefined;
	if (charging === undefined) return;
	charging = undefined;
	isHoldingThrow(false);
	setChargeBar(undefined);
	stopAnims();
	RemoteEvents.throwCancel.fire();
}

// ------------------------------- held clones -------------------------------

function clones(): Model[] {
	const list = player.Character?.GetChildren() ?? [];
	return list.filter((c): c is Model => c.IsA("Model") && c.GetAttribute(CLIENT_CLONE_ATTRIBUTE) === true);
}

function cloneInHand(hand: Hand): Model | undefined {
	const character = player.Character;
	const arm = character !== undefined ? activeArmOf(character, hand) : undefined;
	return clones().find((m) => {
		const grip = m.FindFirstChild("handle")?.FindFirstChild("ItemGrip") as Motor6D | undefined;
		return grip !== undefined && grip.Part0 === arm && m.Name !== "TempLighter";
	});
}

function setHidden(model: Model | undefined, hidden: boolean) {
	for (const d of model?.GetDescendants() ?? []) {
		if (d.IsA("BasePart")) d.LocalTransparencyModifier = hidden ? 1 : 0;
	}
}

function hideClone(hand: Hand, seconds: number) {
	const model = cloneInHand(hand);
	setHidden(model, true);
	task.delay(seconds, () => setHidden(model, false));
}

/** lighting animation: the lighter replaces whatever is in the other hand */
function playMolotovLighting(hand: Hand) {
	const character = player.Character;
	if (character === undefined) return;
	cancelThrow();

	const other = cloneInHand(hand);
	setHidden(other, true);
	const lighter = ItemAssets["Lighter"]?.Clone();
	const molotov = character.FindFirstChild("Molotov");
	if (lighter !== undefined) {
		lighter.SetAttribute(CLIENT_CLONE_ATTRIBUTE, true);
		prepareItemModel(lighter);
		setEffects(lighter, false); // off until the "click" marker
		lighter.Parent = character;
		weldItemToHand(lighter, character, hand);
		lighter.Name = "TempLighter";
	}

	const molotovHand: Hand = hand === "Left" ? "Right" : "Left";
	const anims = molotovHand === "Left" ? THROWABLE_STATS.Molotov!.animationsLeft : THROWABLE_STATS.Molotov!.animationsRight;
	const track = anims.light !== undefined ? play(anims.light, false) : undefined;

	let clicked = false;
	const click = () => {
		if (clicked) return;
		clicked = true;
		if (lighter !== undefined) {
			setLighterCap(lighter, true);
			setEffects(lighter, true);
			(lighter.FindFirstChild("handle")?.FindFirstChild("zippo_open") as Sound | undefined)?.Play();
		}
		RemoteEvents.lightMarker.fire("click");
	};
	let lit = false;
	const light = () => {
		if (lit) return;
		lit = true;
		click(); // never light the molotov without the lighter flame
		(molotov?.FindFirstChild("handle")?.FindFirstChild("fire") as Sound | undefined)?.Play();
		RemoteEvents.lightMarker.fire("light");
	};
	track?.GetMarkerReachedSignal("click").Connect(click);
	track?.GetMarkerReachedSignal("light").Connect(light);
	// fallback if markers are missing
	task.delay(track !== undefined && track.Length > 0 ? track.Length : 0.6, light);

	const connection = character.GetAttributeChangedSignal("LightingHand").Connect(() => {
		if (character.GetAttribute("LightingHand") !== undefined) return;
		connection.Disconnect();
		lighter?.Destroy();
		setHidden(other, false);
		stopAnims();
	});
}

let lighterToggling = false; // heartbeat must not force the flame while the open anim plays
let lighterGen = 0; // invalidates an old open -> idle chain
let lighterWasLit = false;

function playLighterToggle(hand: Hand, on: boolean) {
	const model = cloneInHand(hand);
	const set = hand === "Left" ? LIGHTER_ANIMS.left : LIGHTER_ANIMS.right;
	const s = lighter[hand];
	const gen = ++s.gen;

	if (!on) {
		s.toggling = false;
		stopLighterIdle(hand);
		play(set.close, false, toggleSlot(hand));
		if (model !== undefined) {
			setLighterCap(model, false);
			setEffects(model, false);
			(model.FindFirstChild("handle")?.FindFirstChild("zippo_close") as Sound | undefined)?.Play();
		}
		return;
	}

	const open = play(set.open, false, toggleSlot(hand));
	if (open === undefined) {
		s.toggling = false;
		return;
	}
	s.toggling = true;
	open.GetMarkerReachedSignal("click").Connect(() => {
		if (gen !== s.gen || model === undefined) return;
		setLighterCap(model, true);
		(model.FindFirstChild("handle")?.FindFirstChild("zippo_open") as Sound | undefined)?.Play();
	});
	open.GetMarkerReachedSignal("light").Connect(() => {
		if (gen !== s.gen) return;
		if (model !== undefined) setEffects(model, true);
		(model?.FindFirstChild("handle")?.FindFirstChild("light") as Sound | undefined)?.Play();
		s.toggling = false;
	});
	open.Stopped.Connect(() => {
		if (gen !== s.gen) return;
		s.toggling = false;
		if (model !== undefined) setLighterCap(model, true, false); // in case the click marker is missing
		checkLoadout();
		playLighterIdle(hand, set.idle);
	});
}

let toggleExpected = 0; // os.clock() deadline
export const markLighterToggle = () => { toggleExpected = os.clock() + 1.5; };

function watch(character: Model) {
	character.GetAttributeChangedSignal("LightingHand").Connect(() => {
		const hand = character.GetAttribute("LightingHand") as Hand | undefined;
		if (hand !== undefined) playMolotovLighting(hand);
	});

	for (const attr of ["LitMain", "LitOff"]) {
		character.GetAttributeChangedSignal(attr).Connect(() => {
			if (isLighting()) return;

			const offhand = attr === "LitOff";
			const hand = handOf(offhand);
			const s = lighter[hand];
			const name = offhand ? attribute("OffhandItem") : InventoryStore.getHotbarItemName();
			const lit = character.GetAttribute(attr) === true;

			if (name !== "Lighter") {
				if (!lit && s.wasLit) resetLighter(hand);
				return;
			}
			if (lit === s.wasLit) return;
			s.wasLit = lit;

			if (lit && os.clock() > toggleExpected) {
				// equipped/picked up already lit: skip the open animation
				const m = cloneInHand(hand);
				if (m !== undefined) { setEffects(m, true); setLighterCap(m, true, false); }
				playLighterIdle(hand, (hand === "Left" ? LIGHTER_ANIMS.left : LIGHTER_ANIMS.right).idle);
				return;
			}
			toggleExpected = 0;
			playLighterToggle(hand, lit);
		});
	}
}

if (player.Character !== undefined) watch(player.Character);
player.CharacterAdded.Connect((character) => {
	cancelThrow();
	watch(character);
});

function handOfModel(m: Model): Hand | undefined {
	const character = player.Character;
	const grip = m.FindFirstChild("handle")?.FindFirstChild("ItemGrip") as Motor6D | undefined;
	if (grip === undefined || character === undefined) return undefined;
	const part = grip.Part0;
	if (part === undefined) return undefined;
	if (part === activeArmOf(character, "Left")) return "Left";
	if (part === activeArmOf(character, "Right")) return "Right";
	return undefined;
}

export function checkLoadout() {
	const offHand = handOf(true);
	for (const model of clones()) {
		if (model.Name !== "Lighter" && model.Name !== "Molotov") continue;
		const hand = handOfModel(model);
		if (hand === undefined) continue;
		if (model.Name === "Lighter" && lighter[hand].toggling) continue; // only THIS hand's lighter is mid-animation
		const lit = attribute(hand === offHand ? "LitOff" : "LitMain") === true;
		setEffects(model, lit);
		if (model.Name === "Lighter") setLighterCap(model, lit, false);
		// picked up or equipped already lit: sync state so closing it plays the close
		if (model.Name === "Lighter" && lit && !lighter[hand].wasLit && os.clock() > toggleExpected) {
			lighter[hand].wasLit = true;
			playLighterIdle(hand, (hand === "Left" ? LIGHTER_ANIMS.left : LIGHTER_ANIMS.right).idle);
		}
	}

	const wh = walkmanMenuHand();
	if (wh !== undefined && itemIn(wh) !== "Walkman") closeWalkmanMenu();

	for (const hand of ["Left", "Right"] as Hand[]) {
		if (!lighterIdlePlaying(hand)) continue;
		const off = hand === offHand;
		const item = off ? attribute("OffhandItem") : InventoryStore.getHotbarItemName();
		const holdingLit = item === "Lighter" && attribute(off ? "LitOff" : "LitMain") === true;
		if (!holdingLit) resetLighter(hand);
	}

	if (charging !== undefined && getThrowTarget()?.name !== charging.target.name) cancelThrow();
}

watchLoadout(["LitMain", "LitOff", "OffhandItem", "OffhandRole", "OffhandSide", HELD_HAND_ATTRIBUTE], checkLoadout);

let checkQueued = false;
export function queueCheckLoadout() {
	if (checkQueued) return;
	checkQueued = true;
	task.defer(() => { checkQueued = false; checkLoadout(); });
}

// ------------------------------- remotes -------------------------------

RemoteEvents.throwVisual.connect(launchVisual);

RemoteEvents.screenStain.connect(() => {
	const random = new Random();
	const between = (r: NumberRange) => random.NextNumber(r.Min, r.Max);
	const gui = new Instance("ScreenGui");
	gui.Name = "SnowStain";
	gui.IgnoreGuiInset = true;
	gui.ResetOnSpawn = true;
	gui.Parent = player.WaitForChild("PlayerGui");

	let longest = 0;
	const count = math.floor(between(STAIN_CONFIG.count) + 0.5);
	for (let i = 0; i < count; i++) {
		const blob = new Instance("Frame");
		const size = between(STAIN_CONFIG.size);
		blob.Size = UDim2.fromScale(size, size);
		blob.SizeConstraint = Enum.SizeConstraint.RelativeYY;
		blob.AnchorPoint = new Vector2(0.5, 0.5);
		blob.Position = UDim2.fromScale(random.NextNumber(0.1, 0.9), random.NextNumber(0.1, 0.9));
		blob.BackgroundColor3 = new Color3(0.95, 0.97, 1);
		blob.BackgroundTransparency = 0.1;
		blob.BorderSizePixel = 0;
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0.5, 0);
		corner.Parent = blob;
		blob.Parent = gui;

		const hold = between(STAIN_CONFIG.holdTime);
		const fade = between(STAIN_CONFIG.fadeTime);
		longest = math.max(longest, hold + fade);
		const info = new TweenInfo(fade, Enum.EasingStyle.Linear, Enum.EasingDirection.Out, 0, false, hold);
		TweenService.Create(blob, info, { BackgroundTransparency: 1 }).Play();
	}
	task.delay(longest + 0.1, () => gui.Destroy());
});
