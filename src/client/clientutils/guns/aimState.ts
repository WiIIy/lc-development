//src/client/clientUtils/aimState.ts
import { UserInputService } from "@rbxts/services";
import { Action, KEYBINDS } from "shared/data/profile/defaultKeybinds";
import { isAiming } from "shared/sharedAtoms";

const wanted: Record<Hand, boolean> = { Right: false, Left: false };
let blend = 0;
let middle = false;

export function setMiddleAim(on: boolean) {
	middle = on;
	setAim("Right", on, on ? Action.AimMiddle : undefined);
	setAim("Left", on, on ? Action.AimMiddle : undefined);
}
export const isMiddleAim = () => middle;

export const aimIdle = () => blend === 0 && !anyAiming() && !isHandStance("Right") && !isHandStance("Left");

export const isHandAiming = (hand: Hand) => wanted[hand];
export const anyAiming = () => wanted.Right || wanted.Left;
export function clearAim() {
	middle = false;
	setAim("Right", false);
	setAim("Left", false);
} // call on unequip / death

const source: Partial<Record<Hand, Action>> = {};

export function setAim(hand: Hand, on: boolean, action?: Action) {
	wanted[hand] = on;
	source[hand] = on ? action : undefined;
	isAiming(wanted.Right || wanted.Left);
}

function keyDown(key: unknown): boolean {
	if (typeIs(key, "EnumItem")) {
		if (key.EnumType === Enum.UserInputType)
			return UserInputService.IsMouseButtonPressed(key as Enum.UserInputType);
		if (key.EnumType === Enum.KeyCode) return UserInputService.IsKeyDown(key as Enum.KeyCode);
	}
	return true; // unknown key type: don't cancel
}

export function stepBlend(dt: number): number {
	for (const hand of ["Right", "Left"] as Hand[]) {
		const action = source[hand];
		if (wanted[hand] && action !== undefined && !(KEYBINDS[action] ?? []).every(keyDown)) setAim(hand, false);
	}
	const target = anyAiming() ? 1 : 0;
	blend += (target - blend) * math.min(1, dt * 14);
	if (math.abs(blend - target) < 0.001) blend = target;
	return blend;
}

const STANCE_SECONDS = 2;
const stanceUntil: Record<Hand, number> = { Right: 0, Left: 0 };
export function pulseStance(hand: Hand, seconds = STANCE_SECONDS) {
	stanceUntil[hand] = os.clock() + seconds; // every shot restarts the 2s
}
export const isHandStance = (hand: Hand) => wanted[hand] || os.clock() < stanceUntil[hand];
