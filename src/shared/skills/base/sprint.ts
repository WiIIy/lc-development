import { Message, Skill, SkillDecorator } from "@rbxts/wcs";
import { ref } from "@willy/jecs-utils";
import { beginSprint, endSprint } from "shared/utils/combat/stamina";

@SkillDecorator
export class Sprint extends Skill {
	private sprinting = false;

	startSprint() {
		if (this.sprinting) return;
		this.sprinting = true;
		this.serverSprintStart();
	}

	stopSprint() {
		if (!this.sprinting) return;
		this.sprinting = false;
		this.serverSprintEnd();
	}

	@Message({ Type: "Event", Destination: "Server" })
	protected serverSprintStart(): void {
		const e = this.Player !== undefined ? ref.find(this.Player) : undefined;
		if (e !== undefined) beginSprint(e);
	}

	@Message({ Type: "Event", Destination: "Server" })
	protected serverSprintEnd(): void {
		const e = this.Player !== undefined ? ref.find(this.Player) : undefined;
		if (e !== undefined) endSprint(e);
	}
}
