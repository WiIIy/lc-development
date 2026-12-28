//src/client/controllers/ui/HotbarController.ts
import { Controller, OnInit } from "@flamework/core";
import { ContextActionService } from "@rbxts/services";
import { predictSlot } from "client/clientutils/visual/heldItem";
import { mainSwitchBlocked } from "client/clientutils/items/throwController";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { VALID_HOTBAR_SLOTS } from "shared/data/items/all";
import { isTwoHanded } from "shared/data/items/itemRegistry";
import { hotbarLocked } from "shared/sharedAtoms";

// Type for the action functions, matching ContextActionService signature
type ActionHandler = (actionName: string, state: Enum.UserInputState, input: InputObject) => Enum.ContextActionResult;
const SCROLL_ACTION_NAME = "ScrollHotbarSlot";

// Keys for slots 1-7
const SLOT_KEYCODES: Enum.KeyCode[] = [
	Enum.KeyCode.One,
	Enum.KeyCode.Two,
	Enum.KeyCode.Three,
	Enum.KeyCode.Four,
	Enum.KeyCode.Five,
	Enum.KeyCode.Six,
	Enum.KeyCode.Seven,
];

// Base template for the action name passed to ContextActionService
const SLOT_SELECT_ACTION_NAME = "SelectHotbarSlot";

const offhandOccupied = () =>
	InventoryStore.getItems().some((i) => i.slot === "O1" && i.name !== "");

const blocked = (slot: number) => offhandOccupied() && isTwoHanded(InventoryStore.getHotbarItemName(tostring(slot)));

@Controller({})
export class HotbarController implements OnInit {
	// Tracks the current item actions that are bound, so we can unbind them when swapping items.
	private currentBoundActions: string[] = [];

	onInit() {
		this.setupSlotSelectionBindings(); // Setup Slot Selection Bindings (Keys 1-7)
		this.setupScrollBinding();

		InventoryStore.onCurrentSlotChange((newSlotNumber) => {
			this.updateItemActionBindings(); // Subscribe to InventoryStore changes
		});

		InventoryStore.onChange(() => {
			this.updateItemActionBindings(); //also updates when the inventory updates in case player picked something new on the current empty slot
		});

		// Run once on init
		this.updateItemActionBindings();
	}

	// --- 1. Slot Selection Logic (Keys 1-7) ---

	private handleSlotSelection: ActionHandler = (actionName, state, input) => {
		if (state !== Enum.UserInputState.Begin) return Enum.ContextActionResult.Pass;

		if (hotbarLocked()) {
			//chill out theres serverside protection for this too dont worry;
			return Enum.ContextActionResult.Sink;
		}

		if (mainSwitchBlocked()) return Enum.ContextActionResult.Sink;

		const slotNumber = actionName.sub(-1);
		if (VALID_HOTBAR_SLOTS.includes(slotNumber)) {
			if (blocked(tonumber(slotNumber)!)) return Enum.ContextActionResult.Sink; // skipped
			predictSlot(slotNumber);
			RemoteEvents.requestSetCurrentSlot.fire(slotNumber);
			return Enum.ContextActionResult.Sink;
		}

		return Enum.ContextActionResult.Pass;
	};

	private setupSlotSelectionBindings() {
		SLOT_KEYCODES.forEach((keyCode, index) => {
			const slotNumber = `${index + 1}`;
			const actionName = `${SLOT_SELECT_ACTION_NAME}_${slotNumber}`;
			ContextActionService.BindAction(actionName, this.handleSlotSelection, false, keyCode);
		});
	}

	// --- REQUIRES CLEANING UP ---

	/**
	 * Looks at the currently equipped item, finds its matching functions in clientBindings.ts,
	 * and binds them to the correct keys (M1, M2, R, etc).
	 */
	private updateItemActionBindings() {
		this.currentBoundActions = [];

		const equippedItem = InventoryStore.getCurrentEquippedItem();

		// If no item or empty, we are done
		if (!equippedItem || equippedItem.name === "") {
			return;
		}

		if (this.currentBoundActions.size() > 0) {
			print(`[HotbarController] Equipped ${equippedItem.name}. Bound: ${this.currentBoundActions.join(", ")}`);
		}
	}


	private handleScroll: ActionHandler = (actionName, state, input) => {
		// if (InventoryStore.getHotbarItemName() === "Needlegun") return Enum.ContextActionResult.Pass;
		if (state !== Enum.UserInputState.Change) return Enum.ContextActionResult.Pass;

		if (hotbarLocked()) return Enum.ContextActionResult.Sink;

		// input.Position.Z is +1 for scroll up, -1 for scroll down
		const direction = input.Position.Z > 0 ? 1 : -1;

		const count = VALID_HOTBAR_SLOTS.size();
		const current = tonumber(InventoryStore.getCurrentSlot()) ?? 1;

		// wrap around 1..count (convert to 0-based, step, wrap, convert back)
		let Next = current;
		for (let i = 0; i < count; i++) {
			Next = ((Next - 1 + direction + count) % count) + 1;
			if (!blocked(Next)) break;
			if (i === count - 1) return Enum.ContextActionResult.Sink; // nothing legal
		}
		if (Next === current) return Enum.ContextActionResult.Sink;
		const NextSlot = tostring(Next);
		predictSlot(NextSlot);
		RemoteEvents.requestSetCurrentSlot.fire(NextSlot);

		return Enum.ContextActionResult.Sink;
	};

	private setupScrollBinding() {
		ContextActionService.BindAction(
			SCROLL_ACTION_NAME,
			this.handleScroll,
			false,
			Enum.UserInputType.MouseWheel,
		);
	}
}
