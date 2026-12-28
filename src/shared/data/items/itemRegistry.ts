//src/shared/data/items/itemRegistry.ts
import { Akimbo } from "shared/skills/gun/akimbo";
import { ALL_FIREARMS, ALL_MELEE_WEAPONS } from "./all";
import { SkillClass } from "./ItemSkillRegistry";
import {
	DEFAULT_THROW_DAMAGE,
	registerGeneratedThrowables,
	THROW_CONFIG,
	THROWABLE_STATS,
	ThrowStats,
} from "./playerStats/throwable";
import assets from "shared/assets";
import { ReplicatedStorage } from "@rbxts/services";

export type HandRequirement =
	| "OneHanded" // Default: works normally in 1 arm
	| "OneHandedPenalty" // Works in 1 arm with heavy recoil/swing penalty
	| "TwoHandedRequired" // Requires 2 healthy arms
	| "NoHandsAllowed"; // Can be carried via mouth/chin if armless

export interface RawItemConfig {
	displayName?: string;
	handRequirement?: HandRequirement; // Defaults to "OneHanded"
	canBeDualWielded?: boolean; // Defaults to false
	canBeCrutch?: boolean; // Defaults to false
	isChip?: boolean; // Defaults to false
	hasWear?: boolean;
	hasFuel?: boolean;
	canOverheat?: boolean;
}

export interface ItemMetadata {
	id: string;
	displayName: string;
	handRequirement: HandRequirement;
	canBeDualWielded: boolean;
	canBeCrutch: boolean;
	isChip: boolean;
	hasWear: boolean;
	hasFuel: boolean;
	canOverheat: boolean;
}

export const isTwoHanded = (n: string | undefined) =>
	n !== undefined && ITEM_METADATA[n]?.handRequirement === "TwoHandedRequired";

/** Could this item be the MAIN item given what's in the offhand slot? */
export function canBeMain(
	item: string | undefined,
	offName: string | undefined,
	crutchHand: Hand | undefined,
): boolean {
	if (!isTwoHanded(item)) return true;
	return getOffhandRole(item, offName, crutchHand) === "None" && (offName === undefined || offName === "");
}

const RAW_ITEMS: Record<string, RawItemConfig> = {
	// Most items only need minimal config
	Bandage: {},
	Knife: { canBeDualWielded: true },
	Hammer: { canBeDualWielded: true },

	// Exceptions stand out immediately
	Vag73: { displayName: "Gerasimenko Vag73", canBeDualWielded: true },
	M10: { displayName: "HAL M10", handRequirement: "OneHanded", canBeDualWielded: true },
	R50: { displayName: "H&J R50", handRequirement: "TwoHandedRequired", canBeCrutch: true },
	Serpent: { displayName: "Gilboa Snake", handRequirement: "TwoHandedRequired", canBeCrutch: true },
	A300: { handRequirement: "TwoHandedRequired", canBeCrutch: true },

	Fireaxe: { handRequirement: "OneHandedPenalty", canBeCrutch: true },
	Sledgehammer: { canBeCrutch: true, handRequirement: "TwoHandedRequired" },
	Teeth: { handRequirement: "TwoHandedRequired" },
	ArmImplant: { displayName: "Prosthetic Arm", handRequirement: "NoHandsAllowed" },

	Molotov: { canBeDualWielded: true },
	Lighter: { canBeDualWielded: true, hasFuel: true, hasWear: false },
	Walkman: { canBeDualWielded: true },

	igw: { isChip: true },
	stag: { isChip: true },
	cure: { isChip: true },
	en: { isChip: true },
	coll: { isChip: true },
	pav: { isChip: true },

	Jerrycan: { hasFuel: true },
	Chainsaw: { hasFuel: true, canOverheat: true },
	Rat: { handRequirement: "OneHanded", canBeDualWielded: true },

	Tablet: { handRequirement: "OneHanded", canBeDualWielded: false },
};

// Resolved registry with guaranteed defaults
export const ITEM_METADATA: Record<string, ItemMetadata> = {};

function kindOf(name: string): Kind {
	if (ALL_FIREARMS.includes(name)) return "Gun";
	if ((ALL_MELEE_WEAPONS as readonly string[]).includes(name)) return "Melee";
	return "Other";
}

for (const [id, raw] of pairs(RAW_ITEMS)) {
	const handReq = raw.handRequirement ?? "OneHanded";
	ITEM_METADATA[id] = {
		id,
		displayName: raw.displayName ?? id,
		handRequirement: raw.handRequirement ?? "OneHanded",
		canBeDualWielded: raw.canBeDualWielded ?? false,
		canBeCrutch: raw.canBeCrutch ?? false,
		isChip: raw.isChip ?? false,
		hasWear: raw.hasWear ?? (kindOf(id) !== "Other" && id !== "Fists"),
		hasFuel: raw.hasFuel ?? false,
		canOverheat: raw.canOverheat ?? false,
	};
}

/** Can this item be placed in the offhand slot at all? */
export function canGoOffhand(name: string): boolean {
	const m = ITEM_METADATA[name];
	return m !== undefined && (m.canBeDualWielded || m.canBeCrutch);
}

/** crutchHand is defined only when a leg is broken, the offhand item can be a crutch, and that arm works */
export function getOffhandRole(
	main: string | undefined,
	off: string | undefined,
	crutchHand: Hand | undefined,
): OffhandRole {
	if (off === undefined || off === "") return "None";
	const o = ITEM_METADATA[off];
	if (o === undefined) return "None";

	const hasMain = main !== undefined && main !== "" && main !== "fists";
	const m = hasMain ? ITEM_METADATA[main!] : undefined;

	if (m?.handRequirement === "TwoHandedRequired") return "None"; // no free hand
	if (crutchHand !== undefined && o.canBeCrutch) return "Crutch"; // beats akimbo, the arm is taken
	if (o.canBeDualWielded && (!hasMain || m === undefined || m.canBeDualWielded)) return "Akimbo";
	// if (!hasMain && o.canBeDualWielded) return "Akimbo"; // item in the offhand, main hand empty
	return "None";
}

const isBare = (n: string | undefined) => n === undefined || n === "" || n === "fists";

export function getLoadoutMode(main: string | undefined, off: string | undefined, role: OffhandRole): LoadoutMode {
	if (role === "Crutch") return "Crutch";
	if (role !== "Akimbo") return "Single";
	const a = kindOf(main ?? ""),
		b = kindOf(off ?? "");
	if (isBare(main)) return b === "Gun" ? "FistsGun" : b === "Other" ? "UtilFists" : "Single";
	if (a === "Gun" && b === "Gun") return "GunGun";
	if (a === "Melee" && b === "Melee") return "MeleeMelee";
	if (a === "Other" && b === "Other") return "UtilUtil";
	if (a === "Other" || b === "Other") return (a === "Other" ? b : a) === "Gun" ? "UtilGun" : "UtilMelee";
	return "GunMelee";
}

export type OffhandRoleName = "None" | "Crutch" | "Akimbo";

/** Skills ADDED by the offhand role. Crutch needs none for now (it is pure animation).
 *  Replace the empty Akimbo list with [Akimbo] once that skill class exists. */
const OFFHAND_ROLE_SKILLS: Record<OffhandRoleName, SkillClass[]> = {
	None: [],
	Crutch: [],
	Akimbo: [Akimbo],
};

export function getOffhandSkills(role: OffhandRoleName): SkillClass[] {
	return OFFHAND_ROLE_SKILLS[role];
}

export function canBeCrutch(name: string): boolean {
	return ITEM_METADATA[name]?.canBeCrutch === true;
}

export const isChip = (n: string) => ITEM_METADATA[n]?.isChip === true;

const isOneHanded = (n: string) => (ITEM_METADATA[n]?.handRequirement ?? "OneHanded") === "OneHanded";
registerGeneratedThrowables(
	[...ALL_FIREARMS, ...(ALL_MELEE_WEAPONS as readonly string[])].filter(
		(n) => n !== "Fists" && (isOneHanded(n) || THROW_CONFIG[n]?.throwable === true),
	),
);
