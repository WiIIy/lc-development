// src/client/clientutils/medical/splintClient.ts
import { UserInputService, Workspace } from "@rbxts/services";
import { medicalViewActive, medicalWarningAtom, unsecuredAtom } from "client/clientAtoms";
import { limbParts } from "shared/utils/medical/limbs";

let warned = false;

export function resetSplintWarning() {
	warned = false;
	medicalWarningAtom(undefined);
}

/** use this instead of medicalViewActive(false) for any player-initiated exit */
export function tryExitMedicalView() {
	const message = unsecuredAtom();
	if (message !== undefined && !warned) {
		warned = true;
		medicalWarningAtom(message);
		task.delay(4, () => medicalWarningAtom(undefined));
		return;
	}
	medicalViewActive(false);
}

/** which limb and which face the mouse is over. Back/top/bottom faces return nothing */
export function limbFaceAt(character: Model, mouse: Vector2): [string, "Front" | "Left" | "Right"] | undefined {
	const cam = Workspace.CurrentCamera!;
	const ray = cam.ViewportPointToRay(mouse.X, mouse.Y);
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Include;
	const parts: Instance[] = [];
	for (const name of ["Right Arm", "Left Arm", "Right Leg", "Left Leg"]) {
		const part = character.FindFirstChild(name);
		if (part !== undefined) parts.push(part);
	}
	params.FilterDescendantsInstances = limbParts(character);
	const hit = Workspace.Raycast(ray.Origin, ray.Direction.mul(200), params);
	if (hit === undefined) return undefined;

	const n = (hit.Instance as BasePart).CFrame.VectorToObjectSpace(hit.Normal);
	const side = n.X > 0.7 ? "Right" : n.X < -0.7 ? "Left" : n.Z < -0.7 ? "Front" : undefined;
	return side !== undefined ? [hit.Instance.Name, side] : undefined;
}
