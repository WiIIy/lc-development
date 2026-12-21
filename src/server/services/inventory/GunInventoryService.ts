// Layer 3: depends on InventoryService + AmmoReserveService.
import { Service, OnStart } from "@flamework/core";
import { Players } from "@rbxts/services";
import { Name } from "@rbxts/jecs";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import world from "shared/world";
import Components from "shared/components";
import { ALL_FIREARMS } from "shared/data/items/all";
import { FIREARM_SETTINGS } from "shared/data/items/stats/guns/gunStats";
import {
	acceptedAmmo,
	AMMO_TYPES,
	DEFAULT_SHELL,
	INFINITE_AMMO_ATTRIBUTE,
	isMultiAmmo,
} from "shared/data/items/stats/guns/ammoTypes";
import { getMag, normalizeLoaded, publishNextShell } from "shared/utils/akimbo/magState";
import { InventoryService } from "./InventoryService";
import { AmmoReserveService } from "./AmmoReserveService";
import { ServerContext } from "shared/ServerContext";
import { getHandItem, publishHandAmmo } from "shared/utils/akimbo/akimboHands";

@Service({})
export class GunInventoryService implements OnStart {
	private readonly ammoPriority = new Map<Player, AmmoType[]>();

	constructor(private readonly inventory: InventoryService, private readonly reserves: AmmoReserveService) {
		ServerContext.GunInventoryService = this;
	}

	onStart() {
		Players.PlayerRemoving.Connect((p) => this.ammoPriority.delete(p));

		RemoteEvents.requestSetAmmoPriority.connect((player, order) => {
			if (!typeIs(order, "table")) return;
			this.setAmmoPriority(player, order as string[]);
		});
	}

	public setAmmoPriority(player: Player, order: string[]) {
		const clean: AmmoType[] = [];
		for (const t of order) {
			if (typeIs(t, "string") && (AMMO_TYPES as string[]).includes(t) && !clean.includes(t as AmmoType))
				clean.push(t as AmmoType);
		}
		for (const t of AMMO_TYPES) if (!clean.includes(t)) clean.push(t);
		this.ammoPriority.set(player, clean);
	}

	/** first accepted type, in the player's list order, that they still have (infinite ammo counts as having) */
	public pickAmmoType(player: Player, gunName: string): AmmoType | undefined {
		const accepted = acceptedAmmo(gunName);
		const infinite = player.GetAttribute(INFINITE_AMMO_ATTRIBUTE) === true;
		for (const t of this.ammoPriority.get(player) ?? AMMO_TYPES) {
			if (accepted.includes(t) && (infinite || this.reserves.getReserve(player, t) > 0)) return t;
		}
		return undefined;
	}

	/** drag & drop from SpareItems onto a gun slot. Only while that gun's mag is out. Order dragged = order fired. */
	public loadAmmoIntoGun(player: Player, t: AmmoType, amount: number, slot: string): boolean {
		const pe = ref.find(player);
		if (pe === undefined) return false;
		const entity = world
			.get(pe, Components.Inventory)
			?.find((e) => world.get(e, Components.InventoryItem)?.slot === slot);
		const name = entity !== undefined ? (world.get(entity, Name) as string | undefined) : undefined;
		if (entity === undefined || name === undefined || !ALL_FIREARMS.includes(name)) return false;
		if (!acceptedAmmo(name).includes(t)) return false;
		const mag = getMag(entity);
		if (!mag.out) return false;
		const capacity = FIREARM_SETTINGS[name as keyof typeof FIREARM_SETTINGS].CAPACITY as number;
		let loaded = 0;
		for (let i = 0; i < amount; i++) {
			const have = (world.get(entity, Components.ChamberedAmmo) as number | undefined) ?? 0;
			if (have >= capacity || this.reserves.takeReserve(player, t, 1) < 1) break;
			if (isMultiAmmo(name)) {
				normalizeLoaded(mag, have, DEFAULT_SHELL);
				mag.loaded.push(t);
			}
			world.set(entity, Components.ChamberedAmmo, have + 1);
			loaded++;
		}
		//publish ammo to display shell
		const character = player.Character;
		if (loaded > 0 && character !== undefined) {
			const count = (world.get(entity, Components.ChamberedAmmo) as number | undefined) ?? 0;
			for (const hand of ["Left", "Right"] as Hand[]) {
				if (getHandItem(pe, character, hand)?.entity === entity) {
					publishNextShell(character, hand, name, entity, count);
				}
			}
		}
		if (loaded > 0) this.inventory.updateClientInventory(player);
		return loaded > 0;
	}
}
