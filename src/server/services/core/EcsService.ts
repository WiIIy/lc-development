// src/server/services/EcsService.ts
import { Service, OnStart } from "@flamework/core";
import { Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { Entity, Id, pair, TagDiscriminator } from "@rbxts/jecs";
import { equipNpcWeapon, setupEvilWilly } from "shared/utils/ecs/setupEvilWilly";
import { getSetting } from "shared/data/settings/serverSettings";
import { BASE_WEAPON_IDS } from "shared/data/npcs/weaponsData";
import { setupFriendlyWilly } from "shared/utils/ecs/setupFriendlyWilly";

const DIFFICULTIES = ["easy", "normal", "hard"];

function isValidHealth(h: HealthData): boolean {
	return (
		typeIs(h.current, "number") && typeIs(h.max, "number") &&
		h.current > 0 && h.max > 0 && h.current <= h.max &&
		h.current === h.current && h.max === h.max && h.max < math.huge // NaN / inf
	);
}

@Service({})
export class EcsService implements OnStart {
	onStart(): void {
		RemoteEvents.addComponentToEntityReference.connect(
			(player, entityRef: Instance, component: Id<TagDiscriminator>, add: boolean, part:BasePart) => {
				const e = ref.find(entityRef);
				// print("toggle", entityRef, e, component, add, part);
				if (e === undefined) {
					warn(`[EcsService] no entity for ${entityRef?.GetFullName()}`);
					return;
				} else{
				// print("entity actually exists")
				}
				if (add){
					if (e !== undefined) {
						world.add(e, component);
						print( "added component "+ component + " to entity "+ e + "| has:" + world.has(e, component))
						part.SetAttribute("On", true)
					}
				} else {
					if (e !== undefined) {
						world.remove(e, component);
						print( "removed component "+ component + " to entity "+ e + "| has:" + world.has(e, component))
						part.SetAttribute("On", false)
					}
				}
				
			})

		RemoteEvents.requestRespawnEvilWilly.connect((_, config) => this.RespawnEvilWilly(config));
		RemoteEvents.requestSetModelPosition.connect((_, model, position) => this.setModelPosition(model, position));
		RemoteEvents.requestUpdateComponentValue.connect((_, model, update) => this.UpdateComponentValue(model, update));
		RemoteEvents.requestEquipWeapon.connect((_, model, id) => this.equipWeapon(model, id));
	
		RemoteEvents.requestRespawnFriendlyWilly.connect(() => {
			const old = Workspace.FindFirstChild("Characters")?.FindFirstChild("FriendlyWilly") as Model | undefined;
			if (old !== undefined) {
				const e = ref.find(old);
				if (e !== undefined) world.delete(e);
				old.Destroy();
			}
			setupFriendlyWilly();
		});
	}

	private enemyEntity(model: Model) {
		if (!typeIs(model, "Instance") || !model.HasTag("Enemy")) return undefined; // not an arbitrary instance
		const e = ref.find(model);
		if (e === undefined) warn(`[EcsService] no entity for ${model.GetFullName()}`);
		return e;
	}

	RespawnEvilWilly(config: EvilWillyConfig) {
		if (!isValidHealth(config.health) || !DIFFICULTIES.includes(config.difficulty) ||
			!BASE_WEAPON_IDS.includes(config.weaponId)) {
			warn("[EcsService] RespawnEvilWilly: rejected invalid config");
			return;
		}
		const old = Workspace.Characters.EvilWilly as Model | undefined;
		if (old !== undefined) {
			const e = ref.find(old);
			
		if (e !== undefined) {
				const item = world.target(e, Components.CurrentlyEquipped);
				if (item !== undefined) world.delete(item);
				world.delete(e); // entity first so OnRemove hooks still see the model}
				old.Destroy();
			}
		// the server-wide difficulty wins over whatever the test panel sent
		setupEvilWilly({ ...config, difficulty: getSetting("difficulty") });
	}}

	setModelPosition(model: Model, position: Vector3) {
		const e = this.enemyEntity(model);
		if (e === undefined) return;
		const root = world.get(e, Components.Basepart);
		if (root === undefined) return warn("[EcsService] setModelPosition: entity has no Basepart");
		// orientation all zeros; Transform follows the basepart on its own
		root.CFrame = new CFrame(position);
		root.AssemblyLinearVelocity = Vector3.zero;
		root.AssemblyAngularVelocity = Vector3.zero;
	}

	UpdateComponentValue(model: Model, update: ComponentUpdate) {
		const e = this.enemyEntity(model);
		if (e === undefined) return;
		
		switch (update.kind) {
			case "health":
				if (!isValidHealth(update.value)) return warn("[EcsService] rejected invalid health");
				world.set(e, Components.Health, { current: update.value.current, max: update.value.max });
				break;
			case "difficulty":
				if (!DIFFICULTIES.includes(update.value)) return warn("[EcsService] rejected invalid difficulty");
				world.set(e, Components.Difficulty, update.value);
				break;
			
		}
	}

	equipWeapon(model: Model, weaponId: string) {
		const e = this.enemyEntity(model);
		if (e === undefined) {print("no e");return};
		if (!BASE_WEAPON_IDS.includes(weaponId)) return warn(`[EcsService] unknown weapon "${weaponId}"`);
		equipNpcWeapon(e, weaponId);
	}
}