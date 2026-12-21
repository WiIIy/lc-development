// shared/utils/combat/playerGun.ts (new)
import { Entity } from "@rbxts/jecs";
import { Players } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { canDamage } from "shared/data/settings/settingRules";
import { damageNpc, rollStatusEffects, showDamageNumber } from "./damage";
import { applyNpcDamage } from "shared/utils/npc/attack/damagePlayerTarget";
import { GUN_STATS } from "shared/data/items/playerStats/firearm";
import { resolveHitPart } from "./fire/hitbox";

export const getPlayerGunStats = (name: string) => GUN_STATS[name];

function humanoidModelOf(inst: Instance): Model | undefined {
	let cur: Instance | undefined = inst;
	while (cur !== undefined) {
		if (cur.IsA("Model") && cur.FindFirstChildOfClass("Humanoid") !== undefined) return cur;
		cur = cur.Parent;
	}
	return undefined;
}

/** `result` is the server raycast fireRequest already made */
export function applyPlayerShotHit(
	attacker: Entity,
	result: RaycastResult,
	firearm: PlayerGunWeapon["firearm"],
	itemId: string,
) {
	const part = resolveHitPart(result.Instance);
	if (part === undefined) return;
	const model = humanoidModelOf(result.Instance);
	const humanoid = model?.FindFirstChildOfClass("Humanoid");
	if (model === undefined || humanoid === undefined) return;

	const victimPlayer = Players.GetPlayerFromCharacter(model);
	const victim = ref.find(victimPlayer ?? model);
	if (victim === undefined || !canDamage(attacker, victim)) return;

	const limb = part.Name;
	const damage = limb === "Head" ? firearm.headDamage : firearm.damage;

	if (victimPlayer !== undefined) {
		applyNpcDamage(attacker, victim, humanoid, damage, "shot", itemId);
		return;
	}
	const remaining = damageNpc(victim, model, damage, { attacker, item: itemId });
	if (remaining === undefined) return;
	showDamageNumber(model, `-${damage}  (${remaining})`);
	rollStatusEffects(victim, firearm, limb);
}
