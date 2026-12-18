// src/server/systems/medical/WoundBandages.ts
// Visual bandage wraps welded to a limb at the wound's height. One per treated effect, removed when the effect is gone.
const wraps = new Map<Model, Map<string, Part>>();
const LIMBS = new Set<string>(["Left Arm", "Right Arm", "Left Leg", "Right Leg"]);

export function syncBandages(character: Model | undefined, effects: StatusEffect[]) {
	if (character === undefined) return;
	let mine = wraps.get(character);
	if (mine === undefined) {
		mine = new Map();
		wraps.set(character, mine);
		character.Destroying.Once(() => wraps.delete(character));
	}

	const wanted = new Map<string, StatusEffect>();
	for (const s of effects) {
		if (s.treated !== true || s.wound === undefined || s.bodyPart === undefined || !LIMBS.has(s.bodyPart)) continue;
		wanted.set(`${s.id}|${s.bodyPart}`, s);
	}

	for (const [key, part] of mine) {
		if (!wanted.has(key)) {
			part.Destroy();
			mine.delete(key);
		}
	}
	for (const [key, s] of wanted) {
		if (mine.has(key)) continue;
		const limb = character.FindFirstChild(s.bodyPart as string) as BasePart | undefined;
		if (limb === undefined) continue;

		// swap for ItemAssets.BandageWrap if you make a proper model
		const wrap = new Instance("Part");
		wrap.Name = "BandageWrap";
		wrap.Size = new Vector3(1.05, 0.4, 1.05);
		wrap.Color = Color3.fromRGB(232, 226, 208);
		wrap.Material = Enum.Material.Fabric;
		wrap.CanCollide = false;
		wrap.CanQuery = true; //for mirroring
		wrap.CanTouch = false;
		wrap.Massless = true;
		wrap.CFrame = limb.CFrame.mul(new CFrame(0, s.wound!.y, 0)); // offset by wound height
		const weld = new Instance("WeldConstraint");
		weld.Part0 = limb;
		weld.Part1 = wrap;
		weld.Parent = wrap;
		wrap.Parent = character;
		mine.set(key, wrap);
	}
}
