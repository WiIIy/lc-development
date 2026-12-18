import { useEffect, useRef } from "@rbxts/react";
import { UserInputService } from "@rbxts/services";
import { createDragGhost } from "../inventory/DragGhost";
import { slotAtMouse } from "../inventory/dropTarget";

/** Returns `begin(input)`. Attach it to any InputBegan; the release listener is connected immediately (no effect delay). */
export function useItemDrag(icon: string, onSlot: (slot: string) => void) {
	const stop = useRef<() => void>();
	const latest = useRef({ icon, onSlot });
	latest.current = { icon, onSlot };
	useEffect(() => () => stop.current?.(), []);

	return (input: InputObject) => {
		if (input.UserInputType !== Enum.UserInputType.MouseButton1) return;
		stop.current?.();
		const ghost = createDragGhost(latest.current.icon);
		const up = UserInputService.InputEnded.Connect((i) => {
			if (i.UserInputType !== Enum.UserInputType.MouseButton1) return;
			stop.current?.(); // destroy the ghost BEFORE hit-testing so it can't be the thing under the mouse
			const slot = slotAtMouse();
			if (slot !== undefined) latest.current.onSlot(slot);
		});
		stop.current = () => {
			up.Disconnect();
			ghost.destroyGhost();
			stop.current = undefined;
		};
	};
}
