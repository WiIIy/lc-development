import { Players, Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { ITEM_PULL, PullBehavior } from "shared/data/skills/hookConfig";
import { ALL_ITEMS, DRONE_ITEM, PICKUPABLE_PROPS } from "shared/data/items/all";
import { isInfiniteSource } from "shared/data/items/stats/guns/infinite";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";

export interface HookTarget {
	kind: "surface" | "item" | "npc";
	part: BasePart; // what gets moved, or what you attach to
	instance: Instance;
	behavior: PullBehavior;
}

export function classifyHit(hit: BasePart): HookTarget | undefined {
	let cur: Instance | undefined = hit;
	let item: Instance | undefined;
	while (cur !== undefined && cur !== Workspace) {
		if (cur.IsA("Model") && cur.FindFirstChildOfClass("Humanoid") !== undefined) {
			if (Players.GetPlayerFromCharacter(cur) !== undefined) return undefined; // never players
			const ragdolled = cur.GetAttribute("ragdolled") === true;
			const root = cur.FindFirstChild(ragdolled ? "Torso" : "HumanoidRootPart") as BasePart | undefined;
			if (root === undefined) return undefined;
			const entity = ref.find(cur);
			const behavior = ragdolled
				? "full"
				: (entity !== undefined ? getNpcWeapon(entity)?.pullBehavior : undefined) ?? "nudge";
			return { kind: "npc", part: root, instance: cur, behavior };
		}
		if (
			item === undefined &&
			(ITEM_PULL[cur.Name] !== undefined || ALL_ITEMS.includes(cur.Name) || PICKUPABLE_PROPS.includes(cur.Name))
		)
			item = cur;
		cur = cur.Parent;
	}

	if (item !== undefined && !DRONE_ITEM.includes(item.Name) && !isInfiniteSource(item)) {
		const part = item.IsA("BasePart")
			? item
			: ((item.FindFirstChild("handle") ?? item.FindFirstChildWhichIsA("BasePart", true)) as BasePart | undefined);
		if (part !== undefined) return { kind: "item", part, instance: item, behavior: ITEM_PULL[item.Name] ?? "nudge" };
	}
	return { kind: "surface", part: hit, instance: hit, behavior: "anchor" };
}
