import { Players, UserInputService } from "@rbxts/services";

export interface DragGhost {
	destroyGhost(): void;
}

/** Floating icon on top of everything, follows the mouse. Event driven, no per-frame loop. */
export function createDragGhost(icon: string, size = 40): DragGhost {
	const gui = new Instance("ScreenGui");
	gui.Name = "DragGhost";
	gui.IgnoreGuiInset = true; // matches GetMouseLocation()
	gui.DisplayOrder = 1000;
	gui.ResetOnSpawn = false;

	const img = new Instance("ImageLabel");
	img.Image = icon;
	img.BackgroundTransparency = 1;
	img.Active = false;
	img.AnchorPoint = new Vector2(0.5, 0.5);
	img.Size = UDim2.fromOffset(size, size);
	img.Parent = gui;

	const place = () =>
		(img.Position = UDim2.fromOffset(UserInputService.GetMouseLocation().X, UserInputService.GetMouseLocation().Y));
	place();
	gui.Parent = Players.LocalPlayer.FindFirstChildOfClass("PlayerGui");

	const move = UserInputService.InputChanged.Connect((i) => {
		if (i.UserInputType === Enum.UserInputType.MouseMovement) place(); //: Attempted to assign non-method where method was expected.destroy: () => {
	});
	return {
		destroyGhost() {
			move.Disconnect();
			gui.Destroy();
		},
	};
}
