// shared/utils/akimbo/shotPattern.ts (NEW) server AND client build the same rays from the same seed
import { GUN_STATS } from "shared/data/items/playerStats/firearm";
import { ShellStats } from "shared/data/items/stats/guns/shellStats";
import { findAnchor } from "shared/utils/npc/attack/firearmEffects";

export const MAX_VISUAL_PELLETS = 6; // tracers per shot, damage still uses every pellet
export const MAX_HOLES = 8; // bullet holes per shot

export interface ShotRay {
	dir: Vector3;
	originOffset: Vector3; // from the head, sideways offset (serpent barrels)
	muzzle: number; // which muzzle it visually leaves from
}

export function basis(aimDir: Vector3) {
	const aim = aimDir.Unit;
	let right = aim.Cross(new Vector3(0, 1, 0));
	if (right.Magnitude < 1e-3) right = aim.Cross(new Vector3(0, 0, 1));
	right = right.Unit;
	return { aim, right, up: right.Cross(aim).Unit };
}

function jitter(rng: Random, degrees: number, bias: number): [number, number] {
	const m = math.tan(math.rad(degrees)) * math.pow(rng.NextNumber(), bias);
	const t = rng.NextNumber() * math.pi * 2;
	return [math.cos(t) * m, math.sin(t) * m];
}

export const getMuzzleCount = (gun: string) => GUN_STATS[gun]?.firearm.muzzleLateral?.size() ?? 1;

export function buildPattern(gun: string, shell: ShellStats | undefined, aimDir: Vector3, seed: number): ShotRay[] {
	const { aim, right, up } = basis(aimDir);
	const rng = new Random(seed);
	const out: ShotRay[] = [];
	const zero = new Vector3();

	if (shell !== undefined) {
		if (shell.pattern === "cone") return [{ dir: aim, originOffset: zero, muzzle: 0 }];
		const n = rng.NextInteger(shell.pellets[0], shell.pellets[1]);
		for (let i = 0; i < n; i++) {
			const [x, y] = jitter(rng, shell.spread, shell.spreadBias);
			out.push({ dir: aim.add(right.mul(x)).add(up.mul(y)).Unit, originOffset: zero, muzzle: 0 });
		}
		return out;
	}

	const f = GUN_STATS[gun]?.firearm;
	const lateral = f?.muzzleLateral;
	const spread = f?.baseSpreadAngle ?? 0;
	if (lateral !== undefined && lateral.size() > 0) {
		lateral.forEach((l, i) => {
			const [x, y] = jitter(rng, spread, 0.5);
			out.push({ dir: aim.add(right.mul(x)).add(up.mul(y)).Unit, originOffset: right.mul(l), muzzle: i });
		});
		return out;
	}
	return [{ dir: aim, originOffset: zero, muzzle: 0 }];
}

/** muzzle1/muzzle2 for multi barrel guns, plain "muzzle" otherwise, handle as last resort */
export function muzzleCF(handle: BasePart, index: number, gun: string): CFrame {
	const lateral = GUN_STATS[gun]?.firearm.muzzleLateral;
	if (lateral !== undefined && lateral.size() > 1) {
		const named = findAnchor(handle, `muzzle${index + 1}`);
		if (named !== undefined) return named;
		return (findAnchor(handle, "muzzle") ?? handle.CFrame).mul(new CFrame(lateral[index] ?? 0, 0, 0));
	}
	return findAnchor(handle, "muzzle") ?? handle.CFrame;
}
export const ejectName = (index: number, gun: string) => (getMuzzleCount(gun) > 1 ? `eject${index + 1}` : "eject");