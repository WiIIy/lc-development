import { observer, ref } from "@willy/jecs-utils";
import world from "shared/world";
import { scheduler } from "shared/scheduler";
import { Controller, OnRender, OnStart, OnTick } from "@flamework/core";
import Make from "@rbxts/make";
import { Workspace } from "@rbxts/services";
import { pointedInstance, pointedItem } from "client/clientAtoms";
import { mouseRaycast } from "shared/utils/input/mouseRaycast";
import { HIGHLIGHTABLE_ITEMS } from "shared/data/items/highlightable";
import Components from "shared/components";
import { Wildcard, pair } from "@rbxts/jecs";

const HIGHLIGHT_RANGE = 43;

const highlight = Make("Highlight", {
	Parent: Workspace,
	Name: "Pointer Highlight",
	DepthMode: Enum.HighlightDepthMode.Occluded, //not AlwaysOnTop
	OutlineTransparency: 0.5,
});
highlight.OutlineColor = new Color3(1, 1, 1);
highlight.FillTransparency = 1;

function inWorkspace(instance: Instance): boolean {
	return (
		instance.Parent === Workspace ||
		instance.Parent?.Parent === Workspace ||
		instance.Parent?.Parent?.Parent === Workspace
	);
}

//clean entity number prefix ex: "331.Civilian" --> "Civilian"
function getBaseItemName(name: string): string {
	const dotIndex = name.find(".", 1, true)[0];
	return dotIndex !== undefined ? name.sub(dotIndex + 1) : name;
}

function isHighlightable(instance: Instance): boolean {
	const baseName = getBaseItemName(instance.Name);
	return HIGHLIGHTABLE_ITEMS.includes(baseName);
}

@Controller()
export class HeldItemController implements OnStart {
	onStart(): void {
		const currentlyEquippedObserver = observer(world.query(pair(Components.CurrentlyEquipped, Wildcard)), (e) => {
			print("currentlyEquipped", world.target(e, Components.CurrentlyEquipped));
		});
	}
}
