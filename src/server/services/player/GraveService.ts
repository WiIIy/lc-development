import { Service, OnStart } from "@flamework/core";
import { Workspace } from "@rbxts/services";
import world from "shared/world";
import { ALL_STACKABLE_ITEMS } from "shared/data/items/all";
import { getSetting } from "shared/data/settings/serverSettings";
import { InventoryService } from "../inventory/InventoryService";
import { recordDeathDrop } from "shared/utils/world/dropOwnership";

interface Grave {
	ownerUserId: number;
	items: DetachedItem[];
}

@Service({})
export class GraveService implements OnStart {
	private readonly graves = new Map<Part, Grave>();

	constructor(private readonly inventoryService: InventoryService) { }

	onStart(): void { }

	/** the single entry point for "this player died / killbound" */
	public handleDeath(player: Player) {
		if (getSetting("keepInventory")) return; // profile keeps the items, onCharacterReady rebuilds them
		if (getSetting("gravestones") && player.Character?.PrimaryPart !== undefined) {
			this.createGrave(player);
			return;
		}
		const dropped = this.inventoryService.dropAllItems(player);
		for (const entity of dropped) recordDeathDrop(entity, player.UserId);
	}

	private createGrave(player: Player) {
		const character = player.Character!;
		const root = character.PrimaryPart!;

		const items = this.inventoryService.detachAllItems(player);
		if (items.size() === 0) return;

		// settle the stone on the ground under the body
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = [character];
		const hit = Workspace.Raycast(root.Position, new Vector3(0, -60, 0), params);
		const position = hit !== undefined ? hit.Position.add(new Vector3(0, 1.5, 0)) : root.Position;

		// TODO: swap for a decorative model
		const part = new Instance("Part");
		part.Name = "Gravestone";
		part.Size = new Vector3(2, 3, 0.6);
		part.Anchored = true;
		part.Material = Enum.Material.Slate;
		part.Color = Color3.fromRGB(110, 110, 115);
		part.CFrame = new CFrame(position).mul(CFrame.Angles(0, math.rad(math.random(0, 359)), 0));
		part.SetAttribute("OwnerUserId", player.UserId);
		part.SetAttribute("OwnerName", player.Name);

		const surfaceGui = new Instance("SurfaceGui");
		surfaceGui.Name = "GraveInscription";
		surfaceGui.Face = Enum.NormalId.Front;
		surfaceGui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
		surfaceGui.PixelsPerStud = 50;
		surfaceGui.LightInfluence = 0.3;
		surfaceGui.Parent = part;

		const label = new Instance("TextLabel");
		label.Name = "InscriptionLabel";
		label.Size = UDim2.fromScale(0.9, 0.8);
		label.Position = UDim2.fromScale(0.05, 0.1);
		label.BackgroundTransparency = 1;
		label.Text = `Here lies ${player.Name}`;
		label.TextColor3 = Color3.fromRGB(235, 235, 240);
		label.TextScaled = true;
		label.Font = Enum.Font.Antique;
		label.Parent = surfaceGui;

		const prompt = new Instance("ProximityPrompt");
		prompt.KeyboardKeyCode = Enum.KeyCode.E;
		prompt.ActionText = "Collect belongings";
		prompt.ObjectText = `${player.Name}'s grave`;
		prompt.HoldDuration = 0.75;
		prompt.MaxActivationDistance = 8;
		prompt.RequiresLineOfSight = false;
		prompt.Parent = part;
		prompt.Triggered.Connect((who) => this.claim(who, part));

		part.Parent = Workspace;
		this.graves.set(part, { ownerUserId: player.UserId, items });
	}

	private claim(who: Player, part: Part) {
		const grave = this.graves.get(part);
		if (grave === undefined) return;
		if (!getSetting("playerGriefing") && who.UserId !== grave.ownerUserId) return; // not your grave

		this.graves.delete(part); // no double claims
		const overflowSpot = part.CFrame.mul(new CFrame(0, 1, -3));

		for (const { entity, data } of grave.items) {
			let placed = false;

			if (ALL_STACKABLE_ITEMS.includes(data.name)) {
				// stacks don't need the old entity, addItemToProfile stacks or makes a fresh one
				const amount = data.amount ?? 1;
				for (let i = 0; i < amount; i++) {
					if (this.inventoryService.addItemToProfile(who, data.name, data.icon, undefined)) placed = true;
					else break;
				}
				if (placed) world.delete(entity);
			} else {
				// reuse the entity so ammo / fuel survive
				placed = this.inventoryService.addItemToProfile(who, data.name, data.icon, entity);
			}

			if (!placed) {
				// didn't fit: onto the ground, still protected for the owner if griefing is off
				this.inventoryService.dropEntityInWorld(entity, overflowSpot);
				recordDeathDrop(entity, grave.ownerUserId);
			}
		}
		part.Destroy();
	}
}
