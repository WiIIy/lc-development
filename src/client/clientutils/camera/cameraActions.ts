// src/client/clientutils/camera/cameraActions.ts
import { Players, Workspace } from "@rbxts/services";
import { cameraViewAtom, medicalViewActive, beingTreatedBy } from "client/clientAtoms";
import { RemoteEvents } from "client/network";
import {
	CAMERA_FOLDER, CameraSource, LAPTOP_NAME, LAPTOP_REACH, listCameras,
} from "shared/data/camera/cameraData";

let openedAt = 0;
let lastIndex = 0;
let laptopUsed: Model | undefined;

export const cameraOpenedAt = () => openedAt;

export function openCameras(source: CameraSource, laptop?: Model) {
	if (cameraViewAtom() !== undefined || medicalViewActive() || beingTreatedBy() !== undefined) return;
	const folder = Workspace.FindFirstChild(CAMERA_FOLDER);
	const cameras = folder ? listCameras(folder) : [];
	if (cameras.size() === 0) return warn(`[Camera] no parts found in Workspace.${CAMERA_FOLDER}`);

	lastIndex = math.min(lastIndex, cameras.size() - 1); // reopen on the last camera you watched
	openedAt = os.clock();
	laptopUsed = laptop;
	const current = cameras[lastIndex].part;
	cameraViewAtom({ source, cameras, current });
	RemoteEvents.requestViewCamera.fire(current, laptopUsed);
}

export function selectCamera(part: BasePart) {
	const view = cameraViewAtom();
	if (view === undefined || view.current === part) return;
	lastIndex = math.max(0, view.cameras.findIndex((c) => c.part === part));
	cameraViewAtom({ ...view, current: part });
	RemoteEvents.requestViewCamera.fire(part, laptopUsed);
}

export function cycleCamera(step: 1 | -1) {
	const view = cameraViewAtom();
	if (view === undefined) return;
	const count = view.cameras.size();
	const index = view.cameras.findIndex((c) => c.part === view.current);
	selectCamera(view.cameras[(index + step + count) % count].part);
}

export function closeCameras() {
	if (cameraViewAtom() === undefined) return;
	cameraViewAtom(undefined);
	laptopUsed = undefined;
	RemoteEvents.requestViewCamera.fire(undefined, undefined);
}

/** the CameraLaptop under the crosshair, if close enough */
export function lookedAtLaptop(): Model | undefined {
	const cam = Workspace.CurrentCamera;
	const me = Players.LocalPlayer.Character;
	if (!cam || !me) return undefined;
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [me];
	const hit = Workspace.Raycast(cam.CFrame.Position, cam.CFrame.LookVector.mul(LAPTOP_REACH), params);

	let cur: Instance | undefined = hit?.Instance;
	while (cur !== undefined) {
		if (cur.IsA("Model") && cur.Name === LAPTOP_NAME) return cur;
		cur = cur.Parent;
	}
	return undefined;
}
