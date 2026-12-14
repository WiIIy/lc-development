import { Players } from "@rbxts/services";
import { BULLET_CONTAINER, SHOT_OWNER_ATTRIBUTE } from "shared/utils/npc/attack/firearmEffects";

const me = Players.LocalPlayer.UserId;
const dropIfMine = (i: Instance) => {
	if (i.GetAttribute(SHOT_OWNER_ATTRIBUTE) === me) i.Destroy(); // my client already made its own copy
};
BULLET_CONTAINER.GetChildren().forEach(dropIfMine);
BULLET_CONTAINER.ChildAdded.Connect(dropIfMine);
