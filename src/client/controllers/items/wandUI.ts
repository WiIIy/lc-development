// Plain instances, so it works whatever UI library the rest of the game uses.
import { Players, ReplicatedStorage, UserInputService } from "@rbxts/services";
import { WandSpawnRequest, NpcCategory, NPC_FOLDERS, defaultVariantOf, NPC_CATEGORIES, NPC_DIFFICULTIES } from "shared/data/items/wandData";
import { BASE_WEAPON_IDS } from "shared/data/npcs/weaponsData";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";


const BG = Color3.fromRGB(22, 22, 26);
const BUTTON = Color3.fromRGB(45, 45, 52);
const SELECTED = Color3.fromRGB(70, 110, 80);
const TEXT = Color3.fromRGB(235, 235, 235);

const state: WandSpawnRequest = {
	category: "enemy",
	model: "",
	reactive: true,
	difficulty: "normal",
	variant: "fists",
};
let openDropdown: string | undefined;
let gui: ScreenGui | undefined;
let menu: Frame | undefined;
let panel: ScrollingFrame | undefined;

function modelsIn(category: NpcCategory): string[] {
	const folder = ReplicatedStorage.FindFirstChild("LCAssets")
		?.FindFirstChild("npcs")
		?.FindFirstChild(NPC_FOLDERS[category]);
	const names = (folder?.GetChildren() ?? []).filter((c) => c.IsA("Model")).map((c) => c.Name);
	names.sort();
	return names;
}

/** keeps the selected model valid, and resets the variant when the model changes */
function ensureModel() {
	const names = modelsIn(state.category);
	if (names.includes(state.model)) return;
	state.model = names[0] ?? "";
	state.variant = defaultVariantOf(state.model);
}

export function getWandSelection(): WandSpawnRequest | undefined {
	ensureModel();
	return state.model === "" ? undefined : { ...state };
}

function screen(): ScreenGui {
	if (gui !== undefined && gui.Parent !== undefined) return gui;
	gui = new Instance("ScreenGui");
	gui.Name = "WandUi";
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 20;
	gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
	return gui;
}

function box(parent: Instance, position: UDim2, size: UDim2): ScrollingFrame {
	const frame = new Instance("ScrollingFrame");
	frame.Position = position;
	frame.Size = size;
	frame.BackgroundTransparency = 1;
	frame.BorderSizePixel = 0;
	frame.ScrollBarThickness = 4;
	frame.CanvasSize = new UDim2();
	frame.AutomaticCanvasSize = Enum.AutomaticSize.Y;
	const layout = new Instance("UIListLayout");
	layout.Padding = new UDim(0, 4);
	layout.SortOrder = Enum.SortOrder.LayoutOrder;
	layout.Parent = frame;
	frame.Parent = parent;
	return frame;
}

function button(parent: GuiObject, text: string, order: number, color: Color3, onClick: () => void) {
	const b = new Instance("TextButton");
	b.Size = new UDim2(1, -6, 0, 30);
	b.LayoutOrder = order;
	b.BackgroundColor3 = color;
	b.BorderSizePixel = 0;
	b.TextColor3 = TEXT;
	b.Font = Enum.Font.Code;
	b.TextSize = 15;
	b.Text = text;
	b.Activated.Connect(onClick);
	b.Parent = parent;
	return b;
}

function dropdown(
	parent: GuiObject,
	id: string,
	label: string,
	value: string,
	options: readonly string[],
	order: number,
	pick: (option: string) => void,
) {
	const open = openDropdown === id;
	button(parent, `${label}: ${value === "" ? "(none)" : value} ${open ? "▲" : "▼"}`, order, BUTTON, () => {
		openDropdown = open ? undefined : id;
		render();
	});
	if (!open) return;
	options.forEach((option, i) => {
		button(parent, option, order + i + 1, option === value ? SELECTED : BG, () => {
			pick(option);
			openDropdown = undefined;
			render();
		});
	});
}

function render() {
	if (menu === undefined) return;
	ensureModel();
	menu.ClearAllChildren();

	// Modal frees the mouse in first person while the menu is up
	const modal = new Instance("TextButton");
	modal.Modal = true;
	modal.Size = new UDim2();
	modal.Text = "";
	modal.Parent = menu;

	const left = box(menu, new UDim2(0, 10, 0, 10), new UDim2(0.4, -15, 1, -20));
	dropdown(left, "category", "Type", state.category, NPC_CATEGORIES, 0, (option) => {
		state.category = option as NpcCategory;
		state.model = "";
	});

	// steps of 100 leave room for each dropdown's options
	const right = box(menu, new UDim2(0.4, 5, 0, 10), new UDim2(0.6, -15, 1, -20));
	dropdown(right, "model", "Entity", state.model, modelsIn(state.category), 0, (option) => {
		state.model = option;
		state.variant = defaultVariantOf(option);
	});
	if (state.category !== "enemy") return;

	button(right, `Reactive: ${state.reactive}`, 100, state.reactive ? SELECTED : BUTTON, () => {
		state.reactive = !state.reactive;
		render();
	});
	dropdown(right, "difficulty", "Difficulty", state.difficulty, NPC_DIFFICULTIES, 200, (option) => {
		state.difficulty = option as WandSpawnRequest["difficulty"];
	});
	dropdown(right, "variant", "Variant", state.variant, BASE_WEAPON_IDS as readonly string[], 300, (option) => {
		state.variant = option;
	});
}

export const isWandMenuOpen = () => menu !== undefined;

export function setWandMenu(open: boolean) {
	if (!open) {
		menu?.Destroy();
		menu = undefined;
		openDropdown = undefined;
		UserInputService.MouseIconEnabled = getMouseIconEnabled();
		return;
	}
	if (menu !== undefined) return;
	menu = new Instance("Frame");
	menu.AnchorPoint = new Vector2(0.5, 0.5);
	menu.Position = UDim2.fromScale(0.5, 0.45);
	menu.Size = UDim2.fromOffset(520, 340);
	menu.BackgroundColor3 = BG;
	menu.BorderSizePixel = 0;
	menu.Active = true;
	menu.Parent = screen();
	UserInputService.MouseIconEnabled = true;
	render();
}

export function showInspect(rows: [string, string][]) {
	if (panel === undefined) {
		panel = box(screen(), new UDim2(0.5, -260, 1, -350), UDim2.fromOffset(520, 240));
		panel.BackgroundColor3 = BG;
		panel.BackgroundTransparency = 0.2;
	}
	let label = panel.FindFirstChildOfClass("TextLabel");
	if (label === undefined) {
		label = new Instance("TextLabel");
		label.Size = new UDim2(1, -8, 0, 0);
		label.AutomaticSize = Enum.AutomaticSize.Y;
		label.BackgroundTransparency = 1;
		label.TextColor3 = TEXT;
		label.Font = Enum.Font.Code;
		label.TextSize = 13;
		label.TextWrapped = true;
		label.TextXAlignment = Enum.TextXAlignment.Left;
		label.Parent = panel;
	}
	label.Text = rows.map(([key, value]) => `${key}: ${value}`).join("\n");
}

export function hideInspect() {
	panel?.Destroy();
	panel = undefined;
}
