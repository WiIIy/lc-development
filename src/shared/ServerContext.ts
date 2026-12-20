import { ReplicatedStorage } from "@rbxts/services";
import { Profile } from "@rbxts/profile-store";
import { Entity } from "@rbxts/jecs";

// shared interface for server stuff
export interface IInventoryService {
	syncClientInventory(player: Player): void;
	updateClientInventory(player: Player): void;
	addItemToProfile(player: Player, itemName: string, iconId: string, existingEntity: Entity | undefined): boolean;
	setCurrentSlotInProfile(player: Player, slotNumber: string): boolean;
	moveOrSwapItemInProfile(player: Player, draggedSlot: string, targetSlot: string): boolean;
	removeItemFromProfile(player: Player, slot: string): boolean;
	getCurrentHotbarSlot(player: Player): string | undefined;
	getProfile(player: Player): Profile<ProfileData> | undefined;
	takeReserve(player: Player, type: AmmoType, wanted: number): number;
	getProfile(player: Player): Profile<ProfileData> | undefined;
	dropHeldOnArmBreak(player: Player, hand: Hand): void;
	pickAmmoType(player: Player, gunName: string): AmmoType | undefined;
}

export interface IDamageService {
	processHit(request: DamageRequest): void;
}

export interface IStatCounterService {
	markDamageSource(player: Player, cause: string): void;
}

export interface IAssistantEventService {}

// Export a global container
export const ServerContext = {
	InventoryService: undefined as IInventoryService | undefined,
	DamageService: undefined as IDamageService | undefined,
	StatCounterService: undefined as IStatCounterService | undefined,
	AssistantEventService: undefined as IAssistantEventService | undefined,
};
