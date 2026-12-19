

export const CLIENT_SETTING_DEFAULTS: ClientSettingsData = {
	medicalIntervention: "ask",
	highlightColor: "FFC832",
	referredTo: "ambiguous",
};

export const SETTING_ATTR = {
	medicalIntervention: "MedicalIntervention",
	highlightColor: "HighlightColor",
	referredTo: "ReferredTo",
} as const;

export function getHighlightColor(player: Player): Color3 {
	const hex = player.GetAttribute(SETTING_ATTR.highlightColor);
	const [ok, c] = pcall(() => Color3.fromHex(tostring(hex)));
	return ok ? (c as Color3) : Color3.fromHex(CLIENT_SETTING_DEFAULTS.highlightColor);
}
