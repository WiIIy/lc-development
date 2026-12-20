// src/server/services/StatCounterService.ts
import { Service, OnStart } from "@flamework/core";
import { Players } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import { ServerContext } from "shared/ServerContext";
import { InventoryService } from "../inventory/InventoryService";
import { GraveService } from "./GraveService";
import { ref } from "@willy/jecs-utils";
import { reportDeath } from "shared/utils/combat/killFeed";

/** sentinel cause: counted in Deaths.keybind, never in Deaths.total / Deaths.causes */
export const KEYBIND_CAUSE = "__keybind";
const UNKNOWN_CAUSE = "Unknown";
/** a marked cause older than this (seconds) is ignored, so a stale hit can't be blamed for a later death */
const CAUSE_WINDOW = 10;

type MarkedCause = { cause: string; at: number };

@Service({})
export class StatCounterService implements OnStart {
	private readonly lastCause = new Map<Player, MarkedCause>();

	constructor(
		private readonly inventoryService: InventoryService,
		private readonly graveService: GraveService
	) {
		ServerContext.StatCounterService = this;
	}

	onStart(): void {
		// every InventoryService sync (item moves, slot changes, ...) also pushes the full profile to the display
		this.inventoryService.registerSyncListener((player, profile) => {
			RemoteEvents.profileSync.fire(player, profile.Data);
		});
		this.inventoryService.registerProfileLoadedListener((player) => this.pushProfile(player));

		Players.PlayerAdded.Connect((player) => this.track(player));
		Players.GetPlayers().forEach((player) => this.track(player));
		Players.PlayerRemoving.Connect((player) => this.lastCause.delete(player));

		// the client controller may start after the first server sync, so it can ask again
		RemoteEvents.requestProfileSync.connect((player) => this.pushProfile(player));

		RemoteEvents.requestKeybindDeath.connect((player) => {
			const humanoid = player.Character?.FindFirstChildOfClass("Humanoid");
			if (humanoid === undefined || humanoid.Health <= 0) return;
			this.markDamageSource(player, KEYBIND_CAUSE);
			humanoid.Health = 0; // recordDeath -> GraveService.handleDeath decides what happens to the items
		});
	}

	/**
	 * Call this wherever damage is applied to a player (e.g. the melee hit callback):
	 *   ServerContext.StatCounterService?.markDamageSource(victimPlayer, attackerModel.Name);
	 * The most recent mark within CAUSE_WINDOW seconds becomes the death cause.
	 */
	public markDamageSource(player: Player, cause: string) {
		this.lastCause.set(player, { cause, at: os.clock() });
	}

	public pushProfile(player: Player) {
		const profile = this.inventoryService.getProfile(player);
		if (profile === undefined) {
			warn(`[StatCounterService] pushProfile: ${player.Name}'s profile isn't loaded yet`);
			return;
		}
		RemoteEvents.profileSync.fire(player, profile.Data);
	}

	private track(player: Player) {
		player.CharacterAdded.Connect((character) => this.watchCharacter(player, character));
		if (player.Character !== undefined) this.watchCharacter(player, player.Character);
	}

	private watchCharacter(player: Player, character: Model) {
		this.lastCause.delete(player); // fresh life, fresh slate
		const humanoid = character.WaitForChild("Humanoid", 10) as Humanoid | undefined;
		if (humanoid === undefined) {
			warn(`[StatCounterService] no Humanoid on ${player.Name}'s character, deaths won't be recorded`);
			return;
		}
		humanoid.Died.Once(() => this.recordDeath(player));
	}

	private recordDeath(player: Player) {
		const profile = this.inventoryService.getProfile(player);
		if (profile === undefined) {
			warn(`[StatCounterService] ${player.Name} died before their profile loaded, death not recorded`);
			return;
		}

		const marked = this.lastCause.get(player);
		this.lastCause.delete(player);
		const cause = marked !== undefined && os.clock() - marked.at <= CAUSE_WINDOW ? marked.cause : UNKNOWN_CAUSE;

		const deaths = profile.Data.Deaths;
		if (cause === KEYBIND_CAUSE) {
			deaths.keybind += 1;
		} else {
			deaths.total += 1;
			deaths.causes[cause] = (deaths.causes[cause] ?? 0) + 1;
		}

		// Died fires while the character still exists, so the grave / drop position is valid here
		this.graveService.handleDeath(player);
		const victim = ref.find(player);
		if (victim !== undefined) {
			reportDeath(victim, cause === KEYBIND_CAUSE ? "suicide" : cause === UNKNOWN_CAUSE ? undefined : cause);
		}

		print(`[StatCounterService] ${player.Name} died (${cause})`);
		this.pushProfile(player);
	}
}