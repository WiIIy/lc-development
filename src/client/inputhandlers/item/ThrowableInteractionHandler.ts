import { Character } from "@rbxts/wcs";
import { RemoteEvents } from "client/network";
import { pressThrow } from "client/clientutils/items/throwController";
import { toggleWalkmanMenu } from "client/clientutils/items/throwUi";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { Action } from "shared/data/profile/defaultKeybinds";

export const ThrowableHandlers: Partial<
	Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
	[Action.ThrowItem]: (char, _input, active) => {
		if (active) pressThrow(char); // release is handled in InputController
	},

	[Action.ItemUse]: (_char, _input, active) => {
		if (!active) return;
		if (InventoryStore.getHotbarItemName() === "Walkman") toggleWalkmanMenu();
		else RemoteEvents.itemUse.fire(); // lighter on/off, or light a molotov
	},
};
