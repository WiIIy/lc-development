//src/server/systems/medical/DisableArm.ts
import { Players } from "@rbxts/services";
import { Entity } from "@rbxts/jecs";
import { observer, ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import assets from "shared/assets";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import {
	applyLimbMovement,
	CRUTCH_HAND_ATTRIBUTE,
	crutchHandOf,
	getBrokenLegCount,
	getBrokenLegSide,
	isArmDisabled,
} from "shared/utils/medical/armState";
import { endSprint } from "shared/utils/combat/stamina";
import { limbOf } from "shared/utils/medical/limbs";

const ARMS = ["Left Arm", "Right Arm"] as const;
const LEGS = ["Left Leg", "Right Leg"] as const;
type Arm = (typeof ARMS)[number];
type Leg = (typeof LEGS)[number];

const STIFF_ANIMATION: Record<Arm, string> = {
	"Left Arm": assets["anims/character/medical/stiff_left.rbxm"],
	"Right Arm": assets["anims/character/medical/stiff_right.rbxm"],
};
const HURT_IDLE: Record<Arm, string> = {
	"Left Arm": assets["anims/character/medical/idle_painLarm.rbxm"],
	"Right Arm": assets["anims/character/medical/idle_painRarm.rbxm"],
};
const CRUTCH_IDLE: Record<Leg, string> = {
	"Left Leg": assets["anims/character/medical/crutchL_idle.rbxm"],
	"Right Leg": assets["anims/character/medical/crutchR_idle.rbxm"],
};
const CRUTCH_WALK: Record<Leg, string> = {
	"Left Leg": assets["anims/character/medical/crutchL_walk.rbxm"],
	"Right Leg": assets["anims/character/medical/crutchR_walk.rbxm"],
};
const CRUTCHLESS_WALK: Record<Leg, string> = {
	"Left Leg": assets["anims/character/medical/crutchlessL_walk.rbxm"],
	"Right Leg": assets["anims/character/medical/crutchlessR_walk.rbxm"],
};

const CRAWL = {}; //TBA

const P = Enum.AnimationPriority;
const FADE = 0.15;

/** makes the playing anims of `type` exactly match `wanted` (id -> priority) */
function setAnims(character: Model, animType: string, wanted: Map<string, Enum.AnimationPriority>) {
	const playing = AnimationUtils.getAnims(character, animType);
	if (playing !== undefined) {
		const ids: string[] = [];
		for (const [id] of playing) ids.push(id);
		for (const id of ids) if (!wanted.has(id)) AnimationUtils.stopAnim(character, animType, id, FADE);
	}
	for (const [id, priority] of wanted) {
		if (AnimationUtils.isAnim(character, animType, id)) continue;
		const track = AnimationUtils.loadAnim(character, animType, id, FADE, true);
		if (track !== undefined) track.Priority = priority;
	}
}

// ---- legs: idle while still, walk while moving ----
interface LegPlan {
	idle?: string;
	walk?: string;
	moving: boolean;
}
const legPlans = new Map<Model, LegPlan>();
const runWatchers = new Map<Model, RBXScriptConnection>();

function applyLegAnims(character: Model) {
	const plan = legPlans.get(character);
	const wanted = new Map<string, Enum.AnimationPriority>();
	if (plan !== undefined) {
		if (!plan.moving && plan.idle !== undefined) wanted.set(plan.idle, P.Action2);
		if (plan.moving && plan.walk !== undefined) wanted.set(plan.walk, P.Action2);
	}
	setAnims(character, "limbLeg", wanted);
}

function watchMovement(character: Model, humanoid: Humanoid) {
	if (runWatchers.has(character)) return;
	runWatchers.set(
		character,
		humanoid.Running.Connect((speed) => {
			const plan = legPlans.get(character);
			const moving = speed > 0.5;
			if (plan === undefined || plan.moving === moving) return;
			plan.moving = moving;
			applyLegAnims(character);
		}),
	);
	character.Destroying.Once(() => {
		runWatchers.get(character)?.Disconnect();
		runWatchers.delete(character);
		legPlans.delete(character);
	});
}

/** Idempotent: derives arm + leg animation from ActiveStatusEffects and the CrutchHand attribute. */
export function reconcileArms(playerEntity: Entity, characterOverride?: Model) {
	const character = characterOverride ?? world.get(playerEntity, Components.Player)?.Character;
	if (character === undefined) return;
	const humanoid = character.FindFirstChildOfClass("Humanoid");
	if (humanoid === undefined) return;

	if (humanoid.Health <= 0) {
		// dead: let the ragdoll move freely
		for (const t of ["limbStiff", "limbHurt", "limbLeg"]) AnimationUtils.stopAnim(character, t, undefined, 0);
		legPlans.delete(character);
		return;
	}

	if (getBrokenLegCount(playerEntity) > 0) endSprint(playerEntity);
	applyLimbMovement(playerEntity, character, crutchHandOf(character) !== undefined ? 1 : 0);

	const effects = world.get(playerEntity, Components.ActiveStatusEffects) ?? [];
	const stiff = new Map<string, Enum.AnimationPriority>();
	const hurt = new Map<string, Enum.AnimationPriority>();
	for (const arm of ARMS) {
		const disabled = isArmDisabled(playerEntity, arm === "Right Arm" ? "Right" : "Left");
		if (disabled) stiff.set(STIFF_ANIMATION[arm], P.Action3);
		else if (effects.some((s) => s.treated !== true && (s.bodyPart as string) === arm)) hurt.set(HURT_IDLE[arm], P.Movement);
	}
	setAnims(character, "limbStiff", stiff);
	setAnims(character, "limbHurt", hurt);

	const legless = limbOf(character, "Right Leg") === undefined && limbOf(character, "Left Leg") === undefined;
	const side = legless ? undefined : getBrokenLegSide(playerEntity);
	if (side === undefined) {
		legPlans.delete(character);
	} else {
		const leg: Leg = side === "Right" ? "Right Leg" : "Left Leg";
		const crutched = crutchHandOf(character) !== undefined;
		const old = legPlans.get(character);
		legPlans.set(character, {
			idle: crutched ? CRUTCH_IDLE[leg] : undefined,
			walk: crutched ? CRUTCH_WALK[leg] : CRUTCHLESS_WALK[leg],
			moving: old?.moving ?? false,
		});
		watchMovement(character, humanoid);
	}
	applyLegAnims(character);
}

export function setupArmDisable() {
	// print("disabiltiy");
	observer(world.query(Components.Player, Components.ActiveStatusEffects, Components.BaseStats), (e) => {
		// print("e");
		reconcileArms(e);
	});
	const onCharacter = (plr: Player, character: Model) => {
		const update = () => {
			const e = ref.find(plr);
			if (e !== undefined) reconcileArms(e, character);
		};
		character.GetAttributeChangedSignal(CRUTCH_HAND_ATTRIBUTE).Connect(update);
		task.defer(update);
	};
	const watch = (plr: Player) => {
		if (plr.Character) onCharacter(plr, plr.Character);
		plr.CharacterAdded.Connect((character) => onCharacter(plr, character));
	};
	Players.PlayerAdded.Connect(watch);
	Players.GetPlayers().forEach(watch);
}

setupArmDisable();
