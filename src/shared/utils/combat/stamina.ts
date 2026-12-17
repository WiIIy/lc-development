import { Entity } from "@rbxts/jecs";
import world from "shared/world";
import { Components } from "shared/components";
import { getBrokenLegCount } from "../medical/armState";
import { Character } from "@rbxts/wcs";

// ---- tuning (stamina max is 100) ----
export const DASH_STAMINA_COST = 20;
export const SPRINT_DRAIN_PER_SECOND = 8; // ~12s of continuous sprint from full
export const SPRINT_SPEED_MULTIPLIER = 1.8;
export const SPRINT_MIN_STAMINA = 10; // needed to START a sprint, stops "flicker sprinting" at ~0
export const STAMINA_REGEN_DELAY = 1.2; // seconds after spending/sprinting before regen resumes
export const DEFAULT_STAMINA_REGEN = 10; // per second, used when the entity has no FinalStats
export const STAMINA_TICK = 0.1; // seconds between writes (each write replicates)

type SprintState = { humanoid: Humanoid; baseSpeed: number };

const sprinting = new Map<Entity, SprintState>();
const regenBlockedUntil = new Map<Entity, number>();
const staminaQuery = world.query(Components.Stamina).cached();

function setStamina(e: Entity, current: number) {
	const s = world.get(e, Components.Stamina);
	if (s === undefined) return;
	world.set(e, Components.Stamina, { current: math.clamp(current, 0, s.max), max: s.max });
}

export function canAct(e: Entity): boolean {
	return !world.has(e, Components.Dead) && !world.has(e, Components.Stunned);
	}

function writeWalkSpeed(humanoid: Humanoid, speed: number) {
	humanoid.SetAttribute("TargetSpeed", speed);
	const model = humanoid.Parent;
	if (model) Character.GetCharacterFromInstance(model)?.SetDefaultProps({ WalkSpeed: speed });
	humanoid.WalkSpeed = speed;
}

/** spends stamina if there is enough. Returns false (and spends nothing) otherwise */
export function trySpendStamina(e: Entity, amount: number, now: number): boolean {
	const s = world.get(e, Components.Stamina);
	if (s === undefined || s.current < amount) return false;
	setStamina(e, s.current - amount);
	regenBlockedUntil.set(e, now + STAMINA_REGEN_DELAY);
	return true;
}

export function beginSprint(e: Entity): boolean {
	if (sprinting.has(e) || !canAct(e)) return false;
	if (getBrokenLegCount(e) > 0) return false;
	const humanoid = world.get(e, Components.Humanoid);
	const s = world.get(e, Components.Stamina);
	if (humanoid === undefined || s === undefined || humanoid.Health <= 0) return false;
	if (s.current < SPRINT_MIN_STAMINA) return false;
	const baseSpeed = humanoid.WalkSpeed;
	sprinting.set(e, { humanoid, baseSpeed });
	writeWalkSpeed(humanoid, baseSpeed * SPRINT_SPEED_MULTIPLIER);
	return true;
}

export function endSprint(e: Entity) {
	const state = sprinting.get(e);
	if (state === undefined) return;
	sprinting.delete(e);
	regenBlockedUntil.set(e, os.clock() + STAMINA_REGEN_DELAY);
	if (state.humanoid.Parent !== undefined) writeWalkSpeed(state.humanoid, state.baseSpeed);
}

export function setWalkSpeed(e: Entity, speed: number) {
	const humanoid = world.get(e, Components.Humanoid);
	if (humanoid === undefined) return;

	const state = sprinting.get(e);
	if (state !== undefined && state.humanoid === humanoid) {
		state.baseSpeed = speed;
		writeWalkSpeed(humanoid, speed * SPRINT_SPEED_MULTIPLIER);
	} else {
		writeWalkSpeed(humanoid, speed);
	}
}

export function isSprinting(e: Entity): boolean {
	return sprinting.has(e);
}

/** sprint drain + passive regen. Called by StaminaSystem */
export function updateStamina(dt: number, now: number) {
	for (const [e, state] of sprinting) {
		const s = world.contains(e) ? world.get(e, Components.Stamina) : undefined;
		if (
			s === undefined ||
			world.get(e, Components.Humanoid) !== state.humanoid || // respawned: the old character is gone
			state.humanoid.Health <= 0 ||
			!canAct(e)
		) {
			endSprint(e);
			continue;
		}
		// holding shift while standing still costs nothing
		if (state.humanoid.MoveDirection.Magnitude > 0.1) {
			const Next = math.max(0, s.current - SPRINT_DRAIN_PER_SECOND * dt);
			setStamina(e, Next);
			if (Next <= 0) endSprint(e);
		}
	}

	for (const [e, s] of staminaQuery) {
		if (sprinting.has(e) || world.has(e, Components.Dead) || s.current >= s.max) continue;
		if (now < (regenBlockedUntil.get(e) ?? 0)) continue;
		// same stat the medical system resolves, so modifiers/serums can change it later
		const rate = world.get(e, Components.FinalStats)?.staminaRegen ?? DEFAULT_STAMINA_REGEN;
		setStamina(e, s.current + rate * dt);
	}

	for (const [e] of regenBlockedUntil) if (!world.contains(e)) regenBlockedUntil.delete(e);
}
