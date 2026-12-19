//src/shared/data/settings/serverSettings.ts
import { ReplicatedStorage } from "@rbxts/services";

export type Difficulty = "easy" | "normal" | "hard";
export type Weather = "sunny" | "rainy" | "stormy" | "snowy";

export interface ServerSettings {
	friendlyFire: boolean;
	playerGriefing: boolean; // true = anyone can take your death drops / grave. false = only you
	malpractice: boolean;
	keepInventory: boolean;
	gravestones: boolean;
	difficulty: Difficulty;
	weather: Weather;
	timeOfDay: number; // hours, 0-24
}
export type SettingKey = keyof ServerSettings;
export type BooleanSettingKey = { [K in SettingKey]: ServerSettings[K] extends boolean ? K : never }[SettingKey];

export const SETTING_DEFAULTS: ServerSettings = {
	friendlyFire: false,
	playerGriefing: true,
	malpractice: false,
	keepInventory: false,
	gravestones: false,
	difficulty: "normal",
	weather: "sunny",
	timeOfDay: 12,
};

export const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard"];
export const WEATHERS: Weather[] = ["sunny", "rainy", "stormy", "snowy"];

export function getSetting<K extends SettingKey>(key: K): ServerSettings[K] {
	const value = ReplicatedStorage.GetAttribute(key);
	if (value === undefined) return SETTING_DEFAULTS[key];
	return value as unknown as ServerSettings[K];
}

export function onSettingChanged<K extends SettingKey>(key: K, callback: (value: ServerSettings[K]) => void) {
	return ReplicatedStorage.GetAttributeChangedSignal(key).Connect(() => callback(getSetting(key)));
}
