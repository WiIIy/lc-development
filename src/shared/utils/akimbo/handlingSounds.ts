import { Debris } from "@rbxts/services";
import { DEFAULT_FIREARM_SOUNDS, PLAYER_FIREARM_COSMETICS } from "shared/data/items/stats/guns/playerFirearmCosmetics";

export function playHandlingSound(handle: BasePart, gun: string, kind: "reload" | "empty") {
	const own = PLAYER_FIREARM_COSMETICS[gun]?.sounds?.[kind] as Instance[] | undefined;
	const list: Instance[] = own !== undefined && own.size() > 0 ? own : DEFAULT_FIREARM_SOUNDS[kind];
	const template = list[math.random(0, list.size() - 1)];
	if (!template.IsA("Sound")) return;

	const name = `Handling_${kind}`;
	if (handle.FindFirstChild(name) !== undefined) return; // still playing, don't stack

	const sound = template.Clone();
	sound.Name = name;
	sound.Parent = handle;
	sound.Ended.Once(() => sound.Destroy());
	sound.Play();
	Debris.AddItem(sound, 5); // backup in case Ended never fires
}
