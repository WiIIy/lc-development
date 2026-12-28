// Layer 0: depends on NO other inventory service. InventoryService depends on this one.
import { Service, OnStart } from "@flamework/core";
import { Entity, Id, Name, pair } from "@rbxts/jecs";
import { Character, Skill } from "@rbxts/wcs";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import world from "shared/world";
import Components from "shared/components";
import { ItemAssets } from "shared/data/items/modelassets";
import { HELD_HAND_ATTRIBUTE, prepareItemModel, weldItemToHand } from "shared/data/items/weldItems";
import { crutchHandOf, resolveHeldHand } from "shared/utils/medical/armState";
import { getSkillsForItem, SkillClass } from "shared/data/items/ItemSkillRegistry";
import { EQUIPPED_CLONE_ATTRIBUTE } from "shared/utils/npc/attack/npcHeldWeapon";
import { publishHandAmmo } from "shared/utils/akimbo/akimboHands";

export const FISTS_ID = "fists"; // must match the key in PlayerMeleeWeaponStats
const fistsEntities = new Set<Entity>(); // placeholder entities we own, so we can clean them up

@Service({})
export class EquipmentService implements OnStart {
	private readonly heldHands = new Map<Player, Hand>();
	private readonly equippedSkills = new Map<Player, { character: Character; skills: Map<SkillClass, Skill> }>();

	onStart() {
		RemoteEvents.requestSetHand.connect((player, hand) => {
			if (hand !== "Right" && hand !== "Left") return;
			this.setHeldHand(player, hand);
		});
	}

	/** the PREFERRED hand (F key), not the resolved one */
	public getHeldHand(player: Player): Hand {
		return this.heldHands.get(player) ?? "Right";
	}

	/** called by InventoryService on PlayerRemoving */
	public clearPlayer(player: Player) {
		this.heldHands.delete(player);
		this.equippedSkills.delete(player);
	}

	/** Clones, welds and registers the held model. The ONLY place a held model is created. */
	public equipModel(
		player: Player,
		playerEntity: Entity,
		itemEntity: Entity,
		itemName: string,
		opts?: { offhand?: boolean; role?: OffhandRole },
	): Model | undefined {
		const template = ItemAssets[itemName];
		const character = player.Character;
		if (template === undefined || character === undefined) return undefined;

		const model = template.Clone() as BaseItemModel;
		model.SetAttribute(EQUIPPED_CLONE_ATTRIBUTE, true); // tells the models.ts monitor to leave it alone
		prepareItemModel(model);
		model.Parent = character;

		// preferred hand (F key), switched to the working arm if it's limp
		const crutchHand = crutchHandOf(character);
		const mainHand = resolveHeldHand(playerEntity, this.getHeldHand(player), crutchHand);
		const hand: Hand = opts?.offhand
			? opts.role === "Crutch" && crutchHand !== undefined
				? crutchHand
				: mainHand === "Right"
					? "Left"
					: "Right"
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

	/** Removes whatever is in CurrentlyEquipped. Placeholder fists entities are deleted, real item entities persist. */
	public clearEquipped(playerEntity: Entity, relation = Components.CurrentlyEquipped) {
		const old = world.target(playerEntity, relation);
		if (old === undefined) return;
		world.remove(playerEntity, pair(relation, old));
		world.get(old, Components.ItemModel)?.Destroy();
		if (fistsEntities.has(old)) {
			fistsEntities.delete(old);
			world.delete(old);
		} else world.remove(old, Components.ItemModel);
	}

	/** Puts a fresh fists entity into CurrentlyEquipped. Used whenever the current hotbar slot is empty. */
	public equipFists(playerEntity: Entity) {
		const fistsEntity = world.entity();
		world.set(fistsEntity, Name, FISTS_ID);
		fistsEntities.add(fistsEntity);
		world.set(playerEntity, pair(Components.CurrentlyEquipped, fistsEntity) as unknown as Entity<string>, FISTS_ID);
	}

	/** Makes the character's skills match what `itemName` needs. Only the difference is created or destroyed. */
	public applySkills(player: Player, wcsCharacter: Character, itemName: string, extra: SkillClass[] = []) {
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

	public publishAmmo(player: Player) {
		const pe = ref.find(player);
		const ch = player.Character;
		if (pe !== undefined && ch !== undefined) publishHandAmmo(pe, ch);
	}
}