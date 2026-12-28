import { Profile } from "@rbxts/profile-store";
import { Entity } from "@rbxts/jecs";
import type { useHook } from "server/services/skills/hookServer";

export interface IInventoryService {
	syncClientInventory(player: Player): void;
	updateClientInventory(player: Player): void;
	addItemToProfile(player: Player, itemName: string, iconId: string, existingEntity: Entity | undefined): boolean;
	setCurrentSlotInProfile(player: Player, slotNumber: string): boolean;
	moveOrSwapItemInProfile(player: Player, draggedSlot: string, targetSlot: string): boolean;
	removeItemFromProfile(player: Player, slot: string): boolean;
	getCurrentHotbarSlot(player: Player): string | undefined;
	getProfile(player: Player): Profile<ProfileData> | undefined;
	dropHeldOnArmBreak(player: Player, hand: Hand): void;
	collectWorldItem(player: Player, instance: Instance): boolean;
	// takeReserve / pickAmmoType removed: they moved to the services below
}

export interface IAmmoReserveService {
	getReserve(player: Player, type: AmmoType): number;
	takeReserve(player: Player, type: AmmoType, wanted: number): number;
}

export interface IGunInventoryService {
	pickAmmoType(player: Player, gunName: string): AmmoType | undefined;
}

export interface IDamageService {
	processHit(request: DamageRequest): void;
}

export interface IStatCounterService {
	markDamageSource(player: Player, cause: string): void;
}

export interface IAssistantEventService {}

export interface ISkillService {
	useHook(...args: Parameters<typeof useHook>): ReturnType<typeof useHook>;
}

export const ServerContext = {
	InventoryService: undefined as IInventoryService | undefined,
	AmmoReserveService: undefined as IAmmoReserveService | undefined,
	GunInventoryService: undefined as IGunInventoryService | undefined,
	DamageService: undefined as IDamageService | undefined,
	StatCounterService: undefined as IStatCounterService | undefined,
	AssistantEventService: undefined as IAssistantEventService | undefined,
	SkillService: undefined as ISkillService | undefined,
};
