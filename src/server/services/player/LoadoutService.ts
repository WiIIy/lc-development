//src/server/services/LoadoutService.ts
import { Service } from "@flamework/core";
import { Profile } from "@rbxts/profile-store";
import { Character, Skill } from "@rbxts/wcs";
import { RemoteEvents } from "server/network";
import {
	ALL_THROWABLES,
	ALL_PISTOLS,
	ALL_SMGS,
	ALL_MELEE_WEAPONS,
	ALL_RIFLES,
	ALL_SNIPERS,
	CHAINSAW,
	MOLOTOV,
	FLASHLIGHT,
	JERRYCAN,
	LIGHTER,
	WALKMAN,
	DRONE,
	ANTLER,
	ALL_ITEMS,
	ALL_FIREARMS,
	EMPTY_ITEM_NAME,
	ItemAliases,
} from "shared/data/items/all";
import { ITEM_ICON_MAP } from "shared/data/items/icons";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { defaultDossierData } from "shared/data/profile/defaultDossierData";
import { InventoryService } from "../inventory/InventoryService";
import { AccessoryService } from "./AccessoryService";
// import { MeleeWeapon } from "shared/skills";
// import { Parry } from "shared/skills/parry";

//throwable is a skill
//melee is a moveset
// const SKILL_REGISTRY = [
// { items: ALL_THROWABLES, skill: Throw },
// { items: ALL_PISTOLS, skill: Pistol },
// { items: ALL_SMGS, skill: Smg },
// { items: ALL_MELEE_WEAPONS, skill: MeleeWeapon },
// { items: ALL_RIFLES, skill: Rifle },
// { items: ALL_SNIPERS, skill: Sniper },
// { items: CHAINSAW, skill: Chainsaw },
// { items: MOLOTOV, skill: Molotov },
// { items: FLASHLIGHT, skill: Flashlight },
// { items: JERRYCAN, skill: Jerrycan },
// { items: LIGHTER, skill: Lighter },
// { items: WALKMAN, skill: Walkman },
// { items: DRONE, skill: Drone },
// { items: ANTLER, skill: Antler },
// ];

/**
 * Loadouts (dossiers) and everything skill related.
 * Depends on InventoryService + AccessoryService; neither of them may import this file.
 * It plugs into InventoryService through its register*() hooks.
 */
@Service({})
export class LoadoutService {
	// Hooks are registered in the CONSTRUCTOR (not onStart) so they exist before InventoryService's
	// onStart begins loading profiles of players that are already in the server.
	constructor(
		private readonly inventoryService: InventoryService,
		private readonly accessoryService: AccessoryService,
	) {
		this.inventoryService.registerProfileLoadedListener((player, profile) => {
			RemoteEvents.dossierSync.fire(player, profile.Data.dossiers);
		});

		this.inventoryService.registerCharacterReadyListener((player, profile) => {
			// this.accessoryService.equipAccessories(player, profile.Data.equippedDossier.skills);
		});

		// Skill-based conditions that block switching hotbar slots
		this.inventoryService.registerSlotSwitchGuard((player, playerEntity, slotNumber) => {
			const char = player.Character;
			const wcsChar = char ? Character.GetCharacterFromInstance(char) : undefined;
			// const molotovSkill = wcsChar?.GetSkillFromConstructor(Molotov);
			// if (molotovSkill?.molotovIsLit) {
			// 	print("molotov is lit cant switch slots");
			// 	return false;
			// }

			// const droneSkill = wcsChar?.GetSkillFromConstructor(Drone);
			// if (droneSkill?.isViewingFeed) {
			// 	print("drone is viewing feed cant switch slots");
			// 	return false;
			// }
			return true;
		});

		// Previously equipped item is being removed -> remove its skills
		this.inventoryService.registerUnequipListener((player, playerEntity, wcsCharacter) => {
			// SKILL_REGISTRY.forEach((entry) => {
			// 	wcsCharacter?.GetSkillFromConstructor(entry.skill as never)?.Destroy(); //remove all previous skills
			// });
			// wcsCharacter?.GetSkillFromConstructor(Parry)?.Destroy(); //parry class has different animations depending on current item
		});

		// New item equipped -> give the matching skills
		this.inventoryService.registerEquippedListener((ctx) => {
			//can parry only if holding item
			// if (!ctx.wcsCharacter.GetSkillFromConstructor(Parry)) {
			// 	new Parry(ctx.wcsCharacter);
			// }
			// animation handling is handled in animation.ts by an observer
			//assign skill depending on item type within skill registry
			// for (const entry of SKILL_REGISTRY) {
			// 	const shouldHaveSkill = (entry.items as readonly string[]).includes(ctx.itemName);
			// 	ctx.wcsCharacter.SkillAdded.Fire(entry.skill as never);

			// 	this.reconcileSkill(ctx.wcsCharacter, entry.skill, shouldHaveSkill, ctx.charModel);
			// }
		});

		RemoteEvents.requestEquipLoadout.connect((player: Player, dossierName: string) => {
			this.equipDossier(player, dossierName);
		});
	}

	// --- Main function for swapping loadouts
	public equipDossier(player: Player, dossierName: string) {
		const profile = this.inventoryService.getProfile(player);
		if (!profile) return;

		// Find the selected dossier in the profile data
		const newDossier = profile.Data.dossiers.find((d) => d.build.buildName === dossierName);
		print("newDossier: ", newDossier, dossierName, profile.Data.dossiers);
		if (!newDossier) return;

		profile.Data.equippedDossier = newDossier;

		this.clearPlayerInventory(profile); // Clear current inventory and game-specific accessories
		// this.accessoryService.clearGameAccessories(player);
		this.accessoryService.deleteViewmodelAccessories(player);

		// const itemsToEquip = [newDossier.item1, newDossier.item2, newDossier.item3, newDossier.item4]; //Grant new loadout items

		// this.equipItem(player, itemsToEquip[0]);
		// this.equipItem(player, itemsToEquip[1]);
		// this.equipItem(player, itemsToEquip[2]);
		// this.equipItem(player, itemsToEquip[3]);

		// this.accessoryService.equipAccessories(player, newDossier.build.skills); // Equip new accessories based on the new skills

		this.inventoryService.syncClientInventory(player); // Push updates to the client
		print(`Successfully equipped loadout [${dossierName}] for ${player.Name}`);
	}

	private equipItem(player: Player, item: string | { item: string; amount?: number } | undefined) {
		if (item === undefined) return;

		let itemName = "";
		let amount = 1;

		if (typeOf(item) === "string") {
			itemName = item as string;
		} else {
			const itemObj = item as { item: string; amount?: number };
			itemName = itemObj.item;
			amount = itemObj.amount ?? 1;
		}

		if (itemName === "TBA" || itemName === "None") return;

		const internalName = ItemAliases[itemName] ?? itemName; // Convert external dossier name to internal asset name ---

		if (ALL_ITEMS.includes(internalName)) {
			// Use internalName for all subsequent checks
			if (!ALL_FIREARMS.includes(internalName)) {
				for (let i = 0; i < amount; i++) {
					this.inventoryService.addItemToProfile(
						player,
						internalName,
						ITEM_ICON_MAP[internalName] || "",
						undefined,
					);
				}
			} else {
				//firearm amount coresponds to bullet. you do not have 15 R50 guns
				this.inventoryService.addItemToProfile(
					player,
					internalName,
					ITEM_ICON_MAP[internalName] || "",
					undefined,
				);
			}
		} else {
			print(
				`[${itemName}] (Internal: ${internalName}) doesn't exist yet! Attempted to give loadout to ${player.Name}`,
			);
		}
	}

	// Helper: Wipes the hotbar and backpack
	private clearPlayerInventory(profile: Profile<ProfileData>) {
		profile.Data.Items.forEach((item) => {
			item.name = EMPTY_ITEM_NAME;
			item.icon = "";
			item.amount = 0;
		});
		profile.Data.currentSlot = "1";
	}

	private reconcileSkill(
		wcsCharacter: Character,
		SkillConstructor: new (character: Character) => Skill,
		shouldHave: boolean,
		charModel: Model,
	) {
		const existingSkill = wcsCharacter.GetSkillFromConstructor(SkillConstructor as never);

		if (shouldHave) {
			// print("should have", SkillConstructor);
			if (!existingSkill) {
				const newSkill = new SkillConstructor(wcsCharacter);
				// print("skill equipped" , newSkill.GetName(), shouldHave);
				newSkill.Destroyed.Connect(() => {
					AnimationUtils.clearAllAnimations(charModel, 0.2, ["carrying", "dragging1", "dragging2"]);
				});
			}
		} else {
			if (existingSkill) {
				// Hook up cleanup logic before destroying
				existingSkill.Destroyed.Connect(() => {
					print("does this even run bro");
					AnimationUtils.clearAllAnimations(charModel, 0.2, ["carrying", "dragging1", "dragging2"]);
				});
				existingSkill.Destroy();
			}
		}
	}
}