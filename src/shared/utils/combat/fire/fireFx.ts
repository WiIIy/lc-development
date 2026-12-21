// src/shared/utils/combat/fireFx.ts
import { ReplicatedStorage } from "@rbxts/services";

/** Looks in ReplicatedStorage.FireContainer for a template named `name`; otherwise builds a placeholder. */
export function makeFx(name: string, parent: Instance, size: number, light = false): Instance[] {
	const tpl = ReplicatedStorage.FindFirstChild("FireContainer")?.FindFirstChild(name);
	if (tpl !== undefined && !tpl.IsA("BasePart")) {
		const c = tpl.Clone();
		c.Parent = parent;
		return [c];
	}
	const out: Instance[] = [];
	const fire = new Instance("Fire");
	fire.Name = name;
	fire.Size = size;
	fire.Heat = 8;
	fire.Parent = parent;
	out.push(fire);
	if (light) {
		const l = new Instance("PointLight");
		l.Color = Color3.fromRGB(255, 120, 40);
		l.Range = 12;
		l.Brightness = 2;
		l.Parent = parent;
		out.push(l);
	}
	return out;
}