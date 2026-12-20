import { Service, OnStart } from "@flamework/core";
import { RemoteEvents } from "server/network";
import { MEDICAL_VIEW_ATTRIBUTE } from "shared/data/medical/medicalAnimations";
import { InventoryService } from "../inventory/InventoryService";

@Service({})
export class MedicalViewService implements OnStart {
	constructor(private readonly inventoryService: InventoryService) { }

	onStart(): void {
		// no hotbar switching (number keys, scroll) while in medical view
		this.inventoryService.registerSlotSwitchGuard((player) => !this.inventoryService.isHeldHidden(player));

		RemoteEvents.setMedicalView.connect((player, active, sitting) => {
			const char = player.Character;
			if (!char) return;
			char.SetAttribute(MEDICAL_VIEW_ATTRIBUTE, active);
			char.SetAttribute("MedicalSitting", active && sitting);
			this.inventoryService.setHeldHidden(player, active); // no-op if unchanged
		});
	}
}