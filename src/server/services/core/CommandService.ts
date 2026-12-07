/* eslint-disable roblox-ts/lua-truthiness */
import { OnStart, Service } from "@flamework/core";
import { Players, TextChatService } from "@rbxts/services";
import { ALL_ITEMS, ItemAliases } from "shared/data/items/all"; // adjust path if needed
import { ITEM_ICON_MAP } from "shared/data/items/icons";
import { InventoryService } from "../player/InventoryService";

@Service({})
export class CommandService implements OnStart {
	private readonly itemLookup = new Map<string, string>();

	constructor(private profileService: InventoryService) {
		for (const item of ALL_ITEMS) {
			this.itemLookup.set(item.lower(), item);
		}

		for (const [alias, canonicalItem] of pairs(ItemAliases)) {
			this.itemLookup.set((alias as string).lower(), canonicalItem as string);
		}
	}

	onStart(): void {
		const giveCommand = TextChatService.FindFirstChild("give") as TextChatCommand;

		if (!giveCommand) {
			warn("Could not find TextChatCommand named 'give' under TextChatService. Command will not function.");
			return;
		}

		giveCommand.Triggered.Connect((textSource, message) => {
			const player = Players.GetPlayerByUserId(textSource.UserId);
			const parts = message.split(" ");
			const itemName = parts[1];

			if (!player) {
				warn("Could not find player from TextSource.UserId. Aborting give command.");
				return;
			}

			if (itemName) {
				this.handleGiveItem(player, itemName);
			} else {
				warn(`[GiveCommand] Player ${player.Name} used /give without specifying an item.`);
			}
		});
	}

    private isWordBoundaryMatch(key: string, query: string): boolean {
		const len = query.size();
		if (len === 0 || key.size() <= len) {
			return false;
		}

		// Check characters after index 1 (Lua strings are 1-indexed)
		for (let i = 2; i <= key.size() - len + 1; i++) {
			const prevChar = key.sub(i - 1, i - 1);
			const slice = key.sub(i, i + len - 1);
			const atSeparator = prevChar === " " || prevChar === "-" || prevChar === "_";

			if (atSeparator && slice === query) {
				return true;
			}
		}

		return false;
	}

	// /give Comical -->  comicallyhugeknife
    // /give huge --> comicallyhugeknife
    // /give t --> taurus
	private resolveItemName(rawInput: string): string | undefined {
		const query = rawInput.lower();
		if (query.size() === 0) {
			return undefined;
		}

		// 1. Exact case-insensitive match first
		const exactMatch = this.itemLookup.get(query);
		if (exactMatch) {
			return exactMatch;
		}

		let bestItem: string | undefined;
		let bestRank = 99;
		let bestLength = 999999;

		for (const [key, canonicalItem] of this.itemLookup) {
			let rank: number | undefined;

			// Starts with query (works for 1+ chars)
			if (key.sub(1, query.size()) === query) {
				rank = 1;
			} else if (this.isWordBoundaryMatch(key, query)) {
				rank = 2;
			} else if (query.size() >= 2 && key.find(query, 1, true)[0] !== undefined) {
				// Mid-word substring only for 2+ chars (e.g., "huge" -> "comicallyhugeknife")
				rank = 3;
			}

			if (rank !== undefined) {
				const nameLength = canonicalItem.size();
				if (rank < bestRank || (rank === bestRank && nameLength < bestLength)) {
					bestRank = rank;
					bestLength = nameLength;
					bestItem = canonicalItem;
				}
			}
		}

		return bestItem;
	}

	private handleGiveItem(player: Player, itemName: string) {
		const resolvedItemName = this.resolveItemName(itemName);

		if (!resolvedItemName) {
			warn(`[GiveCommand] Item '${itemName}' not found. Aborting.`);
			return;
		}

		const iconId = ITEM_ICON_MAP[resolvedItemName];

		if (!iconId) {
			warn(`[GiveCommand] Icon for '${resolvedItemName}' not found. Aborting.`);
			return;
		}

		const success = this.profileService.addItemToProfile(player, resolvedItemName, iconId, undefined);

		if (success) {
			print(`[GiveCommand] Server approved and added ${resolvedItemName} to ${player.Name}'s inventory.`);
		} else {
			warn(`[GiveCommand] Inventory full for ${player.Name}. Could not add ${resolvedItemName}.`);
		}
	}
}
