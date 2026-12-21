//src/client/controllers/items/FireController.ts  FULL REPLACEMENT
import { Players, RunService } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { FIRE } from "shared/data/settings/fireSettings";
import { CLIENT_CLONE_ATTRIBUTE, HELD_HAND_ATTRIBUTE } from "shared/data/items/weldItems";
import { setGripRoll } from "shared/utils/combat/fire/jerryCanPose";

const O = FIRE.oil;
let tilt = 0; // real tilt, what the server is told
let shown = 0; // smoothed tilt that drives the pose
let dir = 0;
let pressedAt = 0;
let sentAt = 0;
let conn: RBXScriptConnection | undefined;

export const jerrycanTilt = () => tilt;
export const holdingJerrycan = () => InventoryStore.getHotbarItemName() === "Jerrycan";

/** shoulder pitch (radians) for HeadMovementController. That controller already replicates the arm C0s to the server. */
export function jerrycanArmPitch(hand: Hand): number {
	if (shown <= 0.001 || !holdingJerrycan()) return 0;
	const main = (Players.LocalPlayer.Character?.GetAttribute(HELD_HAND_ATTRIBUTE) as Hand | undefined) ?? "Right";
	return hand === main ? math.rad(O.armRaiseDeg) * shown : 0;
}

function applyPose(dt: number) {
	shown += (tilt - shown) * math.min(1, dt * O.poseSmoothing);
	if (math.abs(tilt - shown) < 0.002) shown = tilt;
	for (const c of Players.LocalPlayer.Character?.GetChildren() ?? []) {
		if (c.IsA("Model") && c.Name === "Jerrycan" && c.GetAttribute(CLIENT_CLONE_ATTRIBUTE) === true) {
			setGripRoll(c, math.rad(O.gripRollDeg) * shown);
		}
	}
}

export function resetJerrycan() {
	tilt = 0;
	shown = 0;
	dir = 0;
	RemoteEvents.jerrycanPour.fire(0);
}

/** d = +1 (LMB tilt up) or -1 (RMB tilt down) */
export function tiltInput(d: 1 | -1, active: boolean) {
	if (!active) {
		if (dir === d) dir = 0;
		return;
	}
	if (!holdingJerrycan()) return;
	tilt = math.clamp(tilt + d * O.clickStep, 0, 1);
	dir = d;
	pressedAt = os.clock();
	if (conn !== undefined) return;
	conn = RunService.Heartbeat.Connect((dt) => {
		const now = os.clock();
		if (dir !== 0 && now - pressedAt >= O.holdDelay) tilt = math.clamp(tilt + dir * O.tiltRate * dt, 0, 1);
		applyPose(dt);
		if (now - sentAt >= 0.1) {
			sentAt = now;
			RemoteEvents.jerrycanPour.fire(tilt);
		}
		if (tilt <= 0 && dir === 0 && shown <= 0) {
			RemoteEvents.jerrycanPour.fire(0); // upright again
			conn?.Disconnect();
			conn = undefined;
		}
	});
}