import { Message, Skill, SkillDecorator } from "@rbxts/wcs";
import { CollectionService, Players, RunService, Workspace } from "@rbxts/services";
import world from "shared/world";
import { Components } from "shared/components";
import { ref } from "@willy/jecs-utils";
import { ANIMATION_IDS } from "shared/data/assetid/animationIDs";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { DASH_STAMINA_COST, canAct, trySpendStamina } from "shared/utils/combat/stamina";
import { applyStun } from "shared/utils/combat/stun";
import { getNpcWeapon } from "shared/utils/npc/attack/getNpcWeapon";
import { getBrokenLegCount } from "shared/utils/medical/armState";

const NETWORK_TOLERANCE = 0.15;

@SkillDecorator
export class Dash extends Skill {
	private readonly DASH_COOLDOWN = 1.5;
	private readonly DASH_FORCE = 50;
	private readonly DASH_TIME = 0.3;
	private readonly DASH_STUN_DURATION = 3;

	private readonly characterModel = this.Character.Instance;

	/** client: os.clock() time the next dash is allowed */
	private readyAt = 0;
	/** client: aborts the dash in progress if the server refuses it */
	private cancelDash: (() => void) | undefined;
	/** server: same, authoritative */
	private serverReadyAt = 0;

	Dash(): void {
		const humanoid = this.characterModel.FindFirstChild("Humanoid") as Humanoid;
		const rootPart = this.characterModel.FindFirstChild("HumanoidRootPart") as BasePart;
		if (!humanoid || !rootPart || humanoid.Health <= 0) return;

		const now = os.clock();
		if (now < this.readyAt) return;

		// prediction only: the server decides. Stops most refused dashes before they start
		const playerEntity = ref.find(Players.LocalPlayer);
		if (playerEntity !== undefined && getBrokenLegCount(playerEntity) > 0) return;
		const stamina = playerEntity !== undefined ? world.get(playerEntity, Components.Stamina) : undefined;
		if (stamina !== undefined && stamina.current < DASH_STAMINA_COST) return;

		this.readyAt = now + this.DASH_COOLDOWN;

		const attachment = new Instance("Attachment");
		attachment.Parent = rootPart;

		const lv = new Instance("LinearVelocity");
		lv.MaxForce = 25000;
		lv.Attachment0 = attachment;
		lv.RelativeTo = Enum.ActuatorRelativeTo.World;
		// plane mode: only X/Z are controlled, so gravity still works (Y = 0 used to cancel it = floating)
		lv.VelocityConstraintMode = Enum.VelocityConstraintMode.Plane;
		lv.PrimaryTangentAxis = Vector3.xAxis;
		lv.SecondaryTangentAxis = Vector3.zAxis;
		lv.Parent = rootPart;

		const startTime = tick();
		let finished = false;

		const connection = RunService.Heartbeat.Connect(() => {
			const camera = Workspace.CurrentCamera;
			if (!camera) return;

			if (tick() - startTime > this.DASH_TIME || humanoid.Health <= 0) {
				cleanup();
				return;
			}

			let dashDirection = humanoid.MoveDirection;
			if (dashDirection.Magnitude < 0.1) {
				dashDirection = camera.CFrame.LookVector.mul(new Vector3(1, 0, 1)).Unit;
			}
			lv.PlaneVelocity = new Vector2(dashDirection.X * this.DASH_FORCE, dashDirection.Z * this.DASH_FORCE);
		});

		const cleanup = () => {
			if (finished) return;
			finished = true;
			connection.Disconnect();
			lv.Destroy();
			attachment.Destroy();
			this.cancelDash = undefined;
		};
		this.cancelDash = cleanup;

		this.serverDash();
	}

	@Message({ Type: "Event", Destination: "Client" })
	protected clientDashDenied(): void {
		this.cancelDash?.();
		this.readyAt = 0;
	}

	@Message({ Type: "Event", Destination: "Server" })
	protected serverDash() {
		const now = os.clock();
		const playerEntity = this.Player !== undefined ? ref.find(this.Player) : undefined;
		if (
			playerEntity === undefined ||
			now < this.serverReadyAt - NETWORK_TOLERANCE ||
			getBrokenLegCount(playerEntity) > 0 ||
			!canAct(playerEntity) ||
			!trySpendStamina(playerEntity, DASH_STAMINA_COST, now)
		) {
			this.clientDashDenied();
			return;
		}
		this.serverReadyAt = now + this.DASH_COOLDOWN;

		const root = this.Character.Instance.FindFirstChild("HumanoidRootPart") as BasePart;
		if (!root) return;

		const hitEnemies = new Set<Model>();
		const startTime = tick();

		const connection = RunService.Heartbeat.Connect(() => {
			if (tick() - startTime > this.DASH_TIME || !root.Parent) {
				connection.Disconnect();
				return;
			}

			const size = new Vector3(4, 5, 6);
			const cf = root.CFrame.mul(new CFrame(0, 0, -3));

			for (const part of Workspace.GetPartBoundsInBox(cf, size)) {
				const model = part.FindFirstAncestorOfClass("Model");
				if (!model || hitEnemies.has(model)) continue;
				if (!CollectionService.HasTag(model, "Enemy")) continue;

				const humanoid = model.FindFirstChildOfClass("Humanoid");
				const enemyRoot = model.FindFirstChild("HumanoidRootPart") as BasePart;
				if (!humanoid || !enemyRoot) continue;

				hitEnemies.add(model);
				this.knockEnemy(model, enemyRoot);
			}
		});
	}

	private knockEnemy(model: Model, root: BasePart) {
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		if (!humanoid) return;

		const enemyEntity = ref.find(model);
		if (enemyEntity === undefined) return;

		// per-weapon setting (npcWeaponsData). Not dash stunnable = no stun and no knockdown
		if (getNpcWeapon(enemyEntity)?.dashStunnable === false) return;
		// stun cooldown: applyStun refuses non-parry stuns while the npc is immune
		if (!applyStun(enemyEntity, this.DASH_STUN_DURATION, "dash")) return;

		AnimationUtils.loadAnim(model, "knockedover", ANIMATION_IDS.character.knockedover);
		humanoid.AutoRotate = false;

		const attachment = new Instance("Attachment");
		attachment.Parent = root;

		const bodyVel = new Instance("LinearVelocity");
		bodyVel.Attachment0 = attachment;
		bodyVel.MaxForce = 30000;
		bodyVel.RelativeTo = Enum.ActuatorRelativeTo.World;

		const humanoidRootPart = this.Player!.Character!.FindFirstChild("HumanoidRootPart")! as BasePart;
		const dashDirection = humanoidRootPart.CFrame.LookVector;
		bodyVel.VectorVelocity = dashDirection.mul(20).add(new Vector3(0, 0, -3));
		bodyVel.Parent = root;

		task.delay(0.3, () => {
			bodyVel.Destroy();
			attachment.Destroy();
			root.AssemblyLinearVelocity = Vector3.zero;
			root.AssemblyAngularVelocity = Vector3.zero;
			humanoid.MoveTo(root.Position);
		});

		// StunSystem lifts the stun itself, we only restore rotation
		task.delay(this.DASH_STUN_DURATION, () => {
			humanoid.AutoRotate = true;
		});
	}
}