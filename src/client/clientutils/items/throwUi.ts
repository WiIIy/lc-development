import { Players, RunService, UserInputService } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { WALKMAN_TRACKS } from "shared/data/items/walkmanTracks";

let menu: { gui: ScreenGui; offhand: boolean; conn: RBXScriptConnection } | undefined;
export const walkmanMenuHand = () => menu?.offhand;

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

function findSound(offhand: boolean): Sound | undefined {
	const character = Players.LocalPlayer.Character;
	const name = character?.GetAttribute(offhand ? "WalkmanOff" : "WalkmanMain");
	if (!typeIs(name, "string")) return undefined;
	return character?.FindFirstChild("HumanoidRootPart")?.FindFirstChild(name) as Sound | undefined;
}

const getSpeed = (sound: Sound | undefined) => {
	const s = sound?.PlaybackSpeed ?? 1;
	return s > 0 ? s : 1;
};

const fmt = (t: number) => string.format("%d:%02d", math.floor(t / 60), math.floor(t % 60));

export function closeWalkmanMenu() {
	menu?.conn.Disconnect();
	menu?.gui.Destroy();
	menu = undefined;
}

export function toggleWalkmanMenu(offhand: boolean) {
	if (menu !== undefined) {
		closeWalkmanMenu();
		return;
	}
	const gui = screen("WalkmanMenu");
	const panel = new Instance("Frame");
	panel.AnchorPoint = new Vector2(0.5, 0.5);
	panel.Position = UDim2.fromScale(0.5, 0.5);
	panel.Size = UDim2.fromOffset(240, (WALKMAN_TRACKS.size() + 4) * 34);
	panel.BackgroundColor3 = new Color3(0.1, 0.1, 0.1);
	panel.BorderSizePixel = 0;
	panel.Parent = gui;
	const layout = new Instance("UIListLayout");
	layout.SortOrder = Enum.SortOrder.LayoutOrder;
	layout.Parent = panel;

	let order = 0;
	const button = (text: string, onClick: () => void) => {
		const b = new Instance("TextButton");
		b.Size = new UDim2(1, 0, 0, 34);
		b.Text = text;
		b.TextColor3 = new Color3(1, 1, 1);
		b.BackgroundColor3 = new Color3(0.18, 0.18, 0.18);
		b.Modal = true; // frees the mouse in first person
		b.LayoutOrder = order++;
		b.Activated.Connect(onClick);
		b.Parent = panel;
		return b;
	};
	WALKMAN_TRACKS.forEach((track, i) =>
		button(track.name, () => RemoteEvents.walkmanControl.fire("select", i, offhand)),
	);
	button("Play / Pause", () => RemoteEvents.walkmanControl.fire("toggle", 0, offhand));
	const Repeat = button("Repeat: OFF", () => RemoteEvents.walkmanControl.fire("repeat", 0, offhand));

	const bar = button("", () => {
		const sound = findSound(offhand);
		if (sound === undefined || sound.TimeLength <= 0) return;
		const x = UserInputService.GetMouseLocation().X;
		const ratio = math.clamp((x - bar.AbsolutePosition.X) / bar.AbsoluteSize.X, 0, 1);
		RemoteEvents.walkmanControl.fire("seek", ratio * sound.TimeLength, offhand);
	});
	bar.AutoButtonColor = false;
	bar.BackgroundColor3 = new Color3(0.28, 0.28, 0.28);
	const fill = new Instance("Frame");
	fill.BackgroundColor3 = new Color3(0.8, 0.8, 0.8);
	fill.BorderSizePixel = 0;
	fill.Size = UDim2.fromScale(0, 1);
	fill.Parent = bar;
	const label = new Instance("TextLabel");
	label.BackgroundTransparency = 1;
	label.Size = UDim2.fromScale(1, 1);
	label.TextColor3 = new Color3(1, 1, 1);
	label.ZIndex = 2;
	label.Parent = bar;

	button("Close", closeWalkmanMenu);

	const conn = RunService.RenderStepped.Connect(() => {
		const sound = findSound(offhand);
		const speed = getSpeed(sound);
		const rawLen = sound?.TimeLength ?? 0;
		const rawPos = sound?.TimePosition ?? 0;

		const len = rawLen / speed;
		const pos = rawPos / speed;

		fill.Size = UDim2.fromScale(len > 0 ? math.clamp(pos / len, 0, 1) : 0, 1);
		label.Text = `${fmt(pos)} / ${fmt(len)}`;
		Repeat.Text = sound?.Looped === true ? "Repeat: ON" : "Repeat: OFF";
	});
	menu = { gui, offhand, conn };
	UserInputService.MouseIconEnabled = true;
}
