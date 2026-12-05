// import { monitor, ref } from "@willy/jecs-utils";
// import { ChildOf, Entity, IS_PAIR, OnAdd, OnRemove, pair, Wildcard } from "@rbxts/jecs";
// import Components from "shared/components";
// import world from "shared/world";
// import { ReplicatedStorage, Workspace } from "@rbxts/services";

// //This monitor handles all the welding
// const heldItemMonitor = monitor(world.query(Components.ItemModel));

// heldItemMonitor.added((e) => {
//     print("monitor")
// 	const ItemModel = world.get(e, Components.ItemModel) as BaseItem;
// 	const clone = ItemModel.baseModel.Clone();
// 	clone.Parent = Workspace;
// 	//every item's entity can be grabbed from the model reference
// 	ref.set(clone, e);
// 	world.set(e, Components.ItemModel, { baseModel: clone, soundFolder: ItemModel.soundFolder });
// });

// heldItemMonitor.removed((e) => {
// 	const ItemModel = world.get(e, Components.ItemModel) as BaseItem; 
// 	if (ItemModel !== undefined) {
// 		ItemModel.baseModel.Destroy();
// 	}
// });
