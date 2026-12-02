//src/server/services/AccessoryService.ts
import { Service } from "@flamework/core";
import { RemoteEvents } from "server/network";
import { EMPTY_ITEM_NAME } from "shared/data/items/all";
import { AccessoryNames } from "shared/data/items/accessories/allaccessories";
import { giveCharacterAccessory } from "shared/utils/visual/giveCharacterAccessory";
// import {
// 	AccessoryAssets,
// 	AccessoryAddingCallBack,
// 	ItemAccessoryContainer,
// } from "shared/data/items/accessories/accessoryCode";

/**
 * Everything about accessories on the character / viewmodel.
 * Has NO service dependencies (leaf of the graph), so anything may inject it safely.
 */
@Service({})
export class AccessoryService {
	/** Shows/hides accessories for items the player carries but is not currently holding. */
	public syncItemAccessories(player: Player, inventory: ItemData[], equippedItemName: string) {
		const character = player.Character;
		if (!character) return;

		// 1. Calculate the total count of each item in the player's inventory
		const itemCounts = new Map<string, number>();
		for (const item of inventory) {
			if (item.name && item.name !== EMPTY_ITEM_NAME) {
				itemCounts.set(item.name, (itemCounts.get(item.name) ?? 0) + 1);
			}
		}

		// 2. Subtract the currently equipped item
		if (equippedItemName && equippedItemName !== EMPTY_ITEM_NAME) {
			const currentCount = itemCounts.get(equippedItemName) ?? 0;
			if (currentCount > 0) {
				itemCounts.set(equippedItemName, currentCount - 1);
			}
		}

		// 3. Evaluate and apply/remove accessories dynamically
		// for (const acc of ItemAccessoryContainer.GetChildren()) {
		// 	if (!acc.IsA("Accessory")) continue;

		// 	const itemName = acc.Name;
		// 	const shouldHaveAccessory = (itemCounts.get(itemName) ?? 0) > 0;

		// 	// Strictly search for an Accessory to ignore lingering weapon models
		// 	const existingAccessory = character
		// 		.GetChildren()
		// 		.find((child) => child.Name === itemName && child.IsA("Accessory")) as Accessory | undefined;

		// 	if (shouldHaveAccessory && !existingAccessory) {
		// 		// Always clone the accessory so the original stays in ReplicatedStorage
		// 		giveCharacterAccessory(character, acc.Clone() as Accessory);
		// 	} else if (!shouldHaveAccessory && existingAccessory) {
		// 		existingAccessory.Destroy();
		// 	}
		// }
	}

	/** Tells the client to remove accessories from the viewmodel. */
	public deleteViewmodelAccessories(player: Player) {
		RemoteEvents.deleteAccessoriesFromPlayerViewmodel(player);
	}

	// Destroys game-assigned accessories without touching base Roblox avatar accessories
	// public clearGameAccessories(player: Player) {
	// 	const character = player.Character;
	// 	if (!character) return;

	// 	const gameAccessoryNames = new Set<string>(); // Collect the exact names of all custom assets
	// 	// eslint-disable-next-line roblox-ts/no-array-pairs
	// 	for (const [_, asset] of pairs(AccessoryAssets)) {
	// 		if (asset) gameAccessoryNames.add((asset as { Name: string }).Name);
	// 	}

	// 	character.GetChildren().forEach((child) => {
	// 		// Iterate through the character and destroy matching accessories
	// 		if (child.IsA("Accessory") && gameAccessoryNames.has(child.Name)) {
	// 			child.Destroy();
	// 		}
	// 	});
	// }

	// Takes skill array and calls skill equipping callbacks
	// public equipAccessories(player: Player, SkillList: string[]) {
	// 	const character = player.Character;
	// 	if (!character) return;

	// 	SkillList.forEach((skillName) => {
	// 		const internalName = AccessoryNames[skillName];
	// 		// print(skillName, internalName);
	// 		if (!internalName) return; // If the skill isn't mapped to an accessory, safely skip it.

	// 		// Resolve the exact key using the internal name mapped above
	// 		const callback = AccessoryAddingCallBack[internalName];

	// 		if (callback) {
	// 			task.spawn(() => callback(player)); // Run in separate thread
	// 		}
	// 	});
	// }
}
