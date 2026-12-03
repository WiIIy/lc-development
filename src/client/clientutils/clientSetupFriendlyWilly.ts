// src/client/clientutils/clientSetupFriendlyWilly.ts
import { Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { DEBUFF_RULES } from "shared/data/medical/debuffRules";

type LabelButton = Part & {
	ClickDetector: ClickDetector;
	SurfaceGui: SurfaceGui & { Frame: Frame & { TextLabel: TextLabel } };
};

const setLabel = (button: LabelButton, text: string) => {
	button.SurfaceGui.Frame.TextLabel.Text = text;
};

export function setupFriendlyWilly() {
	const buttons = Workspace.WaitForChild("friendlyWillyButtons", 10) as friendlyWillyButtons | undefined;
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

	for (const row of rows) {
		const parts = DEBUFF_RULES[row.effect];
		let index = 0;
		setLabel(row.cycler, parts[index]);

		row.cycler.ClickDetector.MouseClick.Connect(() => {
			index = (index + 1) % parts.size();
			setLabel(row.cycler, parts[index]);
		});

		// the server adds the status, the client only says what and where
		row.inflict.ClickDetector.MouseClick.Connect(() =>
			send({ kind: "inflict", target, effect: row.effect, bodyPart: parts[index] }),
		);
	}
}
