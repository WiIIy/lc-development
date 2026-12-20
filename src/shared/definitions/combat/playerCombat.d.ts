//src/shared/definitions/combat/playerCombat.d.ts
// Global types for player melee and stun. No imports, no exports.
type PlayerAttackName = "light" | "heavy" | "shove";

type PlayerAttackData = {
	damage: number;
	bleedChance: number;
	fractureChance: number;
	blockcast: { size: Vector3; distance: number };
	cooldown: number; // seconds between uses
	minHitDelay: number; // server ignores a hit reported sooner than this after the swing starts
};

type PlayerAnimationSet = { light: string; heavy: string; shove: string; block: string };

type MoveName = "light" | "heavy" | "shove";

type MoveAnimSet = {
	light?: string;
	heavy?: string;
	shove?: string;
	block?: string;
};

type PlayerMeleeWeapon = {
	id: string;
	light: PlayerAttackData;
	heavy: PlayerAttackData;
	shove: PlayerAttackData;
	block: { cooldown: number }; // delay after letting go before blocking again
	/** stun on an npc whose attack you parry. Omitted = 1.5 */
	parryStunDuration?: number;
	/** stun on an npc you shove. Omitted = 1.5 */
	shoveStunDuration?: number;
	animations?: Partial<PlayerAnimationSet>;
	idle?: { right: string; left?: string };
	canAttack?: boolean; // false = carry only, skills should early-return
	defaultArms?: Partial<Record<MoveName, Hand>>; // which arm does each move when both arms are free (default Right)
	animationsRight?: MoveAnimSet; // "right arm only" variants (fall back to `animations`)
	animationsLeft?: MoveAnimSet; // "left arm only" variants (fall back to `animations`)
};

type StunSource = "parry" | "shove" | "dash";
type StunTimer = { duration: number; liftAt: number; source: StunSource };

// global typings file, next to your existing types

type PlayerWeaponBase = {
	id: string;
	block: { cooldown: number };
	parryStunDuration?: number;
	shoveStunDuration?: number;
};

type PlayerGunMove = "shoot" | "shove" | "parry";

type GunHandAnims = {
	idle: string;
	aim: string;
	focus: string;
	shoot: string;
	reload: string;
	magOut?: string;
	magIn?: string;
	cock?: string;
	parry?: string;
	shove?: string;
};

type PlayerGunWeapon = PlayerWeaponBase & {
	firearm: {
		damage: number;
		headDamage: number;
		range: number;
		fireDelay: number;
		spread: number;
		focusSpread: number;
		focusTime: number;
		focusDamageMultiplier: number;
		bleedChance: number;
		fractureChance: number;
		ballistics: { velocity: number; maxDistance: number; gravity: Vector3 };

		automatic?: boolean;
		soundRadius?: number;
		roundsToBreak?: number; // overrides the wear formula
		muzzleLateral?: number[]; // multi barrel: studs left/right of the crosshair ray
		baseSpreadAngle?: number; // degrees, per barrel
	};
	shove: PlayerAttackData; // reuses your existing type
	defaultArms: Record<PlayerGunMove, Hand>;
	animationsRight: GunHandAnims;
	animationsLeft: GunHandAnims;
	recoil?: Partial<import("shared/data/items/stats/guns/recoilConfig").RecoilConfig>;
};
