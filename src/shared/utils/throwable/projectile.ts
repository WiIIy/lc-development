//src/shared/utils/throwable/projectile.ts
import { Players, RunService, Workspace } from "@rbxts/services";
import { ItemAssets } from "shared/data/items/modelassets";
import { prepareItemModel } from "shared/data/items/weldItems";
import { THROWABLE_STATS } from "shared/data/items/playerStats/throwable";

const MAX_FLIGHT = 8;

/** Client-made projectiles and server-made sound carriers live here; casts ignore it. */
export function getProjectileFolder(): Folder {
	const name = RunService.IsServer() ? "ThrowServer" : "ThrowClient";
	let folder = Workspace.FindFirstChild(name) as Folder | undefined;
	if (folder === undefined) {
		folder = new Instance("Folder");
		folder.Name = name;
		folder.Parent = Workspace;
	}
	return folder;
}

export function setEffects(model: Instance, on: boolean) {
	for (const d of model.GetDescendants()) {
		if (d.IsA("ParticleEmitter") || d.IsA("PointLight") || d.IsA("SpotLight")) d.Enabled = on;
	}
}

export function throwVelocity(itemName: string, direction: Vector3, charge: number): Vector3 {
	const s = THROWABLE_STATS[itemName]!;
	return direction.Unit.mul(s.minSpeed + (s.maxSpeed - s.minSpeed) * math.clamp(charge, 0, 1));
}

/** Same integration on server (authoritative) and client (visual), so both follow one path. */
export function simulate(o: {
	origin: Vector3;
	velocity: Vector3;
	gravity: Vector3;
	exclude: Instance[];
	onStep?: (position: Vector3, velocity: Vector3) => void;
	onEnd: (hit: RaycastResult | undefined, position: Vector3, velocity: Vector3) => void;
	maxDistance?: number;
}) {
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	const exclude = [...o.exclude];
	for (const name of ["ThrowServer", "ThrowClient"]) {
		const folder = Workspace.FindFirstChild(name);
		if (folder !== undefined) exclude.push(folder);
	}
	params.FilterDescendantsInstances = exclude;

	let position = o.origin;
	let velocity = o.velocity;
	let elapsed = 0;
	const connection = RunService.Heartbeat.Connect((dt) => {
		elapsed += dt;
		const delta = velocity.mul(dt).add(o.gravity.mul(0.5 * dt * dt));
		const hit = Workspace.Raycast(position, delta, params);
		velocity = velocity.add(o.gravity.mul(dt));
		if (hit !== undefined) {
			connection.Disconnect();
			o.onEnd(hit, hit.Position, velocity);
			return;
		}
		position = position.add(delta);
		if (o.maxDistance !== undefined && position.sub(o.origin).Magnitude >= o.maxDistance) {
			connection.Disconnect();
			o.onEnd(undefined, position, velocity);
			return;
		}
		o.onStep?.(position, velocity);
		if (elapsed >= MAX_FLIGHT) {
			connection.Disconnect();
			o.onEnd(undefined, position, velocity);
		}
	});
}

export function launchVisual(userId: number, itemName: string, origin: Vector3, velocity: Vector3, lit: boolean) {
	const template = ItemAssets[itemName];
	const stats = THROWABLE_STATS[itemName];
	if (template === undefined || stats === undefined) return;

	const model = template.Clone();
	prepareItemModel(model);
	for (const d of model.GetDescendants()) if (d.IsA("BasePart")) d.CanQuery = false;
	model.PrimaryPart = model.FindFirstChild("handle") as BasePart;
	model.PrimaryPart.Anchored = true; // the welded parts follow PivotTo
	setEffects(model, lit);
	model.PivotTo(CFrame.lookAt(origin, origin.add(velocity)).mul(stats.rotationOffset));
	model.Parent = getProjectileFolder();

	const character = Players.GetPlayerByUserId(userId)?.Character;
	simulate({
		origin,
		velocity,
		gravity: stats.gravity,
		exclude: character !== undefined ? [character] : [],
		onStep: (position, v) => model.PivotTo(CFrame.lookAt(position, position.add(v)).mul(stats.rotationOffset)),
		onEnd: () => model.Destroy(),
	});

}
