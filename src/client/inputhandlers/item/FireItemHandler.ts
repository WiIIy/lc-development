import { Character } from "@rbxts/wcs";
import { tiltInput } from "client/controllers/items/FireController";
import { Action } from "shared/data/profile/defaultKeybinds";

export const FireItemHandlers: Partial<Record<Action, (char: Character, input: InputObject, active: boolean) => void>> =
	{
		[Action.LightMolotov]: (char, input, active) => {},
		[Action.ThrowMolotov]: (char, input, active) => {},
		[Action.LightLighter]: (char, input, active) => {},
		[Action.PourOil]: (_c, _i, a) => tiltInput(1, a),
		[Action.StopPourOil]: (_c, _i, a) => tiltInput(-1, a),
	};
