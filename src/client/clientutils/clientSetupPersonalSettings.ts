import { Players, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { CLIENT_SETTING_DEFAULTS, SETTING_ATTR, getHighlightColor } from "shared/data/settings/clientSettings";

type LabelPart = Part & { SurfaceGui: SurfaceGui & { Frame: Frame & { TextLabel: TextLabel } } };
type BoxPart = Part & { SurfaceGui: SurfaceGui & { Frame: Frame & { TextBox: TextBox } } };

const player = Players.LocalPlayer;
const INTERVENTION: MedicalIntervention[] = ["ask", "given"];
const REFERRED: ReferredTo[] = ["male", "female", "ambiguous"];
const INTERVENTION_LABEL: Record<MedicalIntervention, string> = { ask: "Ask First", given: "Given" };
const capitalize = (s: string) => s.sub(1, 1).upper() + s.sub(2);

function clickDetectorOf(part: BasePart, name: string): ClickDetector | undefined {
	const cd = part.FindFirstChildOfClass("ClickDetector");
	if (cd === undefined) warn(`[PersonalSettings] "${name}" needs a ClickDetector directly under the Part`);
	return cd;
}

/** attribute -> current value, falling back to the default until the server has published it */
function read<T extends string>(attr: string, fallback: T): T {
	const v = player.GetAttribute(attr);
	return typeIs(v, "string") ? (v as T) : fallback;
}

export function setupPersonalSettings() {
	const folder = Workspace.WaitForChild("Buttons", 10)?.WaitForChild("personalSettingsButtons", 10);
	if (folder === undefined) {
		warn("[PersonalSettings] Workspace.Buttons.personalSettingsButtons not found, buttons disabled");
		return;
	}

	// ---- cycle buttons ----
	const bindCycle = <T extends string>(
		name: string,
		attr: string,
		key: "medicalIntervention" | "referredTo",
		values: T[],
		fallback: T,
		labelOf: (v: T) => string,
	) => {
		const part = folder.FindFirstChild(name) as LabelPart | undefined;
		if (part === undefined) return warn(`[PersonalSettings] missing "${name}"`);
		const label = part.SurfaceGui.Frame.TextLabel;
		const paint = () => (label.Text = labelOf(read<T>(attr, fallback)));
		paint();
		player.GetAttributeChangedSignal(attr).Connect(paint);

		clickDetectorOf(part, name)?.MouseClick.Connect(() => {
			const i = values.indexOf(read<T>(attr, fallback));
		const Next = values[(i + 1) % values.size()];
			RemoteEvents.requestSetClientSettings.fire({ [key]: Next });
		});
	};

	bindCycle(
		"AskFirst/Given",
		SETTING_ATTR.medicalIntervention,
		"medicalIntervention",
		INTERVENTION,
		CLIENT_SETTING_DEFAULTS.medicalIntervention,
		(v) => INTERVENTION_LABEL[v],
	);
	bindCycle(
		"Male/Female/Ambiguous",
		SETTING_ATTR.referredTo,
		"referredTo",
		REFERRED,
		CLIENT_SETTING_DEFAULTS.referredTo,
		capitalize,
	);

	// ---- highlight RGB ----
	const channels = ["HighlightR", "HighlightG", "HighlightB"];
	const rgb = [255, 200, 50];
	const preview = folder.FindFirstChild("Highlight (RGB)") as Part | undefined;
	const boxes: (TextBox | undefined)[] = [];

	const pullFromAttribute = () => {
		const c = getHighlightColor(player);
		rgb[0] = math.round(c.R * 255);
		rgb[1] = math.round(c.G * 255);
		rgb[2] = math.round(c.B * 255);
		for (let i = 0; i < 3; i++) {
			const box = boxes[i];
			if (box !== undefined && !box.IsFocused()) box.Text = tostring(rgb[i]);
		}
		if (preview !== undefined) preview.Color = c;
	};

	channels.forEach((name, i) => {
		const part = folder.FindFirstChild(name) as BoxPart | undefined;
		if (part === undefined) return warn(`[PersonalSettings] missing "${name}"`);
		const box = part.SurfaceGui.Frame.TextBox;
		boxes[i] = box;

		clickDetectorOf(part, name)?.MouseClick.Connect(() => box.CaptureFocus());
		box.FocusLost.Connect(() => {
			const n = tonumber(box.Text);
			if (n !== undefined && n === n) {
				rgb[i] = math.clamp(math.floor(n), 0, 255);
				// the server only accepts RRGGBB hex
				RemoteEvents.requestSetClientSettings.fire({
					highlightColor: string.format("%02X%02X%02X", rgb[0], rgb[1], rgb[2]),
				});
			}
			box.Text = tostring(rgb[i]); // snap to the clamped value, or revert if it was junk
		});
	});

	player.GetAttributeChangedSignal(SETTING_ATTR.highlightColor).Connect(pullFromAttribute);
	pullFromAttribute();
}
