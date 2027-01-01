// client only
import { Players } from "@rbxts/services";
import assets from "shared/assets";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { toolHand } from "shared/utils/medical/toolHand";

const ANIMS: Record<Hand, { send: string; hold: string; grab: string }> = {
	Right: {
		send: assets["anims/character/skill/hook/hookSend.rbxm"],
		hold: assets["anims/character/skill/hook/hookHold.rbxm"],
		grab: assets["anims/character/skill/hook/hookGrab.rbxm"],
	},
	Left: {
		send: assets["anims/character/skill/hook/hookSend_L.rbxm"],
		hold: assets["anims/character/skill/hook/hookHold_L.rbxm"],
		grab: assets["anims/character/skill/hook/hookGrab_L.rbxm"],
	},
};

let hand: Hand = "Right"; // picked at cast time, so one cast stays on one side
let sending = false;
let out = false; // the server confirmed the hook is on something
let cast = 0;

const character = () => Players.LocalPlayer.Character;

function playHold() {
	const model = character();
	if (model === undefined || sending || !out) return;
	const track = AnimationUtils.loadAnim(model, "harpoonHold", ANIMS[hand].hold, 0.1, true);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action2;
}

export function playSend() {
	const model = character();
	if (model === undefined) return;
	const side = toolHand(model);
	if (side === undefined) return; // no arms
	hand = side;
	const current = ++cast;
	out = false;
	sending = true;
	const done = () => {
		if (current !== cast || !sending) return;
		sending = false;
		playHold();
	};
	const track = AnimationUtils.loadAnim(model, "harpoonSend", ANIMS[hand].send, 0.05);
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
	const track = AnimationUtils.loadAnim(model, "harpoonGrab", ANIMS[hand].grab, 0.05);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Action2;
}
