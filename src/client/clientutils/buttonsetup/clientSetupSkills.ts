import { Players, Workspace } from "@rbxts/services";
import { PlayerSkillId, skillAttribute } from "shared/data/skills/skillRegistry";
import { setupWithRetry, waitPath, bindOnce } from "../waitForButtons";

const ON = Color3.fromRGB(5, 97, 36);
const OFF = Color3.fromRGB(111, 36, 37);
const BUTTONS: [string, PlayerSkillId][] = [
	["Grappling Hook", "GrapplingHook"],
	["Harpoon", "Harpoon"],
	["Strength", "Strength"],
	["Pharmacist", "Pharmacist"],
];

/** colors are painted locally, so every player sees their own loadout */
export function setupSkillButtons() {
	setupWithRetry("Skills", () => {
		const missing: string[] = [];
		const player = Players.LocalPlayer;
		for (const [name, id] of BUTTONS) {
			const button = waitPath<BasePart>(Workspace, ["Buttons", "skillsButtons", name], 5);
			if (button === undefined) {
				missing.push(name);
				continue;
			}
			bindOnce(button, () => {
				const paint = () => (button.Color = player.GetAttribute(skillAttribute(id)) === true ? ON : OFF);
				player.GetAttributeChangedSignal(skillAttribute(id)).Connect(paint);
				paint();
			});
		}
		return missing;
	});
}
