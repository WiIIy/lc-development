// src/shared/utils/combat/burning.ts
// ONE burn per model. The burning debuff is where the damage AND the particle effect come from.
// Re-ignite rule: the longest remaining duration wins, no stacking, no adding.
//   flare 12s -> wait to 3s left -> another flare -> back to 12s
//   flare at 1s left (11 passed) + molotov 5s -> molotov wins only if 5 > 1; if 5 < remaining it is ignored
// The attacker/item of whichever source currently "owns" the longest burn gets the kill credit.
import { Entity } from "@rbxts/jecs";
import { Players, RunService } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { FIRE } from "shared/data/settings/fireSettings";
import { canDamage } from "shared/data/settings/settingRules";
import { applyNpcDamage } from "shared/utils/npc/attack/damagePlayerTarget";
import { damageNpc, showDamageNumber } from "../damage";
import { makeFx } from "./fireFx";

interface Burn {
	humanoid: Humanoid;
	victim: Entity;
	attacker: Entity;
	item: string;
	endsAt: number;
	nextTick: number;
	fx: Instance[];
}
const burns = new Map<Model, Burn>();
let conn: RBXScriptConnection | undefined;

export function dealDamage(attacker: Entity, victim: Entity, model: Model, humanoid: Humanoid, amount: number, item: string) {
	if (Players.GetPlayerFromCharacter(model) !== undefined) {
		applyNpcDamage(attacker, victim, humanoid, amount, "shot", item);
		return;
	}
	const remaining = damageNpc(victim, model, amount, { attacker, item });
	if (remaining !== undefined && FIRE.burn.showNumbers) showDamageNumber(model, `-${amount}  (${remaining})`);
}

export function getBurnLeft(model: Model): number {
	const b = burns.get(model);
	return b === undefined ? 0 : math.max(0, b.endsAt - os.clock());
}

export function extinguish(model: Model) {
	const b = burns.get(model);
	if (b === undefined) return;
	for (const i of b.fx) i.Destroy();
	burns.delete(model);
	model.SetAttribute("Burning", undefined);
}

/** returns true if the burn was started or extended */
export function ignite(model: Model, duration: number, attacker: Entity, item: string): boolean {
	const humanoid = model.FindFirstChildOfClass("Humanoid");
	if (humanoid === undefined || humanoid.Health <= 0) return false;
	const victim = ref.find(Players.GetPlayerFromCharacter(model) ?? model);
	if (victim === undefined) return false;
	if (attacker === victim ? !FIRE.burn.selfBurn : !canDamage(attacker, victim)) return false;

	const now = os.clock();
	duration = math.min(duration, FIRE.burn.maxDuration);
	const cur = burns.get(model);
	if (cur !== undefined) {
		if (cur.endsAt - now >= duration) return false; // longest wins
		cur.endsAt = now + duration;
		cur.attacker = attacker;
		cur.item = item;
		return true;
	}
	const root = model.FindFirstChild("HumanoidRootPart");
	const fx = root !== undefined ? makeFx("Burning", root, 6, true) : [];
	burns.set(model, { humanoid, victim, attacker, item, endsAt: now + duration, nextTick: now + FIRE.burn.tickInterval, fx });
	model.SetAttribute("Burning", true);
	start();
	return true;
}

function start() {
	if (conn !== undefined) return;
	conn = RunService.Heartbeat.Connect(() => {
		const now = os.clock();
		for (const [model, b] of burns) {
			if (model.Parent === undefined || b.humanoid.Health <= 0 || now >= b.endsAt) {
				extinguish(model);
				continue;
			}
			if (now < b.nextTick) continue;
			b.nextTick += FIRE.burn.tickInterval;
			const amount = FIRE.burn.damagePerSecond * FIRE.burn.tickInterval;
			dealDamage(b.attacker, b.victim, model, b.humanoid, amount, b.item);
		}
		if (burns.size() === 0) {
			conn?.Disconnect();
			conn = undefined;
		}
	});
}