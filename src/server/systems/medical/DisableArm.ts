//src/server/systems/medical/DisableArm.ts
import { Players } from "@rbxts/services";
import { Entity } from "@rbxts/jecs";
import { observer, ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import assets from "shared/assets";
import { isArmDisabled } from "shared/utils/medical/armState";

const ARM_DISABLING = new Set<string>(["Fracture", "ProfuseBleeding", "Unsalvageable"]);
const ARMS = ["Left Arm", "Right Arm"] as const;
type Arm = (typeof ARMS)[number];

// one looped pose per arm, keying ONLY that arm's joint so the other arm still animates.
// Export both from Studio, sync with Asphalt, and fix the paths to match your files.
const STIFF_ANIMATION: Record<Arm, string> = {
	"Left Arm": assets["anims/character/medical/stiff_left.rbxm"],
	"Right Arm": assets["anims/character/medical/stiff_right.rbxm"],
};

const tracks = new Map<Model, Map<Arm, AnimationTrack>>();

function stopTrack(character: Model, arm: Arm) {
	const armTracks = tracks.get(character);
	const track = armTracks?.get(arm);
	if (track === undefined) return;
	track.Stop(0.15);
	track.Destroy();
	armTracks!.delete(arm);
	if (armTracks!.size() === 0) tracks.delete(character);
}

function playTrack(character: Model, arm: Arm) {
	if (tracks.get(character)?.has(arm) === true) return;
	const animator = character.FindFirstChildOfClass("Humanoid")?.FindFirstChildOfClass("Animator");
	if (animator === undefined) return;

	const animation = new Instance("Animation");
	animation.AnimationId = STIFF_ANIMATION[arm];
	const track = animator.LoadAnimation(animation);
	track.Priority = Enum.AnimationPriority.Action3; // beats swings/blocks (Action) and idles on that arm
	track.Looped = true;
	track.Play(0.15);

	let armTracks = tracks.get(character);
	if (armTracks === undefined) {
		armTracks = new Map<Arm, AnimationTrack>();
		tracks.set(character, armTracks);
		character.Destroying.Once(() => tracks.delete(character));
	}
	armTracks.set(arm, track);
}

/** Idempotent: derives both arms' state from ActiveStatusEffects. Safe to call from anywhere. */
export function reconcileArms(playerEntity: Entity, characterOverride?: Model) {
	const character = characterOverride ?? world.get(playerEntity, Components.Player)?.Character;
	if (character === undefined) return;

	const humanoid = character.FindFirstChildOfClass("Humanoid");
	if (humanoid === undefined) return;
	if (humanoid.Health <= 0) {
		// dead: let the ragdoll move freely
		for (const arm of ARMS) stopTrack(character, arm);
		return;
	}

	for (const arm of ARMS) {
		const disabled = isArmDisabled(playerEntity, arm === "Right Arm" ? "Right" : "Left");
		if (disabled) playTrack(character, arm);
		else stopTrack(character, arm);
	}
}

export function setupArmDisable() {
	observer(world.query(Components.Player, Components.ActiveStatusEffects), (e) => reconcileArms(e));

	// respawn: new character, new animator
	const watch = (plr: Player) =>
		plr.CharacterAdded.Connect((character) => {
			task.defer(() => {
				const e = ref.find(plr);
				if (e !== undefined) reconcileArms(e, character);
			});
		});
	Players.PlayerAdded.Connect(watch);
	Players.GetPlayers().forEach(watch);
}

setupArmDisable();
