//src/server/services/environment/WorldItemService.ts
import { Service, OnStart } from "@flamework/core";
import { Entity, Name } from "@rbxts/jecs";
import { monitor, ref } from "@willy/jecs-utils";
import { Workspace } from "@rbxts/services";
import world from "shared/world";
import Components from "shared/components";
import { ItemAssets } from "shared/data/items/modelassets";

const LEGACY_JOINTS = ["viewmodelweld", "characterweld"]; // leftovers from the old viewmodel setup

/** spawns a physical model for every entity tagged WorldItem, removes it when the tag goes away */
@Service({})
export class WorldItemService implements OnStart {
	private readonly models = new Map<number, Model>();

	onStart() {
		const worldItems = monitor(world.query(Components.WorldItem, Components.Transform, Name));

		worldItems.added((e) => {
			const itemName = world.get(e, Name);
			const transform = world.get(e, Components.Transform);
			if (itemName === undefined || transform === undefined) return;

			const asset = ItemAssets[itemName];
			if (asset === undefined) {
				warn(`[WorldItemService] no model for "${itemName}" in ItemAssets`);
				return;
			}

			if (this.models.has(e)) return; // already adopted (e.g. a thrown item that landed).  // never leave two copies of one item
			const clone = asset.Clone();
			for (const d of clone.GetDescendants()) {
				if (d.IsA("Motor6D") && LEGACY_JOINTS.includes(d.Name)) d.Destroy();
				else if (d.IsA("BasePart")) {
					d.Anchored = false;
					d.CanCollide = true;
					d.Massless = false; // held items are massless, a dropped one should have weight
					d.CollisionGroup = "Default";
				}
			}
			clone.PivotTo(transform);
			clone.Parent = Workspace;
			ref.set(clone, e); // requestPickUpItem finds the entity through this
			this.models.set(e, clone);
		});

		worldItems.removed((e) => {
			// picked up (WorldItem removed) or the entity was deleted
			this.models.get(e)?.Destroy();
			this.models.delete(e);
		});
	}

	adopt(e: Entity, model: Model) {
		this.models.set(e, model);
}
}
