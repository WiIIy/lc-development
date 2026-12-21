// src/shared/utils/akimbo/shellFire.ts  (server)
// Ballistic pellets for shells with `gravity` (dragon's breath). Scan type is decided by the SHELL,
// damage/wound chances by effectChances(), cosmetics by SHELL_COSMETICS: three separate tables.
import { Entity } from "@rbxts/jecs";
import { simulate } from "shared/utils/throwable/projectile";
import { ShellStats } from "shared/data/items/stats/guns/shellStats";
import { getProjectileFolder } from "shared/utils/throwable/projectile";
import { ignite } from "../combat/fire/burning";
import { createFireZone } from "../combat/fire/fireZones";
import { humanoidModelOf } from "../combat/fire/hitbox";
import { Players, ReplicatedStorage } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { applyStun } from "../combat/stun";

export function firePellet(o: {
	attacker: Entity;
	character: Model;
	origin: Vector3;
	dir: Vector3;
	shell: ShellStats;
	item: string;
	onHit: (hit: RaycastResult) => void; // apply damage here (applyPlayerShotHit)
}) {
	const s = o.shell;
	simulate({
		origin: o.origin,
		velocity: o.dir.mul(s.velocity),
		gravity: new Vector3(0, -(s.gravity ?? 0), 0),
		exclude: [o.character],
		maxDistance: s.range,
		onEnd: (hit) => {
			if (hit === undefined) return;
			o.onHit(hit);
			const model = humanoidModelOf(hit.Instance);
			if (s.fire === undefined) return;
			if (model !== undefined) {
				ignite(model, s.fire.burnDuration, o.attacker, o.item); // per pellet hit
			} else if (math.random() < s.fire.bitChance) {
				spawnFireBit(o.attacker, o.item, hit.Position, hit.Normal, s);
			}
		},
	});
}

/** 1x1 (tunable) bit of fire left where a pellet landed. Stepping on it sets you on fire. */
function spawnFireBit(attacker: Entity, item: string, position: Vector3, normal: Vector3, s: ShellStats) {
	const f = s.fire!;
	const part = ReplicatedStorage.LCAssets.effects.particles.Flame.Clone();
	part.Name = "FireBit";
	part.Size = new Vector3(f.bitSize, 0.2, f.bitSize);
	part.Color = Color3.fromRGB(255, 110, 20);
	part.Material = Enum.Material.Neon;
	part.Transparency = 1; //0 for testing
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	const at = position.add(normal.mul(0.1));
	part.CFrame = CFrame.lookAt(at, at.add(normal)).mul(CFrame.Angles(math.rad(-90), 0, 0));
	part.Parent = getProjectileFolder();
	createFireZone({
		part,
		radius: f.bitSize / 2,
		burnDuration: f.burnDuration,
		attacker,
		item,
		lifetime: f.bitLifetime,
		ignitesOil: true,
		destroyPartOnEnd: true,
		fx: { name: "FireBit", size: 2 },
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
