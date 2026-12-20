// shared/utils/akimbo/shotgunFire.ts (NEW) dragon's breath, fire bits, beanbag stun.
// authoritative parts (breathHit, spawnFireBits, stunIfNeeded) run on the SERVER only.
import { Debris, Players, Workspace } from "@rbxts/services";
import { Entity } from "@rbxts/jecs";
import { ref } from "@willy/jecs-utils";
import { canDamage } from "shared/data/settings/settingRules";
import { damageNpc } from "shared/utils/combat/damage";
import { applyStun } from "shared/utils/combat/stun";
import { applyNpcDamage } from "shared/utils/npc/attack/damagePlayerTarget";
import { BULLET_CONTAINER, spawnWelded } from "shared/utils/npc/attack/firearmEffects";
import { FireConfig, ShellStats } from "shared/data/items/stats/guns/shellStats";

function humanoidModelOf(inst: Instance): Model | undefined {
	let cur: Instance | undefined = inst;
	while (cur !== undefined) {
		if (cur.IsA("Model") && cur.FindFirstChildOfClass("Humanoid") !== undefined) return cur;
		cur = cur.Parent;
	}
	return undefined;
}

function damageModel(attacker: Entity, model: Model, damage: number, item: string) {
	const humanoid = model.FindFirstChildOfClass("Humanoid");
	if (humanoid === undefined || humanoid.Health <= 0) return;
	const victimPlayer = Players.GetPlayerFromCharacter(model);
	const victim = ref.find(victimPlayer ?? model);
	if (victim === undefined || !canDamage(attacker, victim)) return;
	if (victimPlayer !== undefined) applyNpcDamage(attacker, victim, humanoid, damage, "shot", item);
	else damageNpc(victim, model, damage, { attacker, item });
}

// ---- burning: one loop per model, re-igniting only extends it ----
const burning = new Map<Model, number>();
export function igniteModel(attacker: Entity, model: Model, fire: FireConfig, item: string, tickDamage = fire.tickDamage) {
	const had = burning.has(model);
	burning.set(model, os.clock() + fire.duration);
	if (had) return;
	// TODO particles: attach a Fire / ParticleEmitter to the model's root while it is in `burning`
	task.spawn(() => {
		while (true) {
			const Until = burning.get(model);
			const humanoid = model.FindFirstChildOfClass("Humanoid");
			if (Until === undefined || os.clock() > Until || model.Parent === undefined) break;
			if (humanoid === undefined || humanoid.Health <= 0) break;
			damageModel(attacker, model, tickDamage, item);
			task.wait(fire.tickInterval);
		}
		burning.delete(model);
	});
}

/** dragon's breath: cone scan in front of the muzzle. Initial hit + sets everything inside on fire */
export function breathHit(o: {
	attacker: Entity; character: Model; origin: Vector3; dir: Vector3; shell: ShellStats; item: string;
}) {
	const fire = o.shell.fire;
	if (fire === undefined) return;
	const half = math.rad(o.shell.coneAngle ?? 20);
	const overlap = new OverlapParams();
	overlap.FilterType = Enum.RaycastFilterType.Exclude;
	overlap.FilterDescendantsInstances = [o.character, BULLET_CONTAINER];
	const los = new RaycastParams();
	los.FilterType = Enum.RaycastFilterType.Exclude;
	los.FilterDescendantsInstances = [o.character, BULLET_CONTAINER];

	const seen = new Set<Model>();
	for (const part of Workspace.GetPartBoundsInRadius(o.origin, o.shell.range, overlap)) {
		const model = humanoidModelOf(part);
		if (model === undefined || seen.has(model)) continue;
		const root = (model.FindFirstChild("HumanoidRootPart") as BasePart | undefined) ?? part;
		const to = root.Position.sub(o.origin);
		if (to.Magnitude > o.shell.range || to.Magnitude < 0.01) continue;
		if (math.acos(math.clamp(to.Unit.Dot(o.dir), -1, 1)) > half) continue;
		const wall = Workspace.Raycast(o.origin, to, los); // walls block the flames
		if (wall !== undefined && !wall.Instance.IsDescendantOf(model)) continue;
		seen.add(model);
		damageModel(o.attacker, model, o.shell.damage, o.item);
		igniteModel(o.attacker, model, fire, o.item);
	}
}

/** 3-4 scattered fire bits on the ground in front of the gun, gone after fire.bitLifetime */
export function spawnFireBits(o: { attacker: Entity; origin: Vector3; dir: Vector3; shell: ShellStats; item: string }) {
	const fire = o.shell.fire;
	if (fire === undefined) return;
	const rng = new Random();
	let flat = new Vector3(o.dir.X, 0, o.dir.Z);
	flat = flat.Magnitude > 0.01 ? flat.Unit : new Vector3(0, 0, -1);
	const right = flat.Cross(new Vector3(0, 1, 0));
	const spreadTan = math.tan(math.rad(o.shell.coneAngle ?? 20));
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [BULLET_CONTAINER];

	const n = rng.NextInteger(fire.bits[0], fire.bits[1]);
	for (let i = 0; i < n; i++) {
		const dist = rng.NextNumber(4, o.shell.range * 0.9);
		const side = rng.NextNumber(-1, 1) * dist * spreadTan;
		const from = o.origin.add(flat.mul(dist)).add(right.mul(side)).add(new Vector3(0, 3, 0));
		const hit = Workspace.Raycast(from, new Vector3(0, -14, 0), params);
		if (hit !== undefined) createFireBit(o.attacker, hit.Position, hit.Normal, fire, o.item);
	}
}

function createFireBit(attacker: Entity, position: Vector3, normal: Vector3, fire: FireConfig, item: string) {
	const bit = new Instance("Part");
	bit.Name = "FireBit";
	bit.Size = new Vector3(fire.bitRadius * 2, 0.2, fire.bitRadius * 2);
	bit.Color = new Color3(1, 0.35, 0);
	bit.Material = Enum.Material.Neon;
	bit.Transparency = 0.6; // TODO particles: replace with a Flame ParticleEmitter + PointLight + crackle sound, then Transparency = 1
	bit.Anchored = true;
	bit.CanCollide = false;
	bit.CanQuery = false;
	bit.CFrame = CFrame.lookAt(position.add(normal.mul(0.1)), position.add(normal)).mul(CFrame.Angles(math.rad(-90), 0, 0));
	bit.Parent = Workspace;
	Debris.AddItem(bit, fire.bitLifetime);

	const afterburn: FireConfig = { ...fire, duration: 2 };
	task.spawn(() => {
		const End = os.clock() + fire.bitLifetime;
		const overlap = new OverlapParams();
		overlap.FilterType = Enum.RaycastFilterType.Exclude;
		overlap.FilterDescendantsInstances = [BULLET_CONTAINER, bit];
		while (os.clock() < End && bit.Parent !== undefined) {
			for (const part of Workspace.GetPartBoundsInRadius(bit.Position, fire.bitRadius, overlap)) {
				const model = humanoidModelOf(part);
				if (model !== undefined) igniteModel(attacker, model, afterburn, item, fire.bitTickDamage);
			}
			// TODO ignite OilPuddle parts near the bit (ThrowService.igniteOil is private, expose it)
			task.wait(fire.tickInterval);
		}
	});
}

/** beanbag: short stun on whatever the slug hit (npcs only for now) */
export function stunIfNeeded(hit: RaycastResult, shell: ShellStats) {
	if (shell.stun === undefined) return;
	const model = humanoidModelOf(hit.Instance);
	if (model === undefined || Players.GetPlayerFromCharacter(model) !== undefined) return;
	const victim = ref.find(model);
	if (victim !== undefined) applyStun(victim, shell.stun, "shove");
}

/** visual only, run on server (others see it) AND on the shooter's client (ownShotFilter drops the server copy) */
export function spawnBreathFx(handle: BasePart, muzzle: CFrame) {
	const part = new Instance("Part");
	part.Size = new Vector3(0.5, 0.5, 0.5);
	part.Transparency = 1;
	// TODO particles: cone shaped flame ParticleEmitter + PointLight + whoosh sound
	spawnWelded(part, handle, muzzle, 0.6);
}
