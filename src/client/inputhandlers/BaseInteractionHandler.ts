//src/client/inputhandlers/BaseInteractionHandler.ts
import { Players, ContextActionService, Workspace } from "@rbxts/services";
import { Character } from "@rbxts/wcs";
import { pointedItem, isDragging, pointedInstance } from "client/clientAtoms";
import { RemoteEvents } from "client/network";
import { ANIMATION_IDS } from "shared/data/assetid/animationIDs";
import { HIGHLIGHTABLE_ITEMS } from "shared/data/items/highlightable";
import { Action } from "shared/data/profile/defaultKeybinds";
import { INTERACTABLE_CHARACTERS } from "shared/data/world/npcs";
import { isAiming } from "shared/sharedAtoms";
import { Dash } from "shared/skills";
import { MeleeLight } from "shared/skills/base/light";
import { Mark } from "shared/skills/mark";
import { MeleeHeavy } from "shared/skills/base/heavy";
import { getCurrentWCS_Character } from "shared/utils/ecs/getCurrentWcsCharacter";
import { mouseRaycast } from "shared/utils/input/mouseRaycast";
import { sayMonologue } from "shared/utils/ui/sayMonologue";
import { MeleeBlock } from "shared/skills/base/block";
import { MeleeShove } from "shared/skills/base/shove";
import { predictEquip, toggleHand } from "client/clientutils/visual/heldItem";
import { ALL_PROPS, ALL_ITEMS, DRONE_ITEM, ALL_STACKABLE_ITEMS } from "shared/data/items/all";
import { InventoryStore } from "client/ui/stores/InventoryStore";
import { Sprint } from "shared/skills/base/sprint";
import { ownerModelOf } from "shared/utils/medical/limbOwner";
import { lookedAtLaptop, openCameras } from "client/clientutils/camera/cameraActions";
import { LAPTOP_NAME } from "shared/data/camera/cameraData";

export const BaseInteractionHandlers: Partial<
	Record<Action, (char: Character, input: InputObject, active: boolean) => void>
> = {
	[Action.LightAttack]: (char, input, active) => {
		if (active) {
			// AnimationUtils.loadAnim(char.Humanoid.Parent as Model, "light", ANIMATION_IDS.actions.light);
			const lightSkill = char.GetSkillFromConstructor(MeleeLight);
			if (lightSkill) {
				lightSkill!.meleeLight();
			}
		}
	},
	[Action.HeavyAttack]: (char, input, active) => {
		if (active) {
			const heavySkill = char.GetSkillFromConstructor(MeleeHeavy);
			if (heavySkill) {
				heavySkill!.meleeHeavy();
			}
		}
	},
	[Action.Parry]: (char, input, active) => {
		// print("P?");
		const blockSkill = char.GetSkillFromConstructor(MeleeBlock);
		// print(blockSkill)
		if (!blockSkill) return;
		if (active) {
			blockSkill!.meleeBlockStart();
		} else {
			blockSkill!.meleeBlockEnd();
		}
	},
	[Action.Shove]: (char, input, active) => {
		if (active) {
			const blockSkill = char.GetSkillFromConstructor(MeleeShove);
			if (blockSkill) {
				blockSkill!.meleeShove();
			}
		}
	},
	[Action.ShiftClick]: (char, input, active) => {
		print("shiftclick");
	},
	[Action.ToggleSprint]: (char, input, active) => {
		const sprint = char.GetSkillFromConstructor(Sprint);
		if (active) sprint?.startSprint();
		else sprint?.stopSprint();
	},
	[Action.Crouch]: (char, input, active) => { },
	[Action.Dash]: (char, input, active) => active && char.GetSkillFromConstructor(Dash)?.Dash(),

	[Action.Yell]: (char, input, active) => {
		if (!active) return;

		sayMonologue("GET ON THE GROUND NOW!"); //make this customizable later
		const charModel = getCurrentWCS_Character()!.Player!.Character! as Model;
		RemoteEvents.requestSpawnStimulus("yell", charModel.GetPivot().Position, "auditory", 20, Players.LocalPlayer);
	},
	[Action.Mark]: (char, input, active) => {
		if (!active) return;
		char.GetSkillFromConstructor(Mark)?.placeMark();
	},
	[Action.KillBind]: (char, input, active) => {
		if (!active) return;
		RemoteEvents.requestKeybindDeath.fire();
	},
	[Action.TestArms]: (char, input, active) => {
		if (!active) return;

		const current = InventoryStore.getCurrentSlot();
		if (current === undefined) return;
		const hotbarSlot = "H" + tostring(current);

		if (InventoryStore.getHotbarItemName() !== undefined) {
			// item in hand -> move it to the offhand (swaps if the offhand is occupied)
			RemoteEvents.requestMoveOrSwapItem.fire(hotbarSlot, "O1");
		} else {
			// empty hand -> pull the offhand item back into this slot
			RemoteEvents.requestMoveOrSwapItem.fire("O1", hotbarSlot);
		}
	},

	[Action.PickupItem]: (char, input, active) => {
		if (!active) return;

		//camera
		const pointed = pointedInstance();
		if (pointed?.IsA("Model") && pointed.Name === LAPTOP_NAME) return openCameras("laptop", pointed);

		//limb pickups
		const me = Players.LocalPlayer.Character;
		const cam = Workspace.CurrentCamera!;
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		// exclude my body, but NOT my own severed limbs, which are still its children
		params.FilterDescendantsInstances = me
			? me.GetChildren().filter((c) => c.GetAttribute("LimbId") === undefined)
			: [];
		const hit = Workspace.Raycast(cam.CFrame.Position, cam.CFrame.LookVector.mul(12), params);
		const part = hit?.Instance.Name === "LimbCollider" ? hit.Instance.Parent : hit?.Instance;
		if (part !== undefined && part.GetAttribute("LimbId") !== undefined) {
			RemoteEvents.requestPickUpLimb.fire(part);
			return;
		}

		const target = pointedInstance();
		if (target === undefined) return;
		if (!ALL_PROPS.includes(target.Name) && !ALL_ITEMS.includes(target.Name)) return;

		RemoteEvents.requestPickUpItem(target); // TODO: distance check, server should also verify

		// optional prediction: only when the server will put the item in the empty current slot and equip it
		if (
			ALL_ITEMS.includes(target.Name) &&
			!DRONE_ITEM.includes(target.Name) &&
			!ALL_STACKABLE_ITEMS.includes(target.Name) &&
			InventoryStore.getHotbarItemName() === undefined
		) {
			predictEquip(target.Name);
		}
	},
	[Action.TestSwitchArm]: (_char, _input, active) => {
		if (!active) return;
		const me = Players.LocalPlayer.Character;
		const cam = Workspace.CurrentCamera!;
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = me ? [me] : [];
		const hit = Workspace.Raycast(cam.CFrame.Position, cam.CFrame.LookVector.mul(20), params);
		const target = hit && ownerModelOf(hit.Instance);
		if (target) RemoteEvents.switchLeftArm.fire(target);
	},
};
