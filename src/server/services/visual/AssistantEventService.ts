import { Service, OnStart } from "@flamework/core";
import { Entity } from "@rbxts/jecs";
import { Players } from "@rbxts/services";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import { onKill } from "shared/utils/combat/killFeed";
import { ServerContext } from "shared/ServerContext";
import world from "shared/world";

// TODO: your real "innocent" rule (faction, civilian tag, etc.)
const isInnocent = (_victim: Entity): boolean => false;

@Service({})
export class AssistantEventService implements OnStart {
	private kills = new Map<Player, number>();
	private turned = new Set<Player>();

	onStart(): void {
		ServerContext.AssistantEventService = this; // add the field to ServerContext, like InventoryService

		onKill((report) => {
			if (report.killer === undefined) return;
			const plr = world.get(report.killer, Components.Player);
			if (plr === undefined) return;
			const total = (this.kills.get(plr) ?? 0) + 1;
			this.kills.set(plr, total);
			if (isInnocent(report.victim)) RemoteEvents.assistantEvent.fire(plr, "innocentKill", total);
		});

		const watch = (plr: Player, char: Model) => {
			char.GetAttributeChangedSignal("Chip").Connect(() => {
				const chip = char.GetAttribute("Chip");
				if (!typeIs(chip, "string") || chip === "") return;
				// TODO: add metAssistants: Record<string, boolean> to defaultProfileData
				const data = ServerContext.InventoryService?.getProfile(plr)?.Data as { metAssistants?: Record<string, boolean> } | undefined;
				const first = data?.metAssistants?.[chip] !== true;
				if (first && data !== undefined) (data.metAssistants ??= {})[chip] = true;
				RemoteEvents.assistantEvent.fire(plr, first ? "introFirstTime" : "intro");
			});
		};
		Players.PlayerAdded.Connect((p) => p.CharacterAdded.Connect((c) => watch(p, c)));
		Players.PlayerRemoving.Connect((p) => {
			this.kills.delete(p);
			this.turned.delete(p);
		});
	}

	/** Call from MedicalService (e.g. useBandage's "no bleeding on limb" branch, wrong-limb treatment, etc.) */
	malpractice(player: Player) {
		if (player.Character?.GetAttribute("Chip") !== "pav" || this.turned.has(player)) return;
		this.turned.add(player);
		RemoteEvents.assistantEvent.fire(player, "malpractice");
		task.delay(math.random(240, 420), () => { // 4-7 minutes
			this.turned.delete(player);
			if (player.Parent !== undefined) this.ambush(player);
		});
	}

	private ambush(_player: Player) {
		// TODO: spawn hostiles at a random point near the player with your NPC system
	}
}
