import { Players, UserInputService } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { WALKMAN_TRACKS } from "shared/data/items/walkmanTracks";

const playerGui = () => Players.LocalPlayer.WaitForChild("PlayerGui") as PlayerGui;

function screen(name: string): ScreenGui {
	const gui = new Instance("ScreenGui");
	gui.Name = name;
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 5;
	gui.Parent = playerGui();
	return gui;
}

let bar: { gui: ScreenGui; fill: Frame } | undefined;

/** 0..1 shows the bar, undefined removes it */
export function setChargeBar(value: number | undefined) {
	if (value === undefined) {
		bar?.gui.Destroy();
		bar = undefined;
		return;
	}
	if (bar === undefined) {
		const gui = screen("ThrowCharge");
		const back = new Instance("Frame");
		back.AnchorPoint = new Vector2(0.5, 0.5);
		back.Position = new UDim2(0.5, 0, 0.5, 40);
		back.Size = UDim2.fromOffset(140, 8);
		back.BackgroundColor3 = new Color3(0.1, 0.1, 0.1);
		back.BackgroundTransparency = 0.3;
		back.BorderSizePixel = 0;
		back.Parent = gui;
		const fill = new Instance("Frame");
		fill.BackgroundColor3 = new Color3(1, 1, 1);
		fill.BorderSizePixel = 0;
		fill.Parent = back;
		bar = { gui, fill };
	}
	bar.fill.Size = UDim2.fromScale(value, 1);
}

let menu: ScreenGui | undefined;

export function closeWalkmanMenu() {
	menu?.Destroy();
	menu = undefined;
}

export function toggleWalkmanMenu() {
	if (menu !== undefined) {
		closeWalkmanMenu();
		return;
	}
	const gui = screen("WalkmanMenu");
	menu = gui;
	const panel = new Instance("Frame");
	panel.AnchorPoint = new Vector2(0.5, 0.5);
	panel.Position = UDim2.fromScale(0.5, 0.5);
	panel.Size = UDim2.fromOffset(220, (WALKMAN_TRACKS.size() + 2) * 34);
	panel.BackgroundColor3 = new Color3(0.1, 0.1, 0.1);
	panel.BorderSizePixel = 0;
	panel.Parent = gui;
	new Instance("UIListLayout").Parent = panel;

	const button = (text: string, onClick: () => void) => {
		const b = new Instance("TextButton");
		b.Size = new UDim2(1, 0, 0, 34);
		b.Text = text;
		b.TextColor3 = new Color3(1, 1, 1);
		b.BackgroundColor3 = new Color3(0.18, 0.18, 0.18);
		b.Modal = true; // frees the mouse in first person
		b.Activated.Connect(onClick);
		b.Parent = panel;
	};
	WALKMAN_TRACKS.forEach((track, i) => button(track.name, () => RemoteEvents.walkmanControl.fire("select", i)));
	button("Play / Pause", () => RemoteEvents.walkmanControl.fire("toggle", 0));
	button("Close", closeWalkmanMenu);
	UserInputService.MouseIconEnabled = true;
}
