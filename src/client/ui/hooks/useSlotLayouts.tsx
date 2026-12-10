// hooks/useSlotLayouts.ts
import React, { useEffect, useState } from "@rbxts/react";

type SlotLayouts = { [slot: string]: SlotLayoutData | undefined };

function layoutsEqual(a: SlotLayouts, b: SlotLayouts): boolean {
	for (const [k, v] of pairs(b)) {
		const o = a[k as string];
		if (o === undefined || o.position !== v.position || o.size !== v.size) return false;
	}
	for (const [k] of pairs(a)) if (b[k as string] === undefined) return false;
	return true;
}

export function useSlotLayouts(
	containerRef: React.MutableRefObject<Frame | undefined>,
	inventoryRef: React.MutableRefObject<Frame | undefined>,
	slotIds: string[],
	deps: unknown[] = [],
): SlotLayouts {
	const [layouts, setLayouts] = useState<SlotLayouts>({});

	useEffect(() => {
		const container = containerRef.current;
		const inventory = inventoryRef.current;
		if (!container || !inventory) return;

		const connections: RBXScriptConnection[] = [];
		let pending = false;

		const calculate = () => {
			const origin = inventory.AbsolutePosition;
			const Next: SlotLayouts = {};
			container
				.GetChildren()
				.filter((c): c is Frame => c.IsA("Frame"))
				.forEach((child, i) => {
					const id = slotIds[i];
					if (id === undefined) return;
					const rel = child.AbsolutePosition.sub(origin);
					Next[id] = {
						position: UDim2.fromOffset(rel.X, rel.Y),
						size: UDim2.fromOffset(child.AbsoluteSize.X, child.AbsoluteSize.Y),
					};
				});
			setLayouts((prev) => (layoutsEqual(prev, Next) ? prev : Next));
		};

		// batch bursts of signals into one recalculation after layout has settled
		const schedule = () => {
			if (pending) return;
			pending = true;
			task.defer(() => {
				pending = false;
				calculate();
			});
		};

		const watch = (g: GuiObject) => {
			connections.push(g.GetPropertyChangedSignal("AbsoluteSize").Connect(schedule));
			connections.push(g.GetPropertyChangedSignal("AbsolutePosition").Connect(schedule));
		};

		watch(container);
		watch(inventory);
		container.GetChildren().forEach((c) => c.IsA("GuiObject") && watch(c));
		connections.push(
			container.ChildAdded.Connect((c) => {
				if (c.IsA("GuiObject")) watch(c);
				schedule();
			}),
		);

		schedule();
		return () => connections.forEach((c) => c.Disconnect());
	}, deps);

	return layouts;
}
