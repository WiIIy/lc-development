import { ALL_ITEMS } from "./all";

export const PLACEHOLDER_BLTH_ICON = "rbxassetid://140024170331628";

const EXPLICIT_ITEM_ICONS: Readonly<Record<string, string>> = {
	Fireaxe: "rbxassetid://130034847070965",
	Baseballbat: "rbxassetid://83592938464602",
	Grenade: PLACEHOLDER_BLTH_ICON,
	Rock: PLACEHOLDER_BLTH_ICON,
	Rat: "rbxassetid://73835589210699",
	Knife: "rbxassetid://132502809970128",
	Vag73: "rbxassetid://125192483140507",
	M10: "rbxassetid://125105281573194",
	Claw: "rbxassetid://92013585204915",
	Kabar: "rbxassetid://81853278782316",
	Lobotomizer: "rbxassetid://89029682972207",
	Sledgehammer: "rbxassetid://98319527504198",
	Jesus: "rbxassetid://132741196386036",
	Serpent: "rbxassetid://100594793965600",
	R50: "rbxassetid://78984467055099",
	Teeth: "rbxassetid://102500790728462",
	Taurus: PLACEHOLDER_BLTH_ICON,
	Molotov: "rbxassetid://130363469964268",
	Jerrycan: "rbxassetid://113750517220918",
	Flashlight: "rbxassetid://94127224942462",
	Lighter: "rbxassetid://84289833548940",
	Walkman: PLACEHOLDER_BLTH_ICON,
	Droneremote: "rbxassetid://76352217384662",
	Antler: PLACEHOLDER_BLTH_ICON,

	Hammer: PLACEHOLDER_BLTH_ICON,

	// NO MODELS YET
	Gauntlet: "rbxassetid://88661322005904",
	Detonator: PLACEHOLDER_BLTH_ICON,
	Breach: PLACEHOLDER_BLTH_ICON,
};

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

export const ITEM_ICON_MAP = createItemIconMap(ALL_ITEMS, EXPLICIT_ITEM_ICONS, PLACEHOLDER_BLTH_ICON);
