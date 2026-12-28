//src/client/ui/inventory/ItemActionsInfo.tsx
import React, { Element, useEffect, useState, useRef } from "@rbxts/react";
import { RunService, HttpService, Players } from "@rbxts/services";
import { useAtom } from "@rbxts/react-charm";
import { interventionCandidate, interventionHold, pointedInstance, pointedItem } from "client/clientAtoms";
import world from "shared/world";
import { pair, Wildcard } from "@rbxts/jecs";
import { Components } from "shared/components";
import { HIGHLIGHTABLE_ITEMS } from "shared/data/items/highlightable";
import { Action } from "shared/data/profile/defaultKeybinds";
import { isAiming, isDroneFocusing, droneDeployed, isHoldingThrow } from "shared/sharedAtoms";
import { getDisplayStringForAction } from "shared/utils/input/getDisplayStringFromAction";
import { getItemActions } from "shared/utils/input/getItemActions";
import { ref } from "@willy/jecs-utils";
import { getCurrentWCS_Character } from "shared/utils/ecs/getCurrentWcsCharacter";
import { getHeldGuns } from "client/clientutils/visual/heldItem";
import { getHandItems, getMode } from "client/clientutils/loadoutMode";
import { AKIMBO_ACTIONS, MAG_OUT_ACTIONS } from "shared/data/items/itemActionsConfig";
import { getLocalPlayerEntity } from "client/clientutils/getLocalPlayerEntity";
import { FIREARM_SETTINGS } from "shared/data/items/stats/guns/gunStats";
import { isMagOut } from "client/clientutils/guns/magOut";
import { getMagConfig } from "shared/data/items/stats/guns/magConfig";
import { cooldownLeft } from "client/controllers/medical/InterventionController";

interface ActionDisplayData {
	key: string;
	name: string;
}

export function ItemActionsInfo(): Element {
	const [actions, setActions] = useState<ActionDisplayData[]>([]);
	const pointedItemString = useAtom(pointedItem);

	// Context States
	const aimingState = useAtom(isAiming);
	const droneFocusState = useAtom(isDroneFocusing);
	const droneDeployedState = useAtom(droneDeployed);
	const throwModeState = useAtom(isHoldingThrow);

	const lastStateJson = useRef<string>("");

	useEffect(() => {
		const connection = RunService.Heartbeat.Connect(() => {
			const newActions: ActionDisplayData[] = [];
			const interactKeyString = getDisplayStringForAction(Action.EnvironmentInteract); // "E"

			const localPlayer = Players.LocalPlayer;
			const char = localPlayer.Character;

			if (!char) {
				print("somethings seriously wrong with item actions info");
				return;
			}

			const humanoid = char.FindFirstChild("Humanoid") as Humanoid;

			if (char.PrimaryPart && pointedInstance()) {
				const targetInstance = pointedInstance()!;

				let pos: Vector3;
				if (targetInstance.IsA("BasePart")) {
					pos = (targetInstance as BasePart).Position;
				} else if (targetInstance.IsA("Model")) {
					pos = (targetInstance as Model).GetPivot().Position;
				} else {
					pos = new Vector3(0, 0, 0);
				}
				const distance = char.PrimaryPart.Position.sub(pos).Magnitude;

				// Only inject UI elements if within structural interaction range
				if (distance !== undefined && distance <= 8) {
					if (pointedItemString === "OpenHitbox") {
						newActions.push({
							key: getDisplayStringForAction(Action.EnvironmentInteract),
							name: "Push",
						});
						newActions.push({
							key: getDisplayStringForAction(Action.DoorPull),
							name: "Pull",
						});
					} else if (pointedItemString === "OpenSlightHitbox") {
						newActions.push({
							key: getDisplayStringForAction(Action.EnvironmentInteract),
							name: "Push Slightly",
						});
						newActions.push({ key: getDisplayStringForAction(Action.DoorPull), name: "Pull Slightly" });
					} else if (
						pointedItemString !== "" &&
						pointedItemString !== undefined &&
						HIGHLIGHTABLE_ITEMS.includes(pointedItemString)
					) {
						newActions.push({ key: interactKeyString, name: "Interact" });
					} else if (pointedInstance()?.IsA("Seat")) {
						newActions.push({ key: getDisplayStringForAction(Action.SitUnsit), name: "Sit" });
					}
				}
			}

			if (humanoid && humanoid.Sit) {
				newActions.push({
					key: getDisplayStringForAction(Action.SitUnsit),
					name: "Unsit", // or "Stand"
				});
			}

			const playerEntity = getLocalPlayerEntity();
			const wcsChar = getCurrentWCS_Character();

			const candidate = interventionCandidate(); // only set while looking at a player or the dummy
			if (candidate !== undefined) {
				const left = cooldownLeft(candidate);
				const hold = interventionHold();
				let name = "medical menu";
				if (left > 0) name = `(${math.ceil(left)}s) medical menu`;
				else if (hold > 0) name = `medical menu ${math.floor(hold * 10) * 10}%`; // 10% steps, so it doesn't re-render every frame
				newActions.push({ key: getDisplayStringForAction(Action.MedicalView), name });
			}

			if (playerEntity === undefined || !wcsChar) return;
			const heldItem = world.get(playerEntity, pair(Components.CurrentlyEquipped, Wildcard));

			// 2. Item Specific Actions based on Categories
			// 2. Item specific actions
			const mode = getMode();
			const akimbo = AKIMBO_ACTIONS[mode];

			// which held guns have their mag out, and is any of them manual-load
			const heldGuns = getHeldGuns();
			let anyOut = false;
			let magManual = false;
			for (const g of heldGuns) {
				if (!isMagOut(g.hand)) continue;
				anyOut = true;
				const settings = FIREARM_SETTINGS[g.name as keyof typeof FIREARM_SETTINGS];
				const capacity = (settings?.CAPACITY as number | undefined) ?? 0;
				if (getMagConfig(g.name, capacity).manual) magManual = true;
			}

			if (anyOut || akimbo !== undefined || heldItem !== undefined) {
				const hands = getHandItems();
				const context: ActionStateContext = {
					isAiming: aimingState,
					isDroneFocused: droneFocusState,
					isDroneDeployed: droneDeployedState,
					isThrowMode: throwModeState,
					loadoutMode: mode,
					gunHand: heldGuns[0]?.hand,
					magManual,
					leftItem: hands.left,
					rightItem: hands.right,
				};

				let activeItemActions: ItemActionDefinition[];
				if (anyOut) activeItemActions = MAG_OUT_ACTIONS;
				else if (akimbo !== undefined) activeItemActions = akimbo;
				else activeItemActions = getItemActions(heldItem as string);

				for (const actionDef of activeItemActions) {
					if (actionDef.condition && !actionDef.condition(context)) continue;

					let displayKey = "";
					if (actionDef.trigger.type === "Raw") displayKey = actionDef.trigger.key;
					else if (actionDef.trigger.type === "Action")
						displayKey = getDisplayStringForAction(actionDef.trigger.action);

					newActions.push({ key: displayKey, name: actionDef.description });
				}
			}

			// bare hands: show the general guides
			const bare = heldItem === undefined || heldItem === "fists";
			if (bare && !anyOut) {
				const has = (pred: (a: ActionDisplayData) => boolean) => newActions.some(pred);

				// hovering someone already added a (possibly live-updating) medical menu entry, so skip it then
				// if (!has((a) => a.name.find("medical menu")[0] !== undefined)) {
				// 	newActions.push({ key: getDisplayStringForAction(Action.MedicalView), name: "medical menu" });
				// }
				// // // pointing at something interactable already added "Interact"/"Push"/"Pull"/"Sit"
				// // if (!has((a) => a.key === interactKeyString)) {
				// // 	newActions.push({ key: interactKeyString, name: "interact" });
				// // }
				newActions.push({ key: "L", name: "keybinds" });
			}

			const currentJson = HttpService.JSONEncode(newActions);
			if (currentJson !== lastStateJson.current) {
				lastStateJson.current = currentJson;
				setActions(newActions);
			}
		});

		return () => connection.Disconnect();
	}, [pointedItemString, aimingState, droneFocusState, droneDeployedState, throwModeState]);

	return (
		<frame
			Size={UDim2.fromScale(0.15, 0.2)}
			Position={UDim2.fromScale(1, 0.95)}
			AnchorPoint={new Vector2(1, 1)}
			BackgroundTransparency={1}
			key={"ItemActionsInfo"}
		>
			<uilistlayout
				FillDirection={"Vertical"}
				Padding={new UDim(0, 3)}
				VerticalAlignment={"Center"}
				HorizontalFlex={"SpaceEvenly"}
			/>
			{actions.map((act, index) => (
				<ItemAction key={index} actionKey={act.key} action={act.name} />
			))}
		</frame>
	);
}

export function ItemAction(props: { actionKey: string; action: string }): Element {
	return (
		<frame Size={UDim2.fromScale(0.9, 0.15)} BackgroundTransparency={1}>
			<uilistlayout FillDirection={"Horizontal"} VerticalAlignment={"Center"} />
			<textlabel
				Text={`[ ${props.actionKey} ]`}
				Size={UDim2.fromScale(0.3, 1)}
				TextSize={9}
				BackgroundTransparency={1}
				TextColor3={new Color3(1, 1, 1)}
			/>
			<textlabel
				Text={props.action}
				Size={UDim2.fromScale(0.7, 1)}
				TextSize={7}
				BackgroundTransparency={1}
				TextColor3={new Color3(1, 1, 1)}
			/>
		</frame>
	);
}
