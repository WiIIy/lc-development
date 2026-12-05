import { Service, OnStart } from "@flamework/core";
import { Entity, Name } from "@rbxts/jecs";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import { onKill } from "shared/utils/combat/killFeed";
import world from "shared/world";

const LOG_MAX = 50;

@Service({})
export class KillLogService implements OnStart {
	private entries: KillLogEntry[] = [];

	onStart(): void {
		onKill((report) => this.log(report));
		RemoteEvents.requestKillLogHistory.connect((player) => {
			RemoteEvents.killLogHistory.fire(player, this.entries);
		});
	}

	private nameOf(e: Entity): string {
		const ally = world.get(e, Components.Ally);
		if (ally !== undefined) return ally.displayName;
		const plr = world.get(e, Components.Player);
		if (plr !== undefined) return plr.Name;
		return world.get(e, Name) ?? `entity ${e}`;
	}

	private log(report: KillReport) {
		let victim = this.nameOf(report.victim);
		if (victim.sub(0, 6) === "entity") {
			const basepart = world.get(report.victim, Components.Basepart);
			const parent = basepart?.Parent as Model;
			victim = parent.Name;
		}
		let text: string;

		if (report.killer !== undefined) {
			text = `[${this.nameOf(report.killer)}] has killed [${victim}]`;
			if (report.item !== undefined) text += ` using [${report.item}]`;
			if (report.assists.size() > 0) {
				text += ` (assisted by ${report.assists.map((e) => `[${this.nameOf(e)}]`).join(", ")})`;
			}
		} else if (report.cause === "suicide") {
			text = `[${victim}] has killed themselves`;
		} else if (report.cause !== undefined) {
			text = `[${victim}] has died to [${report.cause}]`;
		} else {
			text = `[${victim}] has died`;
		}

		const entry: KillLogEntry = { time: os.time(), text };
		this.entries.push(entry);
		if (this.entries.size() > LOG_MAX) this.entries.remove(0);
		RemoteEvents.killLogEntry.broadcast(entry);
	}
}
