//src/client/clientutils/recoil.ts
import { Players } from "@rbxts/services";
import { isAiming } from "shared/sharedAtoms";
import Components from "shared/components";
import { getLocalPlayerEntity } from "../getLocalPlayerEntity";
import world from "shared/world";
import { RecoilConfig, getRecoilConfig } from "shared/data/items/stats/guns/recoilConfig";

const K = 120; // spring stiffness
const C = 14;  // damping
const PEAK = 11; // velocity kick that gives roughly 1 degree of peak per unit

let pendingPitch = 0; // rad still to be applied (smooths the climb over a few frames)
let pendingYaw = 0;
let debt = 0;         // rad of climb the view has not recovered yet
let lastShot = 0;
let cfg: RecoilConfig = getRecoilConfig("");
let shakePos = Vector3.zero, shakeVel = Vector3.zero;
const armPos: Record<Hand, number> = { Left: 0, Right: 0 };
const armVel: Record<Hand, number> = { Left: 0, Right: 0 };

/** 0..0.9, published on the character by whatever applies your StatBlock */
function finalStats() {
	const e = getLocalPlayerEntity();
	return e !== undefined ? world.get(e, Components.FinalStats) : undefined;
}

export function addRecoil(gunName: string, hand: Hand) {
	cfg = getRecoilConfig(gunName);
	const s = finalStats();
	const aiming = isAiming();

	const reduction = math.clamp(s?.recoilReductionMultiplier ?? 0, -1, 0.9);
	const general = (1 - reduction) * (aiming ? cfg.aimMultiplier : 1); // shake, arm kick, climb

	const aimClimbReduction = math.clamp(s?.aimClimbReductionMultiplier ?? 0, -1, 0.9);
	const climbOnly = aiming ? cfg.aimClimbMultiplier * (1 - aimClimbReduction) : 1;
	const climb = general * climbOnly;

	pendingPitch += math.rad(cfg.climb * climb);
	pendingYaw += math.rad((math.random() * 2 - 1) * cfg.climbSpread * climb);

	const sk = cfg.shake * general * PEAK;
	shakeVel = shakeVel.add(new Vector3(sk, (math.random() * 2 - 1) * sk * 0.5, (math.random() * 2 - 1) * sk));
	armVel[hand] += cfg.armKick * general * PEAK;
	lastShot = os.clock();
}

/** call when the player pulls the mouse down: that counts as recovering the climb themselves */
export function compensateRecoil(rad: number) {
	debt = math.max(0, debt - rad);
}

export function stepRecoil(dt: number): { pitch: number; yaw: number; shake: CFrame } {
	// climb, applied smoothly
	const a = 1 - math.exp(-30 * dt);
	const dp = pendingPitch * a, dy = pendingYaw * a;
	pendingPitch -= dp; pendingYaw -= dy;
	debt += dp;

	// settle back, never more than the unrecovered climb
	let rec = 0;
	if (os.clock() - lastShot > cfg.recoverDelay) {
		rec = math.min(debt, (debt * cfg.recoverRate + 0.02) * dt);
		debt -= rec;
	}

	// springs
	shakeVel = shakeVel.add(shakePos.mul(-K).sub(shakeVel.mul(C)).mul(dt));
	shakePos = shakePos.add(shakeVel.mul(dt));
	for (const h of ["Left", "Right"] as Hand[]) {
		armVel[h] += (-K * armPos[h] - C * armVel[h]) * dt;
		armPos[h] += armVel[h] * dt;
	}

	return {
		pitch: dp - rec,
		yaw: dy,
		shake: CFrame.Angles(math.rad(shakePos.X), math.rad(shakePos.Y), math.rad(shakePos.Z)),
	};
}

export const getArmKick = (hand: Hand) => armPos[hand]; // degrees
