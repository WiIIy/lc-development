//src/shared/data/items/all.ts
export const PICKUPABLE_PROPS = ["Cup", "Bottle1", "Waterbottle", "Propane", "Extingusher"];

export const HIGHLIGHT_ONLY_PROPS = ["Door", "DoorTemplate", "Vent", "VentOpening", "OpenSlightHitbox", "OpenHitbox"];

export const ALL_PROPS = [...PICKUPABLE_PROPS, ...HIGHLIGHT_ONLY_PROPS];

export const ALL_STACKABLE_ITEMS = ["Detonator"]; //knife isnt stackable, but throwing knives are, molotovs arent stackable

export const ALL_SCRAPS = ["Duct Tape"];

//-- MELEE ---------------------------------------------------------------------

export const ALL_MELEE_WEAPONS = [
	"Fists",
	"Fireaxe",
	"Baseballbat",
	"Knife",
	"Sledgehammer",
	"Gauntlet",
	"Claw",
	"Katana",
	"Hammer",
	"Lobotomizer",
	"Teeth", //teeth the chainsaw has melee behaviors so its registered here too, maybe extend chainsaw class from basemelee? hm
	"BallisticShield",
	"ComicallyHugeKnife",
	"Bonesaw",
] as const;

//-- MEDICAL ---------------------------------------------------------------------
export const ALL_SERUMS = ["15", "Abx", "Cs", "Cyn", "G", "Hcl", "Stem", "Tar", "Tpn"];

export const ALL_MEDICAL_ITEMS = [
	"IFAK",
	"Bandage",
	"Gauze",
	"Tourniquet",
	"Epi",
	"Magnesium",
	"Splint",
	...ALL_SERUMS,
];

export const ALL_CHIPS = ["igw", "stag", "cure", "en", "coll", "pav"];
export const AMMO_ITEM_NAMES = [
	".45",
	"5.56",
	"7.62",
	".50 BMG",
	"DragonsBreath",
	"Flechette",
	"Buckshot",
	"Birdshot",
	"Beanbag",
];
export const AMMO_BY_ITEM: Record<string, AmmoType> = {
	".45": "45",
	"5.56": "5.56",
	"7.62": "7.62",
	".50 BMG": ".50",
	DragonsBreath: "dragon",
	Flechette: "flechette",
	Buckshot: "buck",
	Birdshot: "bird",
	Beanbag: "beanbag",
};
export const CHIP_SLOT = "C1";
export const CHIP_SLOT_NUMBERS = [CHIP_SLOT];

//-- GUN ---------------------------------------------------------------------
export const ALL_PISTOLS = ["Vag73", "Silenced Pistol", "Taurus", "Flare"];
export const ALL_SMGS = ["M10"];
export const ALL_RIFLES = ["Serpent"];
export const ALL_SHOTGUNS = ["A300"];
export const ALL_SNIPERS = ["R50"];
export const ALL_FIREARMS = ["Pistol", ...ALL_PISTOLS, ...ALL_SMGS, ...ALL_SHOTGUNS, ...ALL_RIFLES, ...ALL_SNIPERS];

//-- THROWABLE ---------------------------------------------------------------------
export const EMBEDDED_THROWABLES = ["Knife", "Kabar", "Detonator"]; //fixed trajectory weight and length
export const NONEMBEDDED_THROWABLES = ["Rat", "Grenade", "Brick", "Snowball", "Tablet"];
export const ALL_THROWABLES = [...EMBEDDED_THROWABLES, ...NONEMBEDDED_THROWABLES];

//-- MISC ---------------------------------------------------------------------
export const WALKMAN = ["Walkman"];
export const DRONE_ITEM = ["Drone"]; //stored here so it gets highlighted and you can pick it up
export const CHAINSAW = ["Chainsaw"];
export const MOLOTOV = ["Molotov"];
export const FLASHLIGHT = ["Flashlight"];
export const JERRYCAN = ["Jerrycan"];
export const LIGHTER = ["Lighter"];
export const ANTLER = ["Antler"];
export const TABLET = ["Tablet"];
export const WAND = ["Wand"];
export const DRONE = ["Droneremote"]; //the droneremote is the main functionality item thats welded to the right arm/main. the drone wll be welded to the left arm in the drone skill

export const ALL_MISC_ITEM = [
	...CHAINSAW,
	...MOLOTOV,
	...JERRYCAN,
	...FLASHLIGHT,
	...LIGHTER,
	...WALKMAN,
	...DRONE,
	...DRONE_ITEM,
	...ANTLER,
	...ALL_CHIPS,
	...AMMO_ITEM_NAMES,
	...TABLET,
	...WAND,
];

//-- MISC ---------------------------------------------------------------------
export const ALL_FOODS = ["Sandwich"];

//-- ALL ---------------------------------------------
export const ALL_ITEMS = [
	...ALL_THROWABLES,
	...ALL_MELEE_WEAPONS,
	...ALL_FIREARMS,
	...ALL_MISC_ITEM,
	...ALL_MEDICAL_ITEMS,
	...ALL_SCRAPS,
	...ALL_FOODS,
];

export type MeleeWeapons = (typeof ALL_MELEE_WEAPONS)[number];
export const EMPTY_ITEM_NAME = "";

export const HOTBAR_SLOT_NUMBERS = ["H1", "H2", "H3", "H4", "H5", "H6", "H7"];
export const BACKPACK_SLOT_NUMBERS = ["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8"];
export const VALID_HOTBAR_SLOTS = ["1", "2", "3", "4", "5", "6", "7"];
export const KEYCODE_LIST = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"];

export const OFFHAND_SLOT = "O1";
export const OFFHAND_SLOT_NUMBERS = [OFFHAND_SLOT];

export const ItemAliases: Record<string, string> = {
	"H&J R50": "R50",
	"Gerasimenko ВАГ-73": "Vag73",
	"HAL M10": "M10",
	"Breach Shotgun": "Breach",
	"Conjuring Wand": "Wand",
	// You can map the rest of your dossier items here!
	// "Mesin K.O.": "Fists",
};

const displayNames: Record<string, string> = {};
for (const [alias, internal] of pairs(ItemAliases)) displayNames[internal as string] = alias as string;

export const getDisplayName = (name: string) => displayNames[name] ?? name;
