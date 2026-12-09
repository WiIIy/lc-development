// src/shared/data/melee/meleeSoundsData.ts
import { ReplicatedStorage } from "@rbxts/services";
import assets from "shared/assets";

const SOUND_FOLDER = ReplicatedStorage.LCAssets.sounds
const MELEE_SOUNDS_FOLDER = SOUND_FOLDER.ItemSounds.Melee;

export const MELEE_WEAPON_SOUNDS: Record<string, MeleeItemSounds> = {
	fists: MELEE_SOUNDS_FOLDER.Fists,
	fistsAggressive: MELEE_SOUNDS_FOLDER.Fists,
	hammer: MELEE_SOUNDS_FOLDER.Hammer,
};

export function getMeleeSounds(weaponId: string): MeleeItemSounds {
	return MELEE_WEAPON_SOUNDS[weaponId] ?? MELEE_WEAPON_SOUNDS[weaponId.lower()] ?? MELEE_SOUNDS_FOLDER.Fists;
}
