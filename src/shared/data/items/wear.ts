// shared/data/items/stats/wear.ts (NEW)
// Wear model: every gun has a "damage budget". The harder a pull hits, the fewer pulls it lasts.
//   roundsToBreak = WEAR_BUDGET / power        power = damage per round (shells: pellet damage * sqrt(avg pellets))
//   wear per pull = 100 / roundsToBreak * shell.wearMultiplier * rounds fired
// => M10 (18 dmg) ~1100 shots, Vag73 (20) 1000, R50 (40) 500, A300 buck ~770. An smg drains less per bullet.
// Override a single gun with firearm.roundsToBreak.
import { GUN_STATS } from "shared/data/items/playerStats/firearm";
import { ShellStats } from "./stats/guns/shellStats";

export const WEAR_BUDGET = 20000;
export const MIN_ROUNDS_TO_BREAK = 150;
export const BROKEN_BLOCKS_FIRE = true; // condition 0 = gun will not fire

export function roundsToBreak(gun: string, shell?: ShellStats): number {
	const f = GUN_STATS[gun]?.firearm;
	if (f?.roundsToBreak !== undefined && shell === undefined) return f.roundsToBreak;
	const power =
		shell !== undefined
			? shell.damage * math.sqrt((shell.pellets[0] + shell.pellets[1]) / 2)
			: f?.damage ?? 20;
	return math.max(MIN_ROUNDS_TO_BREAK, WEAR_BUDGET / math.max(1, power));
}

export function wearPerShot(gun: string, shell: ShellStats | undefined, rounds: number): number {
	return (100 / roundsToBreak(gun, shell)) * (shell?.wearMultiplier ?? 1) * rounds;
}
