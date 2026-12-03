//literally do not touch this function
//i cant figure out a way to make it run once BEFORE everything's set AND without facing any race conditions
// this line makes sure the player reference gets stored on the client

import { World } from "@rbxts/jecs";
import Components from "shared/components";
import world from "shared/world";

// the player reference for the player entity is used for viewmodels and wcs skills.
// these guarantee succesful replication
//if i add a debounce like run this every 10 ticks it doenst work
//otherwise the debuff and health and stamina dont sync properly
// export const SetPlayer = {
// 	name: "cant find any other way to do this cause im retarded",
// 	system: (_world: World) => {
// 		// print("ah");
// 		for (const [e, player] of world.query(Components.Player)) {
// 			// print("d");
// 			world.set(e, Components.Player, player);
// 		}
// 	},
// };

// export const SetAlly = {
// 	name: "cant find any other way to do this cause im retarded",
// 	system: (_world: World) => {
// 		// print("ah");
// 		for (const [e, ally] of world.query(Components.Ally)) {
// 			// print("d");
// 			world.set(e, Components.Ally, ally);
// 		}
// 	},
// };

//nevermind. deprecated cause turns out you mark for replication before updating
