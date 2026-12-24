// src/server/systems/medical/SplintModels.ts
// Same idea as WoundBandages: the model exists exactly while an effect has a splintSide.
import { SPLINT_MODEL_NAME, SPLINT_OFFSETS } from "shared/data/medical/splintData";
import { ItemAssets } from "shared/data/items/modelassets";
import { prepareItemModel } from "shared/data/items/weldItems";

const splints = new Map<Model, Map<string, Model>>();

export function syncSplints(character: Model | undefined, effects: StatusEffect[]) {
	if (character === undefined) return;
	let mine = splints.get(character);
	if (mine === undefined) {
		mine = new Map();
		splints.set(character, mine);
		character.Destroying.Once(() => splints.delete(character));
	}

	const wanted = new Map<string, StatusEffect>();
	for (const s of effects) {
		if (s.splintSide !== undefined && s.bodyPart !== undefined) wanted.set(s.bodyPart as string, s);
	}

	for (const [limbName, model] of mine) {
		if (!wanted.has(limbName)) {
			model.Destroy();
			mine.delete(limbName);
		}
	}

	for (const [limbName, s] of wanted) {
		if (mine.has(limbName)) continue;
		const limb = character.FindFirstChild(limbName) as BasePart | undefined;
		const model = ItemAssets["Splint"]?.Clone();
		const handle = model?.FindFirstChild("handle") as BasePart | undefined;
		if (limb === undefined || model === undefined || handle === undefined) {
			warn(`[syncSplints] missing limb or Splint model/handle for ${limbName}`);
			model?.Destroy();
			continue;
		}
		model.Name = SPLINT_MODEL_NAME;
		prepareItemModel(model);
		for (const d of model.GetDescendants()) if (d.IsA("BasePart")) d.CanQuery = false;

		const motor = new Instance("Motor6D");
		motor.Name = "SplintGrip";
		motor.Part0 = limb;
		motor.Part1 = handle;
		motor.C0 = SPLINT_OFFSETS[s.splintSide!];
		motor.Parent = handle;
		model.Parent = character;
		mine.set(limbName, model);
	}
}
