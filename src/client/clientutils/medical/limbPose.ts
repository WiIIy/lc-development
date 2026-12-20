const JOINT_OF: Record<string, string> = {
	"Right Arm": "Right Shoulder",
	"Left Arm": "Left Shoulder",
	"Right Leg": "Right Hip",
	"Left Leg": "Left Hip",
};
// pitch about the joint, in degrees: arms reach far, legs come forward 35
const ANGLE: Record<string, number> = {
	"Right Arm": math.rad(80),
	"Left Arm": math.rad(80),
	"Right Leg": math.rad(35),
	"Left Leg": math.rad(35),
};
// left joints are mirrored, so the same pitch needs the opposite sign
const SIGN: Record<string, number> = { "Right Arm": 1, "Left Arm": -1, "Right Leg": 1, "Left Leg": -1 };
const SMOOTH = 12;

type Entry = { joint: Motor6D; base: CFrame; angle: number; goal: number };

export class LimbPoser {
	private entries = new Map<string, Entry>();

	bind(torso: Instance | undefined) {
		this.release();
		if (torso === undefined) return;
		for (const [limb, name] of pairs(JOINT_OF)) {
			const joint = torso.FindFirstChild(name) as Motor6D | undefined;
			if (joint !== undefined) this.entries.set(limb as string, { joint, base: joint.C0, angle: 0, goal: 0 });
		}
	}

	/** undefined relaxes everything */
	select(limb: string | undefined) {
		for (const [name, e] of this.entries) e.goal = name === limb ? ANGLE[name] : 0;
	}

	step(dt: number) {
		const a = 1 - math.exp(-SMOOTH * dt);
		for (const [name, e] of this.entries) {
			if (e.joint.Parent === undefined) continue;
			if (e.goal === 0 && math.abs(e.angle) < 0.002) {
				if (e.angle !== 0) {
					e.angle = 0;
					e.joint.C0 = e.base;
				}
				continue; // idle limbs aren't touched, so other scripts keep their C0
			}
			e.angle += (e.goal - e.angle) * a;
			e.joint.C0 = e.base.mul(CFrame.Angles(0, 0, e.angle * SIGN[name]));
		}
	}

	release() {
		for (const [, e] of this.entries) if (e.joint.Parent !== undefined) e.joint.C0 = e.base;
		this.entries.clear();
	}
}
