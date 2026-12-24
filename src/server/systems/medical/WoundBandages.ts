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
		const makeBand = (y: number, width: number) => {
			const band = new Instance("Part");
			band.Name = "BandageWrap";
			band.Size = new Vector3(width, 0.25, width);
			band.Color = Color3.fromRGB(232, 226, 208);
			band.Material = Enum.Material.Fabric;
			band.CanCollide = false;
			band.CanQuery = true; // for mirroring
			band.CanTouch = false;
			band.Massless = true;
			band.CFrame = limb.CFrame.mul(new CFrame(0, y, 0));
			const weld = new Instance("WeldConstraint");
			weld.Part0 = limb;
			weld.Part1 = band;
			weld.Parent = band;
			return band;
		};

		let wrap: Part;
		if (s.splintSide !== undefined) {
			// two bands over the splint. Widen if the splint pokes through
			wrap = makeBand(0.2, 1.05);
			makeBand(-0.6, 1.05).Parent = wrap; // destroyed together
		} else {
			wrap = makeBand(s.wound!.y, 1.05);
			wrap.Size = new Vector3(1.05, 0.4, 1.05);
		}
		wrap.Parent = character;
		mine.set(key, wrap);
	}
}
