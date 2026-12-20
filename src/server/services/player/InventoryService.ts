//src/server/services/InventoryService.ts
/* eslint-disable roblox-ts/lua-truthiness */
import { Service, OnStart } from "@flamework/core";
import { Players, Workspace } from "@rbxts/services";
import ProfileStore, { Profile } from "@rbxts/profile-store";
import { RemoteEvents } from "server/network";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { Entity, Id, Name, pair } from "@rbxts/jecs";
import { Character, Skill } from "@rbxts/wcs";
import { ServerContext } from "shared/ServerContext";
import {
	CHAINSAW,
	DRONE,
	ALL_ITEMS,
	ALL_STACKABLE_ITEMS,
	ALL_FIREARMS,
	EMPTY_ITEM_NAME,
	VALID_HOTBAR_SLOTS,
	OFFHAND_SLOT,
	CHIP_SLOT,
	AMMO_BY_ITEM,
	ALL_CHIPS,
} from "shared/data/items/all";
import { ITEM_ICON_MAP } from "shared/data/items/icons";
import { ItemAssets } from "shared/data/items/modelassets";
import { AUDIO_PATH } from "shared/data/paths";
import { defaultProfileData } from "shared/data/profile/defaultProfileData";
import { findItemBySlot, findFirstEmptySlotIndex } from "shared/utils/profile/findInventoryItem";
import { FIREARM_SETTINGS } from "shared/data/items/stats/guns/gunStats";
import { createEmptyItem } from "shared/utils/profile/createEmptyItem";
import { AccessoryService } from "./AccessoryService";
import { HELD_HAND_ATTRIBUTE, prepareItemModel, weldItemToHand } from "shared/data/items/weldItems";
import { PICKUPABLE_PROPS } from "shared/data/items/all";
import { applyLimbMovement, CRUTCH_HAND_ATTRIBUTE, crutchHandOf, getBrokenLegCount, getBrokenLegSide, isArmDisabled, resolveHeldHand } from "shared/utils/medical/armState";
import { getSkillsForItem, SkillClass } from "shared/data/items/SkillRegistry";
import { canPickUpItem, clearDeathDrop } from "shared/utils/world/dropOwnership";
import { EQUIPPED_CLONE_ATTRIBUTE } from "shared/utils/npc/attack/npcHeldWeapon";
import { canBeCrutch, canGoOffhand, getOffhandRole, getOffhandSkills, isChip, isTwoHanded, ITEM_METADATA } from "shared/data/items/itemRegistry";
import { publishHandAmmo } from "shared/utils/akimbo/akimboHands";
import { Akimbo } from "shared/skills/gun/akimbo";
import { acceptedAmmo, AMMO_LABEL, AMMO_TYPES, ammoAttribute, DEFAULT_SHELL, INFINITE_AMMO_ATTRIBUTE, INFINITE_AMMO_COUNT, isMultiAmmo, isShell } from "shared/data/items/stats/guns/ammoTypes";
import { isInfiniteSource } from "shared/data/items/stats/guns/infinite";
import { reconcileArms } from "server/systems/medical/DisableArm";
import { getMag, normalizeLoaded } from "shared/utils/akimbo/magState";

/** Return true if handled. Used by PropService so InventoryService never imports it. */
export type PickupInterceptor = (player: Player, playerEntity: Entity, instance: Instance) => boolean;

const PROFILE_STORE_NAME = "PlayerInventoryData";

export const DataStore = ProfileStore.New(PROFILE_STORE_NAME, defaultProfileData);

export const Profiles = new Map<Player, Profile<ProfileData> | undefined>();
const SessionStart = new Map<Player, number>();

const slotTypeOf = (s: string): SlotType => {
	const c = s.sub(1, 1);
	return c === "B" ? "Backpack" : c === "O" ? "Offhand" : c === "C" ? "Chip" : "Hotbar";
};

const FISTS_ID = "fists"; // must match the key in PlayerMeleeWeaponStats
const fistsEntities = new Set<Entity>(); // placeholder entities we own, so we can clean them up

// ======================= Extension hooks =======================
// Other services (PropService, LoadoutService) plug into InventoryService through these, so
// InventoryService never has to import them -> dependency stays one-directional (no cycles).

/** Return true if the drop was fully handled (InventoryService then skips its default logic). */
export type DropInterceptor = (player: Player, playerEntity: Entity, slot: string) => boolean;
/** Return false to BLOCK switching to that hotbar slot. */
export type SlotSwitchGuard = (player: Player, playerEntity: Entity, slotNumber: string) => boolean;
/** Fires right before the currently equipped item is removed. */
export type UnequipListener = (player: Player, playerEntity: Entity, wcsCharacter: Character | undefined) => void;
export interface EquippedContext {
	player: Player;
	playerEntity: Entity;
	itemEntity: Entity;
	itemName: string;
	wcsCharacter: Character;
	charModel: Model;
}
/** Fires after a real item (not fists / prop) was equipped and has a WCS character. */
export type EquippedListener = (ctx: EquippedContext) => void;
/** Fires when a profile finished loading, or when the character spawned. */
export type ProfileListener = (player: Player, profile: Profile<ProfileData>) => void;

@Service({})
export class InventoryService implements OnStart {
	private readonly dropInterceptors: DropInterceptor[] = [];
	private readonly slotSwitchGuards: SlotSwitchGuard[] = [];
	private readonly unequipListeners: UnequipListener[] = [];
	private readonly equippedListeners: EquippedListener[] = [];
	private readonly profileLoadedListeners: ProfileListener[] = [];
	private readonly characterReadyListeners: ProfileListener[] = [];
	private readonly readyCharacters = new Set<Player>();
	private readonly heldHands = new Map<Player, Hand>();
	private readonly pickupInterceptors: PickupInterceptor[] = [];
	private readonly equippedSkills = new Map<Player, { character: Character; skills: Map<SkillClass, Skill> }>();
	private readonly medicalHidden = new Set<Player>();
	private readonly actionGuards: ((player: Player, slots: string[]) => boolean)[] = [];
	private readonly ammoPriority = new Map<Player, AmmoType[]>();

	public registerPickupInterceptor(fn: PickupInterceptor) {
		this.pickupInterceptors.push(fn);
	}

	constructor(private readonly accessoryService: AccessoryService) {
		ServerContext.InventoryService = this;
	}

	// --- hook registration (call from other services' constructors/onStart) ---
	public registerDropInterceptor(fn: DropInterceptor) {
		this.dropInterceptors.push(fn);
	}
	public registerSlotSwitchGuard(fn: SlotSwitchGuard) {
		this.slotSwitchGuards.push(fn);
	}
	public registerUnequipListener(fn: UnequipListener) {
		this.unequipListeners.push(fn);
	}
	public registerEquippedListener(fn: EquippedListener) {
		this.equippedListeners.push(fn);
	}
	public registerProfileLoadedListener(fn: ProfileListener) {
		this.profileLoadedListeners.push(fn);
	}
	public registerCharacterReadyListener(fn: ProfileListener) {
		this.characterReadyListeners.push(fn);
	}

	onStart() {
		Players.PlayerAdded.Connect((player) => {
			this.playerAdded(player);
		});

		Players.PlayerRemoving.Connect((p) => {
			this.readyCharacters.delete(p)
			this.heldHands.delete(p)
			this.ammoPriority.delete(p);

			const startTime = SessionStart.get(p);
			SessionStart.delete(p);

			const profile = this.getProfile(p);
			Profiles.delete(p);
			this.equippedSkills.delete(p);

			if (profile) {
				if (startTime !== undefined) {
					const elapsed = math.max(0, os.time() - startTime);
					profile.Data.TotalPlaytime = (profile.Data.TotalPlaytime ?? 0) + elapsed;
				}
				profile.EndSession();
			}
		});

		Players.GetPlayers().forEach((player) => this.playerAdded(player));

		RemoteEvents.requestMoveOrSwapItem.connect((player, draggedSlot, targetSlot) => {
			this.moveOrSwapItemInProfile(player, draggedSlot, targetSlot);
		});

		RemoteEvents.requestDropItem.connect((player, slot) => {
			const playerEntity = ref.find(player);
			const profile = this.getProfile(player);
			if (!playerEntity || !profile) return;

			// Let other services (e.g. PropService) handle the drop first
			for (const interceptor of this.dropInterceptors) {
				if (interceptor(player, playerEntity, slot)) return;
			}

			const inventory = world.get(playerEntity, Components.Inventory);
			const itemEntity = inventory?.find((e) => {
				return world.get(e, Components.InventoryItem)?.slot === slot;
			});

			if (itemEntity !== undefined) {
				const newInv = inventory!.filter((e) => e !== itemEntity); // Move the entity from the Player's Inventory to the World
				world.set(playerEntity, Components.Inventory, newInv);

				// Remove Inventory tags and add World tags. This triggers the monitor in models.ts to spawn the model
				world.remove(itemEntity, Components.InventoryItem);
				world.add(itemEntity, Components.WorldItem);

				const root = player.Character?.PrimaryPart;
				const dropCFrame = root !== undefined ? root.CFrame.mul(new CFrame(0, 0.5, -4)) : new CFrame();
				world.set(itemEntity, Components.Transform, dropCFrame);
			}

			this.removeItemFromProfile(player, slot);
		});

		RemoteEvents.requestSetCurrentSlot.connect((player: Player, slotNumber: string) => {
			this.setCurrentSlotInProfile(player, slotNumber);
		});

		RemoteEvents.requestPickUpItem.connect((player, instance) => {
			const playerEntity = ref.find(player);
			if (playerEntity === undefined) return;

			if (!this.actionGuards.every((g) => g(player, []))) return;

			// 1. props never reach the item logic below
			if (PICKUPABLE_PROPS.includes(instance.Name)) {
				for (const interceptor of this.pickupInterceptors) {
					if (interceptor(player, playerEntity, instance)) return;
				}
				return;
			}

			//reference to item entities is set to world items in itemhandling.ts

			if (instance.Name === "Drone" && instance.Parent === Workspace) {
				const inventory = world.get(playerEntity, Components.Inventory);
				if (!inventory) return;

				// Search player's inventory for the Droneremote entity linked to THIS specific instance
				const remoteEntity = inventory.find((e) => {
					const d = world.get(e, Components.Drone);
					return d !== undefined && d.instance === instance;
				});

				if (remoteEntity) {
					// Success! The player has the matching remote. Recall it.
					instance.Destroy();
					const dData = world.get(remoteEntity, Components.Drone)!;
					world.set(remoteEntity, Components.Drone, {
						...dData,
						deployed: false,
						instance: undefined,
					});
					this.syncClientInventory(player);
					print(`${player.Name} recalled their drone.`);
				} else {
					// Player doesn't have the right remote
					print("You need the matching Drone Remote to pick this up!");
				}
				return;
			}

			// Prop pickups are handled by PropService
			if (!ALL_ITEMS.includes(instance.Name)) return;

			// basic server-side distance check (the client TODO)
			const root = player.Character?.PrimaryPart;
			const pos = instance.IsA("Model") ? instance.GetPivot().Position : (instance as BasePart).Position;
			if (root === undefined || root.Position.sub(pos).Magnitude > 15) return;

			if (isInfiniteSource(instance)) {
				// source stays in the world. Pass undefined so the player gets a brand new entity
				// (existingEntity would move the world item's entity into the inventory).
				this.addItemToProfile(player, instance.Name, ITEM_ICON_MAP[instance.Name], undefined);
				return;
			}

			const itemEntity = ref.find(instance);
			if (!canPickUpItem(player, itemEntity)) return;
			if (itemEntity !== undefined) clearDeathDrop(itemEntity);
			instance.Destroy();
			this.addItemToProfile(player, instance.Name, ITEM_ICON_MAP[instance.Name], itemEntity);
		});

		RemoteEvents.requestSetHand.connect((player, hand) => {
			if (hand !== "Right" && hand !== "Left") return;
			this.setHeldHand(player, hand);
		});

		RemoteEvents.requestDropAmmo.connect((player, ammoType, amount) => {
			if (!typeIs(ammoType, "string") || !typeIs(amount, "number") || amount !== amount) return;
			this.dropAmmo(player, ammoType, amount);
		});

		RemoteEvents.requestSlotToSpare.connect((player, slot) => {
			if (!typeIs(slot, "string")) return;
			print("requets")
			this.slotToSpare(player, slot);
		});
		RemoteEvents.requestSpareToSlot.connect((player, name, amount, slot) => {
			if (!typeIs(name, "string") || !typeIs(amount, "number") || !typeIs(slot, "string")) return;
			this.spareToSlot(player, name, amount, slot);
		});

		this.registerSlotSwitchGuard((player, pe) => {
			if (getBrokenLegCount(pe) < 2) return true;
			const root = player.Character?.PrimaryPart;
			return root === undefined || new Vector3(root.AssemblyLinearVelocity.X, 0, root.AssemblyLinearVelocity.Z).Magnitude < 0.5;
		});

		this.registerSlotSwitchGuard((player, _pe, slotNumber) => {
			const items = this.getProfile(player)?.Data.Items;
			if (items === undefined) return true;
			const target = (findItemBySlot(items, "H" + slotNumber) as ItemData | undefined)?.name;
			const off = (findItemBySlot(items, OFFHAND_SLOT) as ItemData | undefined)?.name;
			return !(isTwoHanded(target) && off !== undefined && off !== EMPTY_ITEM_NAME);
		});


		//TODO turn ammo to entity. id rather not do this interception and turn dropped ammo into an entity holding data instead. a world item with ammmo
		this.registerDropInterceptor((player, _pe, slot) => {
			const item = this.getProfile(player)?.Data.Items.find((i) => i.slot === slot);
			if (!item || AMMO_BY_ITEM[item.name] === undefined) return false;
			const n = item.amount ?? 1;
			this.slotToSpare(player, slot);
			this.dropAmmo(player, AMMO_BY_ITEM[item.name], n);
			return true;
		});

		RemoteEvents.requestSetAmmoPriority.connect((player, order) => {
			if (!typeIs(order, "table")) return;
			this.setAmmoPriority(player, order as string[]);
		});
	}

	public registerActionGuard(fn: (player: Player, slots: string[]) => boolean) {
		this.actionGuards.push(fn);
	}

	/** Clones, welds and registers the held model. The ONLY place a held model is created. */
	public equipModel(player: Player, playerEntity: Entity, itemEntity: Entity, itemName: string, opts?: { offhand?: boolean; role?: OffhandRole },): Model | undefined {
		const template = ItemAssets[itemName];
		const character = player.Character;
		if (template === undefined || character === undefined) return undefined;

		const model = template.Clone() as BaseItemModel;
		model.SetAttribute(EQUIPPED_CLONE_ATTRIBUTE, true); // tells the models.ts monitor to leave it alone
		prepareItemModel(model);
		model.Parent = character;

		// preferred hand (F key), switched to the working arm if it's limp
		const crutchHand = crutchHandOf(character);
		const mainHand = resolveHeldHand(playerEntity, this.heldHands.get(player) ?? "Right", crutchHand);
		const hand: Hand = opts?.offhand
			? opts.role === "Crutch" && crutchHand !== undefined ? crutchHand : (mainHand === "Right" ? "Left" : "Right")
			: mainHand;
		if (!opts?.offhand) character.SetAttribute(HELD_HAND_ATTRIBUTE, hand);
		else model.SetAttribute("OffhandModel", true);

		model.Parent = character;
		if (!weldItemToHand(model, character as Model, hand, opts?.role)) {
			model.Destroy();
			warn(`[equipModel] could not weld "${itemName}" (missing handle or arm?)`);
			return undefined;
		}

		ref.set(model, itemEntity); // model -> entity lookup, same as the npc path
		world.set(itemEntity, Components.ItemModel, model); // clearEquipped / setHeldHand read this

		const relation = opts?.offhand ? Components.OffhandEquipped : Components.CurrentlyEquipped;
		world.set(playerEntity, pair(relation, itemEntity) as Id, itemName);
		this.publishAmmo(player);
		return model;
	}

	public setHeldHand(player: Player, hand: Hand) {
		this.heldHands.set(player, hand); // remember the PREFERENCE, not the resolved hand
		const character = player.Character;
		const playerEntity = ref.find(player);
		if (character === undefined || playerEntity === undefined) return;
		const effective = resolveHeldHand(playerEntity, hand);
		character.SetAttribute(HELD_HAND_ATTRIBUTE, effective);
		const itemEntity = world.target(playerEntity, Components.CurrentlyEquipped);
		const model = itemEntity !== undefined ? world.get(itemEntity, Components.ItemModel) : undefined;
		if (model !== undefined) weldItemToHand(model, character, effective);
	}

	private playerAdded(player: Player) {
		const profile = DataStore.StartSessionAsync(`${player.UserId}`, {
			Cancel: () => {
				return player.Parent !== Players;
			},
		});

		if (profile) {
			SessionStart.set(player, os.time());
			profile.AddUserId(player.UserId);
			profile.Reconcile();

			if (!profile.Data.Items.some((i) => i.slot === OFFHAND_SLOT)) {
				profile.Data.Items.push(createEmptyItem(OFFHAND_SLOT, "Offhand"));
			}

			if (!profile.Data.Items.some((i) => i.slot === CHIP_SLOT)) profile.Data.Items.push(createEmptyItem(CHIP_SLOT, "Chip"));

			//these lines reset your items
			// profile.Data.Items = defaultProfileData.Items.map((item) => ({ ...item }));

			// profile.Data.Ammo = { "45": 30, "7.62": 30, ".50": 30 } //o yeah TODO wipe this off

			const ammo: Record<string, number> = {};
			for (const t of AMMO_TYPES) ammo[t] = isShell(t) ? 16 : 30; // TODO wipe, test values
			profile.Data.Ammo = ammo;

			// print(profile.Data.Ammo)
			// print(profile.Data.Chips)

			// print("CLEAR!")
			// profile.Data.dossiers.clear();
			// profile.Data.dossiers = defaultDossierData.map((dossier) => ({ ...dossier }));
			// profile.Data.equippedDossier = profile.Data.dossiers[0];

			if (player.Parent === Players) {
				Profiles.set(player, profile);
				this.publishReserve(player); // <- add
				// character may already be ready (profile loaded after spawn)
				if (this.readyCharacters.has(player)) this.onCharacterReady(player);
			} else {
				profile.EndSession();
			}
		} else {
			player.Kick("profile load fail");
		}
	}

	public getProfile(player: Player): Profile<ProfileData> | undefined {
		return Profiles.get(player);
	}

	/** Broadcasts server data for client displaying (changing items, dropping item cleanup, etc) */
	public syncClientInventory(player: Player) {
		this.healInventory(player);
		const profile = this.getProfile(player);
		if (!profile) return;

		// Keep profile item stats synced with ECS item entity state
		this.syncItemComponentsToProfile(player);

		RemoteEvents.inventorySync.fire(player, profile.Data.Items, profile.Data.currentSlot);
		this.notifySync(player, profile);

		const currentSlotItem = findItemBySlot(profile.Data.Items, "H" + profile.Data.currentSlot) as ItemData;
		const heldName = this.medicalHidden.has(player) ? EMPTY_ITEM_NAME : (currentSlotItem.name ?? EMPTY_ITEM_NAME);
		const playerEntity = ref.find(player);
		const assetModel = ItemAssets[currentSlotItem.name];

		const currentItemName = heldName; // was: currentSlotItem?.name ?? EMPTY_ITEM_NAME
		this.accessoryService.syncItemAccessories(player, profile.Data.Items, currentItemName);

		if (playerEntity === undefined) return;
		if (world.get(playerEntity, Components.CarriedProp) !== undefined) return; //dont sync inventory if carrying prop

		const wcsCharacter = world.get(playerEntity, Components.WCSCharacter);
		const character = player.Character;
		const oldItemEntity = world.target(playerEntity, Components.CurrentlyEquipped);

		if (oldItemEntity !== undefined) {
			for (const listener of this.unequipListeners) listener(player, playerEntity, wcsCharacter);
			this.clearEquipped(playerEntity);
			world.set(playerEntity, Components.AnimationQueue, []);
		}
		character?.SetAttribute("Chip", (findItemBySlot(profile.Data.Items, CHIP_SLOT) as ItemData | undefined)?.name ?? "");

		this.clearEquipped(playerEntity, Components.OffhandEquipped); // always, independent of main
		this.publishAmmo(player);

		// ---- offhand role ----
		const offName = (findItemBySlot(profile.Data.Items, OFFHAND_SLOT) as ItemData | undefined)?.name ?? EMPTY_ITEM_NAME;
		const leg = getBrokenLegSide(playerEntity);
		const crutchHand = leg !== undefined && canBeCrutch(offName) && !isArmDisabled(playerEntity, leg) ? leg : undefined;
		let role: OffhandRole = this.medicalHidden.has(player) ? "None" : getOffhandRole(heldName, offName, crutchHand);
		if (role === "Akimbo" && (isArmDisabled(playerEntity, "Right") || isArmDisabled(playerEntity, "Left"))) role = "None";

		if (role === "None" && offName !== EMPTY_ITEM_NAME && !this.medicalHidden.has(player)
			&& ITEM_METADATA[offName]?.canBeDualWielded !== true) {
			const idx = findFirstEmptySlotIndex(profile.Data.Items);
			if (idx !== -1 && profile.Data.Items[idx].slot !== OFFHAND_SLOT) {
				this.moveOrSwapItemInProfile(player, OFFHAND_SLOT, profile.Data.Items[idx].slot);
				return; // that call re-syncs
			}
		}

		const activeCrutch = role === "Crutch" ? crutchHand : undefined;
		const mainHandNow = resolveHeldHand(playerEntity, this.heldHands.get(player) ?? "Right", crutchHand);
		const offSide: Hand = mainHandNow === "Right" ? "Left" : "Right";
		character?.SetAttribute("OffhandSide", offSide);
		character?.SetAttribute("OffhandLocked", isArmDisabled(playerEntity, offSide));

		// crutch count: the offhand crutch, plus a crutch-capable main-hand item when both legs are broken
		let crutches = role === "Crutch" ? 1 : 0;
		if (role === "Crutch" && getBrokenLegCount(playerEntity) === 2 && canBeCrutch(heldName)) crutches = 2;
		if (character !== undefined) applyLimbMovement(playerEntity, character, crutches);

		// const activeCrutch = role === "Crutch" ? crutchHand : undefined;

		character?.SetAttribute("OffhandRole", role);
		character?.SetAttribute("OffhandItem", role === "None" ? "" : offName);
		character?.SetAttribute(CRUTCH_HAND_ATTRIBUTE, role === "Crutch" ? crutchHand : undefined);

		reconcileArms(playerEntity);

		// print("offhand", heldName, offName, role);

		if (wcsCharacter !== undefined) {
			const mainId = heldName === EMPTY_ITEM_NAME ? FISTS_ID : heldName;
			// the offhand item contributes its own skills only when it is actually wielded (Akimbo).
			// A crutch must not swing or shoot.
			const offhandItemSkills = role === "Akimbo" ? getSkillsForItem(offName) : [];
			const gunSkill = ALL_FIREARMS.includes(heldName) ? [Akimbo] : [];
			this.applySkills(player, wcsCharacter, mainId, [...getOffhandSkills(role), ...offhandItemSkills, ...gunSkill]);
		}

		const inventory = world.get(playerEntity, Components.Inventory);
		if (inventory === undefined) return;

		if (character !== undefined) {
			character.SetAttribute(HELD_HAND_ATTRIBUTE, resolveHeldHand(playerEntity, this.heldHands.get(player) ?? "Right", crutchHand));
		}

		// offhand first, so it exists even when the main slot is empty (fists)
		if (role !== "None") {
			const offEntity = inventory.find((e) => world.get(e, Components.InventoryItem)?.slot === OFFHAND_SLOT);
			if (offEntity !== undefined) this.equipModel(player, playerEntity, offEntity, offName, { offhand: true, role });
		}

		if (heldName === EMPTY_ITEM_NAME) { this.equipFists(playerEntity); return; }
		if (!assetModel) { print("SYNCCLIENTINVENTORY: asset model missing"); return; }

		const itemEntity = inventory.find((e) => world.get(e, Components.InventoryItem)?.slot === "H" + profile.Data.currentSlot);
		if (itemEntity === undefined || character === undefined) return;
		this.equipModel(player, playerEntity, itemEntity, heldName, crutches === 2 ? { role: "Crutch" } : undefined);
	}

	/**this function only sends the inventorySync remote, updates just data, not repacking the whole item entity (for ammo displays)*/
	public updateClientInventory(player: Player) {
		const profile = this.getProfile(player);

		if (!profile) return;

		this.syncItemComponentsToProfile(player);
		this.publishAmmo(player);

		RemoteEvents.inventorySync.fire(player, profile.Data.Items, profile.Data.currentSlot);
		this.notifySync(player, profile);
	}

	public getCurrentHotbarSlot(player: Player): string | undefined {
		//returns H[slot]
		const profile = this.getProfile(player);
		if (!profile) return;
		return "H" + profile.Data.currentSlot;
	}

	// --- Inventory Modification Methods ---

	/* existingEntity = undefined means the entity is newly created. this will always use the existing entity if one exists for that item */
	public addItemToProfile(
		player: Player,
		itemName: string,
		iconId: string,
		existingEntity: Entity | undefined,
	): boolean {
		const profile = this.getProfile(player);
		if (!profile) return false;

		const inventory = profile.Data.Items;
		const numericSlot = profile.Data.currentSlot;
		const fullHotbarSlotId = `H${numericSlot}`;

		const isStackable = ALL_STACKABLE_ITEMS.includes(itemName);

		if (isStackable) {
			// Find first existing item with the same name anywhere in inventory
			const existingStackIndex = inventory.findIndex((i) => i.name === itemName);

			if (existingStackIndex !== -1) {
				// Ensure current amount exists, default to 1 if somehow missing on a non-empty item
				if (existingEntity !== undefined) world.delete(existingEntity); // merged into the stack
				const currentAmount = inventory[existingStackIndex].amount || 1;
				inventory[existingStackIndex].amount = currentAmount + 1;

				// print(
				// 	`[AddItem] Player ${player.Name} stacked ${itemName}. New amount: ${inventory[existingStackIndex].amount}`,
				// );
				this.syncClientInventory(player);
				return true;
			}
		}

		let targetIndex = -1;
		let isUpdatingCurrentSlot = false;

		// check if the player's currentSlot is empty
		const currentSlotIndex = inventory.findIndex((i) => i.slot === fullHotbarSlotId);

		if (currentSlotIndex !== -1 && inventory[currentSlotIndex].name === EMPTY_ITEM_NAME) {
			// if hotbar slot is empty, put the new item in this slot
			targetIndex = currentSlotIndex;
			isUpdatingCurrentSlot = true;
		} else {
			// if the currentSlot is not empty -> find the first general empty slot
			targetIndex = findFirstEmptySlotIndex(inventory);
		}

		if (targetIndex !== -1) {
			// Modifying profile.Data directly triggers the library's internal change detection
			const newItem: ItemData = {
				slot: inventory[targetIndex].slot,
				slotType: inventory[targetIndex].slotType,
				name: itemName,
				icon: iconId,
				amount: 1,
			};

			if (!existingEntity) {
				if (ALL_FIREARMS.includes(itemName)) {
					const capacity = FIREARM_SETTINGS[itemName as keyof typeof FIREARM_SETTINGS].CAPACITY;
					newItem.currentAmmo = capacity;
					newItem.maxAmmo = capacity;
				}

				if (CHAINSAW.includes(itemName)) {
					newItem.currentFuel = 50;
					newItem.maxFuel = 100;
					newItem.overheated = false;
				}
			}

			inventory[targetIndex] = newItem;

			this.makeItemToEntity(player, inventory[targetIndex], existingEntity);

			if (isUpdatingCurrentSlot) {
				// print(
				// 	`[AddItem] Player ${player.Name} automatically placed ${itemName} into current slot: ${fullHotbarSlotId}`,
				// );
			} else {
				// print(`[AddItem] Player ${player.Name} placed ${itemName} into empty slot at index: ${targetIndex}`);
			}

			this.syncClientInventory(player);
			return true;
		}

		// No empty slot found
		return false;
	}

	public setCurrentSlotInProfile(player: Player, slotNumber: string, force = false): boolean {
		const profile = this.getProfile(player);
		const playerEntity = ref.find(player);
		if (!profile) return false;
		if (playerEntity === undefined) return false;
		if (!force && profile.Data.currentSlot === slotNumber) return true;

		// Other services (e.g. LoadoutService skills) can block slot switching
		for (const guard of this.slotSwitchGuards) {
			if (!guard(player, playerEntity, slotNumber)) return false;
		}

		if (!VALID_HOTBAR_SLOTS.includes(slotNumber)) {
			warn(`[SetCurrentSlot] Player ${player.Name} attempted to set invalid slot: ${slotNumber}`);
			return false;
		}

		if (profile.Data.currentSlot === slotNumber) {
			return true;
		}

		if (playerEntity && world.get(playerEntity, Components.CarriedProp) !== undefined) {
			return false; // Can't switch slots with a prop in hands
		}

		// Modifying Data tracks changes automatically
		profile.Data.currentSlot = slotNumber;

		this.syncClientInventory(player);
		return true;
	}

	public moveOrSwapItemInProfile(player: Player, draggedSlot: string, targetSlot: string): boolean {
		const profile = this.getProfile(player);
		const playerEntity = ref.find(player);
		if (!profile || !playerEntity) return false;

		const items = profile.Data.Items;
		const dragged = items.find((i) => i.slot === draggedSlot);
		const target = items.find((i) => i.slot === targetSlot);

		if (!dragged || !target || dragged.name === EMPTY_ITEM_NAME) return false;
		if (targetSlot === OFFHAND_SLOT && !canGoOffhand(dragged.name)) return false;
		if (draggedSlot === OFFHAND_SLOT && target.name !== EMPTY_ITEM_NAME && !canGoOffhand(target.name)) return false;

		if (targetSlot === CHIP_SLOT && !isChip(dragged.name)) return false;
		if (draggedSlot === CHIP_SLOT && target.name !== EMPTY_ITEM_NAME && !isChip(target.name)) return false;

		if ((targetSlot === OFFHAND_SLOT || draggedSlot === OFFHAND_SLOT) && player.Character?.GetAttribute("OffhandLocked") === true) return false;

		if (!this.actionGuards.every((g) => g(player, [draggedSlot, targetSlot]))) return false;


		const curSlot = "H" + profile.Data.currentSlot;
		const after = (slot: string) =>
			slot === draggedSlot ? target.name : slot === targetSlot ? dragged.name : items.find((i) => i.slot === slot)?.name;
		const newMain = after(curSlot), newOff = after(OFFHAND_SLOT);
		const hasOff = newOff !== undefined && newOff !== EMPTY_ITEM_NAME;
		if (isTwoHanded(newMain) && hasOff) return false;
		// a two-handed item in the offhand is only legal as a crutch (broken leg)
		if (isTwoHanded(newOff) && getBrokenLegSide(playerEntity) === undefined) return false;

		// moving a stack to the offhand splits off ONE
		if (targetSlot === OFFHAND_SLOT && target.name === EMPTY_ITEM_NAME && (dragged.amount ?? 1) > 1) {
			dragged.amount = dragged.amount! - 1;
			const single: ItemData = { ...dragged, slot: target.slot, slotType: target.slotType, amount: 1 };
			items[items.indexOf(target)] = single;
			this.makeItemToEntity(player, single, undefined);
			this.syncClientInventory(player);
			return true;
		}

		const inv = world.get(playerEntity, Components.Inventory);
		const entityAt = (slot: string) => inv?.find((e) => world.get(e, Components.InventoryItem)?.slot === slot);
		const draggedEntity = entityAt(draggedSlot);
		const targetEntity = entityAt(targetSlot);

		const di = items.indexOf(dragged);
		const ti = items.indexOf(target);
		if (di === -1 || ti === -1) return false; // validated BEFORE touching the ECS

		items[ti] = { ...dragged, slot: target.slot, slotType: target.slotType };
		items[di] = { ...target, slot: dragged.slot, slotType: dragged.slotType };

		if (draggedEntity !== undefined)
			world.set(draggedEntity, Components.InventoryItem, { slot: targetSlot, slotType: slotTypeOf(targetSlot) });
		if (targetEntity !== undefined)
			world.set(targetEntity, Components.InventoryItem, { slot: draggedSlot, slotType: slotTypeOf(draggedSlot) });

		this.syncClientInventory(player);
		return true;
	}

	private healInventory(player: Player) {
		const profile = this.getProfile(player);
		const pe = ref.find(player);
		const inv = pe !== undefined ? world.get(pe, Components.Inventory) : undefined;
		if (!profile || pe === undefined || inv === undefined) return;

		const seen = new Set<string>();
		const keep: Entity[] = [];
		let changed = false;
		for (const e of inv) {
			const slot = world.get(e, Components.InventoryItem)?.slot;
			const item = slot !== undefined ? profile.Data.Items.find((i) => i.slot === slot) : undefined;
			if (slot === undefined || item === undefined || item.name === EMPTY_ITEM_NAME || seen.has(slot)) {
				world.delete(e); // orphan or duplicate
				changed = true;
				continue;
			}
			seen.add(slot);
			keep.push(e);
		}
		if (changed) world.set(pe, Components.Inventory, keep);
	}

	public removeItemFromProfile(player: Player, slot: string): boolean {
		const profile = this.getProfile(player);
		const playerEntity = ref.find(player);
		if (!profile || !playerEntity) return false;

		const inventory = profile.Data.Items;
		const droppedIndex = inventory.findIndex((i) => i.slot === slot);

		if (droppedIndex === -1) return false;

		const item = inventory[droppedIndex];
		if (item.name === EMPTY_ITEM_NAME) return false;

		//Purge item from ECS inventory
		const ecsInventory = world.get(playerEntity, Components.Inventory);
		if (ecsInventory) {
			const itemEntity = ecsInventory.find((e) => {
				const data = world.get(e, Components.InventoryItem);
				return data?.slot === slot;
			});

			if (itemEntity !== undefined) {
				// The entity is still in the inventory. This means it was consumed (like Molotov).
				// Remove it from the inventory array and delete it completely!
				const newInv = ecsInventory.filter((e) => e !== itemEntity);
				world.set(playerEntity, Components.Inventory, newInv);
				world.delete(itemEntity);
			}
		}

		inventory[droppedIndex] = createEmptyItem(item.slot, item.slotType);

		this.syncClientInventory(player);
		// print(`[RemoveItem] Player ${player.Name} dropped item ${item.name} from slot ${slot}`);
		return true;
	}

	/** Takes every item out of the player's inventory WITHOUT deleting the entities. The caller decides where they go. */
	public detachAllItems(player: Player): DetachedItem[] {
		const detached: DetachedItem[] = [];
		const playerEntity = ref.find(player);
		const profile = this.getProfile(player);
		if (playerEntity === undefined || profile === undefined) return detached;

		// snapshot first, removeItemFromProfile mutates the list as we go
		const snapshot = profile.Data.Items.filter((i) => i.name !== EMPTY_ITEM_NAME).map((i) => ({
			slot: i.slot,
			data: { ...i } as ItemData,
		}));

		for (const { slot, data } of snapshot) {
			const inventory = world.get(playerEntity, Components.Inventory);
			const itemEntity = inventory?.find((e) => world.get(e, Components.InventoryItem)?.slot === slot);
			if (itemEntity !== undefined) {
				world.set(
					playerEntity,
					Components.Inventory,
					inventory!.filter((e) => e !== itemEntity),
				);
				world.remove(itemEntity, Components.InventoryItem);
				detached.push({ entity: itemEntity, data });
			}
			// clears the profile slot (the entity is already out of the inventory, so it isn't deleted)
			this.removeItemFromProfile(player, slot);
		}
		return detached;
	}

	/** Turns a detached item entity into a world item at `cframe` (the models.ts monitor spawns the model). */
	public dropEntityInWorld(entity: Entity, cframe: CFrame) {
		world.add(entity, Components.WorldItem);
		world.set(entity, Components.Transform, cframe);
	}

	/** 	/** Drops every item the player owns around their character. Used on killbind. Returns the dropped entities. */
	public dropAllItems(player: Player): Entity[] {
		const root = player.Character?.PrimaryPart;
		const dropped: Entity[] = [];
		for (const { entity } of this.detachAllItems(player)) {
			// scatter in a ring so items don't spawn inside each other and get launched
			const angle = math.random() * math.pi * 2;
			const radius = 2 + math.random() * 2;
			const cframe =
				root !== undefined
					? root.CFrame.mul(new CFrame(math.cos(angle) * radius, 0.5, math.sin(angle) * radius))
					: new CFrame();
			this.dropEntityInWorld(entity, cframe);
			dropped.push(entity);
		}
		return dropped;
	}

	public refreshCurrentSlot(player: Player) {
		const profile = this.getProfile(player);
		if (!profile) return;

		// Get current slot from profile (e.g. "1") and re-run set logic
		const currentSlot = profile.Data.currentSlot ?? "1";
		this.setCurrentSlotInProfile(player, currentSlot, true); // force re-equip even if slot number didn't change
	}

	//
	//   ==========================   ECS UTILS    ========================= //
	//

	createInventoryEntities(player: Player, items: ItemData[]) {
		for (const item of items) {
			if (item.name !== EMPTY_ITEM_NAME) {
				this.makeItemToEntity(player, item, undefined);
			}
		}
	}

	makeItemToEntity(player: Player, item: ItemData, existingEntity: Entity | undefined) {
		const playerEntity = ref.find(player);
		if (playerEntity === undefined) return;

		const inv = world.get(playerEntity, Components.Inventory);
		if (inv === undefined) return;

		// 1. Reuse the existing entity, or create a new one if it doesn't exist
		const itemEntity = existingEntity ?? world.entity();

		world.set(itemEntity, Name, item.name);

		world.set(itemEntity, Components.InventoryItem, {
			slot: item.slot,
			slotType: item.slotType,
		});

		// 2. If it's recovered, clean up World tags. If new, set up default states.
		if (existingEntity) {
			world.remove(itemEntity, Components.WorldItem);
			world.remove(itemEntity, Components.Transform);
		} else {
			// Initialize default data strictly for NEW 
			if (ITEM_METADATA[item.name]?.hasWear) world.set(itemEntity, Components.Condition, 100);

			if (CHAINSAW.includes(item.name)) {
				const startingFuel = 50;
				world.set(itemEntity, Components.Chainsaw, {
					fuel: startingFuel,
					temp: 30,
					overheated: false,
				});
				item.currentFuel = item.currentFuel ?? startingFuel;
				item.maxFuel = item.maxFuel ?? 100;
				item.overheated = item.overheated ?? false;
			}

			if (ALL_FIREARMS.includes(item.name)) {
				const capacity = FIREARM_SETTINGS[item.name as keyof typeof FIREARM_SETTINGS].CAPACITY;
				world.set(itemEntity, Components.ChamberedAmmo, capacity);
				item.currentAmmo = item.currentAmmo ?? capacity;
				item.maxAmmo = item.maxAmmo ?? capacity;
			}

			if (DRONE.includes(item.name)) {
				world.set(itemEntity, Components.Drone, {
					deployed: false,
					speed: 15,
					cframe: new CFrame(),
					instance: undefined,
				});
			}
		}

		const newInv = [...inv];
		newInv.push(itemEntity);

		world.set(playerEntity, Components.Inventory, newInv);
	}

	private syncItemComponentsToProfile(player: Player) {
		const profile = this.getProfile(player);
		if (!profile) return;

		const playerEntity = ref.find(player);
		if (!playerEntity) return;

		const inventoryEntities = world.get(playerEntity, Components.Inventory);
		if (!inventoryEntities) return;

		for (const entity of inventoryEntities) {
			const invData = world.get(entity, Components.InventoryItem);
			if (!invData) continue;

			const item = profile.Data.Items.find((i) => i.slot === invData.slot);
			if (!item || item.name === "") continue;

			const cond = world.get(entity, Components.Condition);
			if (cond !== undefined) item.condition = cond;

			if (ALL_FIREARMS.includes(item.name)) {
				const ammo = world.get(entity, Components.ChamberedAmmo);
				const capacity = FIREARM_SETTINGS[item.name as keyof typeof FIREARM_SETTINGS].CAPACITY;
				if (ammo !== undefined) item.currentAmmo = ammo;
				item.maxAmmo = capacity;
			}

			if (CHAINSAW.includes(item.name)) {
				const chainsawData = world.get(entity, Components.Chainsaw);
				if (chainsawData) {
					item.currentFuel = chainsawData.fuel;
					const defaultFuelCapacity = 50;
					item.maxFuel = item.maxFuel ?? defaultFuelCapacity;
					item.overheated = chainsawData.overheated;
				}
			}

			if (DRONE.includes(item.name)) {
				const droneData = world.get(entity, Components.Drone);
				if (droneData) {
					item.droneDeployed = droneData.deployed ?? false;
					item.droneSpeed = droneData.speed ?? 15;
				}
			}
		}
	}

	/** Removes whatever is in CurrentlyEquipped. Placeholder fists entities are deleted, real item entities persist.
	 *  Public so PropService can use it. */
	public clearEquipped(playerEntity: Entity, relation = Components.CurrentlyEquipped) {
		const old = world.target(playerEntity, relation);
		if (old === undefined) return;
		world.remove(playerEntity, pair(relation, old));
		world.get(old, Components.ItemModel)?.Destroy();
		if (fistsEntities.has(old)) { fistsEntities.delete(old); world.delete(old); }
		else world.remove(old, Components.ItemModel);
	}


	/** Puts a fresh fists entity into CurrentlyEquipped. Used whenever the current hotbar slot is empty. */
	private equipFists(playerEntity: Entity) {
		const fistsEntity = world.entity();
		world.set(fistsEntity, Name, FISTS_ID);
		fistsEntities.add(fistsEntity);
		world.set(playerEntity, pair(Components.CurrentlyEquipped, fistsEntity) as unknown as Entity<string>, FISTS_ID);
	}

	/** Called by StartupService once the player entity has Inventory, WCSCharacter, Model etc. */
	public onCharacterReady(player: Player) {
		this.readyCharacters.add(player);
		const profile = this.getProfile(player);
		if (!profile) return; // playerAdded will call back when the profile finishes loading

		const playerEntity = ref.find(player);
		if (playerEntity === undefined) return;

		for (const listener of this.characterReadyListeners) listener(player, profile);
		for (const listener of this.profileLoadedListeners) listener(player, profile);

		// rebuild from scratch so respawns don't duplicate item entities
		this.clearEquipped(playerEntity);
		for (const e of world.get(playerEntity, Components.Inventory) ?? []) world.delete(e);
		world.set(playerEntity, Components.Inventory, []);
		this.createInventoryEntities(player, profile.Data.Items);

		this.syncClientInventory(player);
		RemoteEvents.statisticsSync.fire(player, profile.Data.TotalPlaytime);
	}

	private readonly syncListeners: SyncListener[] = [];
	public registerSyncListener(fn: SyncListener) { this.syncListeners.push(fn); }
	private notifySync(player: Player, profile: Profile<ProfileData>) {
		for (const l of this.syncListeners) l(player, profile);
	}

	/** Makes the character's skills match what `itemName` needs. Only the difference is created or destroyed. */
	private applySkills(player: Player, wcsCharacter: Character, itemName: string, extra: SkillClass[] = []) {
		let entry = this.equippedSkills.get(player);
		if (entry === undefined || entry.character !== wcsCharacter) {
			// first time, or respawn (the old Character and its skills are already destroyed)
			entry = { character: wcsCharacter, skills: new Map<SkillClass, Skill>() };
			this.equippedSkills.set(player, entry);
		}


		const wanted: SkillClass[] = [];
		for (const s of [...getSkillsForItem(itemName), ...extra]) if (!wanted.includes(s)) wanted.push(s);

		for (const [skillClass, skill] of entry.skills) {
			if (!wanted.includes(skillClass)) {
				skill.Destroy();
				entry.skills.delete(skillClass);
			}
		}
		for (const skillClass of wanted) {
			if (!entry.skills.has(skillClass)) entry.skills.set(skillClass, new skillClass(wcsCharacter));
		}
	}

	public setHeldHidden(player: Player, hidden: boolean) {
		if (this.medicalHidden.has(player) === hidden) return;
		if (hidden) this.medicalHidden.add(player);
		else this.medicalHidden.delete(player);
		this.syncClientInventory(player); // re-runs the equip logic
	}

	public isHeldHidden(player: Player) {
		return this.medicalHidden.has(player);
	}

	public publishAmmo(player: Player) {
		const pe = ref.find(player);
		const ch = player.Character;
		if (pe !== undefined && ch !== undefined) publishHandAmmo(pe, ch);
	}

	public getReserve(player: Player, ammoType: AmmoType): number {
		return this.getProfile(player)?.Data.Ammo[ammoType] ?? 0;
	}

	private publishReserve(player: Player) {
		const profile = this.getProfile(player);
		if (!profile) return;
		for (const t of AMMO_TYPES) player.SetAttribute(ammoAttribute(t), profile.Data.Ammo[t] ?? 0);
		for (const c of ALL_CHIPS) player.SetAttribute(`Spare_${c}`, profile.Data.Chips[c] ?? 0);
	}

	public setReserve(player: Player, ammoType: AmmoType, amount: number) {
		const profile = this.getProfile(player);
		if (!profile) return;
		profile.Data.Ammo[ammoType] = math.max(0, math.floor(amount));
		this.publishReserve(player);
	}

	/** Takes up to `wanted` from reserve and returns how many you got. Infinite ammo refills to 99 instead of draining. */
	public takeReserve(player: Player, ammoType: AmmoType, wanted: number): number {
		if (player.GetAttribute(INFINITE_AMMO_ATTRIBUTE) === true) {
			this.setReserve(player, ammoType, INFINITE_AMMO_COUNT);
			return wanted;
		}
		const have = this.getReserve(player, ammoType);
		const taken = math.min(have, wanted);
		this.setReserve(player, ammoType, have - taken);
		return taken;
	}

	public setInfiniteAmmo(player: Player, on: boolean) {
		player.SetAttribute(INFINITE_AMMO_ATTRIBUTE, on);
		if (on) for (const t of AMMO_TYPES) this.setReserve(player, t, INFINITE_AMMO_COUNT);
	}


	public dropAmmo(player: Player, ammoType: string, amount: number) {
		if (!(AMMO_TYPES as string[]).includes(ammoType)) return;
		const ammoTypeType = ammoType as AmmoType;
		const root = player.Character?.PrimaryPart;
		const have = this.getReserve(player, ammoTypeType);
		const count = math.min(math.floor(amount), have);
		if (root === undefined || count < 1) return;
		this.setReserve(player, ammoTypeType, have - count);

		const crate = new Instance("Part");
		crate.Name = "AmmoDrop";
		crate.Size = new Vector3(1, 0.6, 1.6);
		crate.Color = Color3.fromRGB(120, 100, 60);
		crate.Position = root.CFrame.mul(new CFrame(0, 0.5, -4)).Position;
		crate.SetAttribute("AmmoType", ammoTypeType);
		crate.SetAttribute("Amount", count);

		const prompt = new Instance("ProximityPrompt");
		prompt.ActionText = "Take";
		prompt.ObjectText = `${count}x ${AMMO_LABEL[ammoTypeType]}`;
		prompt.Parent = crate;
		let taken = false;
		prompt.Triggered.Connect((picker) => {
			if (taken) return;
			taken = true;
			this.setReserve(picker, ammoTypeType, this.getReserve(picker, ammoTypeType) + count);
			crate.Destroy();
		});
		crate.Parent = Workspace;
		game.GetService("Debris").AddItem(crate, 300);
	}

	public takeOne(player: Player, slot: string, keep: boolean): Entity | undefined {
		const profile = this.getProfile(player);
		const playerEntity = ref.find(player);
		if (!profile || playerEntity === undefined) return undefined;
		const index = profile.Data.Items.findIndex((i) => i.slot === slot);
		if (index === -1) return undefined;
		const item = profile.Data.Items[index];
		if (item.name === EMPTY_ITEM_NAME) return undefined;

		let result: Entity | undefined;
		if ((item.amount ?? 1) > 1) {
			item.amount = item.amount! - 1;
			if (keep) {
				result = world.entity();
				world.set(result, Name, item.name);
			}
		} else {
			const inventory = world.get(playerEntity, Components.Inventory) ?? [];
			const entity = inventory.find((e) => world.get(e, Components.InventoryItem)?.slot === slot);
			if (entity !== undefined) {
				world.set(playerEntity, Components.Inventory, inventory.filter((e) => e !== entity));
				if (keep) {
					world.remove(entity, Components.InventoryItem);
					result = entity;
				} else {
					world.get(entity, Components.ItemModel)?.Destroy();
					world.delete(entity);
				}
			}
			profile.Data.Items[index] = createEmptyItem(item.slot, item.slotType);
		}
		this.syncClientInventory(player);
		return result;
	}

	public dropSlot(player: Player, slot: string) {
		const playerEntity = ref.find(player);
		if (playerEntity === undefined || !this.getProfile(player)) return;
		const inventory = world.get(playerEntity, Components.Inventory);
		const itemEntity = inventory?.find((e) => world.get(e, Components.InventoryItem)?.slot === slot);
		if (itemEntity !== undefined) {
			world.set(playerEntity, Components.Inventory, inventory!.filter((e) => e !== itemEntity));
			world.remove(itemEntity, Components.InventoryItem);
			world.add(itemEntity, Components.WorldItem);
			const root = player.Character?.PrimaryPart;
			world.set(itemEntity, Components.Transform, root !== undefined ? root.CFrame.mul(new CFrame(0, 0.5, -4)) : new CFrame());
		}
		this.removeItemFromProfile(player, slot);
	}

	public dropHeldOnArmBreak(player: Player, hand: Hand) {
		const ch = player.Character;
		const profile = this.getProfile(player);
		if (ch === undefined || profile === undefined || this.medicalHidden.has(player)) return;

		const role = ch.GetAttribute("OffhandRole");
		if (role !== undefined && role !== "None" && ch.GetAttribute("OffhandSide") === hand) {
			this.dropSlot(player, OFFHAND_SLOT); // akimbo item or crutch on that arm
		}
		if (ch.GetAttribute(HELD_HAND_ATTRIBUTE) === hand) {
			const held = findItemBySlot(profile.Data.Items, "H" + profile.Data.currentSlot) as ItemData | undefined;
			if (held !== undefined && held.name !== EMPTY_ITEM_NAME) this.dropSlot(player, "H" + profile.Data.currentSlot);
		}
	}

	public getSpare(player: Player, name: string): number {
		const t = AMMO_BY_ITEM[name];
		return t !== undefined ? this.getReserve(player, t) : this.getProfile(player)?.Data.Chips[name] ?? 0;
	}
	private setSpare(player: Player, name: string, n: number) {
		const t = AMMO_BY_ITEM[name];
		if (t !== undefined) { this.setReserve(player, t, n); return; }
		const p = this.getProfile(player);
		if (!p) return;
		p.Data.Chips[name] = math.max(0, n);
		player.SetAttribute(`Spare_${name}`, p.Data.Chips[name]); // client reads this, no polling
	}

	public spareToSlot(player: Player, name: string, amount: number, slot: string) {
		const profile = this.getProfile(player);
		if (!profile || !typeIs(name, "string") || !typeIs(amount, "number") || amount !== amount) return;
		const chip = isChip(name);
		if (!chip && AMMO_BY_ITEM[name] === undefined) return;

		const ammoT = AMMO_BY_ITEM[name];
		if (ammoT !== undefined) {
			const targetItem = profile.Data.Items.find((i) => i.slot === slot);
			if (targetItem !== undefined && ALL_FIREARMS.includes(targetItem.name)) {
				this.loadAmmoIntoGun(player, ammoT, math.floor(amount), slot); // offhand slot allowed here
				return;
			}
		}

		const have = this.getSpare(player, name);
		const count = chip ? 1 : math.min(math.floor(amount), have);
		if (count < 1 || have < 1 || slot === OFFHAND_SLOT) return;
		if (slot === CHIP_SLOT && !chip) return;

		let target = profile.Data.Items.find((i) => i.slot === slot);
		if (!target) return;
		if (slot === CHIP_SLOT && target.name !== EMPTY_ITEM_NAME) { // swap: old chip goes back to spare
			this.slotToSpare(player, slot);
			target = profile.Data.Items.find((i) => i.slot === slot)!;
		}
		if (target.name !== EMPTY_ITEM_NAME) return; // other slots: empty only

		this.setSpare(player, name, have - count);
		const idx = profile.Data.Items.indexOf(target);
		profile.Data.Items[idx] = { slot, slotType: slotTypeOf(slot), name, icon: ITEM_ICON_MAP[name] ?? "", amount: count };
		this.makeItemToEntity(player, profile.Data.Items[idx], undefined);
		this.syncClientInventory(player);
	}

	public slotToSpare(player: Player, slot: string) {
		const item = this.getProfile(player)?.Data.Items.find((i) => i.slot === slot);
		if (!item || item.name === EMPTY_ITEM_NAME) return;
		if (!isChip(item.name) && AMMO_BY_ITEM[item.name] === undefined) return;
		const n = item.amount ?? 1;
		const name = item.name;
		// this.removeItemFromProfile(player, slot); // deletes entity, empties slot, syncs
		if (!this.removeItemFromProfile(player, slot)) return;
		this.setSpare(player, name, this.getSpare(player, name) + n);
	}

	public setAmmoPriority(player: Player, order: string[]) {
		const clean: AmmoType[] = [];
		for (const t of order) {
			if (typeIs(t, "string") && (AMMO_TYPES as string[]).includes(t) && !clean.includes(t as AmmoType)) clean.push(t as AmmoType);
		}
		for (const t of AMMO_TYPES) if (!clean.includes(t)) clean.push(t);
		this.ammoPriority.set(player, clean);
	}

	/** first accepted type, in the player's list order, that they still have (infinite ammo counts as having) */
	public pickAmmoType(player: Player, gunName: string): AmmoType | undefined {
		const accepted = acceptedAmmo(gunName);
		const infinite = player.GetAttribute(INFINITE_AMMO_ATTRIBUTE) === true;
		for (const t of this.ammoPriority.get(player) ?? AMMO_TYPES) {
			if (accepted.includes(t) && (infinite || this.getReserve(player, t) > 0)) return t;
		}
		return undefined;
	}

	/** drag & drop from SpareItems onto a gun slot. Only while that gun's mag is out. Order dragged = order fired. */
	public loadAmmoIntoGun(player: Player, t: AmmoType, amount: number, slot: string): boolean {
		const pe = ref.find(player);
		if (pe === undefined) return false;
		const entity = world.get(pe, Components.Inventory)?.find((e) => world.get(e, Components.InventoryItem)?.slot === slot);
		const name = entity !== undefined ? (world.get(entity, Name) as string | undefined) : undefined;
		if (entity === undefined || name === undefined || !ALL_FIREARMS.includes(name)) return false;
		if (!acceptedAmmo(name).includes(t)) return false;
		const mag = getMag(entity);
		if (!mag.out) return false;
		const capacity = FIREARM_SETTINGS[name as keyof typeof FIREARM_SETTINGS].CAPACITY as number;
		let loaded = 0;
		for (let i = 0; i < amount; i++) {
			const have = (world.get(entity, Components.ChamberedAmmo) as number | undefined) ?? 0;
			if (have >= capacity || this.takeReserve(player, t, 1) < 1) break;
			if (isMultiAmmo(name)) { normalizeLoaded(mag, have, DEFAULT_SHELL); mag.loaded.push(t); }
			world.set(entity, Components.ChamberedAmmo, have + 1);
			loaded++;
		}
		if (loaded > 0) this.updateClientInventory(player);
		return loaded > 0;
	}
}

