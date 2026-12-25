import { ReplicatedStorage } from "@rbxts/services";

/** items not listed here are silent on equip */
const EQUIP_SOUNDS: Record<string, Sound | undefined> = {
	Rat: ReplicatedStorage.LCAssets.sounds.ItemSounds.Throwable.Rat.equip,
};

export function playEquipSound(model: Model, name: string) {
	const template = EQUIP_SOUNDS[name];
	const handle = model.FindFirstChild("handle");
	if (template === undefined || handle === undefined) return;

	const sound = template.Clone();
	sound.Parent = handle; // destroyed with the model, so switching away cuts it off
	sound.Play();
	sound.Ended.Once(() => sound.Destroy());
}
