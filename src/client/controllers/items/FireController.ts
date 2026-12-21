//src/client/controllers/items/FireController.ts
import { RunService } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { FIRE } from "shared/data/settings/fireSettings";

const O = FIRE.oil;
let tilt = 0;
let dir = 0;
let pressedAt = 0;
let sentAt = 0;
let conn: RBXScriptConnection | undefined;

export const jerrycanTilt = () => tilt;
export const holdingJerrycan = () => InventoryStore.getHotbarItemName() === "Jerrycan";

export function resetJerrycan() {
	tilt = 0;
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
	if (conn === undefined) {
		conn = RunService.Heartbeat.Connect((dt) => {
			const now = os.clock();
			if (dir !== 0 && now - pressedAt >= O.holdDelay) tilt = math.clamp(tilt + dir * O.tiltRate * dt, 0, 1);
			if (now - sentAt >= 0.1) {
				sentAt = now;
				RemoteEvents.jerrycanPour.fire(tilt);
			}
			if (tilt <= 0 && dir === 0) {
				RemoteEvents.jerrycanPour.fire(0); // tell the server it's upright again
				conn?.Disconnect();
				conn = undefined;
			}
		});
	}
}