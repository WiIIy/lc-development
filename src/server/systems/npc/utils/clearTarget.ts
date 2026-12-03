import { Entity, Id, pair } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";

export function clearTarget(e: Entity) {
	const target = world.target(e, Components.Target);
	if (target === undefined) return;
	world.remove(e, pair(Components.Target as Entity, target) as unknown as Id);
}
