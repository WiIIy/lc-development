import { useEffect, useState } from "@rbxts/react";
import { Players } from "@rbxts/services";

export function useOffhandState() {
	const [state, setState] = useState<{ side: Hand; locked: boolean }>({ side: "Left", locked: false });
	useEffect(() => {
		let conns: RBXScriptConnection[] = [];
		const bind = (char?: Model) => {
			conns.forEach((c) => c.Disconnect());
			conns = [];
			if (char === undefined) return;
			const read = () =>
				setState({
					side: (char.GetAttribute("OffhandSide") as Hand | undefined) ?? "Left",
					locked: char.GetAttribute("OffhandLocked") === true,
				});
			conns.push(char.GetAttributeChangedSignal("OffhandSide").Connect(read));
			conns.push(char.GetAttributeChangedSignal("OffhandLocked").Connect(read));
			read();
		};
		bind(Players.LocalPlayer.Character);
		const added = Players.LocalPlayer.CharacterAdded.Connect(bind);
		return () => {
			added.Disconnect();
			conns.forEach((c) => c.Disconnect());
		};
	}, []);
	return state;
}
