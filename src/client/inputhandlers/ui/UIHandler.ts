//src/client/inputhandlers/UIHandler.ts
import { Players, UserInputService, Workspace } from "@rbxts/services";
import { Character } from "@rbxts/wcs";
import {
	medicalViewActive,
	medicalSitting,
	hideViewmodel,
	isThirdPerson,
	interventionRequestFrom,
	interventionCandidate,
} from "client/clientAtoms";
import { openCameras } from "client/clientutils/camera/cameraActions";
import { predictEquip, updateHeldItem } from "client/clientutils/visual/heldItem";
import { hideUnhideAccessories } from "client/clientutils/visual/hideUnhideAccessories";
import { tryExitMedicalView } from "client/clientutils/medical/splintClient";
import { isBeingTreated, getInterventionCandidate, lastRespondAt } from "client/controllers/medical/InterventionController";
import { RemoteEvents } from "client/network";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { ClientContext } from "shared/ClientContext";
import { TABLET_NAME } from "shared/data/camera/cameraData";
import { EMPTY_ITEM_NAME, OFFHAND_SLOT } from "shared/data/items/all";
import { Action } from "shared/data/profile/defaultKeybinds";
import { debugMenuDisplaying } from "shared/sharedAtoms";
import { getCoverSpotsInRadius } from "shared/utils/npc/pathfinding/getCoverSpotInRadius";
import { getMouseIconEnabled } from "shared/utils/ui/getMouseIconEnabled";
import { AnimationUtils } from "shared/utils/visual/animationUtil";

export const UIHandlers: Partial<Record<Action, (char: Character, input: InputObject, active: boolean) => void>> = {
	[Action.OpenBackpack]: (char, input, active) => {
		if (!active) {
			// print("mouseIconEnabled:", getMouseIconEnabled(), "antlerOpen", antlerDebuggerDisplaying());
			UserInputService.MouseIconEnabled = false || getMouseIconEnabled(); //close on tab let go, false || true
		} else {
			// print("mouseIconEnabled:", getMouseIconEnabled());
			UserInputService.MouseIconEnabled = true || getMouseIconEnabled(); //open on tab
		}
	},
	[Action.OpenMenu]: (char, input, active) => { },
	[Action.ContinueDialogue]: (char, input, active) => { },
	[Action.DropItem]: (char, input, active) => {
		const mainSlot = "H" + InventoryStore.getCurrentSlot();
		const mainEmpty = InventoryStore.getCurrentEquippedItem()?.name === EMPTY_ITEM_NAME; // adapt to whatever your store exposes
		const offhandRole = char.Humanoid.Parent?.GetAttribute("OffhandRole");
		const slot = mainEmpty && offhandRole !== undefined && offhandRole !== "None" ? OFFHAND_SLOT : mainSlot;

		RemoteEvents.requestDropItem(slot);
		predictEquip(undefined);
	},
	[Action.MedicalView]: (char, input, active) => {
		if (!active) return; // toggle on press only
		if (os.clock() - lastRespondAt < 0.3) return;
		if (isBeingTreated() || interventionRequestFrom() !== undefined || interventionCandidate() !== undefined)
			return; // InterventionController owns Y here
		if (medicalViewActive()) return tryExitMedicalView();
		medicalSitting(false); // standing by default
		medicalViewActive(true);
	},

	[Action.TabletOpen]: (_char, _input, active) => {
		if (!active) return;
		if (InventoryStore.getHotbarItemName() !== TABLET_NAME) return;
		openCameras("tablet");
	},


	// [Action.DebugTracks]: (char, input, active) => {
	// 	if (!active) return;
	// 	const animator = AnimationUtils.getAnimator(Players.LocalPlayer.Character!);
	// 	const vm = Workspace.CurrentCamera!.FindFirstChild("BaseViewmodel") as Model;
	// 	const animator2 = AnimationUtils.getAnimator(vm);
	// 	const tracks = animator?.GetPlayingAnimationTracks();
	// 	const vmtracks = animator2?.GetPlayingAnimationTracks();
	// 	print("===Character===");
	// 	tracks?.forEach((track) => {
	// 		const animId = track.Animation?.AnimationId;
	// 		const id = animId?.split("=")[1];

	// 		print(id, track.Animation?.Name, track.Priority);
	// 	});
	// 	print("===Viewmodel===");
	// 	vmtracks?.forEach((track) => {
	// 		const animId = track.Animation?.AnimationId;
	// 		const id = animId?.split("=")[1];

	// 		print(id, track.Animation?.Name, track.Priority);
	// 	});
	// },
	[Action.DebugMenu]: (char, input, active) => {
		if (active) {
			debugMenuDisplaying(!debugMenuDisplaying);
			UserInputService.MouseIconEnabled = getMouseIconEnabled();
		}
	},
	[Action.DebugMenuAlt]: (char, input, active) => {
		if (active) {
			debugMenuDisplaying(!debugMenuDisplaying);
			UserInputService.MouseIconEnabled = getMouseIconEnabled();
		}
	},
	[Action.ToggleCameraMode]: (char, input, active) => {
		if (!active) return; //only fires on inputbegan
		print("?");
		if (!isThirdPerson()) {
			//go to third person

			isThirdPerson(true);

			if (ClientContext.ViewmodelController) {
				ClientContext.ViewmodelController.camera = Workspace.CurrentCamera!;
			}
			if (ClientContext.PlayerStateController) {
				ClientContext.PlayerStateController.refreshPlayerList(Players.LocalPlayer);
			}

			const hum =
				(Players.LocalPlayer.Character?.FindFirstChild("Humanoid") as Humanoid) ||
				(Players.LocalPlayer.CharacterAdded.Wait()[0].FindFirstChild("Humanoid") as Humanoid);

			Workspace.CurrentCamera!.CameraSubject = hum;
			Workspace.CurrentCamera!.CameraType = Enum.CameraType.Custom;
			hideUnhideAccessories(false);
		} else {
			//make it first person
			isThirdPerson(false);

			if (ClientContext.ViewmodelController) {
				ClientContext.ViewmodelController.camera = Workspace.CurrentCamera!;
			}
			Workspace.CurrentCamera!.CameraType = Enum.CameraType.Scriptable;
			hideUnhideAccessories(true);
		}
	},
	[Action.LoadoutSelector]: (char, input, active) => { },
	[Action.HideViewmodel]: (char, input, active) => {
		if (!active) return;

		const prev = hideViewmodel();
		const nextState = !prev;
		hideViewmodel(nextState);

		const cam = Workspace.CurrentCamera;
		if (!cam) return;
		const vm = cam.FindFirstChild("BaseViewmodel") as Model | undefined;
		if (!vm) return;

		for (const desc of vm.GetDescendants()) {
			if (desc.IsA("BasePart")) {
				desc.LocalTransparencyModifier = nextState ? 1 : 0;
			}
		}
	},
	[Action.SeeEnemyHidingSpots]: (char, input, active) => {
		if (!active) return;

		// getCoverSpotsInRadius(Players.LocalPlayer, undefined);
	},
};
