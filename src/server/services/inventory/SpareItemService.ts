// Layer 4 (top): depends on Inventory + AmmoReserve + GunInventory. Nothing depends on this.
import { Service, OnStart } from "@flamework/core";
import { RemoteEvents } from "server/network";
import { ALL_CHIPS, ALL_FIREARMS, AMMO_BY_ITEM, CHIP_SLOT, EMPTY_ITEM_NAME, OFFHAND_SLOT } from "shared/data/items/all";
import { ITEM_ICON_MAP } from "shared/data/items/icons";
import { isChip } from "shared/data/items/itemRegistry";
import { InventoryService } from "./InventoryService";
import { AmmoReserveService } from "./AmmoReserveService";
import { GunInventoryService } from "./GunInventoryService";
import { slotTypeOf } from "./slotType";

@Service({})
export class SpareItemService implements OnStart {
	constructor(
		private readonly inventory: InventoryService,
		private readonly reserves: AmmoReserveService,
		private readonly guns: GunInventoryService,
	) {
		inventory.registerSessionStartListener((player, profile) => {
			for (const c of ALL_CHIPS) player.SetAttribute(`Spare_${c}`, profile.Data.Chips[c] ?? 0);
		});
	}

	onStart() {
		RemoteEvents.requestSlotToSpare.connect((player, slot) => {
			if (!typeIs(slot, "string")) return;
			this.slotToSpare(player, slot);
		});
		RemoteEvents.requestSpareToSlot.connect((player, name, amount, slot) => {
			if (!typeIs(name, "string") || !typeIs(amount, "number") || !typeIs(slot, "string")) return;
			this.spareToSlot(player, name, amount, slot);
		});

		//TODO turn ammo to entity. dropped ammo should become a world item holding data instead of this interception
		this.inventory.registerDropInterceptor((player, _pe, slot) => {
			const item = this.inventory.getProfile(player)?.Data.Items.find((i) => i.slot === slot);
			if (!item || AMMO_BY_ITEM[item.name] === undefined) return false;
			const n = item.amount ?? 1;
			this.slotToSpare(player, slot);
			this.reserves.dropAmmo(player, AMMO_BY_ITEM[item.name], n);
			return true;
		});
	}

	public getSpare(player: Player, name: string): number {
		const t = AMMO_BY_ITEM[name];
		return t !== undefined
			? this.reserves.getReserve(player, t)
			: this.inventory.getProfile(player)?.Data.Chips[name] ?? 0;
	}

	private setSpare(player: Player, name: string, n: number) {
		const t = AMMO_BY_ITEM[name];
		if (t !== undefined) {
			this.reserves.setReserve(player, t, n);
			return;
		}
		const p = this.inventory.getProfile(player);
		if (!p) return;
		p.Data.Chips[name] = math.max(0, n);
		player.SetAttribute(`Spare_${name}`, p.Data.Chips[name]); // client reads this, no polling
	}

	public spareToSlot(player: Player, name: string, amount: number, slot: string) {
		const profile = this.inventory.getProfile(player);
		if (!profile || !typeIs(name, "string") || !typeIs(amount, "number") || amount !== amount) return;
		const chip = isChip(name);
		if (!chip && AMMO_BY_ITEM[name] === undefined) return;

		const ammoT = AMMO_BY_ITEM[name];
		if (ammoT !== undefined) {
			const targetItem = profile.Data.Items.find((i) => i.slot === slot);
			if (targetItem !== undefined && ALL_FIREARMS.includes(targetItem.name)) {
				this.guns.loadAmmoIntoGun(player, ammoT, math.floor(amount), slot); // offhand slot allowed here
				return;
			}
		}

		const have = this.getSpare(player, name);
		const count = chip ? 1 : math.min(math.floor(amount), have);
		if (count < 1 || have < 1 || slot === OFFHAND_SLOT) return;
		if (slot === CHIP_SLOT && !chip) return;

		let target = profile.Data.Items.find((i) => i.slot === slot);
		if (!target) return;
		if (slot === CHIP_SLOT && target.name !== EMPTY_ITEM_NAME) {
			// swap: old chip goes back to spare
			this.slotToSpare(player, slot);
			target = profile.Data.Items.find((i) => i.slot === slot)!;
		}
		if (target.name !== EMPTY_ITEM_NAME) return; // other slots: empty only

		this.setSpare(player, name, have - count);
		const idx = profile.Data.Items.indexOf(target);
		profile.Data.Items[idx] = {
			slot,
			slotType: slotTypeOf(slot),
			name,
			icon: ITEM_ICON_MAP[name] ?? "",
			amount: count,
		};
		this.inventory.makeItemToEntity(player, profile.Data.Items[idx], undefined);
		this.inventory.syncClientInventory(player);
	}

	public slotToSpare(player: Player, slot: string) {
		const item = this.inventory.getProfile(player)?.Data.Items.find((i) => i.slot === slot);
		if (!item || item.name === EMPTY_ITEM_NAME) return;
		if (!isChip(item.name) && AMMO_BY_ITEM[item.name] === undefined) return;
		const n = item.amount ?? 1;
		const name = item.name;
		if (!this.inventory.removeItemFromProfile(player, slot)) return; // deletes entity, empties slot, syncs
		this.setSpare(player, name, this.getSpare(player, name) + n);
	}
}
