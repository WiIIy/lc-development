//src/shared/data/items/moddelassets.ts
import { ReplicatedStorage } from "@rbxts/services";

export type ItemModel = Model & { handle: BasePart }; // swap for your BaseItemModel if you prefer

// ReplicatedStorage.ItemAssets.{Guns,Melee,Medical,Throwable,Scraps}.<Item>
export const ItemAssetsRoot = ReplicatedStorage.LCAssets.Items as Folder;

export const ItemAssets: Record<string, ItemModel | undefined> = {};

for (const category of ItemAssetsRoot.GetChildren()) {
	for (const model of category.GetChildren()) {
		if (!model.IsA("Model")) continue;
		if (ItemAssets[model.Name] !== undefined) warn(`[ItemAssets] duplicate item name "${model.Name}"`);
		ItemAssets[model.Name] = model as ItemModel;
	}
}
