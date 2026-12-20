import { Players, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { CLIENT_SETTING_DEFAULTS, SETTING_ATTR, getHighlightColor } from "shared/data/settings/clientSettings";
import { setupWithRetry, waitPath, bindOnce } from "../waitForButtons";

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
	setupWithRetry("PersonalSettings", bindAll);
}

function bindAll(): string[] {
	const missing: string[] = [];
	const folder = waitPath<Folder>(Workspace, ["Buttons", "personalSettingsButtons"], 5);
	if (folder === undefined) return ["Workspace.Buttons.personalSettingsButtons"];

	// ---- cycle buttons ----
	const bindCycle = <T extends string>(
		name: string,
		attr: string,
		key: "medicalIntervention" | "referredTo",
		values: T[],
		fallback: T,
		labelOf: (v: T) => string,
	) => {
		const part = folder.WaitForChild(name, 5) as BasePart | undefined;
		const label = part !== undefined ? waitPath<TextLabel>(part, ["SurfaceGui", "Frame", "TextLabel"]) : undefined;
		const cd =
			part !== undefined ? (part.WaitForChild("ClickDetector", 5) as ClickDetector | undefined) : undefined;
		if (part === undefined || label === undefined || cd === undefined) {
			missing.push(`${name} (part, label or ClickDetector)`);
			return;
		}
		bindOnce(part, () => {
			const paint = () => (label.Text = labelOf(read<T>(attr, fallback)));
			paint();
			player.GetAttributeChangedSignal(attr).Connect(paint);
			cd.MouseClick.Connect(() => {
				const i = values.indexOf(read<T>(attr, fallback));
				RemoteEvents.requestSetClientSettings.fire({ [key]: values[(i + 1) % values.size()] });
			});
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
	const preview = folder.WaitForChild("Highlight (RGB)", 5) as Part | undefined;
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
		const part = folder.WaitForChild(name, 5) as BasePart | undefined;
		const box = part !== undefined ? waitPath<TextBox>(part, ["SurfaceGui", "Frame", "TextBox"]) : undefined;
		const cd =
			part !== undefined ? (part.WaitForChild("ClickDetector", 5) as ClickDetector | undefined) : undefined;
		if (part === undefined || box === undefined || cd === undefined) {
			missing.push(`${name} (part, TextBox or ClickDetector)`);
			return;
		}
		boxes[i] = box;
		bindOnce(part, () => {
			cd.MouseClick.Connect(() => box.CaptureFocus());
			box.FocusLost.Connect(() => {
				const n = tonumber(box.Text);
				if (n !== undefined && n === n) {
					rgb[i] = math.clamp(math.floor(n), 0, 255);
					RemoteEvents.requestSetClientSettings.fire({
						highlightColor: string.format("%02X%02X%02X", rgb[0], rgb[1], rgb[2]),
					});
				}
				box.Text = tostring(rgb[i]);
			});
		});
	});

	bindOnce(folder, () => player.GetAttributeChangedSignal(SETTING_ATTR.highlightColor).Connect(pullFromAttribute));
	pullFromAttribute();
	return missing;
}
