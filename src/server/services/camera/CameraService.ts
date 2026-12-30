// src/server/services/CameraService.ts
import { OnStart, Service } from "@flamework/core";
import { Players, Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import {
	CAMERA_FOLDER, canViewCamera, LAPTOP_FOLDER, LAPTOP_NAME, LAPTOP_REACH, PAN_ATTRIBUTE, PAN_INTERVAL, PAN_LIMIT, PAN_STEP, TABLET_NAME, viewedCameraOf, VIEWING_VALUE,
} from "shared/data/camera/cameraData";
import { InventoryService } from "../inventory/InventoryService";

@Service({})
export class CameraService implements OnStart {
	private lastPan = new Map<Player, number>();

	constructor(private readonly inventory: InventoryService) {}

	onStart(): void {
		RemoteEvents.requestViewCamera.connect((player, part, laptop) => this.view(player, part, laptop));
		const watch = (p: Player) => p.CharacterRemoving.Connect(() => this.set(p, undefined));
		Players.PlayerAdded.Connect(watch);
		Players.GetPlayers().forEach(watch);

		RemoteEvents.requestPanCamera.connect((player, direction) => this.pan(player, direction));
		Players.PlayerRemoving.Connect((p) => this.lastPan.delete(p));
	}

	private view(player: Player, part: BasePart | undefined, laptop: Model | undefined) {
		if (part === undefined) return this.set(player, undefined);
		const folder = Workspace.FindFirstChild(CAMERA_FOLDER);
		if (!typeIs(part, "Instance") || !part.IsA("BasePart") || part.Parent !== folder) return;

		// only trust the laptop if the player is really next to it
		const usedLaptop = this.nearLaptop(player, laptop) ? laptop : undefined;
		if (usedLaptop === undefined && !this.hasTablet(player)) return;
		if (!canViewCamera(part, usedLaptop)) return;
		this.set(player, part);
	}

	private hasTablet(player: Player) {
		const data = this.inventory.getProfile(player)?.Data;
		if (!data) return false;
		return data.Items.some((i) => i.slot === "H" + data.currentSlot && i.name === TABLET_NAME);
	}

	private nearLaptop(player: Player, laptop: Model | undefined) {
		if (!typeIs(laptop, "Instance") || !laptop.IsA("Model")) return false;
		const folder = Workspace.FindFirstChild(LAPTOP_FOLDER);
		if (folder === undefined || laptop.Parent !== folder) return false;
		const root = player.Character?.PrimaryPart;
		// a bit more than the client reach, since that one is measured from the camera
		return root !== undefined && root.Position.sub(laptop.GetPivot().Position).Magnitude <= LAPTOP_REACH + 4;
	}

	private set(player: Player, part: BasePart | undefined) {
		let value = player.FindFirstChild(VIEWING_VALUE) as ObjectValue | undefined;
		if (!value) {
			value = new Instance("ObjectValue");
			value.Name = VIEWING_VALUE;
			value.Parent = player;
		}
		value.Value = part;
		// with StreamingEnabled, stream the area around the camera instead of around the body
		if (Workspace.StreamingEnabled) player.ReplicationFocus = part;
	}

	private pan(player: Player, direction: number) {
		if (direction !== 1 && direction !== -1) return;
		const part = viewedCameraOf(player); // only the camera they're validly viewing
		if (!part) return;

		const now = os.clock();
		// slightly under the client interval so network jitter doesn't drop steps
		if (now - (this.lastPan.get(player) ?? 0) < PAN_INTERVAL * 0.7) return;
		this.lastPan.set(player, now);

		const current = (part.GetAttribute(PAN_ATTRIBUTE) as number | undefined) ?? 0;
		part.SetAttribute(PAN_ATTRIBUTE, math.clamp(current + direction * PAN_STEP, -PAN_LIMIT, PAN_LIMIT));
	}
}
