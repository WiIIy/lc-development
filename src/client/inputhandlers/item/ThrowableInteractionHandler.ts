//src/client/inputhandlers/item/ThrowableInteractionHandler.ts
import { Character } from "@rbxts/wcs";
import { RemoteEvents } from "client/network";
import { markLighterToggle, pressThrow } from "client/clientutils/items/throwController";
import { toggleWalkmanMenu } from "client/clientutils/items/throwUi";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { Action } from "shared/data/profile/defaultKeybinds";

export const ThrowableHandlers: Partial<
	Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
	[Action.ThrowItem]: (char, _input, active) => {
		if (active) pressThrow(char, true); // release is handled in InputController
	},

	[Action.ItemUse]: (_char, _input, active) => {
		if (!active) return;
		const held = InventoryStore.getHotbarItemName();
		if (held === "Walkman") toggleWalkmanMenu(false);
		else {
			if (held === "Lighter") markLighterToggle();
			RemoteEvents.itemUse.fire(false);
		}
	},
};
