// shared/utils/throwable/lighterCap.ts
import { TweenService } from "@rbxts/services";
const OPEN = CFrame.Angles(math.rad(-90), 0, 0);

export function setLighterCap(model: Model, open: boolean, tween = true) {
	const cap = model.FindFirstChild("handle")?.FindFirstChild("Cap") as Motor6D | undefined;
	if (cap === undefined) return;
	let base = cap.GetAttribute("BaseC0") as CFrame | undefined;
	if (base === undefined) {
		base = cap.C0;
		cap.SetAttribute("BaseC0", base);
	}
	const goal = open ? base.mul(OPEN) : base;
	if (tween) TweenService.Create(cap, new TweenInfo(0.12), { C0: goal }).Play();
	else cap.C0 = goal;
}
