//src/client/controllers/HeldItemController.ts
import { observer, ref } from "@willy/jecs-utils";
import world from "shared/world";
import { scheduler } from "shared/scheduler";
import { Controller, OnRender, OnStart, OnTick } from "@flamework/core";
import Make from "@rbxts/make";
import { Workspace } from "@rbxts/services";
import { pointedInstance, pointedItem } from "client/clientAtoms";
import { mouseRaycast } from "shared/utils/input/mouseRaycast";
import { HIGHLIGHTABLE_ITEMS } from "shared/data/items/highlightable";
import Components from "shared/components";
import { Wildcard, pair } from "@rbxts/jecs";

@Controller()
export class HeldItemController implements OnStart {
	onStart(): void {
		const currentlyEquippedObserver = observer(world.query(pair(Components.CurrentlyEquipped, Wildcard)), (e) => {
			print("currentlyEquipped", world.target(e, Components.CurrentlyEquipped));
		});
	}
}
