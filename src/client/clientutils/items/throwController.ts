import { Players, RunService, TweenService, Workspace } from "@rbxts/services";
import { Character } from "@rbxts/wcs";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { isHoldingThrow } from "shared/sharedAtoms";
import { ALL_MELEE_WEAPONS } from "shared/data/items/all";
import { ItemAssets } from "shared/data/items/modelassets";
import {
	CLIENT_CLONE_ATTRIBUTE,
	HELD_HAND_ATTRIBUTE,
	prepareItemModel,
	weldItemToHand,
} from "shared/data/items/weldItems";
import { isThrowable, LIGHTER_ANIMS, STAIN_CONFIG, THROWABLE_STATS, ThrowAnims } from "shared/data/items/playerStats/throwable";
import { MeleeLight } from "shared/skills/base/light";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { launchVisual, setEffects, throwVelocity } from "shared/utils/throwable/projectile";
import { closeWalkmanMenu, setChargeBar } from "./throwUi";

const TAP_WINDOW = 0.25; // melee throwables: shorter than this is a light attack
const RELEASE_FALLBACK = 0.2; // used until the release animation has its "release" marker
const player = Players.LocalPlayer;
const LIGHTER_SLOT = "lighterIdle";

type Target = { name: string; offhand: boolean };
let pending: { wcs: Character; target: Target; thread?: thread } | undefined;
let charging: { target: Target; started: number; track?: AnimationTrack; holding?: boolean } | undefined;
let releasing = false;

function playLighterIdle(id: string) {
	const character = player.Character;
	if (character === undefined) return;
	AnimationUtils.stopAnim(character, LIGHTER_SLOT, undefined, 0.1); // never leave two running
	const track = AnimationUtils.loadAnim(character, LIGHTER_SLOT, id, 0.1, true);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action;
}

function stopLighterIdle() {
	if (player.Character !== undefined) AnimationUtils.stopAnim(player.Character, LIGHTER_SLOT, undefined, 0.1);
}

const lighterIdlePlaying = () =>
	player.Character !== undefined && AnimationUtils.getAnims(player.Character, LIGHTER_SLOT) !== undefined;

const attribute = (name: string) => player.Character?.GetAttribute(name);

export const isLighting = () => attribute("LightingHand") !== undefined;
export const hasLitMolotov = () =>
	(attribute("LitMain") === true && InventoryStore.getHotbarItemName() === "Molotov") ||
	(attribute("LitOff") === true && attribute("OffhandItem") === "Molotov");

export function getThrowTarget(): Target | undefined {
	const main = InventoryStore.getHotbarItemName();
	if (main === "Molotov" && attribute("LitMain") === true) return { name: main, offhand: false };
	if (attribute("OffhandItem") === "Molotov" && attribute("LitOff") === true) return { name: "Molotov", offhand: true };
	if (main !== undefined && main !== "Molotov" && isThrowable(main)) return { name: main, offhand: false };
	return undefined;
}

function handOf(offhand: boolean): Hand {
	const main = (attribute(HELD_HAND_ATTRIBUTE) as Hand | undefined) ?? "Right";
	return offhand ? (main === "Right" ? "Left" : "Right") : main;
}

function animsFor(target: Target): ThrowAnims {
	const stats = THROWABLE_STATS[target.name]!;
	return handOf(target.offhand) === "Left" ? stats.animationsLeft : stats.animationsRight;
}

function play(id: string, looped: boolean): AnimationTrack | undefined {
	const character = player.Character;
	if (character === undefined) return undefined;
	const track = AnimationUtils.loadAnim(character, "throw", id, 0.1, looped);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action;
	return track;
}

const stopAnims = () => {
	if (player.Character !== undefined) AnimationUtils.stopAnim(player.Character, "throw", undefined, 0.1);
};

export function pressThrow(wcs: Character) {
	if (charging !== undefined || pending !== undefined || releasing || isLighting()) return;
	const target = getThrowTarget();
	if (target === undefined) return;
	pending = { wcs, target };
	if ((ALL_MELEE_WEAPONS as readonly string[]).includes(target.name)) {
		pending.thread = task.delay(TAP_WINDOW, () => beginCharge(TAP_WINDOW));
	} else {
		beginCharge(0);
	}
}

function beginCharge(alreadyHeld: number) {
	if (pending === undefined) return;
	const target = pending.target;
	pending = undefined;
	// the server starts its clock now, so the tap window is not part of the charge
	charging = { target, started: os.clock() };
	isHoldingThrow(true);
	RemoteEvents.throwStart.fire();

	const anims = animsFor(target);
	const track = play(anims.charge, false);
	charging.track = track;
	const current = charging;
	const chargeTime = THROWABLE_STATS[target.name]!.chargeTime;
	// stretch the charge animation so the arm is up exactly at full power
	if (track !== undefined && track.Length > 0) track.AdjustSpeed(track.Length / chargeTime);
	charging.holding = false;
}

export function releaseThrow() {
	if (pending !== undefined) {
		// let go inside the tap window: light attack
		if (pending.thread !== undefined) task.cancel(pending.thread);
		pending.wcs.GetSkillFromConstructor(MeleeLight)?.meleeLight();
		pending = undefined;
		return;
	}
	if (charging === undefined) return;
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
	const arm = player.Character?.FindFirstChild(hand === "Right" ? "Right Arm" : "Left Arm");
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
	const gen = ++lighterGen;

	if (!on) {
		lighterToggling = false;
		stopLighterIdle();
		play(set.close, false);
		if (model !== undefined) setEffects(model, false);
		return;
	}

	const open = play(set.open, false);
	if (open === undefined) {
		lighterToggling = false;
		return; // heartbeat syncs the flame from the attribute
	}
	lighterToggling = true;
	open.GetMarkerReachedSignal("click").Connect(() => {
		(model?.FindFirstChild("handle")?.FindFirstChild("zippo_open") as Sound | undefined)?.Play();
	});
	open.GetMarkerReachedSignal("light").Connect(() => {
		if (gen !== lighterGen) return;
		if (model !== undefined) setEffects(model, true);
		lighterToggling = false;
	});
	open.Stopped.Connect(() => {
		if (gen !== lighterGen) return;
		lighterToggling = false;
		playLighterIdle(set.idle); // replaces the old stopLighterIdle() + play(set.idle, true)
	});
}

function watch(character: Model) {
	character.GetAttributeChangedSignal("LightingHand").Connect(() => {
		const hand = character.GetAttribute("LightingHand") as Hand | undefined;
		if (hand !== undefined) playMolotovLighting(hand);
	});

	for (const attr of ["LitMain", "LitOff"]) {
		character.GetAttributeChangedSignal(attr).Connect(() => {
			if (isLighting()) return; // molotov lighting has its own function

			const offhand = attr === "LitOff";
			const name = offhand ? attribute("OffhandItem") : InventoryStore.getHotbarItemName();
			const lit = character.GetAttribute(attr) === true;

			if (name !== "Lighter") {
				// lighter put away while lit: kill the idle
				if (!lit && lighterWasLit) {
					lighterWasLit = false;
					lighterGen++;
					lighterToggling = false;
					stopLighterIdle();
				}
				return;
			}
			if (lit === lighterWasLit) return;
			lighterWasLit = lit;
			playLighterToggle(handOf(offhand), lit);
		});
	}
}

if (player.Character !== undefined) watch(player.Character);
player.CharacterAdded.Connect((character) => {
	cancelThrow();
	watch(character);
});

RunService.Heartbeat.Connect(() => {
	// flames on my own held copies follow the server's state
	for (const model of clones()) {
		if (lighterToggling && model.Name === "Lighter") continue;
		if (model.Name === "Lighter" || model.Name === "Molotov") {
			const offhand = model === cloneInHand(handOf(true));
			setEffects(model, attribute(offhand ? "LitOff" : "LitMain") === true);
		}
	}

	if (InventoryStore.getHotbarItemName() !== "Walkman") closeWalkmanMenu();

	if (lighterIdlePlaying()) {
		const holdingLit =
			(attribute("LitMain") === true && InventoryStore.getHotbarItemName() === "Lighter") ||
			(attribute("LitOff") === true && attribute("OffhandItem") === "Lighter");
		if (!holdingLit) {
			lighterWasLit = false;
			lighterGen++;
			lighterToggling = false;
			stopLighterIdle();
		}
	}

	if (charging === undefined) return;
	if (getThrowTarget()?.name !== charging.target.name) {
		cancelThrow();
		return;
	}
	const stats = THROWABLE_STATS[charging.target.name]!;
	setChargeBar(math.clamp((os.clock() - charging.started) / stats.chargeTime, 0, 1));
	
	const t = math.clamp((os.clock() - charging.started) / stats.chargeTime, 0, 1);
	setChargeBar(t);

	const track = charging.track;
	if (track !== undefined && !charging.holding) {
		if (track.Length > 0 && track.Speed === 1) track.AdjustSpeed(track.Length / stats.chargeTime);
		// freeze on the last frame until the bar is full
		if (t < 1 && track.Length > 0 && track.TimePosition >= track.Length - 0.03) track.AdjustSpeed(0);
		if (t >= 1) {
			charging.holding = true;
			play(animsFor(charging.target).hold, true);
		}
	}
});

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
