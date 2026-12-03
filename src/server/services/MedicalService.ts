// src/server/services/MedicalController.ts
import { Service, OnStart } from "@flamework/core";
import { Entity, Name } from "@rbxts/jecs";
import { Workspace } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import Components from "shared/components";
import world from "shared/world";
import { DEBUFF_IDS, DEBUFF_RULES, canAffect } from "shared/data/medical/debuffRules";

const FRIENDLY_WILLY_NAME = "FriendlyWilly"; // the practice dummy model in Workspace

function expand(bodyPart: DebuffBodyPart): DebuffBodyPart[] {
	return bodyPart === "Both Eyes" ? ["Left Eye", "Right Eye"] : [bodyPart];
}

function makeEffect(effect: DebuffId, bodyPart: DebuffBodyPart): StatusEffect {
	return {
		id: effect as StatusEffect["id"],
		bodyPart: bodyPart as StatusEffect["bodyPart"],
		startTime: os.time(),
		type: "debuff",
	};
}

@Service({})
export class MedicalService implements OnStart {
	onStart(): void {
		RemoteEvents.requestMedicalAction.connect((player, action) => this.handle(player, action));
	}

	private handle(player: Player, action: MedicalAction) {
		const e = this.resolveTarget(player, action.target);
		if (e === undefined) return;

		if (action.kind === "inflict") this.inflict(e, action.effect, action.bodyPart);
		else if (action.kind === "clear") world.set(e, Components.ActiveStatusEffects, []);
		else this.randomize(e);
	}

	private resolveTarget(player: Player, target: MedicalTarget): Entity | undefined {
		if (target === "self") {
			const playerEntity = ref.find(player);
			if (playerEntity === undefined) warn(`[MedicalController] no entity for ${player.Name}`);
			return playerEntity;
		}

		const model = Workspace.FindFirstChild(FRIENDLY_WILLY_NAME) as Model | undefined;
		if (model === undefined) {
			warn(`[MedicalController] Workspace.${FRIENDLY_WILLY_NAME} not found`);
			return undefined;
		}
		let e = ref.find(model);
		if (e === undefined) {
			// the dummy has no ECS entity yet: give it just enough to hold statuses
			e = world.entity();
			ref.set(model, e);
			world.set(e, Name, model.Name);
		}
		if (!world.has(e, Components.ActiveStatusEffects)) world.set(e, Components.ActiveStatusEffects, []);
		return e;
	}

	/** returns a NEW array every time so the component change is always detected/replicated */
	private withEffect(list: StatusEffect[], effect: DebuffId, bodyPart: DebuffBodyPart): StatusEffect[] {
		const result = [...list];
		for (const part of expand(bodyPart)) {
			const exists = result.some((s) => (s.id as string) === effect && (s.bodyPart as string) === part);
			if (!exists) result.push(makeEffect(effect, part));
		}
		return result;
	}

	private inflict(e: Entity, effect: DebuffId, bodyPart: DebuffBodyPart) {
		if (!canAffect(effect, bodyPart)) {
			warn(`[MedicalController] "${effect}" can't affect "${bodyPart}", rejected`);
			return;
		}
		const current = world.get(e, Components.ActiveStatusEffects) ?? [];
		world.set(e, Components.ActiveStatusEffects, this.withEffect(current, effect, bodyPart));
	}

	/** 1+ random debuffs, each on a random valid body part */
	private randomize(e: Entity) {
		let list: StatusEffect[] = [];
		for (const effect of DEBUFF_IDS) {
			if (math.random() < 0.5) continue;
			const parts = DEBUFF_RULES[effect];
			list = this.withEffect(list, effect, parts[math.random(0, parts.size() - 1)]);
		}
		if (list.size() === 0) {
			const effect = DEBUFF_IDS[math.random(0, DEBUFF_IDS.size() - 1)];
			const parts = DEBUFF_RULES[effect];
			list = this.withEffect(list, effect, parts[math.random(0, parts.size() - 1)]);
		}
		world.set(e, Components.ActiveStatusEffects, list);
	}
}
