import { Controller, OnStart } from "@flamework/core";
import { severedLimbItemsAtom } from "client/clientAtoms";
import { RemoteEvents } from "client/network";

@Controller({})
export class LimbMenuController implements OnStart {
	onStart() {
		// every slot (hotbar and backpack) that holds a severed limb
		RemoteEvents.inventorySync.connect((items) => {
			const limbs: { id: string; name: string; icon: string }[] = [];
			for (const i of items) {
				if (i.limbId !== undefined) limbs.push({ id: i.limbId, name: i.name, icon: i.icon as string });
			}
			severedLimbItemsAtom(limbs);
		});
	}
}
