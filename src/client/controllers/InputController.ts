//src/client/controllers/InputController.ts
import { Players, UserInputService, Workspace } from "@rbxts/services";
import { Character } from "@rbxts/wcs";
import { ClientContext } from "shared/ClientContext";
import {
	pointedItem,
	isDragging,
	pointedInstance,
	isThirdPerson,
	hideViewmodel,
	medicalViewActive,
} from "client/clientAtoms";
import { KEYBINDS, inputIsKey, Action, BIND_OPTIONS, isActionAllowedInMode } from "shared/data/profile/defaultKeybinds";
import { antlerDebuggerDisplaying, debugMenuDisplaying, isAiming } from "shared/sharedAtoms";
import { getCoverSpotsInRadius } from "shared/utils/npc/pathfinding/getCoverSpotInRadius";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { hideUnhideAccessories } from "client/clientutils/hideUnhideAccessories";
import {
	BaseInteractionHandlers,
	GunInteractionHandlers,
	EnvironmentInteractionHandlers,
	AntlerHandlers,
	NeedlegunHandlers,
	WalkmanHandlers,
	DroneHandlers,
	FireItemHandlers,
	ThrowableHandlers,
	DossierHandlers,
	UIHandlers,
} from "client/inputhandlers";
import { getCurrentWCS_Character } from "shared/utils/ecs/getCurrentWcsCharacter";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { LoadoutMode, OffhandRole, getLoadoutMode } from "shared/data/items/itemRegistry";

// Helper to handle Left/Right modifier key variants seamlessly
function isModifierActive(keyCode: Enum.KeyCode): boolean {
	if (keyCode === Enum.KeyCode.LeftShift || keyCode === Enum.KeyCode.RightShift) {
		return (
			UserInputService.IsKeyDown(Enum.KeyCode.LeftShift) || UserInputService.IsKeyDown(Enum.KeyCode.RightShift)
		);
	}
	if (keyCode === Enum.KeyCode.LeftControl || keyCode === Enum.KeyCode.RightControl) {
		return (
			UserInputService.IsKeyDown(Enum.KeyCode.LeftControl) ||
			UserInputService.IsKeyDown(Enum.KeyCode.RightControl)
		);
	}
	if (keyCode === Enum.KeyCode.LeftAlt || keyCode === Enum.KeyCode.RightAlt) {
		return UserInputService.IsKeyDown(Enum.KeyCode.LeftAlt) || UserInputService.IsKeyDown(Enum.KeyCode.RightAlt);
	}
	return UserInputService.IsKeyDown(keyCode);
}

const MEDICAL_ALLOWED = new Set<Action>([Action.MedicalView, Action.DebugMenu, Action.DebugMenuAlt]);

// actions that must NOT fire while Shift is held (unless their own bind includes Shift)
const SHIFT_INTOLERANT = new Set<Action>([
	// e.g. Action.PickupItem, Action.OpenBackpack
]);

const DEFAULT_HOLD = 0.3;
const holdThreads = new Map<Action, thread>();
const holdFired = new Set<Action>();
const tapStart = new Map<Action, number>();

const bindUses = (a: Action, input: InputObject) => KEYBINDS[a]?.some((k) => inputIsKey(input, k)) ?? false;

function getMode(): LoadoutMode {
	const char = Players.LocalPlayer.Character;
	const role = (char?.GetAttribute("OffhandRole") as OffhandRole | undefined) ?? "None";
	return getLoadoutMode(InventoryStore.getHotbarItemName(), char?.GetAttribute("OffhandItem") as string | undefined, role);
}

function handleRelease(character: Character, input: InputObject) {
	holdThreads.forEach((thread, a) => {
		if (!bindUses(a, input)) return;
		task.cancel(thread);
		holdThreads.delete(a);
	});
	for (const a of [...holdFired]) {
		if (!bindUses(a, input)) continue;
		holdFired.delete(a);
		ActionHandlers[a]?.(character, input, false);
	}
	for (const [a, start] of [...tapStart]) {
		if (!bindUses(a, input)) continue;
		tapStart.delete(a);
		if (os.clock() - start < (BIND_OPTIONS[a]?.holdTime ?? DEFAULT_HOLD)) {
			ActionHandlers[a]?.(character, input, true);
			ActionHandlers[a]?.(character, input, false);
		}
	}
}

export function isActionBound(action: Action, input: InputObject): boolean {
	const binds = KEYBINDS[action];
	if (!binds || binds.size() === 0) return false;

	// 1. Check if the triggering input belongs to this action's bound keys
	const matchesInput = binds.some((key) => inputIsKey(input, key));
	if (!matchesInput) return false;

	// 2. Check that ALL required keys in this bind are held down
	for (const key of binds) {
		if (inputIsKey(input, key)) continue;

		if (typeIs(key, "EnumItem") && key.EnumType === Enum.KeyCode) {
			if (!isModifierActive(key as Enum.KeyCode)) {
				return false;
			}
		}

		if (typeIs(key, "EnumItem") && key.EnumType === Enum.UserInputType) {
			if (!UserInputService.IsMouseButtonPressed(key as Enum.UserInputType)) {
				return false;
			}
		}
	}

	// 3. Prevent single-key binds from firing if unneeded modifiers (Shift/Ctrl/Alt) are pressed
	const hasShift = binds.some((k) => k === Enum.KeyCode.LeftShift || k === Enum.KeyCode.RightShift);
	const hasCtrl = binds.some((k) => k === Enum.KeyCode.LeftControl || k === Enum.KeyCode.RightControl);
	const hasAlt = binds.some((k) => k === Enum.KeyCode.LeftAlt || k === Enum.KeyCode.RightAlt);

	const shiftPressed =
		UserInputService.IsKeyDown(Enum.KeyCode.LeftShift) || UserInputService.IsKeyDown(Enum.KeyCode.RightShift);
	const ctrlPressed =
		UserInputService.IsKeyDown(Enum.KeyCode.LeftControl) || UserInputService.IsKeyDown(Enum.KeyCode.RightControl);
	const altPressed =
		UserInputService.IsKeyDown(Enum.KeyCode.LeftAlt) || UserInputService.IsKeyDown(Enum.KeyCode.RightAlt);
	const tolerateShift = !SHIFT_INTOLERANT.has(action) && !antlerDebuggerDisplaying();

	if (shiftPressed && !hasShift && !tolerateShift) return false;
	if (ctrlPressed && !hasCtrl) return false;
	if (altPressed && !hasAlt) return false;

	return true;
}

// ----------------- Logic Handlers -----------------
const ActionHandlers = {
	...BaseInteractionHandlers,
	...GunInteractionHandlers,
	...EnvironmentInteractionHandlers,
	...AntlerHandlers,
	...NeedlegunHandlers,
	...WalkmanHandlers,
	...DroneHandlers,
	...FireItemHandlers,
	...ThrowableHandlers,
	...DossierHandlers,
	...UIHandlers,

	[Action.GrapplingHook]: (char, input, active) => {
		// if (!active) return;
		// const grappleSkill = char.GetSkillFromConstructor(GrapplingHook);
		// grappleSkill?.Hook();
	},
	[Action.Chainsaw]: (char, input, active) => {
		// if (!active) return;
		// const chainsawSkill = char.GetSkillFromConstructor(Chainsaw);
		// if (!chainsawSkill) return;
		// // chainsawSkill.dbg();
		// // return;
		// if (chainsawSkill.running) {
		// 	chainsawSkill.stop();
		// } else if (chainsawSkill.revCount < chainsawSkill.revRequired) {
		// 	chainsawSkill.rev();
		// }
	},

	//reserved keys for UI

	[Action.DebugTracks]: (char, input, active) => {
		if (!active) return;
		const animator = AnimationUtils.getAnimator(Players.LocalPlayer.Character!);
		const vm = Workspace.CurrentCamera!.FindFirstChild("BaseViewmodel") as Model;
		const animator2 = AnimationUtils.getAnimator(vm);
		const tracks = animator?.GetPlayingAnimationTracks();
		const vmtracks = animator2?.GetPlayingAnimationTracks();
		print("===Character===");
		tracks?.forEach((track) => {
			const animId = track.Animation?.AnimationId;
			const id = animId?.split("=")[1];

			print(id, track.Animation?.Name, track.Priority);
		});
		print("===Viewmodel===");
		vmtracks?.forEach((track) => {
			const animId = track.Animation?.AnimationId;
			const id = animId?.split("=")[1];

			print(id, track.Animation?.Name, track.Priority);
		});
	},
	[Action.DebugMenu]: (char, input, active) => {
		if (active) {
			debugMenuDisplaying(!debugMenuDisplaying);
			UserInputService.MouseIconEnabled = getMouseIconEnabled();
		}
	},
	[Action.DebugMenuAlt]: (char, input, active) => {
		if (active) {
			debugMenuDisplaying(!debugMenuDisplaying);
			UserInputService.MouseIconEnabled = getMouseIconEnabled();
		}
	},
	[Action.ToggleCameraMode]: (char, input, active) => {
		if (!active) return; //only fires on inputbegan
		print("?");
		if (!isThirdPerson()) {
			//go to third person

			isThirdPerson(true);

			if (ClientContext.ViewmodelController) {
				ClientContext.ViewmodelController.camera = Workspace.CurrentCamera!;
			}
			if (ClientContext.PlayerStateController) {
				ClientContext.PlayerStateController.refreshPlayerList(Players.LocalPlayer);
			}

			const hum =
				(Players.LocalPlayer.Character?.FindFirstChild("Humanoid") as Humanoid) ||
				(Players.LocalPlayer.CharacterAdded.Wait()[0].FindFirstChild("Humanoid") as Humanoid);

			Workspace.CurrentCamera!.CameraSubject = hum;
			Workspace.CurrentCamera!.CameraType = Enum.CameraType.Custom;
			hideUnhideAccessories(false);
		} else {
			//make it first person
			isThirdPerson(false);

			if (ClientContext.ViewmodelController) {
				ClientContext.ViewmodelController.camera = Workspace.CurrentCamera!;
			}
			Workspace.CurrentCamera!.CameraType = Enum.CameraType.Scriptable;
			hideUnhideAccessories(true);
		}
	},
	[Action.LoadoutSelector]: (char, input, active) => {},
	[Action.HideViewmodel]: (char, input, active) => {
		if (!active) return;

		const prev = hideViewmodel();
		const nextState = !prev;
		hideViewmodel(nextState);

		const cam = Workspace.CurrentCamera;
		if (!cam) return;
		const vm = cam.FindFirstChild("BaseViewmodel") as Model | undefined;
		if (!vm) return;

		for (const desc of vm.GetDescendants()) {
			if (desc.IsA("BasePart")) {
				desc.LocalTransparencyModifier = nextState ? 1 : 0;
			}
		}
	},
	[Action.SeeEnemyHidingSpots]: (char, input, active) => {
		if (!active) return;

		getCoverSpotsInRadius(Players.LocalPlayer, undefined);
	},
} as Record<Action, (char: Character, input: InputObject, active: boolean) => void>;

// ----------------- Input Listener -----------------
function handleInput(input: InputObject, gameProcessed: boolean, isInputBegan: boolean) {
	// print(input.KeyCode, input.UserInputState, input.UserInputType)
	if (!isInputBegan) {
		const held = getCurrentWCS_Character();
		if (held && KEYBINDS[Action.Parry]?.some((key) => inputIsKey(input, key))) {
			BaseInteractionHandlers[Action.Parry]!(held, input, false);
		}
		if (held && KEYBINDS[Action.ToggleSprint]?.some((key) => inputIsKey(input, key))) {
			BaseInteractionHandlers[Action.ToggleSprint]!(held, input, false); //This stops sprint from sticking if shift is released while a text box has focus:
		}
	}
	if (gameProcessed) return;

	// print("no proc")

	const character = getCurrentWCS_Character();
	if (!character) return;

	// 1. Gather all actions that match the current input state
	const matchedActions: Action[] = [];
	for (const [actionName] of pairs(KEYBINDS)) {
		const action = actionName as Action;
		if (isActionBound(action, input)) {
			matchedActions.push(action);
		}
	}
	// print("matched", matchedActions)

	if (matchedActions.size() === 0) return;

	// 2. Sort actions so multi-key combos (Shift + LMB) run before single keys (LMB)
	matchedActions.sort((a, b) => {
		const sizeA = KEYBINDS[a]?.size() ?? 0;
		const sizeB = KEYBINDS[b]?.size() ?? 0;

		if (sizeA !== sizeB) {
			return sizeA > sizeB;
		}
		return false;
	});

	const mode = getMode();

	// 3. Execute handlers for all matching actions that have defined logic
	for (const action of matchedActions) {
	if (medicalViewActive() && !MEDICAL_ALLOWED.has(action)) continue;
	if (!isActionAllowedInMode(action, mode)) continue;
	const handler = ActionHandlers[action];
	if (!handler) continue;

	const opts = BIND_OPTIONS[action];
	if (isInputBegan && opts?.held === true) {
		holdThreads.set(action, task.delay(opts.holdTime ?? DEFAULT_HOLD, () => {
			holdThreads.delete(action);
			holdFired.add(action);
			handler(character, input, true);
		}));
	} else if (isInputBegan && opts?.held === false) {
		tapStart.set(action, os.clock());
	} else if (isInputBegan) {
		handler(character, input, true);
	}
}
}

UserInputService.InputBegan.Connect((input, gp) => handleInput(input, gp, true));
UserInputService.InputEnded.Connect((input, gp) => handleInput(input, gp, false));
