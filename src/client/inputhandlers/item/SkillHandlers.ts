/* eslint-disable prettier/prettier */
import { Character } from "@rbxts/wcs";
import { Action } from "shared/data/profile/defaultKeybinds";
import { Players } from "@rbxts/services";
import { Hook } from "shared/skills/hook/hook";
import { pointedInstance } from "client/clientAtoms";

export const SkillHandlers: Partial<
    Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
    [Action.SkillHook]: (char, _input, active) => {
        if (!active) return;
        // F also pulls doors: the door wins when you are next to one
        const pointed = pointedInstance();
        const root = Players.LocalPlayer.Character?.PrimaryPart;
        if (
            pointed?.IsA("BasePart") && root !== undefined &&
            (pointed.Name === "OpenHitbox" || pointed.Name === "OpenSlightHitbox") &&
            root.Position.sub(pointed.Position).Magnitude <= 8
        ) return;
        char.GetSkillFromConstructor(Hook)?.use();
    },
}