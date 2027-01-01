// src/shared/data/skills/hookConfig.ts
import assets from "shared/assets";

export type PullBehavior = "full" | "nudge" | "anchor"; // to you / a few studs / you to it

export const HOOK = {
	GrapplingHook: {
		range: 300,
		cooldown: 0.35,
		fireDelay: 0,
		travelTime: (d: number) => math.max(0.05, (d - 8) / 120), // bigger divisor = faster hook. 50 studs ~0.35s
		targetSpeed: 16,
		selfSpeed: 45,
	},
	Harpoon: {
		range: 120,
		cooldown: 0.5,
		fireDelay: 0,
		travelTime: (d: number) => math.max(0.05, d / 400), // 50 studs ~0.13s, 120 studs 0.3s
		returnRatio: 1, // reel time = send time x this. Keep at 0.5 or more
		minReturn: 0.2, // so close pulls are still visible
		returnEasing: Enum.EasingDirection.Out, // cubic. In = starts slow, then yanks
		targetSpeed: 120, // npcs and ragdolls
		selfSpeed: 140,
		animation: {
			send: assets["anims/character/skill/hook/hookSend.rbxm"],
			hold: assets["anims/character/skill/hook/hookHold.rbxm"],
			grab: assets["anims/character/skill/hook/hookGrab.rbxm"],
		},
	},
};

export const NUDGE_STUDS = 6;
export const STOP_DISTANCE = 4;
export const UNHOOK_BOOST = 40;

/** Items and props. Anything not listed is "nudge". */
const FULL_ITEM_PULL = [
	"Knife",
	"Hammer",
	"Baseballbat",
	"Fireaxe",
	"Sledgehammer",
	"Bonesaw",

	"Molotov",
	"Lighter",
	"Flare",

	"Walkman",
	"Rat",
	"Tablet",
	"Snowball",

	"Vag73",
	"Taurus",
	"M10",

	"Bandage",
	"IFAK",
	"Epi",
	"Tourniquet",
	"Bandage",
	"Magnesium",
	"Gauze",
	"Splint",
	"Sandwich",
];
const ANCHOR_ITEM_PULL: string[] = [
	"Stool",
	"StoolCushion",
	"MetalChair",
	"DoubleArmchair",
	"ArmChair",
	"StoolCushion",
	"PlasticChair",
	"WoodChair",
];
const NUDGE_ITEM_PULL: string[] = []; // optional, unlisted items are nudged anyway

/** Items and props. Anything not listed is "nudge". */
export const ITEM_PULL: Record<string, PullBehavior> = {};

const addPull = (names: string[], behavior: PullBehavior) => {
	for (const name of names) ITEM_PULL[name] = behavior;
};
addPull(FULL_ITEM_PULL, "full");
addPull(ANCHOR_ITEM_PULL, "anchor");
addPull(NUDGE_ITEM_PULL, "nudge");
