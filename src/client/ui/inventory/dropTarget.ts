// client/ui/inventory/dropTarget.ts
import { GuiService, Players, UserInputService } from "@rbxts/services";

export function guiUnderMouse(ignore?: GuiObject): GuiObject[] {
	const gui = Players.LocalPlayer.FindFirstChild("PlayerGui") as PlayerGui | undefined;
	if (!gui) return [];
	const m = UserInputService.GetMouseLocation().sub(new Vector2(0, GuiService.GetGuiInset()[0].Y));
	return gui.GetGuiObjectsAtPosition(m.X, m.Y).filter((g) => g !== ignore);
}

export function slotAtMouse(ignore?: GuiObject): string | undefined {
	for (const g of guiUnderMouse(ignore)) {
		const [prefix, id] = g.Name.split("_") as [string, string | undefined];
		if (id === undefined) continue;
		if (
			[
				"HotbarSlot",
				"HotbarItem",
				"BackpackSlot",
				"BackpackItem",
				"OffhandSlot",
				"ChipSlot",
				"ChipItem",
			].includes(prefix)
		)
			return id;
	}
}
export function overSpare(frame: GuiObject): boolean {
	return guiUnderMouse(frame).some(
		(g) => g.Name === "SpareItemsPanel" || g.FindFirstAncestor("SpareItemsPanel") !== undefined,
	);
}
