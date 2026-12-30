//src/client/controllers/ObjectHighlighterController.ts
import { Controller, OnRender, OnStart, OnTick } from "@flamework/core";
import Make from "@rbxts/make";
import { Workspace } from "@rbxts/services";
import { pointedInstance, pointedItem } from "client/clientAtoms";
import { mouseRaycast } from "shared/utils/input/mouseRaycast";
import { HIGHLIGHTABLE_ITEMS } from "shared/data/items/highlightable";
import { isLimbItemName } from "shared/data/medical/amputationData";
import { LAPTOP_FOLDER, LAPTOP_NAME, LAPTOP_REACH } from "shared/data/camera/cameraData";

const HIGHLIGHT_RANGE = 43;

function laptopAt(hit: Instance): Model | undefined {
	const folder = Workspace.FindFirstChild(LAPTOP_FOLDER);
	if (folder === undefined) return undefined;

	let cur: Instance | undefined = hit;
	while (cur !== undefined) {
		if (cur.IsA("Model") && cur.Parent === folder) return cur;
		cur = cur.Parent;
	}
	return undefined;
}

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
	if (instance.GetAttribute("EquippedClone") === true) return false; // held by an npc
	const baseName = getBaseItemName(instance.Name);
	return HIGHLIGHTABLE_ITEMS.includes(baseName);
}

/** a severed limb lying on the ground (not held, stored or attached) */
function droppedLimbAt(hit: Instance): BasePart | undefined {
	const part = hit.Name === "LimbCollider" ? hit.Parent : hit;
	if (part === undefined || !part.IsA("BasePart")) return undefined;
	if (!isLimbItemName(part.GetAttribute("LimbItemName") as string | undefined)) return undefined;
	const collider = part.FindFirstChild("LimbCollider") as BasePart | undefined;
	return collider?.CanCollide === true ? part : undefined; // only dropped limbs collide
}

@Controller()
export class ObjectHighlighterController implements OnRender {
	private elapsedTime: number = 0;
	private readonly updateDelay: number = 1 / 10; // Target 10 updates per second (0.0333 seconds)
	private highlight: Highlight;
	currentObject: string | undefined;

	constructor() {
		this.highlight = highlight;
	}

	notCurrentObject(instance: Instance): boolean {
		return (
			this.currentObject !== instance.Name ||
			this.currentObject !== instance.Parent?.Name ||
			this.currentObject !== instance.Parent?.Parent?.Name
		);
	}
	highlightObjects(dt: number) {
		this.elapsedTime += dt;

		if (this.elapsedTime >= this.updateDelay) {
			this.elapsedTime = 0;

			const result = mouseRaycast(HIGHLIGHT_RANGE);

			if (result && result.Instance && this.notCurrentObject(result.Instance)) {
				const instance = result.Instance;
				const limb = droppedLimbAt(instance);

				const laptop =
					result.Position.sub(Workspace.CurrentCamera!.CFrame.Position).Magnitude <= LAPTOP_REACH
						? laptopAt(instance)
						: undefined;

				if (laptop !== undefined) {
					this.highlight.Parent = Workspace;
					this.highlight.Adornee = laptop;
					this.currentObject = laptop.Name;
					pointedInstance(laptop);
					pointedItem(undefined);
				} else if (limb !== undefined) {
					const name = limb.GetAttribute("LimbItemName") as string;
					this.highlight.Parent = Workspace;
					this.highlight.Adornee = limb;
					this.currentObject = name;
					pointedInstance(limb);
					pointedItem(name);
				} else if (instance.IsA("BasePart") && inWorkspace(instance) && isHighlightable(instance)) {
					this.highlight.Parent = result.Instance;
					this.highlight.Adornee = result.Instance;
					this.currentObject = result.Instance.Name;
					pointedInstance(instance);
					pointedItem(instance.Name);
				} else if (
					instance.Parent?.IsA("Model") &&
					instance.Parent.Name !== "Baseplate" &&
					instance.Parent.Name !== "Workspace" &&
					isHighlightable(instance.Parent)
				) {
					this.highlight.Parent = Workspace;
					this.highlight.Adornee = instance.Parent;
					this.currentObject = instance.Parent.Name;
					pointedInstance(instance.Parent);
					pointedItem(instance.Parent.Name);
				} else if (
					instance.Parent?.Parent?.IsA("Model") &&
					instance.Parent.Parent.Name !== "Baseplate" &&
					instance.Parent.Parent.Name !== "Workspace" &&
					isHighlightable(instance.Parent.Parent)
				) {
					this.highlight.Parent = Workspace;
					this.highlight.Adornee = instance.Parent.Parent;
					this.currentObject = instance.Parent.Name;
					pointedInstance(instance.Parent.Parent);
					pointedItem(instance.Parent.Parent.Name);
				} else if (instance.IsA("Seat")) {
					//seat
					this.highlight.Parent = Workspace;
					this.highlight.Adornee = instance.Parent;
					pointedInstance(instance);
					// pointedItem(instance.Parent?.Name);
				} else {
					this.highlight.Parent = undefined;
					pointedInstance(undefined);
					pointedItem(undefined);
				}

				// //if the object is still the same
				// if (this.currentObject !== undefined) {
				// 	pointedItem(this.currentObject);
				// } else {
				// 	//if the object is different
				// 	pointedInstance(undefined);
				// 	pointedItem(undefined);
				// }
			} else {
				this.highlight.Parent = undefined;
				pointedItem("");
				pointedInstance(undefined);
			}
			// print("inst", pointedInstance());
			// print("item", pointedItem());
		}
	}

	onRender(dt: number): void {
		this.highlightObjects(dt);
	}
}
