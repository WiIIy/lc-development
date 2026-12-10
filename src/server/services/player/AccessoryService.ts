//src/server/services/AccessoryService.ts
import { Service } from "@flamework/core";
import { Players, ReplicatedStorage } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import { EMPTY_ITEM_NAME } from "shared/data/items/all";
import { giveCharacterAccessory } from "shared/utils/visual/giveCharacterAccessory";

/**
 * Item name -> accessory names, ONLY for items whose accessories don't match by name.
 * - Items not listed here use the default: one accessory named exactly like the item.
 * - Listing an item here REPLACES the default, so include the plain-name accessory
 *   in the array too if it should still be worn.
 * - A name repeated in the array equips that many copies (e.g. the same accessory twice).
 */
const ITEM_ACCESSORY_OVERRIDES: Record<string, string[]> = {
	Gauntlet: ["GauntletL", "GauntletR"],
	// Fireaxe: ["FireaxeBack"],
};

/** Tag so we only ever touch accessories WE gave, never base Roblox avatar accessories. */
const ITEM_ACCESSORY_ATTRIBUTE = "ItemAccessoryFor";

/**
 * Everything about accessories on the character / viewmodel.
 * Has NO service dependencies (leaf of the graph), so anything may inject it safely.
 */
@Service({})
export class AccessoryService {
	private readonly container = ReplicatedStorage.LCAssets.accessories;

	/** Accessory names an item should show while it is carried but not held. */
	private getAccessoryNamesForItem(itemName: string): string[] {
		return ITEM_ACCESSORY_OVERRIDES[itemName] ?? [itemName];
	}

	/** Finds the template, or undefined when the item simply has no accessory (the common case). */
	private findTemplate(accessoryName: string): Accessory | undefined {
		const found = this.container.FindFirstChild(accessoryName, true); // recursive in case of subfolders
		return found !== undefined && found.IsA("Accessory") ? found : undefined;
	}

	/**
	 * Shows/hides accessories for items the player carries but is not currently holding.
	 * Idempotent: call it as often as you like, it only creates/destroys the difference.
	 */
	public syncItemAccessories(player: Player, inventory: ItemData[], equippedItemName: string) {
		const character = player.Character;
		if (character === undefined) return;

		// this one shows the accessories for entire inventory
		// const itemCounts = new Map<string, number>();
		// for (const item of inventory) {
		// 	if (item.name && item.name !== EMPTY_ITEM_NAME) {
		// 		itemCounts.set(item.name, (itemCounts.get(item.name) ?? 0) + 1);
		// 	}
		// }

		//this one only shows accessories for hotbar accessories
		const itemCounts = new Map<string, number>();
		for (const item of inventory) {
			if (item.slotType !== "Hotbar") continue; // backpack = no accessory
			if (item.name !== undefined && item.name !== EMPTY_ITEM_NAME) {
				itemCounts.set(item.name, (itemCounts.get(item.name) ?? 0) + 1);
			}
		}

		// 2. The held item is in the player's hands, so its accessory disappears.
		//    (Stacks of 2+ still show one, since one copy remains on the body.)
		if (equippedItemName !== EMPTY_ITEM_NAME) {
			const count = itemCounts.get(equippedItemName) ?? 0;
			if (count > 0) itemCounts.set(equippedItemName, count - 1);
		}

		// 3. Work out the accessories that SHOULD be on the character: accessoryName -> copies
		const wanted = new Map<string, number>();
		for (const [itemName, count] of itemCounts) {
			if (count <= 0) continue;
			// walk the unique names, but keep duplicates so "same accessory twice" works
			for (const accName of this.getAccessoryNamesForItem(itemName)) {
				wanted.set(accName, (wanted.get(accName) ?? 0) + 1);
			}
		}

		// 4. What we've already given (tagged by us only)
		const existing = new Map<string, Accessory[]>();
		for (const child of character.GetChildren()) {
			if (!child.IsA("Accessory")) continue;
			if (child.GetAttribute(ITEM_ACCESSORY_ATTRIBUTE) === undefined) continue;
			const list = existing.get(child.Name) ?? [];
			list.push(child);
			existing.set(child.Name, list);
		}

		// 5. Remove accessories that are no longer wanted (or are in excess)
		for (const [accName, list] of existing) {
			const target = wanted.get(accName) ?? 0;
			for (let i = target; i < list.size(); i++) list[i].Destroy();
		}

		// 6. Add missing ones
		for (const [accName, target] of wanted) {
			const have = existing.get(accName)?.size() ?? 0;
			if (have >= target) continue;

			const template = this.findTemplate(accName);
			if (template === undefined) continue; // item has no accessory, perfectly normal

			for (let i = have; i < target; i++) {
				const clone = template.Clone();
				clone.SetAttribute(ITEM_ACCESSORY_ATTRIBUTE, true);
				// giveCharacterAccessory parents the clone to the character and makes it locally transparent
				giveCharacterAccessory(character, clone);
			}
		}
	}

	/** Removes every item accessory this service gave (use on death/reset if needed). */
	public clearItemAccessories(player: Player) {
		const character = player.Character;
		if (character === undefined) return;
		for (const child of character.GetChildren()) {
			if (child.IsA("Accessory") && child.GetAttribute(ITEM_ACCESSORY_ATTRIBUTE) !== undefined) {
				child.Destroy();
			}
		}
	}

	/** Tells the client to remove accessories from the viewmodel. */
	public deleteViewmodelAccessories(player: Player) {
		RemoteEvents.deleteAccessoriesFromPlayerViewmodel(player);
	}
}
