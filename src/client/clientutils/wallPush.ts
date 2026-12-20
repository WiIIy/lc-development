import { Players, Workspace } from "@rbxts/services";
import { getHandle } from "shared/utils/akimbo/akimboHands";
import { BULLET_CONTAINER, findAnchor } from "shared/utils/npc/attack/firearmEffects";
import { getHeldGuns, getHeldItems } from "./heldItem";
import { ITEM_METADATA } from "shared/data/items/itemRegistry";
import { ALL_FIREARMS, ALL_MELEE_WEAPONS } from "shared/data/items/all";

const ARM_REACH = 1.6;          // studs from the camera to the hand when relaxed (tune)
const MARGIN = 0.4;             // clearance kept between the muzzle and the wall
const MAX_PULL = 0.8;           // the arm only has this much room to retract
const MAX_TILT = math.rad(65);
const PROBE = new Vector3(0.7, 0.7, 0.05); // thick probe, so corners and edges don't flicker
const IN_RATE = 25;             // exponential smoothing rates (1/s)
const OUT_RATE = 6;             // slower on release, so there is no pop

const pull: Record<Hand, number> = { Left: 0, Right: 0 };
const tilt: Record<Hand, number> = { Left: 0, Right: 0 };
export const getArmPull = (h: Hand) => pull[h];
export const getArmTilt = (h: Hand) => tilt[h];

const params = new RaycastParams();
params.FilterType = Enum.RaycastFilterType.Exclude;
params.RespectCanCollide = true;

/** how far the gun reaches in front of the camera. Cached per gun, and it never depends on the arm pose. */
const reachCache = new Map<string, number>();
function reachOf(name: string, model: Model, handle: BasePart): number {
	let r = reachCache.get(name);
	if (r === undefined) {
		const muzzle = findAnchor(handle, "muzzle");
		let front = 0;
		if (muzzle !== undefined) {
			front = muzzle.Position.sub(handle.Position).Magnitude;
		} else {
			const [cf, size] = model.GetBoundingBox();
			for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
				const corner = cf.PointToWorldSpace(new Vector3((size.X / 2) * sx, (size.Y / 2) * sy, (size.Z / 2) * sz));
				front = math.max(front, corner.sub(handle.Position).Magnitude);
			}
		}
		r = ARM_REACH + front;
		reachCache.set(name, r);
	}
	return r;
}

const usesBothHands = (name: string) => {
	const h = ITEM_METADATA[name]?.handRequirement;
	return h === "TwoHandedRequired" || h === "OneHandedPenalty";
};

function approach(cur: number, target: number, dt: number) {
	const rate = math.abs(target) > math.abs(cur) ? IN_RATE : OUT_RATE;
	return cur + (target - cur) * (1 - math.exp(-rate * dt));
}

 let filteredChar: Model | undefined;

const wantPull: Record<Hand, number> = { Left: 0, Right: 0 };
const wantTilt: Record<Hand, number> = { Left: 0, Right: 0 };
const reaches = new Map<Hand, number>();

const isWeapon = (n: string) => ALL_FIREARMS.includes(n) || (ALL_MELEE_WEAPONS as readonly string[]).includes(n);


export function stepWallPush(dt: number) {
    wantPull.Left = 0; wantPull.Right = 0;
    wantTilt.Left = 0; wantTilt.Right = 0;
    reaches.clear();

	const char = Players.LocalPlayer.Character;
	const cam = Workspace.CurrentCamera;
	if (char === undefined || cam === undefined) return;
	 if (filteredChar !== char) {
        filteredChar = char;
        params.FilterDescendantsInstances = [char, BULLET_CONTAINER];
    };  

	const guns = getHeldItems().filter((g) => isWeapon(g.name));
	let maxReach = 0;
	
	for (const g of guns) {
		const handle = getHandle(g.model);
		if (handle === undefined) continue;
		const r = reachOf(g.name, g.model, handle);
		reaches.set(g.hand, r);
		maxReach = math.max(maxReach, r);
	}

	if (maxReach > 0) {
		const look = cam.CFrame.LookVector;
		const hit = Workspace.Blockcast(cam.CFrame, PROBE, look.mul(maxReach + MARGIN), params);
		if (hit !== undefined) {
			const dist = hit.Distance; // camera -> wall along the aim direction
			const sign = hit.Normal.Y < -0.6 ? -1 : 1; // ceiling: tilt down instead
			for (const [hand, reach] of reaches) {
				const overlap = reach + MARGIN - dist;
				if (overlap <= 0) continue;
				const p = math.min(overlap, MAX_PULL);
				const remaining = reach - p;
				const ratio = math.clamp((dist - MARGIN) / remaining, 0, 1);
				wantPull[hand] = p;
				wantTilt[hand] = math.min(math.acos(ratio), MAX_TILT) * sign;
			}
		}
	}

    const role = char.GetAttribute("OffhandRole");
    const offFree = role === undefined || role === "None" || role === "";
    if (guns.size() === 1 && offFree && usesBothHands(guns[0].name)) {
        const gunHand = guns[0].hand;
        const other: Hand = gunHand === "Right" ? "Left" : "Right";
        wantPull[other] = wantPull[gunHand];
        wantTilt[other] = wantTilt[gunHand];
}

	for (const h of ["Left", "Right"] as Hand[]) {
		pull[h] = approach(pull[h], wantPull[h], dt);
		tilt[h] = approach(tilt[h], wantTilt[h], dt);
	}
}