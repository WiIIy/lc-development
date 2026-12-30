// src/shared/data/camera/cameraData.ts

import { CollectionService } from "@rbxts/services";

// Shared by client and server.
export const CAMERA_FOLDER = "ViewCameras";
export const CAMERA_PREFIX = "ViewCamera";
export const LAPTOP_NAME = "CameraLaptop";
export const TABLET_NAME = "Tablet";
export const LAPTOP_REACH = 10;
export const CAMERA_CHAT_RANGE = 40; // studs from the camera part
export const VIEWING_VALUE = "ViewingCamera"; // ObjectValue under the Player

export const PAN_ATTRIBUTE = "Pan"; // degrees, positive = right
export const PAN_LIMIT = 30;
export const PAN_STEP = 3;
export const PAN_INTERVAL = 0.1; // seconds between steps while held

export type CameraSource = "tablet" | "laptop";

export const LAPTOP_FOLDER = "CameraLaptops";
export const ONLY_TAGGED_TAG = "OnlyTagged"; // on a laptop: hide public cameras

export const INCLUDE_TAGGED_TAG = "IncludeTagged"; // on a laptop: show every camera
export const TABLET_INCLUDES_TAGGED = true; // tablet shows every camera

export interface CameraEntry {
	part: BasePart;
	label: string;
}

export interface CameraView {
	source: CameraSource;
	cameras: CameraEntry[];
	current: BasePart;
}

export function canViewCamera(part: BasePart, laptop: Model | undefined): boolean {
	// no laptop means the tablet
	if (laptop === undefined) {
		return TABLET_INCLUDES_TAGGED || CollectionService.GetTags(part).size() === 0;
	}

	if (CollectionService.HasTag(laptop, INCLUDE_TAGGED_TAG)) return true;

	const tags = CollectionService.GetTags(part);
	if (tags.includes(laptop.Name)) return true;
	return tags.size() === 0 && !CollectionService.HasTag(laptop, ONLY_TAGGED_TAG);
}

export function listCameras(folder: Instance, laptop?: Model): CameraEntry[] {
	const named: CameraEntry[] = [];
	const unnamed: CameraEntry[] = [];
	for (const child of folder.GetChildren()) {
		if (!child.IsA("BasePart")) continue;
		const [at] = child.Name.find(CAMERA_PREFIX, 1, true);
		if (at !== 1) continue;
		const label = child.Name.sub(CAMERA_PREFIX.size() + 2); // strips "ViewCamera_"
		if (label === "") unnamed.push({ part: child, label: `#Unnamed ${unnamed.size() + 1}` });
		else named.push({ part: child, label });
	}
	named.sort((a, b) => a.label < b.label);
	for (const entry of unnamed) named.push(entry);
	return named.filter((entry) => canViewCamera(entry.part, laptop));
}

/** the player's current camera part, if they are viewing one */
export function viewedCameraOf(player: Player): BasePart | undefined {
	const value = player.FindFirstChild(VIEWING_VALUE);
	return value?.IsA("ObjectValue") && value.Value?.IsA("BasePart") ? value.Value : undefined;
}
