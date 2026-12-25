// src/client/clientutils/medical/SutureTool.ts
// press on the needle -> drag along the thread through the red stitch points. Letting go keeps progress.
import { UserInputService, Workspace } from "@rbxts/services";
import { medicalWarningAtom, sutureAtom, sutureBusyAtom } from "client/clientAtoms";
import { RemoteEvents } from "client/network";
import { SUTURE_PASS_ACCURACY } from "shared/data/medical/sutureData";

// ---- tuning (px) ----
const SIZE = 380; // longest side of a puzzle
const SPACING = 4; // distance between path points
const STITCH_EVERY = 9; // path points between red dots
const LOOKAHEAD = 8; // how far ahead progress can jump. Keep small, or loops can be skipped
const BEHIND = 4;
const CORRIDOR = 30; // further than this from the thread and progress stops
const ON_LINE = 14; // counts as accurate
const STITCH_RADIUS = 12;
const GRAB_RADIUS = 26;
const SAMPLE = 3; // mouse movement is scored every SAMPLE px, so frame rate doesn't matter

// ---- puzzles ----
function wave(): Vector2[] {
	const pts: Vector2[] = [];
	const axis = new Vector2(0.55, 0.83).Unit;
	const side = new Vector2(axis.Y, -axis.X);
	for (let i = 0; i <= 200; i++) {
		const t = i / 200;
		pts.push(axis.mul((t - 0.5) * 420).add(side.mul(math.sin(t * math.pi * 6) * 55)));
	}
	return pts;
}

function zigzag(): Vector2[] {
	return [
		[555, 543], [682, 543], [562, 607], [690, 608], [572, 675], [690, 672], [578, 732], [718, 732],
	].map(([x, y]) => new Vector2(x, y));
}

function coil(): Vector2[] {
	const pts: Vector2[] = [];
	const axis = new Vector2(0.45, 0.89).Unit;
	const side = new Vector2(axis.Y, -axis.X);
	for (let i = 0; i <= 320; i++) {
		const t = i / 320;
		const a = t * math.pi * 8; // 4 loops
		const along = (t - 0.5) * 340 - math.sin(a) * 30;
		pts.push(axis.mul(along).add(side.mul(-math.cos(a) * 62)));
	}
	return pts;
}

/** hand drawn, smoothed with Catmull-Rom */
function knot(): Vector2[] {
	const raw: [number, number][] = [
		[700, 102], [708, 130], [705, 165], [690, 176], [665, 165], [660, 185], [680, 188], [705, 174],
		[740, 182], [772, 178], [780, 162], [765, 151], [748, 160], [742, 185], [730, 215], [715, 248],
		[700, 270], [682, 268], [688, 248], [712, 241], [745, 246], [780, 244], [806, 232], [798, 222],
		[785, 228], [778, 248], [768, 275], [764, 305], [756, 332],
	];
	const c = raw.map(([x, y]) => new Vector2(x, y));
	const pts: Vector2[] = [];
	for (let i = 0; i < c.size() - 1; i++) {
		const p0 = c[math.max(i - 1, 0)];
		const p1 = c[i];
		const p2 = c[i + 1];
		const p3 = c[math.min(i + 2, c.size() - 1)];
		for (let k = 0; k < 10; k++) {
			const t = k / 10;
			const a = p1.mul(2);
			const b = p2.sub(p0).mul(t);
			const d = p0.mul(2).sub(p1.mul(5)).add(p2.mul(4)).sub(p3).mul(t * t);
			const e = p1.mul(3).sub(p0).sub(p2.mul(3)).add(p3).mul(t * t * t);
			pts.push(a.add(b).add(d).add(e).mul(0.5));
		}
	}
	pts.push(c[c.size() - 1]);
	return pts;
}

const PUZZLES = [wave, coil, knot];

/** centers the shape on `center`, scales it to `size`, and spaces the points evenly */
function layout(shape: Vector2[], center: Vector2, size: number): Vector2[] {
	let [minX, minY, maxX, maxY] = [math.huge, math.huge, -math.huge, -math.huge];
	for (const p of shape) {
		minX = math.min(minX, p.X);
		minY = math.min(minY, p.Y);
		maxX = math.max(maxX, p.X);
		maxY = math.max(maxY, p.Y);
	}
	const mid = new Vector2((minX + maxX) / 2, (minY + maxY) / 2);
	const scale = size / math.max(maxX - minX, maxY - minY);
	const scaled = shape.map((p) => p.sub(mid).mul(scale).add(center));

	const out: Vector2[] = [scaled[0]];
	let prev = scaled[0];
	for (const p of scaled) {
		while (p.sub(prev).Magnitude >= SPACING) {
			prev = prev.add(p.sub(prev).Unit.mul(SPACING));
			out.push(prev);
		}
	}
	return out;
}

export class SutureTool {
	private key?: string; // marker key of the wound being sutured
	private bodyPart = "";
	private points: Vector2[] = [];
	private stitchAt: number[] = []; // path index of each red dot
	private hit = new Set<number>();
	private progress = 0;
	private good = 0;
	private total = 0;
	private last?: Vector2; // only set while dragging
	private runId = 0;
	private dirty = false;
	private onDone?: () => void;

	getKey() {
		return this.key;
	}

	isActive() {
		return this.key !== undefined;
	}

	isReattach() {
		return this.key?.find("reattach:", 1, true)[0] === 1;
	}

	start(key: string, bodyPart: string, onDone?: () => void) {
		this.reset();
		this.onDone = onDone;
		this.key = key;
		this.bodyPart = bodyPart;

		const view = Workspace.CurrentCamera!.ViewportSize;
		const shape = onDone !== undefined ? zigzag() : PUZZLES[math.random(0, PUZZLES.size() - 1)]();
		this.points = layout(shape, view.div(2), math.min(SIZE, view.Y * 0.6));
		for (let i = 0; i < this.points.size(); i += STITCH_EVERY) this.stitchAt.push(i);

		this.runId++;
		this.dirty = true;
		sutureBusyAtom(true);
		this.publish();
	}

	reset() {
		this.key = undefined;
		this.onDone = undefined;
		this.points = [];
		this.stitchAt = [];
		this.hit.clear();
		this.progress = 0;
		this.good = 0;
		this.total = 0;
		this.last = undefined;
		sutureAtom(undefined);
		sutureBusyAtom(false);
	}

	/** left press: grab the needle if the mouse is on it */
	click(mouse: Vector2) {
		if (this.key === undefined) return;
		if (mouse.sub(this.points[this.progress]).Magnitude > GRAB_RADIUS) return;
		this.last = mouse;
		this.markStitches(mouse);
		this.publish();
	}

	step(mouse: Vector2) {
		if (this.key === undefined || this.last === undefined) return;
		if (!UserInputService.IsMouseButtonPressed(Enum.UserInputType.MouseButton1)) {
			this.last = undefined; // let go: progress stays
			return;
		}
		while (mouse.sub(this.last).Magnitude >= SAMPLE) {
			this.last = this.last.add(mouse.sub(this.last).Unit.mul(SAMPLE));
			this.sample(this.last);
		}
		if (this.progress >= this.points.size() - 3) return this.finish();
		this.publish();
	}

	private sample(at: Vector2) {
		let best = this.progress;
		let bestDist = at.sub(this.points[best]).Magnitude;
		const stop = math.min(this.progress + LOOKAHEAD, this.points.size() - 1);
		for (let i = this.progress + 1; i <= stop; i++) {
			const d = at.sub(this.points[i]).Magnitude;
			if (d <= bestDist) {
				best = i;
				bestDist = d;
			}
		}
		this.total++;
		if (bestDist <= ON_LINE) this.good++;
		if (bestDist <= CORRIDOR && best !== this.progress) {
			this.progress = best;
			this.dirty = true;
		}
		this.markStitches(at);
	}

	private markStitches(at: Vector2) {
		for (let n = 0; n < this.stitchAt.size(); n++) {
			const i = this.stitchAt[n];
			if (this.hit.has(n) || i < this.progress - BEHIND || i > this.progress + LOOKAHEAD) continue;
			if (at.sub(this.points[i]).Magnitude <= STITCH_RADIUS) {
				this.hit.add(n);
				this.dirty = true;
			}
		}
	}

	/** the worse of "stitches hit" and "time spent on the thread", so scribbling doesn't pay */
	private accuracy() {
		const stitches = this.hit.size() / this.stitchAt.size();
		const steady = this.total > 0 ? this.good / this.total : 0;
		return math.min(stitches, steady);
	}

	private publish() {
		if (!this.dirty) return;
		this.dirty = false;
		sutureAtom({
			id: this.runId,
			points: this.points,
			stitches: this.stitchAt.map((i, n) => ({
				position: this.points[i],
				hit: this.hit.has(n),
				passed: i < this.progress - BEHIND,
			})),
			progress: this.progress,
		});
	}

	private finish() {
		if (this.onDone !== undefined) {
			this.onDone();
			return this.reset();
		}

		const accuracy = this.accuracy();
		RemoteEvents.requestSuture.fire(this.bodyPart, accuracy);

		const percent = math.floor(accuracy * 100);
		const message =
			accuracy < SUTURE_PASS_ACCURACY
				? `Sloppy stitching (${percent}%). The wound is closed but bleeding.`
				: `Wound stitched (${percent}%). Bandage it.`;
		medicalWarningAtom(message);
		task.delay(3, () => {
			if (medicalWarningAtom() === message) medicalWarningAtom(undefined);
		});
		this.reset();
	}
}
