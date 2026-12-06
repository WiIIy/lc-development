// import { scheduler } from "shared/scheduler";
// import world from "shared/world";
// import { Entity, Id, Name, pair, Tag, TagDiscriminator, Wildcard } from "@rbxts/jecs";
// import { Components } from "shared/components";
// import Make from "@rbxts/make";
// import { Phase } from "@rbxts/planck";
// import Replecs from "@rbxts/replecs";

// scheduler.addSystems([
// 	{
// 		system: (_world) => {
// 			for (const [id, test] of world.query(Replecs.Networked)) {
// 				print("Networked");
// 			}
// 		},
// 		name: "TestSys",
// 	},
// 	{
// 		system: (_world) => {
// 			for (const [id, test] of world.query(Replecs.networked)) {
// 				print("networked");
// 			}
// 		},
// 		name: "TestSys",
// 	},
// 	{
// 		system: (_world) => {
// 			for (const [id, test] of world.query(Replecs.Reliable)) {
// 				print("networked");
// 			}
// 		},
// 		name: "TestSys",
// 	},
// 	{
// 		system: (_world) => {
// 			for (const [id, test] of world.query(Replecs.Shared)) {
// 				print("networked");
// 			}
// 		},
// 		name: "TestSys",
// 	},
// ]);
