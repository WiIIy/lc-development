// src/client/clientutils/clientSetupEvilWilly.ts
import { Workspace } from "@rbxts/services";
import { Id, TagDiscriminator } from "@rbxts/jecs";
import { ANIMATION_IDS } from "shared/data/assetid/animationIDs";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import Components from "shared/components";
import { RemoteEvents } from "client/network";
import { EVIL_WILLY_DEFAULT_POSITION } from "shared/data/npcs/stats/evilWillyDefaults";
import { BASE_WEAPON_IDS } from "shared/data/npcs/weaponsData";
import { setupWithRetry, waitPath } from "../waitForButtons";

type Button = Part & { ClickDetector: ClickDetector };
type Difficulty = "easy" | "normal" | "hard";

const ON = Color3.fromRGB(5, 97, 36);
const OFF = Color3.fromRGB(111, 36, 37);
const tag = (c: unknown) => c as Id<TagDiscriminator>;

function getWilly(): Model | undefined {
	return Workspace.FindFirstChild("Characters")?.FindFirstChild("EvilWilly") as Model | undefined;
}

const state = {
	difficulty: "normal" as Difficulty,
	weaponIndex: 0,
	health: { current: 100, max: 100 } as HealthData,
};

function bindOnColor(button: BasePart) {
	const paint = () => (button.Color = button.GetAttribute("On") === true ? ON : OFF);
	button.AttributeChanged.Connect((name) => name === "On" && paint());
	paint();
}

const setWeaponLabel = (text: string) => {
	Workspace.Buttons.evilWillyButtons.Weapon.SurfaceGui.Frame.TextLabel.Text = text;
};

function setupComponentToggle(button: Button, component: Id<TagDiscriminator>) {
	button.SetAttribute("On", false);
	button.ClickDetector.MouseClick.Connect(() => {
		const willy = getWilly();
		if (!willy) return;
		RemoteEvents.addComponentToEntityReference.fire(
			willy,
			component,
			!(button.GetAttribute("On") === true),
			button,
		);
	});
	bindOnColor(button);
}

// helper at the top of clientSetupEvilWilly.ts
function waitForButton(folder: Instance, name: string, timeout = 10): Button | undefined {
	const found = folder.WaitForChild(name, timeout);
	if (found === undefined) {
		warn(`[EvilWillyUI] button "${name}" never loaded in ${folder.GetFullName()}`);
		return undefined;
	}
	return found as Button;
}

function toggleDefs(): [string, unknown][] {
	return [
		["Sight Tracking", Components.SightTracking],
		["Tracking", Components.Tracking],
		["Body Tracking", Components.BodyTracking],
		["Pathfinding", Components.Pathfinding],
		["Melee Attacks", Components.Attacks],
		["Pathing Memory", Components.PathingMemory],
		["Stop Facing Wall", Components.StopFacingWalls],
		["Random Parrying", Components.RandomParrying],
		["Reactive Parrying", Components.PredictiveParrying],
		["Omniscient", Components.Omniscient],
		["Track Action State", Components.TrackTargetActionState],
		["Track Relative State", Components.TrackTargetRelativeState],
		["Test Reactive", Components.Reactive],
	];
}

export function setupEvilWilly() {
	setupWithRetry("EvilWilly", bind);
}

const REQUIRED = ["Respawn", "ResetPos", "CurrHealth", "MaxHealth", "Easy", "Normal", "Hard", "Weapon"];
let evilBound = false; // the whole body runs once, only after every required part exists

function bind(): string[] {
	if (evilBound) return [];
	const buttonsFolder = waitPath<Folder>(Workspace, ["Buttons", "evilWillyButtons"], 5);
	if (buttonsFolder === undefined) return ["Workspace.Buttons.evilWillyButtons"];

	const missing: string[] = [];
	for (const name of REQUIRED) if (buttonsFolder.WaitForChild(name, 5) === undefined) missing.push(name);
	for (const [name] of toggleDefs()) if (buttonsFolder.WaitForChild(name, 5) === undefined) missing.push(name);
	if (missing.size() > 0) return missing; // nothing was bound yet, so the retry starts clean

	evilBound = true;
	const buttons = buttonsFolder as evilWillyButtons;

	const toggles: [Button, Id<TagDiscriminator>][] = [];
	for (const [name, component] of toggleDefs()) {
		const button = waitForButton(buttonsFolder, name);
		if (button !== undefined) toggles.push([button, tag(component)]);
	}
	for (const [button, component] of toggles) setupComponentToggle(button, component);

	// --- the model is replaced on respawn, so animate whatever EvilWilly is current ---
	// const animate = (model: Model) => {
	// model.WaitForChild("Humanoid").WaitForChild("Animator");
	// AnimationUtils.loadAnim(model, "stance", ANIMATION_IDS.actions.squared_up, 0, true);
	// };

	const first = getWilly();
	// if (first) animate(first);
	// Workspace.ChildAdded.Connect((child) => {
	// 	if (child.Name === "EvilWilly" && child.IsA("Model")) animate(child);
	// });

	// --- Respawn / Reset Pos ---
	const baseWeapons = BASE_WEAPON_IDS;
	buttons["Respawn"].ClickDetector.MouseClick.Connect(() => {
		const components: Id<TagDiscriminator>[] = [];
		for (const [button, component] of toggles) {
			if (button.GetAttribute("On") === true) components.push(component);
		}
		const config: EvilWillyConfig = {
			components,
			health: state.health,
			difficulty: state.difficulty,
			weaponId: baseWeapons[state.weaponIndex],
		};
		RemoteEvents.requestRespawnEvilWilly.fire(config);
	});

	buttons.ResetPos.ClickDetector.MouseClick.Connect(() => {
		const willy = getWilly();
		if (willy) RemoteEvents.requestSetModelPosition.fire(willy, EVIL_WILLY_DEFAULT_POSITION);
	});

	// --- Health (two textboxes) ---
	const currBox = buttons.CurrHealth.SurfaceGui.Frame.TextBox;
	const maxBox = buttons.MaxHealth.SurfaceGui.Frame.TextBox;

	buttons.CurrHealth.ClickDetector.MouseClick.Connect(() => currBox.CaptureFocus());
	buttons.MaxHealth.ClickDetector.MouseClick.Connect(() => maxBox.CaptureFocus());

	const showHealth = () => {
		currBox.Text = tostring(state.health.current);
		maxBox.Text = tostring(state.health.max);
	};
	const rejectHealth = (reason: string) => {
		warn(`[EvilWillyUI] ${reason}`);
		showHealth(); // revert to the last good value
	};
	const commitHealth = (which: "current" | "max", box: TextBox) => {
		const n = tonumber(box.Text);
		if (n === undefined || n !== n || n === math.huge) return rejectHealth(`"${box.Text}" is not a number`);
		if (n <= 0) return rejectHealth("health must be above 0");
		const Next = { ...state.health, [which]: n } as HealthData;
		if (Next.current > Next.max) return rejectHealth(`current (${Next.current}) can't exceed max (${Next.max})`);
		state.health = Next;
		showHealth();
		const willy = getWilly();
		if (willy) RemoteEvents.requestUpdateComponentValue.fire(willy, { kind: "health", value: Next });
	};
	currBox.FocusLost.Connect(() => commitHealth("current", currBox));
	maxBox.FocusLost.Connect(() => commitHealth("max", maxBox));
	showHealth();

	// --- Difficulty: exclusive buttons ---
	const diffButtons: Record<Difficulty, Button> = {
		easy: buttons["Easy"],
		normal: buttons["Normal"],
		hard: buttons["Hard"],
	};
	const refreshDifficulty = () => {
		for (const [name, button] of pairs(diffButtons)) button.SetAttribute("On", name === state.difficulty);
	};
	for (const [name, button] of pairs(diffButtons)) {
		bindOnColor(button);
		button.ClickDetector.MouseClick.Connect(() => {
			if (state.difficulty === name) return;
			state.difficulty = name;
			refreshDifficulty();
			const willy = getWilly();
			if (willy) RemoteEvents.requestUpdateComponentValue.fire(willy, { kind: "difficulty", value: name });
		});
	}
	refreshDifficulty();

	// --- Equipped ---
	const weaponButton = buttons.Weapon;
	setWeaponLabel(BASE_WEAPON_IDS[state.weaponIndex]);
	weaponButton.ClickDetector.MouseClick.Connect(() => {
		state.weaponIndex = (state.weaponIndex + 1) % BASE_WEAPON_IDS.size();
		const id = BASE_WEAPON_IDS[state.weaponIndex];
		setWeaponLabel(id);
		const willy = getWilly();
		if (willy) RemoteEvents.requestEquipWeapon.fire(willy, id);
	});
	return [];
}
