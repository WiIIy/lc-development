import { atom } from "@rbxts/charm";
import { Players } from "@rbxts/services";
import { ASSISTANT_STYLE } from "shared/data/assistants/assistantConfig";
import { ByChip, ChipId, Line, LineDef, LineSet } from "shared/data/assistants/assistantLines";

export interface SpokenLine {
	id: number;
	chip: ChipId;
	text: string;
}
export const assistantLineAtom = atom<SpokenLine | undefined>(undefined);

const lastSaid = new Map<string, number>();
let nextId = 0;

export function getActiveChip(): ChipId | undefined {
	const v = Players.LocalPlayer.Character?.GetAttribute("Chip");
	// print(v, typeIs(v,"string"), typeOf(v))
	if (!typeIs(v, "string")) return undefined;
	const id = v.lower() as ChipId;
	// print(ASSISTANT_STYLE[id] )
	return ASSISTANT_STYLE[id] !== undefined ? id : undefined;
}

function toList(set: LineSet): LineDef[] {
	if (typeIs(set, "string")) return [{ text: set }];
	if ((set as LineDef).text !== undefined) return [set as LineDef];
	return (set as Line[]).map((l) => (typeIs(l, "string") ? { text: l } : l));
}

/** Fire-and-forget. Does nothing if the path/chip has no line, the line is on cooldown, or another line is playing. */
export function assistantSay(
	lines: ByChip | undefined,
	vars?: Record<string, string | number>,
	opts?: { interrupt?: boolean },
): void {
	// print('say,',lines)
	if (lines === undefined) return;
	const chip = getActiveChip();
	// print(chip)
	if (chip === undefined) return;
	const set = lines[chip];
	if (set === undefined) return;
	if (assistantLineAtom() !== undefined && !opts?.interrupt) return;

	const now = os.clock();
	const ready = toList(set).filter((l) => {
		const last = lastSaid.get(`${chip}|${l.text}`);
		return last === undefined || now - last >= (l.cooldown ?? 0);
	});
	if (ready.size() === 0) return;

	const chosen = ready[math.random(0, ready.size() - 1)];
	lastSaid.set(`${chip}|${chosen.text}`, now);

	const [text] = chosen.text.gsub("{(%w+)}", (k: string) => tostring(vars?.[k] ?? `{${k}}`));
	assistantLineAtom({ id: ++nextId, chip, text });
}
