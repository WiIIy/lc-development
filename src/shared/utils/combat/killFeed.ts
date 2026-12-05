import { Entity } from "@rbxts/jecs";

const ASSIST_WINDOW = 30; // seconds a hit still counts toward kill / assist credit

type Hit = { at: number; item?: string };
const ledger = new Map<Entity, Map<Entity, Hit>>(); // victim -> attacker -> last hit
let listener: ((report: KillReport) => void) | undefined;

export function onKill(fn: (report: KillReport) => void) {
	listener = fn;
}

export function reportDamage(victim: Entity, source: DamageSource) {
	if (source.attacker === victim) return;
	let hits = ledger.get(victim);
	if (hits === undefined) {
		hits = new Map<Entity, Hit>();
		ledger.set(victim, hits);
	}
	hits.set(source.attacker, { at: os.clock(), item: source.item });
}

export function reportDeath(victim: Entity, cause?: string) {
	const hits = ledger.get(victim);
	ledger.delete(victim);

	const now = os.clock();
	let killer: Entity | undefined;
	let item: string | undefined;
	let latest = -math.huge;
	const recent: Entity[] = [];

	if (hits !== undefined) {
		for (const [attacker, hit] of hits) {
			if (now - hit.at > ASSIST_WINDOW) continue;
			recent.push(attacker);
			if (hit.at > latest) {
				latest = hit.at;
				killer = attacker;
				item = hit.item;
			}
		}
	}
	const assists = recent.filter((e) => e !== killer);
	listener?.({ victim, killer, item, assists, cause });
}