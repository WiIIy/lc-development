//src/shared/data/items/SkillRegistry.ts
import { Character, Skill } from "@rbxts/wcs";
import { ALL_FIREARMS, ALL_MELEE_WEAPONS, ALL_THROWABLES } from "shared/data/items/all";
import { MeleeBlock, MeleeHeavy, MeleeLight, MeleeShove } from "shared/skills";
// import { Throw } from "shared/skills/base/throw";
// import { KatanaSlash } from "shared/skills/katana/katanaSlash";
// import { ChainsawRev } from "shared/skills/chainsaw/chainsawRev";

export type SkillClass = new (character: Character) => Skill;

export const FISTS_ID = "fists"; // must match the key in PlayerMeleeWeaponStats

export const BASE_MELEE_SKILLS: SkillClass[] = [MeleeLight, MeleeHeavy, MeleeBlock, MeleeShove];
export const BASE_FIREARM_SKILLS: SkillClass[] = [MeleeBlock]; // unimplemented
export const BASE_THROW_SKILLS: SkillClass[] = []; // [Throw]

/** Skills ADDED on top of the category base. Most items never need an entry here. */
const EXTRA_SKILLS: Record<string, SkillClass[]> = {
	// Katana: [KatanaSlash],
	// Teeth: [ChainsawRev],
	// Flashlight: [Flashlight],
	// Molotov: [Molotov],
};

/** Items that must NOT inherit their category base (full replacement). */
const OVERRIDE_SKILLS: Record<string, SkillClass[]> = {
	// BallisticShield: [MeleeBlock],
};

/** Every skill the item needs, with no duplicates. Order is stable. */
export function getSkillsForItem(itemName: string): SkillClass[] {
	const override = OVERRIDE_SKILLS[itemName];
	if (override !== undefined) return override;

	const result: SkillClass[] = [];
	const add = (list: SkillClass[]) => {
		for (const skill of list) if (!result.includes(skill)) result.push(skill);
	};

	// bare hands and the melee list both get the melee base
	if (itemName === FISTS_ID || (ALL_MELEE_WEAPONS as readonly string[]).includes(itemName)) add(BASE_MELEE_SKILLS);
	if ((ALL_FIREARMS as readonly string[]).includes(itemName)) add(BASE_FIREARM_SKILLS);
	if ((ALL_THROWABLES as readonly string[]).includes(itemName)) add(BASE_THROW_SKILLS);
	add(EXTRA_SKILLS[itemName] ?? []);
	return result;
}
