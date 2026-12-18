// client/assistants/cureUtils.ts
import { assistantSay } from "./assistantSay";
import { Assistant_Lines } from "shared/data/assistants/assistantLines";

const YEARS_PER_KILL = 25;
const LIFETIME_YEARS = 79;
export const prisonLifetimes = (kills: number) => string.format("%.1f", (kills * YEARS_PER_KILL) / LIFETIME_YEARS);

export function sayKillTally(total: number) {
	assistantSay(Assistant_Lines.kills.tally, { count: total, lifetimes: prisonLifetimes(total) });
}
