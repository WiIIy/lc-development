import { OnStart, Service } from "@flamework/core";
import { Players, ReplicatedStorage, Workspace } from "@rbxts/services";
import { Skill } from "@rbxts/wcs";
import { ref } from "@willy/jecs-utils";
import world from "shared/world";
import Components from "shared/components";
import { ServerContext } from "shared/ServerContext";
import { PLAYER_SKILLS, PlayerSkillId, skillAttribute } from "shared/data/skills/skillRegistry";
import { Hook } from "shared/skills/hook/hook";
import { endHook, forgetHook, useHook } from "./hookServer";
import { applyModifiers, removeModifiers } from "shared/utils/medical/medicalStats";
import { giveCharacterAccessory } from "shared/utils/visual/giveCharacterAccessory";
import { InventoryService } from "../inventory/InventoryService";

const ACCESSORY_ATTRIBUTE = "SkillAccessoryFor";
const BUTTONS: Record<string, PlayerSkillId> = {
	"Grappling Hook": "GrapplingHook",
	Harpoon: "Harpoon",
	Strength: "Strength",
	Pharmacist: "Pharmacist",
};

@Service({})
export class SkillService implements OnStart {
	private readonly hooks = new Map<Player, Skill>();
	private readonly lastClick = new Map<Player, number>();

	constructor(private readonly inventory: InventoryService) {
		ServerContext.SkillService = this;
	}

	onStart() {
		// fires after initMedicalStats, so respawns get everything back
		this.inventory.registerCharacterReadyListener((player) => this.apply(player));
		Players.PlayerRemoving.Connect((player) => {
			forgetHook(player);
			this.hooks.delete(player);
			this.lastClick.delete(player);
		});
		task.spawn(() => this.bindBoard());
	}

	private bindBoard() {
		const folder = Workspace.WaitForChild("Buttons").WaitForChild("skillsButtons");
		for (const [name, id] of pairs(BUTTONS)) {
			const detector = folder.WaitForChild(name).WaitForChild("ClickDetector") as ClickDetector;
			detector.MouseClick.Connect((player) => {
				if (os.clock() - (this.lastClick.get(player) ?? 0) < 0.3) return;
				this.lastClick.set(player, os.clock());
				this.setSkill(player, id as PlayerSkillId, !this.hasSkill(player, id as PlayerSkillId));
			});
		}
	}

	public hasSkill(player: Player, id: PlayerSkillId) {
		return player.GetAttribute(skillAttribute(id)) === true;
	}

	public setSkill(player: Player, id: PlayerSkillId, on: boolean) {
		const def = PLAYER_SKILLS[id];
		if (def.hook) endHook(player);
		if (on && def.group !== undefined) {
			for (const [other, otherDef] of pairs(PLAYER_SKILLS)) {
				if (other !== id && otherDef.group === def.group) player.SetAttribute(skillAttribute(other), false);
			}
		}
		player.SetAttribute(skillAttribute(id), on);
		this.apply(player);
	}

	/** makes the character match the equipped skills. Safe to call any time */
	public apply(player: Player) {
		const character = player.Character;
		const entity = ref.find(player);
		if (character === undefined || entity === undefined) return;

		let wantsHook = false;
		const wanted = new Set<string>();
		for (const [id, def] of pairs(PLAYER_SKILLS)) {
			const on = this.hasSkill(player, id);
			if (on && def.hook) wantsHook = true;
			if (on) for (const name of def.accessories ?? []) wanted.add(name);

			if (on && def.modifiers !== undefined) applyModifiers(entity, `skill:${id}`, def.modifiers);
			else removeModifiers(entity, `skill:${id}`);
		}

		// WCS skill
		const wcs = world.get(entity, Components.WCSCharacter);
		const current = this.hooks.get(player);
		const stale = current !== undefined && (!wantsHook || current.Character !== wcs);
		if (stale) {
			if (current!.Character === wcs) current!.Destroy(); // old characters clean up their own
			this.hooks.delete(player);
		}
		if (wantsHook && wcs !== undefined && !this.hooks.has(player)) this.hooks.set(player, new Hook(wcs));

		// accessories
		for (const child of character.GetChildren()) {
			if (!child.IsA("Accessory") || child.GetAttribute(ACCESSORY_ATTRIBUTE) === undefined) continue;
			if (wanted.has(child.Name)) wanted.delete(child.Name);
			else child.Destroy();
		}
		for (const name of wanted) {
			const template = ReplicatedStorage.LCAssets.accessories.FindFirstChild(name, true);
			if (template === undefined || !template.IsA("Accessory")) {
				warn(`[SkillService] missing accessory "${name}"`);
				continue;
			}
			const clone = template.Clone();
			clone.SetAttribute(ACCESSORY_ATTRIBUTE, true);
			giveCharacterAccessory(character, clone);
		}
	}

	public useHook(...args: Parameters<typeof useHook>) {
		useHook(...args);
	}
}
