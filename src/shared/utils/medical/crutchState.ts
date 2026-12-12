import { Players } from "@rbxts/services";
import assets from "shared/assets";
import { AnimationUtils } from "../visual/animationUtil";
import { crutchHandOf } from "./armState";

const CRUTCH_ANIMS = {
	Right: {
		idle: assets["anims/character/medical/crutchR_idle.rbxm"],
		walk: assets["anims/character/medical/crutchR_walk.rbxm"],
	},
	Left: {
		idle: assets["anims/character/medical/crutchL_idle.rbxm"],
		walk: assets["anims/character/medical/crutchL_walk.rbxm"],
	},
};
const CRUTCH_TRACK = "crutch";
let crutchKey: string | undefined;

export function updateCrutchAnim() {
	const character = Players.LocalPlayer.Character;
	const humanoid = character?.FindFirstChildOfClass("Humanoid");
	if (character === undefined || humanoid === undefined) return;
	const hand = character.GetAttribute("OffhandRole") === "Crutch" ? crutchHandOf(character) : undefined;
	const moving = humanoid.MoveDirection.Magnitude > 0.1;
	const want = hand !== undefined ? `${hand}_${moving ? "walk" : "idle"}` : undefined;
	if (want === crutchKey) return;

	if (crutchKey !== undefined) AnimationUtils.stopAnim(character, CRUTCH_TRACK, undefined, 0.15);
	crutchKey = want;
	if (hand === undefined) return;

	const set = CRUTCH_ANIMS[hand];
	const track = AnimationUtils.loadAnim(character, CRUTCH_TRACK, moving ? set.walk : set.idle, 0.15, true);
	if (track !== undefined) track.Priority = Enum.AnimationPriority.Movement;
}
