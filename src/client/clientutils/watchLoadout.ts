import { Players } from "@rbxts/services";
import { InventoryStore } from "client/ui/stores/InventoryStore";

export function watchLoadout(attrs: string[], cb: () => void) {
	let conns: RBXScriptConnection[] = [];
	let queued = false;
	const run = () => {
		if (queued) return;
		queued = true;
		task.defer(() => {
			queued = false;
			cb();
		});
	};
	const bind = (char: Model | undefined) => {
		conns.forEach((c) => c.Disconnect());
		conns = [];
		if (char === undefined) return;
		for (const a of attrs) conns.push(char.GetAttributeChangedSignal(a).Connect(run));
		run();
	};
	bind(Players.LocalPlayer.Character);
	Players.LocalPlayer.CharacterAdded.Connect(bind);
	InventoryStore.onChange(run);
	InventoryStore.onCurrentSlotChange(run);
}
