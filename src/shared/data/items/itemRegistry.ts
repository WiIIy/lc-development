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
}

export interface ItemMetadata {
	id: string;
	displayName: string;
	handRequirement: HandRequirement;
	canBeDualWielded: boolean;
	canBeCrutch: boolean;
}

const RAW_ITEMS: Record<string, RawItemConfig> = {
	// Most items only need minimal config
	Bandage: {},
	Knife: { canBeDualWielded: true },
	Hammer: { canBeDualWielded: true },
	Vag73: { displayName: "Gerasimenko Vag73", canBeDualWielded: true },

	// Exceptions stand out immediately
	M10: { displayName: "HAL M10", handRequirement: "OneHandedPenalty", canBeDualWielded: true },
	Fireaxe: { handRequirement: "OneHandedPenalty", canBeCrutch: true },
	R50: { displayName: "H&J R50", handRequirement: "TwoHandedRequired", canBeCrutch: true },
	Teeth: { handRequirement: "TwoHandedRequired" },
	ArmImplant: { displayName: "Prosthetic Arm", handRequirement: "NoHandsAllowed" },
};

// Resolved registry with guaranteed defaults
export const ITEM_METADATA: Record<string, ItemMetadata> = {};

for (const [id, raw] of pairs(RAW_ITEMS)) {
	ITEM_METADATA[id] = {
		id,
		displayName: raw.displayName ?? id,
		handRequirement: raw.handRequirement ?? "OneHanded",
		canBeDualWielded: raw.canBeDualWielded ?? false,
		canBeCrutch: raw.canBeCrutch ?? false,
	};
}
