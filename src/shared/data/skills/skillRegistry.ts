export type PlayerSkillId = "GrapplingHook" | "Harpoon" | "Strength" | "Pharmacist";

export interface PlayerSkillDef {
	hook?: boolean; // grants the Hook WCS skill
	group?: string; // only one skill per group can be equipped
	accessories?: string[];
	modifiers?: Omit<StatModifier, "source" | "expiresAt">[]; // passive stat changes
}

export const PLAYER_SKILLS: Record<PlayerSkillId, PlayerSkillDef> = {
	GrapplingHook: {
		hook: true,
		group: "hook",
		accessories: ["GrapplingHookArmL", "GrapplingHookBelt", "GrapplingHookLegL", "GrapplingHookLegR"],
	},
	Harpoon: { hook: true, group: "hook" },
	Strength: {}, // tba
	Pharmacist: {}, // tba
};

export const skillAttribute = (id: PlayerSkillId) => `Skill_${id}`;
