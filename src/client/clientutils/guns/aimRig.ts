//src/client/clientUtils/aimRig.ts
import { Players } from "@rbxts/services";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import { getHeldGuns, onHeldChanged } from "../visual/heldItem";
import { isHandAiming, stepBlend, anyAiming, isMiddleAim, isHandStance, aimIdle } from "./aimState";
import { AKIMBO_ANIMS, getGunAnims } from "shared/data/items/playerStats/firearm";
import { getMode } from "../loadoutMode";

const CONVERGE = 100; // studs. both guns point at this spot on the crosshair ray
const EYE_RELIEF = 1.4; // camera sits this far behind the aimpart
const AIM_FOV = 72, BASE_FOV = 90;
const GAIN = 0.6; // how much of the remaining error is corrected per frame

const playing = new Map<string, string>(); // track name -> animation id currently playing
const corr = new Map<Hand, CFrame>(); // accumulated world-space rotation per arm

const aimIds: Record<Hand, string | undefined> = { Right: undefined, Left: undefined };
const aimParts = new Map<Model, BasePart | undefined>();

const middleAim = () => isMiddleAim() && getMode() === "GunGun";

function aimAnimId(itemName: string, hand: Hand): string | undefined {
	return getGunAnims(itemName, hand)?.aim;
}

onHeldChanged(() => {
	aimIds.Right = undefined;
	aimIds.Left = undefined;
	aimParts.clear();
	for (const g of getHeldGuns()) {
		aimIds[g.hand] = getGunAnims(g.name, g.hand)?.aim;
		aimParts.set(g.model, g.model.FindFirstChild("AimPart") as BasePart | undefined);
	}
});

function syncTracks(character: Model, middle: boolean) {
	if (middle) ensureTrack(character, "aim_middle", AKIMBO_ANIMS.aimMiddle);
	else dropTrack(character, "aim_middle");

	for (const hand of ["Right", "Left"] as Hand[]) {
		const name = `aim_${hand}`;
		const id = aimIds[hand];
		if (!middle && id !== undefined && isHandStance(hand)) ensureTrack(character, name, id);
		else dropTrack(character, name);
	}
}

function ensureTrack(character: Model, name: string, id: string) {
	if (playing.get(name) === id) return; // already started, never reload
	// print("load", name)
	AnimationUtils.stopAnim(character, name, undefined, 0.15);
	const t = AnimationUtils.loadAnim(character, name, id, 0.15, true);
	if (t === undefined) return;
	t.Priority = Enum.AnimationPriority.Action;
	playing.set(name, id);
}

function dropTrack(character: Model, name: string) {
	if (!playing.has(name)) return; // only stop what we started
	AnimationUtils.stopAnim(character, name, undefined, 0.15);
	playing.delete(name);
}

/** call from ViewmodelController.onRender AFTER cam.CFrame is set from the mouse */
export function applyAim(camCF: CFrame, character: Model, dt: number) {
	const blend = stepBlend(dt);

	// not aiming, nothing to clean up: skip everything
	if (aimIdle() && playing.size() === 0 && corr.size() === 0) {
		return { cframe: camCF, fov: BASE_FOV };
	}

	const gunGun = getMode() === "GunGun";
	const middle = gunGun && (isMiddleAim() || isHandStance("Left") || isHandStance("Right"));
	syncTracks(character, middle);

	if (gunGun && isMiddleAim()) {
		corr.clear();
		return { cframe: camCF, fov: BASE_FOV + (AIM_FOV - BASE_FOV) * blend };
	}

	const torso = character.FindFirstChild("Torso") as BasePart | undefined;
	if (blend === 0 || torso === undefined) {
		corr.clear();
		return { cframe: camCF, fov: BASE_FOV };
	}

	const look = camCF.LookVector;
	const converge = camCF.Position.add(look.mul(CONVERGE));
	const anchors: Vector3[] = [];

	for (const gun of getHeldGuns()) {
		const part = gun.model.FindFirstChild("AimPart") as BasePart | undefined;
		const shoulder = torso.FindFirstChild(`${gun.hand} Shoulder`) as Motor6D | undefined;
		if (part === undefined || shoulder === undefined || !isHandAiming(gun.hand)) continue;
		anchors.push(part.Position);

		// Part CFrames lag the Transform by a frame, so this is an integral controller:
		// measure the error left AFTER last frame's correction, then add to the correction.
		let c = corr.get(gun.hand) ?? new CFrame();
		const want = converge.sub(part.Position).Unit;
		const axis = part.CFrame.LookVector.Cross(want);
		if (axis.Magnitude > 1e-4) {
			const angle = math.acos(math.clamp(part.CFrame.LookVector.Dot(want), -1, 1));
			c = CFrame.fromAxisAngle(axis.Unit, angle * GAIN).mul(c);
			corr.set(gun.hand, c);
		}

		const J = torso.CFrame.mul(shoulder.C0);
		const applied = new CFrame().Lerp(c, blend);
		const pivot = new CFrame(J.Position).mul(applied).mul(new CFrame(J.Position.mul(-1)));
		shoulder.Transform = J.Inverse().mul(pivot).mul(J).mul(shoulder.Transform);
	}

	if (anchors.size() === 0) return { cframe: camCF, fov: BASE_FOV + (AIM_FOV - BASE_FOV) * blend };

	let sum = new Vector3();
	for (const a of anchors) sum = sum.add(a);
	const mid = sum.div(anchors.size());
	const target = mid.sub(look.mul(EYE_RELIEF));
	const pos = camCF.Position.Lerp(target, blend);
	return {
		cframe: new CFrame(pos).mul(camCF.Rotation),
		fov: BASE_FOV + (AIM_FOV - BASE_FOV) * blend,
	};
}
