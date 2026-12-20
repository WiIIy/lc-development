//src/server/services/PropService.ts
import { Service, OnStart } from "@flamework/core";
import { Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { Entity, Id, Name, pair } from "@rbxts/jecs";
import { ALL_ITEMS, PICKUPABLE_PROPS, EMPTY_ITEM_NAME } from "shared/data/items/all";
import { ItemAssets } from "shared/data/items/modelassets";
import { AUDIO_PATH } from "shared/data/paths";
import { findItemBySlot } from "shared/utils/profile/findInventoryItem";
import { setDescendantCollisionGroup } from "shared/utils/world/setDescendant";
import { ANIMATION_IDS } from "shared/data/assetid/animationIDs";
import { InventoryService } from "../inventory/InventoryService";
import { EquipmentService } from "../inventory/EquipmentService";

/**
 * Handles carried props (items that are never stored in the inventory).
 * Depends on InventoryService; InventoryService must NEVER import this file.
 */
@Service({})
export class PropService implements OnStart {
	constructor(private readonly inventoryService: InventoryService, private readonly equipment: EquipmentService) {}

	onStart() {
		// If the player is carrying a prop, a "drop" request drops the prop instead of the hotbar item.
		this.inventoryService.registerDropInterceptor((player, playerEntity) => {
			const carriedPropEntity = world.get(playerEntity, Components.CarriedProp);
			if (carriedPropEntity === undefined) return false;

			this.dropProp(player, playerEntity, carriedPropEntity);
			return true; // handled, InventoryService skips its normal drop logic
		});

		this.inventoryService.registerPickupInterceptor((player, playerEntity, instance) => {
			if (world.get(playerEntity, Components.CarriedProp) !== undefined) return true;

			const profile = this.inventoryService.getProfile(player);
			if (!profile) return true;
			const current = findItemBySlot(profile.Data.Items, "H" + profile.Data.currentSlot);
			if (current && current.name !== EMPTY_ITEM_NAME) return true; // hand not empty

			const propName = instance.Name;
			instance.Destroy();
			this.equipProp(player, playerEntity, propName);
			return true; // handled, even when rejected
		});
	}

	public equipProp(player: Player, playerEntity: Entity, propName: string) {
		const propEntity = world.entity(); // Create ECS Entity for the Prop
		world.set(propEntity, Name, propName);
		world.add(propEntity, Components.Prop);

		world.set(playerEntity, Components.CarriedProp, propEntity);
		this.equipment.clearEquipped(playerEntity);
		this.equipment.equipModel(player, playerEntity, propEntity, propName);

		// Assign model and equip (similar to regular items)
		const assetModel = ItemAssets[propName];

		const itemAnims = ANIMATION_IDS.item[propName as keyof typeof ANIMATION_IDS.item];
		if (itemAnims) {
			const fullSequence: string[] = [];
			if (itemAnims.equipping) fullSequence.push(itemAnims.equipping);
			if (itemAnims.idling) fullSequence.push(itemAnims.idling);
			world.set(playerEntity, Components.AnimationQueue, fullSequence);
		} else {
			world.set(playerEntity, Components.AnimationQueue, []);
		}
		// if (assetModel) {
		// 	const soundFolder = AUDIO_PATH.ItemSounds.Melee.Fists as ItemSounds;

		// 	world.set(propEntity, Components.ItemModel, {
		// 		baseModel: assetModel,
		// 		soundFolder: soundFolder,
		// 	});

		// 	// Setting this pair automatically triggers the ViewmodelController on the client
		// 	world.set(playerEntity, pair(Components.CurrentlyEquipped, propEntity) as Id, propName);

		// 	// Apply Prop Animations

		// }
	}

	public dropProp(player: Player, playerEntity: Entity, propEntity: Entity) {
		const propName = world.get(propEntity, Name) as string;

		world.remove(playerEntity, Components.CarriedProp); // Remove Carried States
		world.remove(playerEntity, pair(Components.CurrentlyEquipped, propEntity));
		world.set(playerEntity, Components.AnimationQueue, []);

		// Spawn physical prop back into the Workspace
		const assetModel = ItemAssets[propName];
		if (assetModel) {
			const clone = assetModel.Clone();
			clone.Parent = Workspace;
			const dropCFrame = player.Character?.PrimaryPart?.CFrame.mul(new CFrame(0, 0, -5)) ?? new CFrame();
			print(dropCFrame, clone, clone.Parent);
			setDescendantCollisionGroup(clone, "Default");
			clone.PivotTo(dropCFrame);
			clone.Parent = Workspace; // Or your specific PropsContainer
		}

		// Destroy the ECS Prop Entity
		world.delete(propEntity);

		// Resync normal inventory to pull out whatever is currently selected in the hotbar
		this.inventoryService.syncClientInventory(player);
	}
}
