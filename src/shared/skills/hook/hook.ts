// src/shared/skills/hook/hook.ts
import { Players, Workspace } from "@rbxts/services";
import { Message, Skill, SkillDecorator } from "@rbxts/wcs";
import { ServerContext } from "shared/ServerContext";
import { HOOK } from "shared/data/skills/hookConfig";
import { skillAttribute } from "shared/data/skills/skillRegistry";
import { startSelfPull } from "shared/utils/skills/hook/selfPull";
import { playSend } from "shared/utils/skills/hook/harpoonAnims";
import { toolHand } from "shared/utils/medical/toolHand";

/** one skill for both hooks, the server decides which one you have */
@SkillDecorator
export class Hook extends Skill {
	private nextCast = 0;

	public use() {
		if (toolHand(this.Character.Instance as Model) === undefined) return; // no arms
		if (Players.LocalPlayer.GetAttribute(skillAttribute("Harpoon")) === true) {
			if (os.clock() < this.nextCast) return;
			this.nextCast = os.clock() + HOOK.Harpoon.cooldown;
			playSend();
		}
		const camera = Workspace.CurrentCamera!;
		this.fire(camera.CFrame.Position, camera.CFrame.LookVector); // sent at once
	}

	@Message({ Type: "Event", Destination: "Server" })
	fire(origin: Vector3, direction: Vector3) {
		const player = this.Character.Player;
		if (player === undefined) return;
		ServerContext.SkillService?.useHook(player, origin, direction, (part, offset, harpoon) =>
			this.beginSelfPull(part, offset, harpoon),
		);
	}

	@Message({ Type: "Event", Destination: "Client" })
	beginSelfPull(part: BasePart, offset: Vector3, harpoon: boolean) {
		startSelfPull(part, offset, harpoon);
	}
}
