// Global types for the reactive / non-reactive split. No imports, no exports.
//src/shared/definitions/npc/npcBehavior.d.ts

type SelfMovement =
	| "still"
	| "advance"
	| "backtrack"
	| "straferight"
	| "strafeleft"
	| "advanceright"
	| "advanceleft"
	| "backtrackright"
	| "backtrackleft";

/** "idle" | "parry" | "shove" are built in. Every other string is a key of the weapon's `moves`. */
type BuiltInAction = "idle" | "parry" | "shove" | "shoot" | "focus";

type TargetMovementPattern = RelativeMotion | "any";
type TargetActionPattern = PlayerBehaviorState["actionState"] | "any";

type ReactiveResponse<TAction extends string = string> = {
	movement: SelfMovement;
	/** one of these is picked evenly from the ones the npc can currently do */
	actions: TAction[];
	/** 0-10, a share out of 10. 10 = always (while capable). Omitted = 5 */
	weight?: number;
};

type ReactiveRule<TAction extends string = string> = {
	/** [targetMovement, targetAction] */
	when: [TargetMovementPattern, TargetActionPattern];
	responses: ReactiveResponse<TAction>[];
};

type ReactiveBehavior<TAction extends string = string> = {
	engageRange?: number; // inside this the reactive brain takes over movement
	releaseRange?: number; // beyond this pathfinding takes it back
	preferredRange?: [number, number];
	rules?: ReactiveRule<TAction>[];
};

type WeaponMove = {
	damage: number;
	bleedChance: number;
	fractureChance: number;
	blockcast: { size: Vector3; distance: number };
	range?: number; // defaults to BASE_MELEE_RANGE
};

type ParryBehavior = {
	reactionTime: number; // reactive only
	minLength: number;
	maxLength: number;
	stacking: boolean; // true = up to 2 in a row, false = 1
	timeout: number; // seconds after a parry ends before another may start (a stacked parry skips it)
	recovery?: number; // extra lock after a parry that caught nothing
	range?: number; // only parries with the target this close. Defaults to BASE_MELEE_RANGE
};

type ShoveBehavior = {
	reactionTime: number; // reactive only: how long the target's parry must be seen
	disableParryLength?: number; // npc shoves never stun players. Omitted = 2
	damage?: number; // dealt only if the player is NOT parrying. Omitted = 0
	blockcast: { size: Vector3; distance: number };
	range?: number;
};

type MovesetEntry<TAction extends string = string> = {
	combo: TAction[];
	weight?: number; // relative, omitted = 1
};

type FirearmAction = "shoot" | "focus" | "reload"; // focusShoot is internal, never put it in a moveset

type NpcFirearm = {
	range: number; // shoot / focus reach
	magazine: number;
	reserveAmmo: [number, number]; // random reserve at spawn
	fireDelay: number; // between shots inside one burst
	burst: BurstOption[]; // replaces [number, number]. Rolled once per "shoot"
	burstDelay: number;
	spread: number; // degrees, normal accuracy
	damage: number;
	headDamage: number;
	reloadTime: number;
	ballistics: { velocity: number; maxDistance: number; gravity: Vector3 };
	muzzleOffsets?: Vector3[]; // serpent: two barrels
	focus?: {
		duration: [number, number];
		spread: number;
		damageMultiplier: number;
		targetLossDelay: number;
		burst?: BurstOption[]; // omitted = 1 shot
	};
	lowerGunReactionTime?: number; // see section 2
	aim: { duration: [number, number] };
	cosmetics?: FirearmCosmetics;
};

type NpcWeapon = {
	id: string;
	moves: { [name: string]: WeaponMove };
	movesets: MovesetEntry[]; // non-reactive only
	moveDelay: number;
	movesetDelay: number;
	parryBehavior?: ParryBehavior; // absent = never parries
	shoveBehavior?: ShoveBehavior; // absent = never shoves
	reactive?: ReactiveBehavior;
	animations: {
		moves: { [name: string]: string };
		parry?: string; // optional override of the default
		shove?: string; // optional override of the default
		stagger?: string; // optional, played while stunned

		idle?: string; // not aggroed, loop
		aim?: string; // loop, held before "shoot"
		focus?: string; // loop, held before the focused shot
	};
	sounds?: MeleeItemSounds;
	dashStunnable?: boolean;

	model?: string; // ItemAssets key. Omitted = nothing in hand (fists)
	dropChance?: number; // omitted = 1
	leftHandChance?: number; // omitted = 0.1. Only used if leftAnimations exists
	leftAnimations?: NpcWeapon["animations"];
	firearm?: NpcFirearm;
	pullBehavior?: import("shared/data/skills/hookConfig").PullBehavior;
};

/** what a brain asks for. Consumed (accepted or rejected) in the same frame, so it is never a queue */
type ActionRequest = { action: string };

/** present exactly while an action is running */
type ActiveAction = {
	token: number;
	action: string;
	weaponId: string;
	phase?: "pose" | "fire";
	/** parry: when it ends (decided by code). animated moves: safety timeout only */
	expiresAt: number;
	shotsLeft?: number;
	nextShotAt?: number;
	endsAt?: number; // fire phase: when the last shot animation is done
};

type ParryState = { streak: number; readyAt: number; chainUntil: number };

/** non-reactive brain only */
type ComboState = {
	weaponId: string;
	movesetIndex: number; // -1 = none picked
	step: number;
	inFlight: boolean;
	readyAt: number;
	outOfRangeSince?: number;
};

/** reactive brain only: perception timing, not a queue */
type ReactiveDecision = {
	weaponId: string;
	seenKey: string;
	seenSince: number;
	decidedKey: string;
	decideAgainAt: number;
	wasActing: boolean;
};

type ReactiveGrants = { relative: boolean; action: boolean };

type BurstOption = { shots: number; weight: number }; // weights are relative, they don't need to sum to 100

type FirearmCosmetics = {
	sounds?: { fire?: Sound[]; reload?: Sound[]; empty?: Sound[]; jammed?: Sound[] }; // cloned into the handle once, on equip // cloned into the handle once, on equip
	flashes?: BasePart[]; // transparent part with ParticleEmitter and/or Light
	flashDuration?: number;
	smoke?: BasePart[];
	smokeDuration?: number;
	tracers?: BasePart[]; // part with 2 attachments + Trail, welded to the bullet
	casings?: BasePart[];
	casingForce?: number;
	bulletHoles?: string[]; // decal asset ids
	bulletHoleSize?: Vector3;
	bulletHoleLifetime?: number;
	bulletProjectile?: BasePart;
	bulletProjectileRotationOffset?: CFrame;
	bulletLifetime?: number;
	bulletType?: string; // "7.62 NATO", ".45 ACP". Loot-only for now

	bulletHoleModel?: PartAsset; // stuck into the surface instead of a decal
	bulletHoleRotationOffset?: CFrame; // use if the model's front isn't facing forward
};

type BulletData = {
	visualOnly?: boolean; // damage never comes from these casts
	projectile?: BasePart;
	cosmetics?: FirearmCosmetics;
	char: Model;
};

type PartAsset = Model | BasePart;