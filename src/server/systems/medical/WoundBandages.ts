import { limbOf } from "shared/utils/medical/limbs";

// src/server/systems/medical/WoundBandages.ts
const wraps = new Map<Model, Map<string, Part>>();
const LIMBS = new Set<string>(["Left Arm", "Right Arm", "Left Leg", "Right Leg"]);
const CLOTH = Color3.fromRGB(232, 226, 208);
const BLACK = Color3.fromRGB(20, 20, 20);

function makeBand(limb: BasePart, y: number, width: number, height: number, color: Color3) {
	const band = new Instance("Part");
	band.Name = "BandageWrap";
	band.Size = new Vector3(width, height, width);
	band.Color = color;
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
}

export function syncBandages(character: Model | undefined, effects: StatusEffect[]) {
	if (character === undefined) return;
	let mine = wraps.get(character);
	if (mine === undefined) {
		mine = new Map();
		wraps.set(character, mine);
		character.Destroying.Once(() => wraps.delete(character));
	}

	const wanted = new Map<string, (limb: BasePart) => Part>();
	for (const s of effects) {
		const part = s.bodyPart as string | undefined;
		if (s.wound === undefined || part === undefined || !LIMBS.has(part)) continue;

		const tq = s.tourniquetY;
		if (tq !== undefined) wanted.set(`tq|${part}|${tq}`, (limb) => makeBand(limb, tq, 1.1, 0.18, BLACK));

		// a tourniqueted profuse bleed is "treated" but not bandaged yet
		const bandaged =
			s.secured === true || s.covered === true || (s.treated === true && (s.id as string) !== "ProfuseBleeding");
		if (!bandaged) continue;

		const y = s.wound.y;
		if (s.splintSide !== undefined) {
			wanted.set(`${s.id}|${part}`, (limb) => {
				const top = makeBand(limb, 0.2, 1.05, 0.25, CLOTH);
				makeBand(limb, -0.6, 1.05, 0.25, CLOTH).Parent = top; // destroyed together
				return top;
			});
		} else {
			wanted.set(`${s.id}|${part}`, (limb) => makeBand(limb, y, 1.05, 0.4, CLOTH));
		}
	}

	for (const [key, band] of mine) {
		if (!wanted.has(key)) {
			band.Destroy();
			mine.delete(key);
		}
	}
	for (const [key, build] of wanted) {
		if (mine.has(key)) continue;
		const limb = limbOf(character, key.split("|")[1]);
		if (limb === undefined) continue;
		const band = build(limb);
		band.Parent = character;
		mine.set(key, band);
	}
}
