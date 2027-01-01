import { Players } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { isArmDisabled } from "shared/utils/medical/armState";
import { limbOf } from "shared/utils/medical/limbs";

/** the preferred arm if it's attached AND working, else the other one, else undefined */
export function toolHand(character: Model, preferred: Hand = "Right"): Hand | undefined {
	const entity = ref.find(Players.GetPlayerFromCharacter(character) ?? character);
	const usable = (hand: Hand) =>
		limbOf(character, `${hand} Arm`) !== undefined && (entity === undefined || !isArmDisabled(entity, hand));

	if (usable(preferred)) return preferred;
	const other: Hand = preferred === "Right" ? "Left" : "Right";
	return usable(other) ? other : undefined;
}
