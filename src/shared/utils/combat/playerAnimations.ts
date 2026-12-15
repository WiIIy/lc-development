//src/shared/utils/combat/playerAnimations.ts
// CLIENT: animation playback and local swing gating for the player's melee skills.
// The server makes the real decision. These checks only stop animations it would refuse anyway.
import { Players } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import {
	getMeleeStats,
	getAllAnimationIds,
	resolveBlockAnimation,
	resolveMoveAnimation,
} from "shared/data/items/playerStats/melee";
// import { allAnimationIds, resolveAnimationId } from "shared/data/items/placeholderAnimations";
import { HELD_HAND_ATTRIBUTE } from "shared/data/items/weldItems";
import { getLocalPlayerEntity } from "./sharedGetLocalPlayerEntity";
import { getGunStats } from "shared/data/items/playerStats/firearm";

export const PLAYER_WEAPON_ATTRIBUTE = "MeleeWeapon"; // written by PlayerCombatSystem
export const PARRY_DISABLED_ATTRIBUTE = "ParryDisabled";

const BLOCK_FADE = 0.15;
const MAX_SWING_SECONDS = 2;

type BlockPick = { weapon: PlayerMeleeWeapon | PlayerGunWeapon; hand: Hand };
let blockOverride: ((character: Model) => BlockPick | undefined) | undefined;

/** client sets this so a held gun can win over the equipped item (fists) */
export function setBlockOverride(fn: (character: Model) => BlockPick | undefined) {
	blockOverride = fn;
}

type State = {
	character: Model;
	tracks: Map<string, AnimationTrack>;
	readyAt: { [attack: string]: number };
	swinging: number; // id of the current swing, 0 = none
	blockTrack?: AnimationTrack;
};

let state: State | undefined;
let lastSwing = 0;

function getState(character: Model): State {
	if (state === undefined || state.character !== character) {
		// new character: forget everything, so a respawn can't leave a stuck block or swing
		state = { character, tracks: new Map<string, AnimationTrack>(), readyAt: {}, swinging: 0 };
	}
	return state;
}

export function getClientWeapon(character: Model): PlayerMeleeWeapon | undefined {
	const id = character.GetAttribute(PLAYER_WEAPON_ATTRIBUTE);
	if (!typeIs(id, "string")) {
		warn(`[playerAnimations] no "${PLAYER_WEAPON_ATTRIBUTE}" attribute. Is a weapon equipped on the server?`);
		return undefined;
	}
	return getMeleeStats(id); // explicit stats, else default melee / default item
}

function getTrack(current: State, animationId: string): AnimationTrack | undefined {
	const cached = current.tracks.get(animationId);
	if (cached !== undefined) return cached;
	const animator = current.character.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
	if (animator === undefined) {
		warn("[playerAnimations] character has no Animator");
		return undefined;
	}
	const animation = new Instance("Animation");
	animation.AnimationId = animationId;
	const track = animator.LoadAnimation(animation);
	current.tracks.set(animationId, track);
	return track;
}

function currentHand(character: Model): Hand {
	return character.GetAttribute(HELD_HAND_ATTRIBUTE) === "Left" ? "Left" : "Right";
}

export function preloadWeapon(character: Model) {
	const weapon = getClientWeapon(character);
	if (weapon === undefined) return;
	const current = getState(character);
	for (const id of getAllAnimationIds(weapon)) getTrack(current, id);
}

export function getClientBlockWeapon(character: Model): PlayerMeleeWeapon | PlayerGunWeapon | undefined {
	const id = character.GetAttribute(PLAYER_WEAPON_ATTRIBUTE);
	if (!typeIs(id, "string")) {
		warn(`[playerAnimations] no "${PLAYER_WEAPON_ATTRIBUTE}" attribute. Is a weapon equipped on the server?`);
		return undefined;
	}
	return getGunStats(id) ?? getMeleeStats(id);
}

/** `onStart` tells the server first, so the swing exists there before the hit can arrive */
export function playSwing(
	character: Model,
	attack: PlayerAttackName,
	onStart: () => void,
	onHit: () => void,
	onFinish: () => void,
) {
	const weapon = getClientWeapon(character);
	if (weapon === undefined) return;
	if (weapon.canAttack === false) return; // carry-only item (the default item)
	const current = getState(character);
	const now = os.clock();
	if (current.swinging !== 0 || current.blockTrack !== undefined) return;
	if (now < (current.readyAt[attack] ?? 0)) return;
	const animationId = pickSwingAnimation(character, weapon, attack);
	if (animationId === undefined) return;
	const track = getTrack(current, animationId);
	if (track === undefined) return;

	lastSwing += 1;
	const id = lastSwing;
	current.swinging = id;
	current.readyAt[attack] = now + weapon[attack].cooldown;

	const connections: RBXScriptConnection[] = [];
	const finish = () => {
		if (current.swinging !== id) return;
		current.swinging = 0;
		for (const connection of connections) connection.Disconnect();
		onFinish();
	};
	let fired = false;
	connections.push(
		track.GetMarkerReachedSignal("hit").Connect(() => {
			if (fired || current.swinging !== id) return;
			fired = true;
			onHit();
		}),
		track.Stopped.Connect(() => {
			if (!fired) warn(`[playerAnimations] ${attack} stopped before its "hit" marker`);
			finish();
		}),
		track.DidLoop.Connect(() => {
			warn(`[playerAnimations] ${attack} animation is looping, turn Looped off`);
			track.Stop();
		}),
	);
	task.delay(MAX_SWING_SECONDS, () => {
		if (current.swinging !== id) return;
		track.Stop();
		finish();
	});

	onStart();
	track.Priority = Enum.AnimationPriority.Action;
	track.Looped = false;
	track.Play();
}

export function playBlock(character: Model, onStart: () => void) {
	const picked = blockOverride?.(character);
	const weapon = picked?.weapon ?? getClientBlockWeapon(character);
	if (weapon === undefined) return;
	const hand = picked?.hand ?? currentHand(character);
	const current = getState(character);
	if (current.swinging !== 0 || current.blockTrack !== undefined) return;
	if (character.GetAttribute(PARRY_DISABLED_ATTRIBUTE) === true) return;
	const heldHand = weapon.id === "fists" ? undefined : hand;
	const animationId = resolveBlockAnimation(weapon, hand, getLocalPlayerEntity(), heldHand);
	if (animationId === undefined) return; // carry-only item or gun without parry anim
	const track = getTrack(current, animationId);
	if (track === undefined) return;

	current.blockTrack = track;
	onStart();
	track.Priority = Enum.AnimationPriority.Action;
	track.Looped = true;
	track.Play(BLOCK_FADE);
}

export function stopBlock(character: Model): boolean {
	const current = getState(character);
	if (current.blockTrack === undefined) return false;
	current.blockTrack.Stop(BLOCK_FADE);
	current.blockTrack = undefined;
	return true;
}

/** animation for a move, taking held hand and limp arms into account */
function pickSwingAnimation(character: Model, weapon: PlayerMeleeWeapon, attack: PlayerAttackName): string | undefined {
	const playerEntity = getLocalPlayerEntity();
	if (playerEntity === undefined) {
		warn("[playerAnimations] no ECS entity for the local player");
		return undefined;
	}
	// fists = bare hands, both arms free. Anything else is welded to the held hand.
	const heldHand = weapon.id === "fists" ? undefined : currentHand(character);
	return resolveMoveAnimation(weapon, attack as MoveName, playerEntity, heldHand).animation;
}
