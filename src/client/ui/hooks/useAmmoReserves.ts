// client/ui/hooks/useAmmoReserves.ts (new)
import { useEffect, useState } from "@rbxts/react";
import { Players } from "@rbxts/services";
import { AMMO_TYPES, ammoAttribute } from "shared/data/items/stats/guns/ammoTypes";

export function useAmmoReserves(): Record<AmmoType, number> {
	const player = Players.LocalPlayer;
	const read = () => {
		const r = {} as Record<AmmoType, number>;
		for (const t of AMMO_TYPES) r[t] = (player.GetAttribute(ammoAttribute(t)) as number | undefined) ?? 0;
		return r;
	};
	const [reserves, setReserves] = useState(read);
	useEffect(() => {
		setReserves(read());
		const conns = AMMO_TYPES.map((t) =>
			player.GetAttributeChangedSignal(ammoAttribute(t)).Connect(() => setReserves(read())),
		);
		return () => conns.forEach((c) => c.Disconnect());
	}, []);
	return reserves;
}
