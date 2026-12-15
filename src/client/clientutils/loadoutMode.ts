//src/client/clientutils/loadoutMode.ts
import { Players } from "@rbxts/services";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { getLoadoutMode } from "shared/data/items/itemRegistry";
import { HELD_HAND_ATTRIBUTE } from "shared/data/items/weldItems";

export function getMode(): LoadoutMode {
	const char = Players.LocalPlayer.Character;
	const role = (char?.GetAttribute("OffhandRole") as OffhandRole | undefined) ?? "None";
	return getLoadoutMode(
		InventoryStore.getHotbarItemName(),
		char?.GetAttribute("OffhandItem") as string | undefined,
		role,
	);
}

export function getHandItems(): { left?: string; right?: string } {
	const char = Players.LocalPlayer.Character;
	const mainHand = (char?.GetAttribute(HELD_HAND_ATTRIBUTE) as Hand | undefined) ?? "Right";
	const main = InventoryStore.getHotbarItemName();
	const offAttr = char?.GetAttribute("OffhandItem");
	const off =
		char?.GetAttribute("OffhandRole") === "Akimbo" && typeIs(offAttr, "string") && offAttr !== ""
			? offAttr
			: undefined;
	return mainHand === "Left" ? { left: main, right: off } : { left: off, right: main };
}
