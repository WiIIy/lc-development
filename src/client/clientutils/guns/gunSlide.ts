// client/clientutils/gunSlide.ts (new)
import { TweenService } from "@rbxts/services";

const BACK = 0.35; // studs the slide travels, tune per gun
const BACK_TIME = 0.04;
const FORWARD_TIME = 0.08;

const rest = new Map<Motor6D | Weld, CFrame>();
const active = new Map<Motor6D | Weld, Tween>();

function findSlideJoint(model: Model): Motor6D | Weld | undefined {
	for (const d of model.GetDescendants()) {
		if ((d.IsA("Motor6D") || d.IsA("Weld")) && d.Part1 !== undefined && d.Part1.Name.lower() === "slide") return d;
	}
	return undefined;
}

export function rackSlide(model: Model) {
	const joint = findSlideJoint(model);
	if (joint === undefined) return;

	if (!rest.has(joint)) {
		rest.set(joint, joint.C0);
		joint.Destroying.Once(() => {
			rest.delete(joint);
			active.delete(joint);
		});
	}
	const home = rest.get(joint)!;
	active.get(joint)?.Cancel();
	joint.C0 = home; // reset on rapid fire

	// slide moves along the gun's local -Z by default: change the axis to match your model
	const back = TweenService.Create(joint, new TweenInfo(BACK_TIME, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		C0: home.mul(new CFrame(0, 0, -BACK)),
	});
	active.set(joint, back);
	back.Completed.Once(() => {
		const fwd = TweenService.Create(
			joint,
			new TweenInfo(FORWARD_TIME, Enum.EasingStyle.Quad, Enum.EasingDirection.In),
			{ C0: home },
		);
		active.set(joint, fwd);
		fwd.Play();
	});
	back.Play();
}
