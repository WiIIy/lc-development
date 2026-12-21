// src/shared/utils/combat/flare.ts  (server)
import { Entity } from "@rbxts/jecs";
import { ReplicatedStorage, RunService, Workspace } from "@rbxts/services";
import { FIRE } from "shared/data/settings/fireSettings";
import { getProjectileFolder } from "shared/utils/throwable/projectile";
import { dealDamage, ignite } from "./burning";
import { createFireZone } from "./fireZones";
import { humanoidModelOf } from "./hitbox";
import { ref } from "@willy/jecs-utils";
import { Players } from "@rbxts/services";

const F = FIRE.flare;

function template(name: string): BasePart | undefined {
	const t = ReplicatedStorage.FindFirstChild("FireContainer")?.FindFirstChild(name);
	return t !== undefined && t.IsA("BasePart") ? t : undefined;
}

function placeholderGlow(part: BasePart) {
	const l = new Instance("PointLight");
	l.Color = Color3.fromRGB(255, 70, 40);
	l.Range = F.glowRange;
	l.Brightness = F.glowBrightness;
	l.Parent = part;
}

/** the slow, slightly dropping flare. Hits enemies: 8s burn. Misses: a flare part burns on the floor for 12s. */
export function fireFlare(o: { attacker: Entity; character: Model; origin: Vector3; dir: Vector3; item: string }) {
	const folder = getProjectileFolder();
	const proj = (template("FlareProjectile")?.Clone() ?? new Instance("Part")) as BasePart; // placeholder if no asset
	if (template("FlareProjectile") === undefined) {
		// proj. = Enum.PartType.Ball;
		proj.Size = new Vector3(0.8, 0.8, 0.8);
		proj.Color = Color3.fromRGB(255, 80, 40);
		proj.Material = Enum.Material.Neon;
		placeholderGlow(proj);
	}
	proj.Name = "Flare";
	proj.Anchored = true;
	proj.CanCollide = false;
	proj.CanQuery = false;
	proj.CanTouch = false;
	proj.Position = o.origin;
	proj.Parent = folder;

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [o.character, folder];
	const overlap = new OverlapParams();
	overlap.FilterType = Enum.RaycastFilterType.Exclude;
	overlap.FilterDescendantsInstances = [o.character, folder];

	let pos = o.origin;
	let vel = o.dir.mul(F.speed);
	const g = new Vector3(0, -F.gravity, 0);
	let travelled = 0;
	let elapsed = 0;

	const conn = RunService.Heartbeat.Connect((dt) => {
		elapsed += dt;
		const delta = vel.mul(dt).add(g.mul(0.5 * dt * dt));
		vel = vel.add(g.mul(dt));
		const ray = Workspace.Raycast(pos, delta, params);
		const End = ray?.Position ?? pos.add(delta);

		// big projectile: any living humanoid near the path end is hit
		let victim: Model | undefined;
		for (const p of Workspace.GetPartBoundsInRadius(End, F.hitRadius, overlap)) {
			const m = humanoidModelOf(p);
			const h = m?.FindFirstChildOfClass("Humanoid");
			if (m !== undefined && h !== undefined && h.Health > 0) {
				victim = m;
				break;
			}
		}

		if (victim !== undefined || ray !== undefined) {
			conn.Disconnect();
			proj.Destroy();
			if (victim !== undefined) {
				const h = victim.FindFirstChildOfClass("Humanoid")!;
				const e = ref.find(Players.GetPlayerFromCharacter(victim) ?? victim);
				if (e !== undefined && F.impactDamage > 0) dealDamage(o.attacker, e, victim, h, F.impactDamage, o.item);
				ignite(victim, F.burnDuration, o.attacker, o.item);
			} else if (ray !== undefined) {
				placeFlareOnGround(o.attacker, o.item, ray.Position, ray.Normal);
			}
			return;
		}
		pos = pos.add(delta);
		travelled += delta.Magnitude;
		proj.CFrame = CFrame.lookAt(pos, pos.add(vel));
		if (travelled >= F.maxDistance || elapsed > 6) {
			conn.Disconnect();
			proj.Destroy();
		}
	});
}

function placeFlareOnGround(attacker: Entity, item: string, position: Vector3, normal: Vector3) {
	const tpl = template("FlareGround");
	const part = tpl?.Clone() ?? new Instance("Part"); // placeholder if no asset
	if (tpl === undefined) {
		part.Size = new Vector3(F.groundSize, 0.3, F.groundSize);
		part.Color = Color3.fromRGB(255, 70, 40);
		part.Material = Enum.Material.Neon;
		placeholderGlow(part);
	}
	part.Transparency = 1
	part.Name = "FlareGround";
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	const at = position.add(normal.mul(0.15));
	part.CFrame = CFrame.lookAt(at, at.add(normal)).mul(CFrame.Angles(math.rad(-90), 0, 0));
	part.Parent = getProjectileFolder();
	createFireZone({
		part,
		radius: F.groundSize / 2,
		burnDuration: F.groundBurnDuration,
		attacker,
		item,
		lifetime: F.groundDuration,
		ignitesOil: true,
	destroyPartOnEnd: true,
		fx: { name: "FlareFire", size: 8, light: false },
	});
}
