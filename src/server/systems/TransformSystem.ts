import world from "shared/world";
import { Components } from "shared/components";

const WORLD_ITEM_INTERVAL = 10; // dropped items barely move

const plain = world
	.query(Components.Transform, Components.Basepart)
	.without(Components.RootJoint, Components.WorldItem)
	.cached();
const jointed = world.query(Components.Transform, Components.Basepart, Components.RootJoint).cached();
const dropped = world
	.query(Components.Transform, Components.Basepart)
	.with(Components.WorldItem)
	.without(Components.RootJoint)
	.cached();

let nextItemUpdate = 0;

export const TransformSystem = {
	name: "TransformSystem",
	system: () => {
		// writing only on change: standing npcs cost almost nothing
		for (const [e, transform, basepart] of plain) {
			const cf = basepart.CFrame;
			if (cf !== transform) world.set(e, Components.Transform, cf);
		}
		for (const [e, transform, basepart, rootjoint] of jointed) {
			const cf = rootjoint.Part1?.CFrame ?? basepart.CFrame;
			if (cf !== transform) world.set(e, Components.Transform, cf);
		}

		const now = os.clock();
		if (now < nextItemUpdate) return;
		nextItemUpdate = now + WORLD_ITEM_INTERVAL;
		for (const [e, transform, basepart] of dropped) {
			const cf = basepart.CFrame;
			if (cf !== transform) world.set(e, Components.Transform, cf);
		}
	},
};
