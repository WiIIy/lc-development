// src/shared/utils/skills/harpoonAnims.ts  (client only)
import { Players } from "@rbxts/services";
import { HOOK } from "shared/data/skills/hookConfig";
import { AnimationUtils } from "shared/utils/visual/animationUtil";

const ANIM = HOOK.Harpoon.animation;
let sending = false;
let out = false; // the server confirmed the hook is on something
let cast = 0;

const character = () => Players.LocalPlayer.Character;

function playHold() {
	const model = character();
	if (model === undefined || sending || !out) return;
	const track = AnimationUtils.loadAnim(model, "harpoonHold", ANIM.hold, 0.1, true);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action2;
}

export function playSend() {
	const model = character();
	if (model === undefined) return;
	const current = ++cast;
	out = false;
	sending = true;
	const done = () => {
		if (current !== cast || !sending) return;
		sending = false;
		playHold();
	};
	const track = AnimationUtils.loadAnim(model, "harpoonSend", ANIM.send, 0.05);
	if (track === undefined) return done();
	track.Priority = Enum.AnimationPriority.Action2;
	track.Stopped.Once(done);
}

export function onHarpoonOut() {
	out = true;
	playHold();
}

export function onHarpoonBack(caught: boolean) {
	const model = character();
	out = false;
	sending = false;
	cast++;
	if (model === undefined) return;
	AnimationUtils.stopAnim(model, "harpoonSend", undefined, 0.1);
	AnimationUtils.stopAnim(model, "harpoonHold", undefined, 0.1);
	if (!caught) return;
	const track = AnimationUtils.loadAnim(model, "harpoonGrab", ANIM.grab, 0.05);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action2;
}
