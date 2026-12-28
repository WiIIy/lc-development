// src/server/services/RegionService.ts
import { OnStart, Service } from "@flamework/core";
import { Players, Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import { LIGHTING_REGIONS } from "shared/data/settings/lightingRegions";

const CHECK_INTERVAL = 0.2;
/** extra studs before you count as having left, so standing on an edge doesn't flicker */
const EXIT_MARGIN = 2;

@Service({})
export class RegionService implements OnStart {
	private readonly current = new Map<Player, BasePart>();
	private folder?: Instance;

	onStart(): void {
		Players.PlayerRemoving.Connect((player) => this.current.delete(player));
		RemoteEvents.requestRegionSync.connect((player) => {
			RemoteEvents.regionChanged.fire(player, this.current.get(player)?.Name);
		});

		task.spawn(() => {
			const folder = Workspace.WaitForChild("Regions");
			this.folder = folder;
			folder.DescendantAdded.Connect((child) => this.setup(child));
			for (const child of folder.GetDescendants()) this.setup(child);

			while (true) {
				for (const player of Players.GetPlayers()) this.update(player);
				task.wait(CHECK_INTERVAL);
			}
		});
	}

	/** region parts are invisible markers that bullets and raycasts pass through */
	private setup(part: Instance) {
		if (!part.IsA("BasePart")) return;
		if (LIGHTING_REGIONS[part.Name] === undefined) warn(`[RegionService] no settings for region "${part.Name}"`);
		part.Anchored = true;
		part.Transparency = 1;
		part.CanCollide = false;
		part.CanTouch = false;
		part.CanQuery = false;
		part.CastShadow = false;
	}

	/** treats every region as a box, rotation included */
	private contains(part: BasePart, position: Vector3, margin: number) {
		const offset = part.CFrame.PointToObjectSpace(position);
		const half = part.Size.div(2);
		return (
			math.abs(offset.X) <= half.X + margin &&
			math.abs(offset.Y) <= half.Y + margin &&
			math.abs(offset.Z) <= half.Z + margin
		);
	}

	/** the smallest region wins, so a room inside a bigger area overrides it */
	private findRegion(position: Vector3, previous: BasePart | undefined): BasePart | undefined {
		let best: BasePart | undefined;
		let bestVolume = math.huge;
		for (const part of this.folder!.GetDescendants()) {
			if (!part.IsA("BasePart") || LIGHTING_REGIONS[part.Name] === undefined) continue;
			if (!this.contains(part, position, part === previous ? EXIT_MARGIN : 0)) continue;
			const volume = part.Size.X * part.Size.Y * part.Size.Z;
			if (volume < bestVolume) {
				best = part;
				bestVolume = volume;
			}
		}
		return best;
	}

	private update(player: Player) {
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const previous = this.current.get(player);
		const region = root !== undefined ? this.findRegion(root.Position, previous) : undefined;
		if (region === previous) return;

		if (region !== undefined) this.current.set(player, region);
		else this.current.delete(player);

		// walking between two parts with the same name changes nothing for the client
		if (region?.Name !== previous?.Name) RemoteEvents.regionChanged.fire(player, region?.Name);
	}
}