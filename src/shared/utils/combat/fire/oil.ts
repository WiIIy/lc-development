// src/shared/utils/combat/oil.ts  (server)
// Jerrycan trail. Tilt (0..1, sent by the client) drives fuel drain, spill rate AND puddle size.
// Fire: contact point lights -> 0.5s later each connected neighbour lights -> and so on (chain reaction).
// A burning puddle is a fire zone, so it burns people through the same one-burn rule as everything else.
import { Entity } from "@rbxts/jecs";
import { CollectionService, Debris, Workspace } from "@rbxts/services";
import { FIRE } from "shared/data/settings/fireSettings";
import { createFireZone, setOilHook } from "./fireZones";

const OIL = FIRE.oil;
const TAG = "OilPuddle"; // same tag ThrowService.watchPuddle already uses
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const burning = new Set<BasePart>();
const puddles = new Set<BasePart>();
const pours = new Map<Model, { acc: number; last?: Vector3 }>();

function oilFolder(): Folder {
	let f = Workspace.Containers.FindFirstChild("OilContainer") as Folder | undefined;
	if (f === undefined) {
		f = new Instance("Folder");
		f.Name = "OilContainer";
		f.Parent = Workspace.Containers;
	}
	return f;
}

/** call every ~0.1s while the player pours. Returns the fuel that is left. */
export function pourOil(o: { character: Model; tilt: number; dt: number; fuel: number }): number {
	print("pourin", o.fuel)
	if (o.fuel <= 0) return 0;
	const raw = math.clamp(o.tilt, 0, 1);
	if (raw < OIL.minTilt) return o.fuel;
	const t = math.pow(raw, OIL.tiltCurve);

	const fuel = math.max(0, o.fuel - lerp(OIL.minDrain, OIL.maxDrain, t) * o.dt);
	const root = o.character.FindFirstChild("HumanoidRootPart");
	if (root === undefined || !root.IsA("BasePart")) return fuel;

	let s = pours.get(o.character);
	if (s === undefined) {
		s = { acc: 0 };
		pours.set(o.character, s);
		o.character.Destroying.Once(() => pours.delete(o.character));
	}
	s.acc += o.dt * lerp(OIL.minSpill, OIL.maxSpill, t);
	const diameter = lerp(OIL.minSize, OIL.maxSize, t);

	while (s.acc >= 1) {
		s.acc -= 1;
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = [o.character, oilFolder()];
		const from = root.Position.add(root.CFrame.LookVector.mul(OIL.pourDistance)).add(new Vector3(0, 2, 0));
		const hit = Workspace.Raycast(from, new Vector3(0, -8, 0), params);
		if (hit === undefined) continue;
		if (s.last !== undefined && hit.Position.sub(s.last).Magnitude < diameter * OIL.spacing) continue;
		s.last = hit.Position;
		spawnPuddle(hit.Position, hit.Normal, diameter);
	}
	return fuel;
}

function spawnPuddle(position: Vector3, normal: Vector3, diameter: number) {
	const folder = oilFolder();
	if (folder.GetChildren().size() >= OIL.maxParts) folder.GetChildren()[0]?.Destroy();

	const part = new Instance("Part");
	part.Name = "Oil";
	part.Shape = Enum.PartType.Cylinder; // cylinder axis is X, so X points along the surface normal
	part.Size = new Vector3(OIL.thickness, diameter, diameter);
	const at = position.add(normal.mul(OIL.thickness / 2));
	part.CFrame = CFrame.lookAt(at, at.add(normal)).mul(CFrame.Angles(0, math.rad(90), 0));
	part.Color = Color3.fromRGB(20, 16, 12);
	part.Material = Enum.Material.SmoothPlastic;
	part.Transparency = OIL.transparency;
	part.CustomPhysicalProperties = new PhysicalProperties(0.7, 0, 0, 1, 1); // zero friction
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false; // bullets and melee ignore it
	part.CanTouch = true;
	part.SetAttribute("SurfaceNormal", normal);
	CollectionService.AddTag(part, TAG);
	part.Parent = folder;
	if (OIL.lifetime > 0) Debris.AddItem(part, OIL.lifetime);
	puddles.add(part);
	part.Destroying.Once(() => puddles.delete(part));
}

function neighbours(part: BasePart): BasePart[] {
	const out: BasePart[] = [];
	const r1 = part.Size.Y / 2;
	for (const p of puddles) {
		if (p === part || burning.has(p)) continue;
		if (p.Position.sub(part.Position).Magnitude <= r1 + p.Size.Y / 2 + OIL.connectGap) out.push(p);
	}
	return out;
}

/** contact point: lights every puddle within radius, the chain does the rest */
export function igniteOilNear(position: Vector3, radius: number, attacker: Entity, item: string) {
	for (const p of [...puddles]) {
		if (burning.has(p)) continue;
		if (p.Position.sub(position).Magnitude <= radius + p.Size.Y / 2) igniteOil(p, attacker, item);
	}
}

export function igniteOil(part: BasePart, attacker: Entity, item: string) {
	if (burning.has(part) || part.Parent === undefined) return;
	burning.add(part);
	part.Destroying.Once(() => burning.delete(part));
	CollectionService.RemoveTag(part, TAG);
	part.Color = Color3.fromRGB(255, 120, 20);
	part.Material = Enum.Material.Neon;
	createFireZone({
		part,
		radius: part.Size.Y / 2,
		burnDuration: OIL.burnDuration,
		attacker,
		item,
		lifetime: OIL.burnTime,
		destroyPartOnEnd: true,
		fx: { name: "OilFire", size: 4 },
	});
	task.delay(OIL.chainDelay, () => {
		for (const n of neighbours(part)) igniteOil(n, attacker, item);
	});
}

setOilHook(igniteOilNear); // import this file once on the server so the hook is registered