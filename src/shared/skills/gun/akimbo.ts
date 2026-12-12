import { ReplicatedStorage, Workspace } from "@rbxts/services";
import { Message, Skill, SkillDecorator } from "@rbxts/wcs";

@SkillDecorator
export class Akimbo extends Skill {
	protected OnStartClient(): void {
		// if (!this.viewmodel) {
		// 	this.viewmodel = Workspace.CurrentCamera?.FindFirstChild(
		// 		"BaseViewmodel",
		// 	) as typeof ReplicatedStorage.CAAssets.viewmodels.BaseViewmodel;
		// }

		this.clientExecuteServerCode();
	}

	protected OnStartServer(): void {
		this.serverExecuteClientCode();
	}

	@Message({
		Type: "Event",
		Destination: "Server",
	})
	clientExecuteServerCode() {}

	@Message({
		Type: "Event",
		Destination: "Client",
	})
	serverExecuteClientCode() {}

	protected OnConstructServer(): void {}

	protected OnConstructClient(): void {}

	use(a: string, active: boolean) {}
	aimMiddle(active: boolean) {}
	ejectEmptiest() {}
	ejectBoth() {}
}
