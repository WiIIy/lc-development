//src/client/controllers/HeldItemController.ts
import { Controller, OnStart } from "@flamework/core";
import { Players } from "@rbxts/services";
import { Entity, Wildcard, pair } from "@rbxts/jecs";
import world from "shared/world";
import Components from "shared/components";
import { observer, monitor, ref } from "@willy/jecs-utils";
import { predictEquip, updateHeldItem, watchCharacter } from "client/clientutils/visual/heldItem";
import { InventoryStore } from "client/ui/stores/InventoryStore";

@Controller()
export class HeldItemController implements OnStart {
	onStart(): void {
		// equip / unequip / swap. Test that removal fires (see below)
		const isLocal = (e: Entity) => e === ref.find(Players.LocalPlayer);

		observer(world.query(pair(Components.CurrentlyEquipped, Wildcard)), (e) => {
			if (isLocal(e)) updateHeldItem();
		});

		monitor(world.query(pair(Components.CurrentlyEquipped, Wildcard))).removed((e) => {
			// defer: removal hooks can run before the data is actually gone
			if (isLocal(e)) task.defer(updateHeldItem);
		});

		const player = Players.LocalPlayer;
		player.CharacterAdded.Connect((character) => watchCharacter(character));
		if (player.Character) watchCharacter(player.Character);

		let lastHotbarName: string | undefined = undefined;
		InventoryStore.onChange(() => {
			const name = InventoryStore.getHotbarItemName();
			if (name === lastHotbarName) return;
			lastHotbarName = name;
			predictEquip(name);
		});
	}
}
