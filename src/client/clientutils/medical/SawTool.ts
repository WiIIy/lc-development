// the saw follows the mouse horizontally across the joint. No button needed.
import { Workspace } from "@rbxts/services";
import { sawAtom, sawBusyAtom } from "client/clientAtoms";
import { RemoteEvents } from "client/network";
import { BONESAW_CYCLES, BONESAW_STROKE, BONESAW_TRAVEL } from "shared/data/medical/amputationData";

export class SawTool {
	private limb?: string;
	private side = 0; // last end reached: -1, 1, or 0 for none yet
	private strokes = 0;

	start(limb: string) {
		this.reset();
		this.limb = limb;
		sawBusyAtom(true);
		RemoteEvents.requestPrepareAmputation.fire(limb);
	}

	isActive() {
		return this.limb !== undefined;
	}

	getLimb() {
		return this.limb;
	}

	reset() {
		// after a finished cut the server ignores this
		if (this.limb !== undefined) RemoteEvents.requestCancelAmputation.fire();
		this.limb = undefined;
		this.side = 0;
		this.strokes = 0;
		sawAtom(undefined);
		sawBusyAtom(false);
	}

	step(mouse: Vector2) {
		if (this.limb === undefined) return;
		if (!sawBusyAtom()) return this.reset(); // Cancel button

		const center = Workspace.CurrentCamera!.ViewportSize.div(2);
		const offset = math.clamp(mouse.X - center.X, -BONESAW_TRAVEL, BONESAW_TRAVEL);
		if (math.abs(offset) >= BONESAW_STROKE / 2) {
			const side = math.sign(offset);
			if (side !== this.side) {
				if (this.side !== 0) this.strokes++;
				this.side = side;
			}
		}

		const cycles = math.floor(this.strokes / 2);
		sawAtom({ x: center.X, y: center.Y, offset, cycles, goal: BONESAW_CYCLES });
		if (cycles >= BONESAW_CYCLES) {
			RemoteEvents.requestAmputate.fire(this.limb);
			this.reset();
		}
	}
}