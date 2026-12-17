import { useState, useEffect } from "@rbxts/react";
import { Players } from "@rbxts/services";

export function useCharacterAttribute(name: string, fallback: string): string {
	const player = Players.LocalPlayer;
	const read = (c?: Model) => (c?.GetAttribute(name) as string | undefined) ?? fallback;
	const [value, setValue] = useState(read(player.Character));
	useEffect(() => {
		let attr: RBXScriptConnection | undefined;
		const bind = (c?: Model) => {
			attr?.Disconnect();
			attr = undefined;
			setValue(read(c));
			if (c) attr = c.GetAttributeChangedSignal(name).Connect(() => setValue(read(c)));
		};
		bind(player.Character);
		const added = player.CharacterAdded.Connect(bind);
		return () => {
			added.Disconnect();
			attr?.Disconnect();
		};
		// print(name)
	}, [name]);
	return value;
}
