import assets from "shared/assets";
import { ALL_ITEMS } from "./all";
import { isLimbItemName } from "../medical/amputationData";

export const PLACEHOLDER_BLTH_ICON = "rbxassetid://140024170331628";

const EXPLICIT_ITEM_ICONS: Readonly<Record<string, string>> = {
	Fireaxe: "rbxassetid://130034847070965",
	Baseballbat: "rbxassetid://83592938464602",
	Grenade: PLACEHOLDER_BLTH_ICON,
	Rock: PLACEHOLDER_BLTH_ICON,
	Rat: "rbxassetid://73835589210699",
	Knife: "rbxassetid://132502809970128",
	Hammer: PLACEHOLDER_BLTH_ICON,

	Claw: "rbxassetid://92013585204915",
	Kabar: "rbxassetid://81853278782316",
	Lobotomizer: "rbxassetid://89029682972207",
	Sledgehammer: "rbxassetid://98319527504198",
	Katana: "rbxassetid://132741196386036",

	Teeth: "rbxassetid://102500790728462",

	Molotov: "rbxassetid://130363469964268",
	Jerrycan: "rbxassetid://113750517220918",
	Flashlight: "rbxassetid://94127224942462",
	Lighter: "rbxassetid://84289833548940",

	Droneremote: "rbxassetid://76352217384662",
	Antler: PLACEHOLDER_BLTH_ICON,

	Snowball: assets["img/icons/throwable/snowball.png"],
	Walkman: assets["img/icons/throwable/walkman.png"],
	Brick: assets["img/icons/throwable/brick.png"],

	Vag73: "rbxassetid://125192483140507",
	M10: "rbxassetid://125105281573194",
	Serpent: "rbxassetid://100594793965600",
	R50: "rbxassetid://78984467055099",
	Taurus: PLACEHOLDER_BLTH_ICON,
	A300: assets["img/icons/gun/a300.png"],

	// NO MODELS YET
	Gauntlet: "rbxassetid://88661322005904",
	Detonator: PLACEHOLDER_BLTH_ICON,
	Breach: PLACEHOLDER_BLTH_ICON,

	//Medical
	Tourniquet: assets["img/icons/medical/tourniquet.png"],
	Bandage: assets["img/icons/medical/bandage.png"],
	Splint: assets["img/icons/medical/splint.png"],
	Bonesaw: assets["img/icons/medical/bonesaw.png"],
	Suture: assets["img/icons/medical/suture.png"],
	Pincers: assets["img/icons/medical/pincer.png"],
	IFAK: assets["img/icons/medical/ifak.png"],

	Cs: assets["img/icons/medical/ampoule.png"],
	Stem: assets["img/icons/medical/ampoule.png"],
	Hcl: assets["img/icons/medical/ampoule.png"],
	Tar: assets["img/icons/medical/ampoule.png"],
	15: assets["img/icons/medical/ampoule.png"],
	Abx: assets["img/icons/medical/ampoule.png"],
	Tpn: assets["img/icons/medical/ampoule.png"],
	Cyn: assets["img/icons/medical/ampoule.png"],
	G: assets["img/icons/medical/ampoule.png"],

	//chips
	coll: assets["img/icons/chips/coll.png"],
	pav: assets["img/icons/chips/pav.png"],
	cure: assets["img/icons/chips/cure.png"],
	igw: assets["img/icons/chips/igw.png"],
	stag: assets["img/icons/chips/stag.png"],
	en: assets["img/icons/chips/en.png"],

	//Food
	sandwich: assets["img/icons/food/sandwich.png"],
};

export const DEBUFF_ICONS: Readonly<Record<string, string>> = {
	Bleeding: "rbxassetid://103603483427971",
	Fracture: "rbxassetid://138707887229931",
	Blindness: assets["img/icons/debuff/blindness.png"],
	SeeingThings: "rbxassetid://94205999656746",

	Vegetative: assets["img/icons/debuff/vegetative.png"],
	Bullet: assets["img/icons/debuff/bullet.png"],
	ProfuseBleeding: assets["img/icons/debuff/profuse_grey.png"], //need to give this red as an imagecolor since it is greyed out. how?
	Shrapnel: assets["img/icons/debuff/shrapnel.png"],
	Laceration: assets["img/icons/debuff/laceration.png"],
};

export const BUFF_ICONS: Readonly<Record<string, string>> = {
	// add buffs here
};

export const STATUS_BACKGROUNDS = {
	debuff: "rbxassetid://88850639803220",
	buff: "rbxassetid://88850639803220", //todo change
	default: "rbxassetid://88850639803220", //todo change,
} as const;

export function getStatusEffectIcon(id: string, kind?: "buff" | "debuff"): string {
	if (kind === "buff") return BUFF_ICONS[id] ?? DEBUFF_ICONS[id] ?? PLACEHOLDER_BLTH_ICON;
	if (kind === "debuff") return DEBUFF_ICONS[id] ?? BUFF_ICONS[id] ?? PLACEHOLDER_BLTH_ICON;
	return DEBUFF_ICONS[id] ?? BUFF_ICONS[id] ?? PLACEHOLDER_BLTH_ICON;
}

export const DEBUFF_ICON_COLORS: Readonly<Record<string, Color3>> = {
	ProfuseBleeding: Color3.fromRGB(200, 40, 40), // the icon is greyscale
};
const DEFAULT_ICON_COLOR = new Color3(1, 1, 1);

function createItemIconMap(
	items: readonly string[],
	overrides: Readonly<Record<string, string>>,
	fallbackIcon: string,
): Readonly<Record<string, string>> {
	const map: Record<string, string> = {};

	for (const item of items) {
		map[item] = fallbackIcon;
	}

	return {
		...map,
		...overrides,
	};
}

export const getStatusEffectIconColor = (id: string): Color3 => DEBUFF_ICON_COLORS[id] ?? new Color3(1, 1, 1);

export const ITEM_ICON_MAP = createItemIconMap(ALL_ITEMS, EXPLICIT_ITEM_ICONS, PLACEHOLDER_BLTH_ICON);

const LIMB_ICONS = {
	arm: assets["img/icons/medical/limb.png"],
	leg: assets["img/icons/medical/limb.png"],
};

export function getItemIcon(name: string): string {
	if (isLimbItemName(name)) {
		const [leg] = name.find("Leg (", 1, true);
		return leg !== undefined ? LIMB_ICONS.leg : LIMB_ICONS.arm;
	}
	return ITEM_ICON_MAP[name] ?? "";
}
