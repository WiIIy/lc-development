// shared/data/items/stats/guns/infinite.ts
import { CollectionService, Workspace } from "@rbxts/services";

export const INFINITE_TAG = "InfiniteItem";

export function isInfiniteSource(instance: Instance): boolean {
	let current: Instance | undefined = instance;
	for (let i = 0; i < 3 && current !== undefined && current !== Workspace; i++) {
		if (CollectionService.HasTag(current, INFINITE_TAG)) return true;
		current = current.Parent;
	}
	return false;
}
