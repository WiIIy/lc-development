//src/client/clientutils/loadoutMode.ts
import { Players } from "@rbxts/services";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { getLoadoutMode } from "shared/data/items/itemRegistry";

export function getMode(): LoadoutMode {
	const char = Players.LocalPlayer.Character;
	const role = (char?.GetAttribute("OffhandRole") as OffhandRole | undefined) ?? "None";
	return getLoadoutMode(
		InventoryStore.getHotbarItemName(),
		char?.GetAttribute("OffhandItem") as string | undefined,
		role,
	);
}
