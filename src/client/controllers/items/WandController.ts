import { Players, RunService, UserInputService, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { WAND_HOLD_TIME, WAND_NAME, WAND_RANGE } from "shared/data/items/wandData";
import { hideInspect, isWandMenuOpen, getWandSelection, setWandMenu, showInspect } from "./wandUI";

type Press = { target: Model; grabbing: boolean; lastSent: number };
const MOVE_INTERVAL = 1 / 20;
let press: Press | undefined;
let inspected: Model | undefined;

let holdThread: thread | undefined;
let follow: RBXScriptConnection[] = [];

export const isHoldingWand = () => InventoryStore.getHotbarItemName() === WAND_NAME;


function endPress() {
	if (holdThread !== undefined) task.cancel(holdThread);
	holdThread = undefined;
	follow.forEach((c) => c.Disconnect());
	follow = [];
	press = undefined;
}

function sendMove() {
	const current = press;
	if (!current?.grabbing || os.clock() - current.lastSent < MOVE_INTERVAL) return;
	current.lastSent = os.clock();
	const hit = raycast(current.target);
	if (hit !== undefined) RemoteEvents.requestWandMove.fire(hit.Position);
}

function startGrab() {
	holdThread = undefined; // this thread is running, so endPress must not cancel it
	if (press === undefined || !isHoldingWand()) return;
	press.grabbing = true;
	RemoteEvents.requestWandGrab.fire(press.target);
	follow = [
		Workspace.CurrentCamera!.GetPropertyChangedSignal("CFrame").Connect(sendMove),
		UserInputService.InputChanged.Connect((input) => {
			if (input.UserInputType === Enum.UserInputType.MouseMovement) sendMove();
		}),
	];
	sendMove();
}

export function wandPrimaryUp() {
	const current = press;
	endPress();
	if (current === undefined) return;
	if (current.grabbing) RemoteEvents.requestWandRelease.fire(raycast(current.target)?.Position);
	else if (Players.GetPlayerFromCharacter(current.target) === undefined)
	inspect(inspected === current.target ? undefined : current.target);
}

export function cancelWandPress() {
	if (press?.grabbing) RemoteEvents.requestWandRelease.fire(undefined);
	endPress();
}

function closeAll() {
	cancelWandPress();
	// if (inspected !== undefined) inspect(undefined); //makes it so the wand information display UI does not disappear when i switch items out of the wand
	if (isWandMenuOpen()) setWandMenu(false);
}


function raycast(ignore?: Model): RaycastResult | undefined {
	const camera = Workspace.CurrentCamera!;
	const mouse = UserInputService.GetMouseLocation();
	const ray = camera.ViewportPointToRay(mouse.X, mouse.Y);
	const exclude: Instance[] = [];
	const character = Players.LocalPlayer.Character;
	if (character) exclude.push(character);
	if (ignore) exclude.push(ignore);
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = exclude;
	return Workspace.Raycast(ray.Origin, ray.Direction.mul(WAND_RANGE), params);
}

function characterOf(instance: Instance | undefined): Model | undefined {
	let current = instance;
	while (current !== undefined && current !== Workspace) {
		if (current.IsA("Model") && current.FindFirstChildOfClass("Humanoid") !== undefined) return current;
		current = current.Parent;
	}
	return undefined;
}

// delete and inspect stay NPC-only
function npcOf(instance: Instance | undefined) {
	const model = characterOf(instance);
	return model !== undefined && Players.GetPlayerFromCharacter(model) === undefined ? model : undefined;
}

let highlight: Highlight | undefined;

function setInspected(target: Model | undefined) {
	inspected = target;
	highlight?.Destroy();
	highlight = undefined;
	if (target === undefined) return hideInspect();

	highlight = new Instance("Highlight");
	highlight.FillTransparency = 0.9;
	highlight.OutlineTransparency = 0.7
	highlight.OutlineColor = Color3.fromRGB(255, 220, 90);
	highlight.FillColor = highlight.OutlineColor;
	highlight.DepthMode = Enum.HighlightDepthMode.Occluded;
	highlight.Parent = target;
}

function inspect(target: Model | undefined) {
	setInspected(target);
	RemoteEvents.requestWandInspect.fire(target);
}

export function wandPrimaryDown() {
	// print("primdown")
	if (!isHoldingWand() || isWandMenuOpen()) return;
	const hit = raycast();
	if (hit === undefined) return;
	const target = characterOf(hit.Instance);
	if (target !== undefined) {
		press = { target, grabbing: false, lastSent: 0 };
		holdThread = task.delay(WAND_HOLD_TIME, startGrab);
		return;
	}
	const selection = getWandSelection();
	if (selection !== undefined) RemoteEvents.requestWandSpawn.fire(selection, hit.Position);
}

// export function wandPrimaryUp() {
// 	const current = press;
// 	press = undefined;
// 	if (current === undefined) return;
// 	if (current.grabbing) {
// 		RemoteEvents.requestWandRelease.fire(raycast(current.target)?.Position);
// 	} else {
// 		// short click: toggle the stat panel
// 		inspect(inspected === current.target ? undefined : current.target);
// 	}
// }

export function wandDelete() {
	if (!isHoldingWand() || isWandMenuOpen() || press !== undefined) return;
	const target = npcOf(raycast()?.Instance);
	if (target !== undefined) RemoteEvents.requestWandDelete.fire(target);
}

export function wandToggleMenu() {
	if (!isHoldingWand()) return;
	cancelWandPress();
	setWandMenu(!isWandMenuOpen());
}

// export function cancelWandPress() {
// 	if (press?.grabbing) RemoteEvents.requestWandRelease.fire(undefined);
// 	press = undefined;
// }

RemoteEvents.wandInspect.connect((model, rows) => {
	if (model === undefined) setInspected(undefined);
	else if (model === inspected) showInspect(rows);
});
RemoteEvents.inventorySync.connect(() => task.defer(() => !isHoldingWand() && closeAll()));
Players.LocalPlayer.CharacterRemoving.Connect(closeAll)

// RunService.Heartbeat.Connect(() => {
// 	if (!isHoldingWand()) {
// 		// unequipped, dropped or died: close everything
// 		if (press !== undefined) cancelWandPress();
// 		if (inspected !== undefined) inspect(undefined);
// 		if (isWandMenuOpen()) setWandMenu(false);
// 		return;
// 	}
// 	const current = press;
// 	if (current === undefined) return;
// 	const now = os.clock();
// 	if (!current.grabbing) {
// 		if (now - current.started < WAND_HOLD_TIME) return;
// 		current.grabbing = true;
// 		RemoteEvents.requestWandGrab.fire(current.target);
// 	}
// 	if (now - current.lastSent < MOVE_INTERVAL) return;
// 	current.lastSent = now;
// 	const hit = raycast(current.target);
// 	if (hit !== undefined) RemoteEvents.requestWandMove.fire(hit.Position);
// });
