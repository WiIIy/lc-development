// Layer 2: depends on InventoryService only.
import { Service, OnStart } from "@flamework/core";
import { Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import {
	AMMO_LABEL,
	AMMO_TYPES,
	ammoAttribute,
	INFINITE_AMMO_ATTRIBUTE,
	INFINITE_AMMO_COUNT,
	isShell,
} from "shared/data/items/stats/guns/ammoTypes";
import { InventoryService } from "./InventoryService";
import { ServerContext } from "shared/ServerContext";

@Service({})
export class AmmoReserveService implements OnStart {
	constructor(private readonly inventory: InventoryService) {
		// registered in the constructor so it is in place before InventoryService starts loading profiles
		ServerContext.AmmoReserveService = this;
		this.inventory.registerSessionStartListener((player, profile) => {
			const ammo: Record<string, number> = {};
			for (const t of AMMO_TYPES) ammo[t] = isShell(t) ? 16 : 30; // TODO wipe, test values
			profile.Data.Ammo = ammo;
			this.publishReserve(player);
		});
	}

	onStart() {
		RemoteEvents.requestDropAmmo.connect((player, ammoType, amount) => {
			if (!typeIs(ammoType, "string") || !typeIs(amount, "number") || amount !== amount) return;
			this.dropAmmo(player, ammoType, amount);
		});
	}

	public getReserve(player: Player, ammoType: AmmoType): number {
		return this.inventory.getProfile(player)?.Data.Ammo[ammoType] ?? 0;
	}

	/** pushes the reserve to player attributes, the client reads these (no polling) */
	public publishReserve(player: Player) {
		const profile = this.inventory.getProfile(player);
		if (!profile) return;
		for (const t of AMMO_TYPES) player.SetAttribute(ammoAttribute(t), profile.Data.Ammo[t] ?? 0);
	}

	public setReserve(player: Player, ammoType: AmmoType, amount: number) {
		const profile = this.inventory.getProfile(player);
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
}