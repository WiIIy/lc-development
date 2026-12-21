// src/shared/utils/combat/fire/oil.ts  (server) FULL REPLACEMENT
// Jerrycan trail. Tilt drives fuel drain (and spill rate if minSpill != maxSpill).
// Puddle size comes from HOW LONG you have been tilting: startSize -> fullSize over sizeRampTime seconds.
// Every puddle then keeps growing by a random 0.3-0.7 studs of radius at 0.1 stud/s.
// Fire: contact point lights -> chainDelay later each connected neighbour lights -> and so on.
import { Entity } from "@rbxts/jecs";
import { CollectionService, Debris, ReplicatedStorage, RunService, Workspace } from "@rbxts/services";
import { FIRE } from "shared/data/settings/fireSettings";
import { createFireZone, setOilHook } from "./fireZones";

const OIL = FIRE.oil;
const TAG = "OilPuddle";
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rng = new Random();

const burning = new Set<BasePart>();
const puddles = new Set<BasePart>(); // CanQuery is false, so spatial queries can't find puddles: track them here
const growing = new Map<BasePart, number>(); // puddle -> radius it still has to grow
const pours = new Map<Model, { acc: number; startedAt?: number; lastCall: number }>();

function oilFolder(): Folder {
	let f = Workspace.FindFirstChild("OilContainer") as Folder | undefined;
	if (f === undefined) {
		f = new Instance("Folder");
		f.Name = "OilContainer";
		f.Parent = Workspace;
	}
	return f;
}

// ---------------- slow growth ----------------
let growConn: RBXScriptConnection | undefined;
let growAccum = 0;
function startGrowth() {
	if (growConn !== undefined) return;
	growConn = RunService.Heartbeat.Connect((dt) => {
		growAccum += dt;
		if (growAccum < OIL.growStep) return;
		const step = growAccum;
		growAccum = 0;
		for (const [part, left] of growing) {
			if (part.Parent === undefined || burning.has(part)) {
				growing.delete(part);
				continue;
			}
			const add = math.min(left, OIL.growRate * step); // radius
			const d = part.Size.Y + add * 2;
			part.Size = new Vector3(part.Size.X, d, d);
			if (left - add <= 0) growing.delete(part);
			else growing.set(part, left - add);
		}
		if (growing.size() === 0) {
			growConn?.Disconnect();
			growConn = undefined;
		}
	});
}

// ---------------- pouring ----------------
/** call every ~0.1s while the player is tilted. Returns the fuel that is left. */
export function pourOil(o: { character: Model; tilt: number; dt: number; fuel: number }): number {
	if (o.fuel <= 0) return 0;
	const now = os.clock();
	let s = pours.get(o.character);
	if (s === undefined) {
		s = { acc: 0, lastCall: 0 };
		pours.set(o.character, s);
		o.character.Destroying.Once(() => pours.delete(o.character));
	}

	const raw = math.clamp(o.tilt, 0, 1);
	if (raw < OIL.minTilt) {
		s.startedAt = undefined; // upright: the next pour starts small again
		return o.fuel;
	}
	if (s.startedAt === undefined || now - s.lastCall > 0.5) {
		s.startedAt = now;
		s.acc = 1; // first puddle right away
	}
	s.lastCall = now;

	const t = math.pow(raw, OIL.tiltCurve);
	const fuel = math.max(0, o.fuel - lerp(OIL.minDrain, OIL.maxDrain, t) * o.dt);
	const root = o.character.FindFirstChild("HumanoidRootPart");
	if (root === undefined || !root.IsA("BasePart")) return fuel;

	s.acc += o.dt * lerp(OIL.minSpill, OIL.maxSpill, t);
	const ramp = math.clamp((now - s.startedAt) / OIL.sizeRampTime, 0, 1);
	const diameter = lerp(OIL.startSize, OIL.fullSize, ramp);

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [o.character, oilFolder()];
	while (s.acc >= 1) {
		s.acc -= 1;
		const jitter = new Vector3(rng.NextNumber(-0.4, 0.4), 0, rng.NextNumber(-0.4, 0.4));
		const from = root.Position.add(root.CFrame.LookVector.mul(OIL.pourDistance)).add(jitter).add(new Vector3(0, 2, 0));
		const hit = Workspace.Raycast(from, new Vector3(0, -8, 0), params);
		if (hit !== undefined) spawnPuddle(hit.Position, hit.Normal, diameter);
	}
	return fuel;
}

function spawnPuddle(position: Vector3, normal: Vector3, diameter: number) {
	const folder = oilFolder();
	if (folder.GetChildren().size() >= OIL.maxParts) folder.GetChildren()[0]?.Destroy();

	const thickness = OIL.thickness + rng.NextNumber(0, 0.03); // tiny stagger so overlaps don't z-fight
	const part = new Instance("Part");
	part.Name = "Oil";
	part.Shape = Enum.PartType.Cylinder; // cylinder axis is X, so X points along the surface normal
	part.Size = new Vector3(thickness, diameter, diameter);
	const at = position.add(normal.mul(thickness / 2));
	part.CFrame = CFrame.lookAt(at, at.add(normal)).mul(CFrame.Angles(0, math.rad(90), 0));
	part.Color = Color3.fromRGB(20, 16, 12);
	part.Material = Enum.Material.SmoothPlastic;
	part.Transparency = OIL.transparency;
	part.CustomPhysicalProperties = new PhysicalProperties(0.7, 0, 0, 1, 1);
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = true;
	part.SetAttribute("SurfaceNormal", normal);
	CollectionService.AddTag(part, TAG);
	part.Parent = folder;

	puddles.add(part);
	part.Destroying.Once(() => {
		puddles.delete(part);
		growing.delete(part);
	});
	growing.set(part, rng.NextNumber(OIL.growMin, OIL.growMax)); // radius to grow
	startGrowth();
	if (OIL.lifetime > 0) Debris.AddItem(part, OIL.lifetime);
}

// ---------------- fire ----------------
function neighbours(part: BasePart): BasePart[] {
	const out: BasePart[] = [];
	const r1 = part.Size.Y / 2;
	for (const p of puddles) {
		if (p === part || burning.has(p)) continue;
		if (p.Position.sub(part.Position).Magnitude <= r1 + p.Size.Y / 2 + OIL.connectGap) out.push(p);
	}
	return out;
}

function spawnFlame(oil: BasePart): BasePart {
	const flame = ReplicatedStorage.LCAssets.effects.particles.Flame.Clone();
	const diameter = oil.Size.Y;
	flame.Name = "OilFlame";
	flame.Size = new Vector3(diameter, 0.2, diameter);
	flame.CFrame = new CFrame(oil.Position); // no rotation, so Top is world up
	flame.Transparency = 1;
	flame.Anchored = true;
	flame.CanCollide = false;
	flame.CanQuery = false;
	flame.Parent = Workspace;
	return flame;
}

const FADE_TIME = 1.5;
const FADE_STEPS = 15;

//gradually shrinks fire particles before disappearing
function shrinkParticles(root: Instance) {
	const emitters = root
		.GetDescendants()
		.filter((d): d is ParticleEmitter => d.IsA("ParticleEmitter"))
		.map((emitter) => ({ emitter, size: emitter.Size }));

	for (let i = 1; i <= FADE_STEPS; i++) {
		task.wait(FADE_TIME / FADE_STEPS);
		if (root.Parent === undefined) return;
		const scale = 1 - i / FADE_STEPS;
		for (const { emitter, size } of emitters) {
			emitter.Size = new NumberSequence(
				size.Keypoints.map((k) => new NumberSequenceKeypoint(k.Time, k.Value * scale, k.Envelope * scale)),
			);
		}
	}
}

export function igniteOil(part: BasePart, attacker: Entity, item: string) {
	if (burning.has(part) || part.Parent === undefined) return;
	burning.add(part);
	growing.delete(part);
	CollectionService.RemoveTag(part, TAG);
	part.Transparency = 1;

	const flame = spawnFlame(part);
	// whichever goes first takes the other with it
	flame.Destroying.Once(() => part.Destroy());
	part.Destroying.Once(() => burning.delete(part));

	createFireZone({
		part: flame,
		radius: part.Size.Y / 2,
		burnDuration: OIL.burnDuration,
		attacker,
		item,
		lifetime: OIL.burnTime,
		destroyPartOnEnd: true,
	});
	task.delay(OIL.chainDelay, () => {
		for (const n of neighbours(part)) igniteOil(n, attacker, item);
	});
	task.delay(math.max(0, OIL.burnTime - FADE_TIME), () => shrinkParticles(flame));
}

/** contact point: lights every puddle within radius, the chain does the rest */
export function igniteOilNear(position: Vector3, radius: number, attacker: Entity, item: string) {
	for (const p of [...puddles]) {
		if (burning.has(p)) continue;
		if (p.Position.sub(position).Magnitude <= radius + p.Size.Y / 2) igniteOil(p, attacker, item);
	}
}

setOilHook(igniteOilNear);