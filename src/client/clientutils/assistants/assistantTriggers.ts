import { subscribe } from "@rbxts/charm";
import { Players } from "@rbxts/services";
import { activeStatusEffectsAtom } from "client/clientAtoms";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { Assistant_Lines } from "shared/data/assistants/assistantLines";
import { assistantSay, getActiveChip } from "./assistantSay";
import { sayKillTally } from "./cureUtils";
import { highlightNearest } from "./pavUtils";

const HEAL_ITEM: Partial<Record<string, string>> = {
	Bleeding: "Bandage",
	ProfuseBleeding: "Tourniquet",
	Fracture: "Splint",
};
const keyOf = (s: StatusEffect) => `${s.id}|${s.bodyPart ?? ""}`;
const TALLY_MILESTONES = new Set([3, 5, 10, 20]);

export function setupAssistantTriggers() {
	// injuries: diff the effect list when it changes (event-driven)
	subscribe(activeStatusEffectsAtom, (now, prev) => {
		const before = new Set((prev ?? []).map(keyOf));
		for (const fx of now) {
			if (before.has(keyOf(fx))) continue;
			const id = fx.id as string;

			if (id === "Unsalvageable") {
				assistantSay(Assistant_Lines.playerInjured.amputated);
				continue;
			}
			const item = HEAL_ITEM[id];
			if (item === undefined) continue;

			if (InventoryStore.getItems().some((i) => i.name === item)) {
				assistantSay(Assistant_Lines.playerInjured.needIfak, { item });
			} else if (getActiveChip() === "pav" && highlightNearest(item)) {
				assistantSay(Assistant_Lines.playerInjured.highlightHelp, { item });
			} else {
				assistantSay(Assistant_Lines.playerInjured.noSupplies, { item });
			}
		}
	});

	// server-authoritative events (kills, malpractice, intros)
	RemoteEvents.assistantEvent.connect((kind, count) => {
		if (kind === "innocentKill") {
			assistantSay(Assistant_Lines.kills.innocent);
			if (getActiveChip() === "cure" && count !== undefined && TALLY_MILESTONES.has(count)) sayKillTally(count);
		} else if (kind === "malpractice") {
			assistantSay(Assistant_Lines.malpractice.turnsOnYou, undefined, { interrupt: true });
		} else if (kind === "intro") {
			assistantSay(Assistant_Lines.lore.intro);
		} else if (kind === "introFirstTime") {
			assistantSay(Assistant_Lines.lore.introFirstTime);
		}
	});
}
