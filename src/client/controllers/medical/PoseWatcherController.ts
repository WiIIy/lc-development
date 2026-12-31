import { Controller, OnRender, OnStart } from "@flamework/core";
import { Players, Workspace } from "@rbxts/services";
import { LimbPoser } from "client/clientutils/medical/limbPose";

const ATTR = "PosedLimb";

@Controller({})
export class PoseWatcher implements OnStart, OnRender {
	private posers = new Map<Model, LimbPoser>();

	onStart() {
		const watchPlayer = (p: Player) => {
			p.CharacterAdded.Connect((c) => this.watch(c));
			if (p.Character) this.watch(p.Character);
		};
		Players.PlayerAdded.Connect(watchPlayer);
		Players.GetPlayers().forEach(watchPlayer);

		const watchFolder = (folder: Instance) => {
			folder.ChildAdded.Connect((m) => m.IsA("Model") && this.watch(m));
			folder.GetChildren().forEach((m) => m.IsA("Model") && this.watch(m));
		}; // <- ends here

		watchFolder(Workspace.WaitForChild("Characters"));

		// the server creates these lazily, so wait without blocking onStart
		task.spawn(() => {
			const containers = Workspace.WaitForChild("Containers");
			for (const name of ["NpcContainer", "EnemyContainer"]) {
				task.spawn(() => watchFolder(containers.WaitForChild(name)));
			}
		});
	}

	private watch(model: Model) {
		if (this.posers.has(model)) return;
		task.spawn(() => {
			const torso = model.WaitForChild("Torso", 10);
			if (torso === undefined || model.Parent === undefined) return;
			const poser = new LimbPoser();
			poser.bind(torso);
			this.posers.set(model, poser);

			const apply = () => {
				const v = model.GetAttribute(ATTR);
				poser.select(typeIs(v, "string") ? v : undefined);
			};
			model.GetAttributeChangedSignal(ATTR).Connect(apply);
			apply();

			model.Destroying.Once(() => {
				poser.release();
				this.posers.delete(model);
			});
		});
	}

	onRender(dt: number) {
		for (const [, p] of this.posers) p.step(dt);
	}
}
