//src/shared/utils/npc/attack/firearmEffects
//server only
import { Debris, Workspace } from "@rbxts/services";
import {
	DEFAULT_BULLET_HOLE_LIFETIME, DEFAULT_BULLET_HOLE_SIZE, DEFAULT_BULLET_HOLE_TEXTURE,
	DEFAULT_BULLET_LIFETIME, DEFAULT_CASING_FORCE, DEFAULT_FLASH_DURATION, DEFAULT_SMOKE_DURATION,
} from "shared/data/npcs/stats/firearmCosmeticDefaults";

export const SHOT_OWNER_ATTRIBUTE = "ShotOwner";
let activeOwner: number | undefined;
const EMBED_FRACTION = 0.1;  // how much of the flechette model's length sinks into the surface

/** Asphalt syncs a Model that holds the real part. Returns the part, whichever form the asset has */
export function unwrapPart(asset: Instance, label: string): BasePart | undefined {
	if (asset.IsA("BasePart")) return asset;
	if (asset.IsA("Model")) {
		const part = asset.PrimaryPart ?? asset.FindFirstChildWhichIsA("BasePart");
		if (part !== undefined) return part;
	}
	warn(`[firearmEffects] ${label} "${asset.GetFullName()}" has no BasePart inside it`);
	return undefined;
}


export const BULLET_CONTAINER = Workspace.WaitForChild("Containers").WaitForChild("BulletContainer") as Folder;
const SOUND_FOLDER = "FirearmSounds";
type SoundKind = "fire" | "reload" | "jammed";

const pick = <T>(list: T[]): T => list[math.random(0, list.size() - 1)];

function setEffectsEnabled(root: Instance, enabled: boolean) {
	const apply = (i: Instance) => {
		if (i.IsA("ParticleEmitter") || i.IsA("Light") || i.IsA("Trail") || i.IsA("Beam")) i.Enabled = enabled;
	};
	apply(root);
	for (const d of root.GetDescendants()) apply(d);
}

/** accepts a BasePart or an Attachment, name match ignores case ("Muzzle" / "muzzle") */
export function findAnchor(handle: BasePart, name: string): CFrame | undefined {
	for (const child of handle.GetChildren()) {
		if (child.Name.lower() !== name.lower()) continue;
		if (child.IsA("Attachment")) return child.WorldCFrame;
		if (child.IsA("BasePart")) return child.CFrame;
	}
	return undefined;
}

// ---- sounds: installed once on equip, played per shot ----
export function installFirearmSounds(handle: BasePart, cosmetics?: FirearmCosmetics) {
	handle.FindFirstChild(SOUND_FOLDER)?.Destroy();
	const root = new Instance("Folder");
	root.Name = SOUND_FOLDER;
	for (const kind of ["fire", "reload", "jammed"] as SoundKind[]) {
		const list = cosmetics?.sounds?.[kind];
		if (list === undefined || list.size() === 0) continue;
		const folder = new Instance("Folder");
		folder.Name = kind;
		list.forEach((sound, i) => {
			const clone = sound.Clone();
			clone.Name = `${kind}${i}`;
			clone.Parent = folder;
		});
		folder.Parent = root;
	}
	root.Parent = handle;
}

export function playFirearmSound(handle: BasePart, kind: SoundKind) {
	const sounds = handle.FindFirstChild(SOUND_FOLDER)?.FindFirstChild(kind)?.GetChildren();
	if (sounds === undefined || sounds.size() === 0) return;
	const sound = pick(sounds);
	if (sound.IsA("Sound")) sound.Play(); // Play() on a playing sound restarts it, fine for bursts
}

// ---- muzzle flash / smoke / casing ----
export function spawnWelded(template: BasePart, handle: BasePart, cf: CFrame, lifetime: number) {
	const part = template.Clone();
	part.Anchored = false;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Massless = true;
	part.CFrame = cf;
	tagOwner(part);
	part.Parent = BULLET_CONTAINER;
	const weld = new Instance("WeldConstraint");
	weld.Part0 = part;
	weld.Part1 = handle;
	weld.Parent = part;
	setEffectsEnabled(part, true);
	Debris.AddItem(part, lifetime);
}

function defaultFlash(): BasePart {
	const part = new Instance("Part");
	part.Size = new Vector3(0.2, 0.2, 0.2);
	part.Transparency = 1;
	const light = new Instance("PointLight");
	light.Color = Color3.fromRGB(255, 190, 90);
	light.Range = 8;
	light.Brightness = 3;
	light.Parent = part;
	return part;
}

export function spawnMuzzleEffects(handle: BasePart, muzzleCF: CFrame, cosmetics?: FirearmCosmetics) {
	const flash = cosmetics?.flashes !== undefined && cosmetics.flashes.size() > 0 ? pick(cosmetics.flashes) : defaultFlash();
	spawnWelded(flash, handle, muzzleCF, cosmetics?.flashDuration ?? DEFAULT_FLASH_DURATION);
	if (cosmetics?.smoke !== undefined && cosmetics.smoke.size() > 0) {
		spawnWelded(pick(cosmetics.smoke), handle, muzzleCF, cosmetics.smokeDuration ?? DEFAULT_SMOKE_DURATION);
	}
}

export function ejectCasing(handle: BasePart, cosmetics?: FirearmCosmetics, anchor = "eject") {
	if (cosmetics?.casings === undefined || cosmetics.casings.size() === 0) return;
	const ejectCF = findAnchor(handle, anchor);
	if (ejectCF === undefined) return;
	const casing = pick(cosmetics.casings).Clone();
	casing.Anchored = false;
	casing.CanCollide = true;
	casing.CFrame = ejectCF;
	tagOwner(casing);
	casing.Parent = BULLET_CONTAINER;
	const force = cosmetics.casingForce ?? DEFAULT_CASING_FORCE;
	casing.AssemblyLinearVelocity = ejectCF.LookVector.mul(force).add(new Vector3(0, force * 0.3, 0));
	casing.AssemblyAngularVelocity = new Vector3(math.random(10, 20), math.random(10, 20), math.random(10, 20));
	Debris.AddItem(casing, 10);
}

// ---- projectile (moved by the FastCast listener, never simulated) ----
export function createBulletVisual(origin: Vector3, direction: Vector3, cosmetics?: FirearmCosmetics): BasePart {
	const bullet = cosmetics?.bulletProjectile?.Clone() ?? (() => {
		const part = new Instance("Part");
		part.Size = new Vector3(0.15, 0.15, 1.2);
		part.Material = Enum.Material.Neon;
		part.Color = Color3.fromRGB(255, 220, 120);
		return part;
	})();
	bullet.Anchored = true; // moved with PivotTo, welded children ride along
	bullet.CanCollide = false;
	bullet.CanQuery = false;
	bullet.CanTouch = false;
	bullet.CFrame = CFrame.lookAt(origin, origin.add(direction)).mul(cosmetics?.bulletProjectileRotationOffset ?? new CFrame());
	tagOwner(bullet);
	bullet.Parent = BULLET_CONTAINER;

	// tracer: parented under the bullet so it dies with it
	const tracerTemplate = cosmetics?.tracers !== undefined && cosmetics.tracers.size() > 0 ? pick(cosmetics.tracers) : undefined;
	if (tracerTemplate !== undefined) {
		const tracer = tracerTemplate.Clone();
		tracer.Anchored = false;
		tracer.CanCollide = false;
		tracer.CanQuery = false;
		tracer.Massless = true;
		tracer.CFrame = bullet.CFrame;
		tracer.Parent = bullet;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = tracer;
		weld.Part1 = bullet;
		weld.Parent = tracer;
		setEffectsEnabled(tracer, true);
	} else {
		const a0 = new Instance("Attachment");
		a0.Position = new Vector3(0, 0, -0.6);
		const a1 = new Instance("Attachment");
		a1.Position = new Vector3(0, 0, 0.6);
		a0.Parent = bullet;
		a1.Parent = bullet;
		const trail = new Instance("Trail");
		trail.Attachment0 = a0;
		trail.Attachment1 = a1;
		trail.Lifetime = 0.15;
		trail.Color = new ColorSequence(Color3.fromRGB(255, 220, 120));
		trail.Parent = bullet;
	}
	Debris.AddItem(bullet, cosmetics?.bulletLifetime ?? DEFAULT_BULLET_LIFETIME); // backup if the cast never terminates
	return bullet;
}

function decalHole(result: RaycastResult, cosmetics?: FirearmCosmetics): BasePart {
	const hole = new Instance("Part");
	hole.Size = cosmetics?.bulletHoleSize ?? DEFAULT_BULLET_HOLE_SIZE;
	hole.Transparency = 1;
	const pos = result.Position.add(result.Normal.mul(hole.Size.Z / 2 + 0.005));
	hole.CFrame = CFrame.lookAt(pos, pos.add(result.Normal));

	const decal = new Instance("Decal");
	decal.Texture = cosmetics?.bulletHoles !== undefined && cosmetics.bulletHoles.size() > 0
		? pick(cosmetics.bulletHoles)
		: DEFAULT_BULLET_HOLE_TEXTURE;
	decal.Face = Enum.NormalId.Front;
	decal.Parent = hole;
	return hole;
}

function modelHole(result: RaycastResult, direction: Vector3, cosmetics: FirearmCosmetics): BasePart | undefined {
	const template = unwrapPart(cosmetics.bulletHoleModel!, "bulletHoleModel");
	if (template === undefined) return undefined;
	const hole = template.Clone();
	const dir = direction.Unit;
	const length = math.max(hole.Size.X, hole.Size.Y, hole.Size.Z);
	// pull the center back so only the tip is buried
	const pos = result.Position.sub(dir.mul(length * (0.5 - EMBED_FRACTION)));
	hole.CFrame = CFrame.lookAt(pos, pos.add(dir)).mul(cosmetics.bulletHoleRotationOffset ?? new CFrame());
	return hole;
}

export function createBulletHole(result: RaycastResult, cosmetics?: FirearmCosmetics, direction?: Vector3) {
	const hitPart = result.Instance;
	if (!hitPart.IsA("BasePart") || !hitPart.CanQuery || hitPart.Transparency >= 1) return;
	const model = hitPart.FindFirstAncestorOfClass("Model");
	if (model?.FindFirstChildOfClass("Humanoid") !== undefined) return; // no holes in characters

	const hole = cosmetics?.bulletHoleModel !== undefined
		? modelHole(result, direction ?? result.Normal.mul(-1), cosmetics)
		: decalHole(result, cosmetics);
	if (hole === undefined) return;

	hole.Name = "BulletHole";
	hole.Anchored = false;
	hole.CanCollide = false;
	hole.CanQuery = false;
	hole.CanTouch = false;
	hole.Massless = true;
	tagOwner(hole);
	hole.Parent = hitPart; // parent first, then weld
	const weld = new Instance("WeldConstraint");
	weld.Part0 = hole;
	weld.Part1 = hitPart;
	weld.Parent = hole;
	Debris.AddItem(hole, cosmetics?.bulletHoleLifetime ?? DEFAULT_BULLET_HOLE_LIFETIME);
}

export function asShotOwner(owner: number | undefined, fn: () => void) {
	activeOwner = owner;
	fn();
	activeOwner = undefined;
}
function tagOwner(i: Instance) {
	if (activeOwner !== undefined) i.SetAttribute(SHOT_OWNER_ATTRIBUTE, activeOwner);
}

/** If the muzzle is inside geometry, pull the visual origin back to the surface between head and muzzle. */
export function clipToView(head: Vector3, tip: Vector3, ignore: Instance[]): Vector3 {
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [...ignore, BULLET_CONTAINER];
	params.RespectCanCollide = true;
	const delta = tip.sub(head);
	const hit = Workspace.Raycast(head, delta, params);
	if (hit === undefined) return tip;
	return hit.Position.sub(delta.Unit.mul(0.05));
}