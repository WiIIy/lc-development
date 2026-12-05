// src/client/clientutils/clientSetupFriendlyWilly.ts
import { Players, Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "client/network";
import Components from "shared/components";
import { DEBUFF_RULES } from "shared/data/medical/debuffRules";
import world from "shared/world";

type LabelButton = Part & {
	ClickDetector: ClickDetector;
	SurfaceGui: SurfaceGui & { Frame: Frame & { TextLabel: TextLabel } };
};

const setLabel = (button: LabelButton, text: string) => {
	button.SurfaceGui.Frame.TextLabel.Text = text;
};

const refreshers: (() => void)[] = [];
export const refreshColors = () => refreshers.forEach((r) => r());

function getEffects(t: MedicalTarget): StatusEffect[] {
	let result: StatusEffect[] = [];
	if (t === "self") {
		const e = ref.find(Players.LocalPlayer);
		if (e !== undefined) result = world.get(e, Components.ActiveStatusEffects) ?? [];
	} else {
		for (const [e] of world.query(Components.Ally)) {
			result = world.get(e, Components.ActiveStatusEffects) ?? result;
		}
	}
	return result;
}

export function setupFriendlyWilly() {
	const buttons = Workspace.Buttons.WaitForChild("friendlyWillyButtons", 10) as friendlyWillyButtons | undefined;
	if (buttons === undefined) {
		warn("[FriendlyWilly] Workspace.friendlyWillyButtons not found after 10s, buttons disabled");
		return;
	}
	const debuff = buttons.Debuff;

	let target: MedicalTarget = "npc";
	const targetLabel = () => (target === "npc" ? "Npc" : "Self");
	const send = (action: MedicalAction) => RemoteEvents.requestMedicalAction.fire(action);

	// --- who the buttons act on ---
	const targetButton = buttons["Self/Npc"];
	setLabel(targetButton, targetLabel());
	targetButton.ClickDetector.MouseClick.Connect(() => {
		target = target === "npc" ? "self" : "npc";
		setLabel(targetButton, targetLabel());
		refreshColors();
	});

	buttons.ClearStats.ClickDetector.MouseClick.Connect(() => send({ kind: "clear", target }));
	buttons.Randomize.ClickDetector.MouseClick.Connect(() => send({ kind: "randomize", target }));

	// --- each debuff: a body part cycler + an inflict button ---
	const rows: { effect: DebuffId; cycler: LabelButton; inflict: LabelButton }[] = [
		{ effect: "Bleeding", cycler: debuff.BleedPart, inflict: debuff["Inflict Bleed"] },
		{ effect: "ProfuseBleeding", cycler: debuff.ProfuseBleedPart, inflict: debuff["Inflict Profuse Bleed"] },
		{ effect: "Fracture", cycler: debuff.FracturePart, inflict: debuff["Inflict Fracture"] },
		{ effect: "Blindness", cycler: debuff.Eye, inflict: debuff["Inflict Blind"] },
		{ effect: "Unsalvageable", cycler: debuff.UnsalvageablePart, inflict: debuff["Practice Amputate"] },
	];

	const GREEN = Color3.fromRGB(60, 160, 70);
	const RED = Color3.fromRGB(170, 55, 55);

	const isActive = (list: StatusEffect[], effect: DebuffId, part: string) => {
		const has = (p: string) => list.some((s) => (s.id as string) === effect && (s.bodyPart as string) === p);
		return part === "Both Eyes" ? has("Left Eye") && has("Right Eye") : has(part);
	};

	const pushers: (() => void)[] = [];

	for (const row of rows) {
		const parts = DEBUFF_RULES[row.effect];
		let index = 0;
		setLabel(row.cycler, parts[index]);

		const paint = () => {
			row.inflict.Color = isActive(getEffects(target), row.effect, parts[index]) ? GREEN : RED;
		};
		refreshers.push(paint);

		row.cycler.ClickDetector.MouseClick.Connect(() => {
			index = (index + 1) % parts.size();
			setLabel(row.cycler, parts[index]);
			paint();
		});

		row.inflict.ClickDetector.MouseClick.Connect(() => {
			// self view: a green (active) button takes the effect off instead of adding it
			const active = target === "self" && isActive(getEffects("self"), row.effect, parts[index]);
			send({ kind: active ? "remove" : "inflict", target, effect: row.effect, bodyPart: parts[index] });
		});

		paint();
	}

	const medicalLog = setupLogPanel(
		buttons.MedicalLog.SurfaceGui.Frame.TextLabel,
		{
			onHistory: (cb) => RemoteEvents.medicalLogHistory.connect(cb),
			onEntry: (cb) => RemoteEvents.medicalLogEntry.connect(cb),
			requestHistory: () => RemoteEvents.requestMedicalLogHistory.fire(),
		},
		() => task.delay(0.3, refreshColors),
	);

	const killLog = setupLogPanel(buttons.KillLog.SurfaceGui.Frame.TextLabel, {
		onHistory: (cb) => RemoteEvents.killLogHistory.connect(cb),
		onEntry: (cb) => RemoteEvents.killLogEntry.connect(cb),
		requestHistory: () => RemoteEvents.requestKillLogHistory.fire(),
	});

	// one button hides both logs
	let obscured = false;
	const obscureButton = buttons["Obscure Logs"];
	setLabel(obscureButton, "Obscure<br/>Logs");
	obscureButton.ClickDetector.MouseClick.Connect(() => {
		obscured = !obscured;
		medicalLog.setObscured(obscured);
		killLog.setObscured(obscured);
		setLabel(obscureButton, obscured ? "Reveal<br/>Logs" : "Obscure<br/>Logs");
	});
}

const MAX_LINES = 14;

function obscure(text: string): string {
	// keep spaces and punctuation so it still looks like a log, hide everything readable
	return text.gsub("[%w]", "#")[0];
}
type LogEntry = { time: number; text: string };

function setupLogPanel(
	label: TextLabel,
	source: {
		onHistory: (cb: (entries: LogEntry[]) => void) => void;
		onEntry: (cb: (entry: LogEntry) => void) => void;
		requestHistory: () => void;
	},
	onEntry?: () => void,
) {
	label.TextXAlignment = Enum.TextXAlignment.Left;
	label.TextYAlignment = Enum.TextYAlignment.Bottom;
	label.TextWrapped = true;

	let lines: LogEntry[] = [];
	let obscured = false;
	const render = () => {
		const out: string[] = [];
		for (let i = math.max(0, lines.size() - MAX_LINES); i < lines.size(); i++) {
			const line = `${os.date("%H:%M:%S", lines[i].time)}  ${lines[i].text}`;
			out.push(obscured ? obscure(line) : line);
		}
		label.Text = out.join("\n");
	};

	source.onHistory((entries) => {
		lines = [...entries];
		render();
	});
	source.onEntry((entry) => {
		lines.push(entry);
		render();
		onEntry?.();
	});
	source.requestHistory();

	return {
		setObscured: (value: boolean) => {
			obscured = value;
			render();
		},
	};
}
