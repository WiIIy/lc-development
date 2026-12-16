import { useState, useEffect } from "@rbxts/react";
import { Players } from "@rbxts/services";
import { ALL_CHIPS } from "shared/data/items/all";

export function useChipSpares(): Record<string, number> {
	const read = () => {
		const r: Record<string, number> = {};
		for (const c of ALL_CHIPS) r[c] = (Players.LocalPlayer.GetAttribute(`Spare_${c}`) as number | undefined) ?? 0;
		return r;
	};
	const [s, setS] = useState(read);
	useEffect(() => {
		setS(read());
		const conns = ALL_CHIPS.map((c) =>
			Players.LocalPlayer.GetAttributeChangedSignal(`Spare_${c}`).Connect(() => setS(read())));
		return () => conns.forEach((c) => c.Disconnect());
	}, []);
	return s;
}
