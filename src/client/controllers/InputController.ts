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
	beingTreatedBy,
	cameraViewAtom,
} from "client/clientAtoms";
import { KEYBINDS, inputIsKey, Action, BIND_OPTIONS, isActionAllowedInMode } from "shared/data/profile/defaultKeybinds";
import { antlerDebuggerDisplaying, debugMenuDisplaying, isAiming } from "shared/sharedAtoms";
import { getCoverSpotsInRadius } from "shared/utils/npc/pathfinding/getCoverSpotInRadius";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { hideUnhideAccessories } from "client/clientutils/visual/hideUnhideAccessories";
import {
	BaseInteractionHandlers,
	GunInteractionHandlers,
	EnvironmentInteractionHandlers,
	// AntlerHandlers,
	NeedlegunHandlers,
	DroneHandlers,
	FireItemHandlers,
	ThrowableHandlers,
	DossierHandlers,
	UIHandlers,
	gunHands,
} from "client/inputhandlers";
import { getCurrentWCS_Character } from "shared/utils/ecs/getCurrentWcsCharacter";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { getLoadoutMode } from "shared/data/items/itemRegistry";
import { getHandItems, getMode } from "client/clientutils/loadoutMode";
import { clearAim, setAim } from "client/clientutils/guns/aimState";
import { AkimboInteractionHandlers } from "client/inputhandlers/item/AkimboHandlers";
import { anyMagOut } from "client/clientutils/guns/magOut";
import { cancelThrow, getThrowTarget, hasLitMolotov, isLighting, releaseThrow } from "client/clientutils/items/throwController";
import { action } from "@rbxts/jabby/out/vide";
import { getGunStats } from "shared/data/items/playerStats/firearm";
import { setBlockOverride, PLAYER_WEAPON_ATTRIBUTE } from "shared/utils/combat/playerAnimations";
import { getMeleeStats } from "shared/data/items/playerStats/melee";
import { holdingJerrycan, jerrycanTilt } from "./items/FireController";
import { Hook } from "shared/skills/hook/hook";
import { SkillHandlers } from "client/inputhandlers/item/SkillHandlers";
import { isHoldingWand, wandPrimaryDown, wandDelete, wandToggleMenu, wandPrimaryUp } from "./items/WandController";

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

const ALT_TOLERANT = new Set<Action>([Action.LeftHandUse, Action.RightHandUse]);
const DEFAULT_HOLD = 0.3;
const holdThreads = new Map<Action, thread>();
const holdFired = new Set<Action>();
const tapStart = new Map<Action, number>();

const bindUses = (a: Action, input: InputObject) => KEYBINDS[a]?.some((k) => inputIsKey(input, k)) ?? false;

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
	if (altPressed && !hasAlt && !ALT_TOLERANT.has(action)) return false;

	return true;
}

//prioritizes item blocking anims compared to fists
setBlockOverride((character) => {
	// only override fists; a real melee weapon in the main hand keeps its own block
	if (character.GetAttribute(PLAYER_WEAPON_ATTRIBUTE) !== "fists") return undefined;

	const items = getHandItems();
	for (const hand of ["Right", "Left"] as Hand[]) {
		const name = hand === "Left" ? items.left : items.right;
		if (name === undefined || name === "fists") continue;

		const gun = getGunStats(name);
		if (gun !== undefined) return { weapon: gun, hand };

		const melee = getMeleeStats(name);
		// util items and carry-only items (DEFAULT_ITEM) have no parry anim, so skip them
		if (melee.canAttack !== false) return { weapon: melee, hand };
	}
	return undefined;
});
// ----------------- Logic Handlers -----------------
const ActionHandlers = {
	...BaseInteractionHandlers,
	...GunInteractionHandlers,
	...EnvironmentInteractionHandlers,
	// ...AntlerHandlers,
	...NeedlegunHandlers,
	// ...WalkmanHandlers,
	...DroneHandlers,
	...FireItemHandlers,
	...ThrowableHandlers,
	...DossierHandlers,
	...UIHandlers,
	...AkimboInteractionHandlers,
	...SkillHandlers,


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

	// 	[Action.Parry]: (char, input, active) => {
	// 	// if (getMode() === "GunMelee") {
	// 	// 	if (!active) { clearAim(); return; }
	// 	// 	for (const hand of gunHands("GunMelee")) setAim(hand, true, Action.Parry);
	// 	// 	return;
	// 	// }
	// 	// baseParry(char, input, active);
	// },


} as Record<Action, (char: Character, input: InputObject, active: boolean) => void>;

const ITEM_USE = new Set<Action>([
	Action.LightAttack, Action.HeavyAttack, Action.ShiftClick, Action.Shove, Action.Parry,
	Action.FireGun, Action.AimGun, Action.QuickReload, Action.TakeoutMagezine, Action.CockGun,
	Action.Grenade, Action.ThrowMode, Action.ThrowItem, Action.Chainsaw, Action.LightMolotov,
	Action.ThrowMolotov, Action.PourOil, Action.LightLighter, Action.NeedlegunCrossbow,
	Action.NeedlegunAdministerTeam, Action.NeedlegunAdministerEnemy, Action.DroneTurnOnCloseUp,
	Action.DroneDeployPickUp, Action.LeftHandUse, Action.RightHandUse, Action.DualAimMiddle,
	Action.AimMiddle, Action.DualEjectEmptiest, Action.DualEjectBoth, Action.ItemUse, Action.TabletOpen, Action.SkillHook
]);

function handleWandInput(input: InputObject): boolean {
	if (!isHoldingWand()) return false;
	if (cameraViewAtom() !== undefined || medicalViewActive() || beingTreatedBy() !== undefined) return false;
	if (Players.LocalPlayer.Character?.GetAttribute("CannotUseItems") === true) return false;

	if (input.UserInputType === Enum.UserInputType.MouseButton1) wandPrimaryDown();
	else if (input.UserInputType === Enum.UserInputType.MouseButton2) wandDelete();
	else if (input.UserInputType === Enum.UserInputType.MouseButton3 || input.KeyCode === Enum.KeyCode.F) wandToggleMenu();
	else return false;
	return true; // consumed, so grapple etc. never see it
}


// ----------------- Input Listener -----------------
function handleInput(input: InputObject, gameProcessed: boolean, isInputBegan: boolean) {
	// print(input.KeyCode, input.UserInputState, input.UserInputType)
	if (!isInputBegan) {
		if (input.UserInputType === Enum.UserInputType.MouseButton1) wandPrimaryUp();
		const held = getCurrentWCS_Character();
		if (held) {
			handleRelease(held, input); // before the gameProcessed check
			if (KEYBINDS[Action.Parry]?.some((key) => inputIsKey(input, key))) {
				BaseInteractionHandlers[Action.Parry]!(held, input, false);
			}
			if (KEYBINDS[Action.ToggleSprint]?.some((key) => inputIsKey(input, key))) {
				BaseInteractionHandlers[Action.ToggleSprint]!(held, input, false);
			}
			if (KEYBINDS[Action.ThrowItem].some((key) => inputIsKey(input, key))) releaseThrow("single");
		}
		return;
	}
	if (gameProcessed) return;

	if (handleWandInput(input)) return;

	// print("no proc")

	const character = getCurrentWCS_Character();
	if (!character) { print("A2 no wcs character"); return; }
	if (!isInputBegan) { handleRelease(character, input); return; }

	// 1. Gather all actions that match the current input state
	const matchedActions: Action[] = [];
	for (const [actionName] of pairs(KEYBINDS)) {
		const action = actionName as Action;
		if (isActionBound(action, input)) {
			matchedActions.push(action);
		}
	}
	// print("matched", matchedActions)

	// print("B matched", matchedActions, getMode());  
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
		// if (action === Action.LeftHandUse || action === Action.RightHandUse) {
		// print("C", action, isActionAllowedInMode(action, mode), ActionHandlers[action] !== undefined); // <<< C
		// }z

		// no actions while the lighting animation plays
		if (isLighting() && action !== Action.DebugMenu && action !== Action.DebugMenuAlt) continue;

		// LMB belongs to the throw when something is throwable (knife tap = light attack, handled there)
		// if (
		// 	(action === Action.LightAttack || action === Action.FireGun) &&
		// 	isActionAllowedInMode(Action.ThrowItem, mode) &&
		// 	getThrowTarget() !== undefined
		// ) continue; //lmb suppression block but i switched throwitem to rmb

		// RMB belongs to the throw when the held item is throwable (knife tap = heavy attack, handled there)
		if (
			action === Action.HeavyAttack &&
			isActionAllowedInMode(Action.ThrowItem, mode) &&
			getThrowTarget() !== undefined
		) continue;
		if (holdingJerrycan() && (action === Action.LightAttack || action === Action.HeavyAttack || action === Action.Shove)) continue;
		if (action === Action.DropItem && jerrycanTilt() > 0) continue;
		if (action === Action.DropItem && hasLitMolotov()) continue;
		if (action === Action.QuickReload && !anyMagOut()) continue; // R only loads a round while the mag is out

		//disable item use if vegetative or two broken arms
		const ch = Players.LocalPlayer.Character;
		if (ch?.GetAttribute("CannotUseItems") === true && ITEM_USE.has(action)) continue;
		// SkillHook stays allowed, otherwise you couldn't unhook the grapple
		//never mind this means you cant do it with grappling hook
		// if (ch?.GetAttribute("Hooking") === true && action !== Action.SkillHook && ITEM_USE.has(action)) continue;
		if (ch?.GetAttribute("Vegetative") === true && (action === Action.Dash || action === Action.ToggleSprint)) continue;

		if (cameraViewAtom() !== undefined && action !== Action.DebugMenu && action !== Action.DebugMenuAlt) continue;
		if ((medicalViewActive() || beingTreatedBy() !== undefined) && !MEDICAL_ALLOWED.has(action)) continue;
		if (!isActionAllowedInMode(action, mode)) continue;
		if ((action === Action.Parry || action === Action.DualAimMiddle) && anyMagOut()) continue; // R loads a round instead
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

function resetInput() {
	holdThreads.forEach((t) => task.cancel(t));
	holdThreads.clear();
	holdFired.clear();
	tapStart.clear();
	cancelThrow();
	clearAim();
}
UserInputService.WindowFocusReleased.Connect(resetInput);