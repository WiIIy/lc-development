// src/shared/utils/combat/fireZones.ts
// Ground fire (molotov pool, flare on the floor, fire bits, burning oil, lit lighter in the world).
//
// HIT CALCULATION: not Touched and not a part overlap query. Flat 0.2-stud parts are unreliable for both.
// Every scanInterval each living humanoid's FEET point (root - feetOffset) is tested against each zone:
//   horizontal distance to the zone centre <= radius + edgePad
//   AND feet height within [-reachBelow, +reachAbove] of the zone surface (jumping over it works)
// A hit calls ignite(). Overlapping zones just call ignite twice, and ignite() keeps only the longest burn,
// so standing in two fires hurts exactly as much as one.
import { Entity } from "@rbxts/jecs";
import { RunService } from "@rbxts/services";
import Components from "shared/components";
import world from "shared/world";
import { FIRE } from "shared/data/settings/fireSettings";
import { ignite } from "./burning";
import { makeFx } from "./fireFx";

export interface FireZoneOptions {
	part: BasePart; // zone centre follows this part
	radius: number;
	burnDuration: number; // what standing in it gives you
	attacker: Entity;
	item: string; // credited in the kill feed
	lifetime?: number; // seconds, then removed
	isActive?: () => boolean; // e.g. lighter still lit
	ignitesOil?: boolean; // lights connected oil within FIRE.oil.ignitionRadius
	destroyPartOnEnd?: boolean;
	fx?: { name: string; size: number; light?: boolean };
}
interface Zone extends FireZoneOptions {
	expiresAt?: number;
	fxInstances: Instance[];
}

const zones = new Set<Zone>();
let conn: RBXScriptConnection | undefined;
let accum = 0;
let oilHook: ((position: Vector3, radius: number, attacker: Entity, item: string) => void) | undefined;
export function setOilHook(fn: typeof oilHook) {
	oilHook = fn;
}

export function removeZone(z: Zone) {
	if (!zones.has(z)) return;
	zones.delete(z);
	for (const i of z.fxInstances) i.Destroy();
	if (z.destroyPartOnEnd === true && z.part.Parent !== undefined) z.part.Destroy();
}

export function createFireZone(o: FireZoneOptions): Zone {
	const z: Zone = {
		...o,
		expiresAt: o.lifetime !== undefined ? os.clock() + o.lifetime : undefined,
		fxInstances: o.fx !== undefined ? makeFx(o.fx.name, o.part, o.fx.size, o.fx.light) : [],
	};
	zones.add(z);
	if (conn === undefined) {
		conn = RunService.Heartbeat.Connect((dt) => {
			accum += dt;
			if (accum < FIRE.zone.scanInterval) return;
			accum = 0;
			scan();
			if (zones.size() === 0) {
				conn?.Disconnect();
				conn = undefined;
			}
		});
	}
	return z;
}

function scan() {
	const now = os.clock();
	const targets: [Model, BasePart][] = [];
	for (const [, root] of world.query(Components.Basepart).without(Components.Dead)) {
		const model = root.Parent;
		if (model?.IsA("Model") && model.FindFirstChildOfClass("Humanoid") !== undefined) targets.push([model, root]);
	}
	const Z = FIRE.zone;
	for (const z of [...zones]) {
		if (
			z.part.Parent === undefined ||
			(z.expiresAt !== undefined && now >= z.expiresAt) ||
			(z.isActive !== undefined && !z.isActive())
		) {
			removeZone(z);
			continue;
		}
		const p = z.part.Position;
		const reach = z.radius + Z.edgePad;
		for (const [model, root] of targets) {
			const d = root.Position.sub(p);
			const feetY = d.Y - Z.feetOffset;
			if (feetY < -Z.reachBelow || feetY > Z.reachAbove) continue;
			if (math.sqrt(d.X * d.X + d.Z * d.Z) > reach) continue;
			ignite(model, z.burnDuration, z.attacker, z.item);
		}
		if (z.ignitesOil === true) oilHook?.(p, z.radius + FIRE.oil.ignitionRadius, z.attacker, z.item);
	}
}