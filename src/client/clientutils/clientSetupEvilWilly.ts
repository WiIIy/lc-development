//src/client/clientutils/clientSetupEvilWilly.ts

import { Workspace } from "@rbxts/services";
import { ANIMATION_IDS } from "shared/data/assetid/animationIDs";
import { AnimationUtils } from "shared/utils/visual/animationUtil";
import Components from "shared/components";
import { RemoteEvents } from "client/network";
import { Id, TagDiscriminator } from "@rbxts/jecs";

export function setupEvilWilly() {
	task.wait(2);
	const evilWilly = Workspace.EvilWilly;
	AnimationUtils.loadAnim(evilWilly, "stance", ANIMATION_IDS.actions.squared_up, 0, true);

	const buttons = Workspace.evilWillyButtons;

	setupComponentToggle(
		buttons["Sight Tracking"],
		Components.SightTracking as unknown as Id<TagDiscriminator>,
		evilWilly,
	);
	setupComponentToggle(buttons["Tracking"], Components.Tracking as unknown as Id<TagDiscriminator>, evilWilly);
	setupComponentToggle(
		buttons["Body Tracking"],
		Components.BodyTracking as unknown as Id<TagDiscriminator>,
		evilWilly,
	);
	setupComponentToggle(buttons["Pathfinding"], Components.Pathfinding as unknown as Id<TagDiscriminator>, evilWilly);
	setupComponentToggle(
		buttons["Melee Attacks"],
		Components.MeleeAttacks as unknown as Id<TagDiscriminator>,
		evilWilly,
	);
	setupComponentToggle(
		buttons["Pathing Memory"],
		Components.PathingMemory as unknown as Id<TagDiscriminator>,
		evilWilly,
	);
	setupComponentToggle(
		buttons["Stop Facing Wall"],
		Components.StopFacingWalls as unknown as Id<TagDiscriminator>,
		evilWilly,
	);
	setupComponentToggle(
		buttons["Random Parrying"],
		Components.RandomParrying as unknown as Id<TagDiscriminator>,
		evilWilly,
	);

	setupComponentToggle(
		buttons["Reactive Parrying"],
		Components.PredictiveParrying as unknown as Id<TagDiscriminator>,
		evilWilly,
	);

	setupComponentToggle(buttons["Omniscient"], Components.Omniscient as unknown as Id<TagDiscriminator>, evilWilly);

	setupComponentToggle(
		buttons["Track Action State"],
		Components.TrackTargetActionState as unknown as Id<TagDiscriminator>,
		evilWilly,
	);

	setupComponentToggle(
		buttons["Track Relative State"],
		Components.TrackTargetRelativeState as unknown as Id<TagDiscriminator>,
		evilWilly,
	);

	setupComponentToggle(buttons["Test Reactive"], Components.Reactive as unknown as Id<TagDiscriminator>, evilWilly);

	// Workspace.evilWillyButtons.Pathfinding.ClickDetector.MouseClick.Connect(() => {
	// 	RemoteEvents.addComponentToEntityReference.fire(evilWilly, Components.Path as unknown as Id<TagDiscriminator>);
	// });

	//initialize loop here to start pathfinding and randomize/iterate between actions
}

function setupComponentToggle(
	button: Part & { ClickDetector: ClickDetector },
	component: Id<TagDiscriminator>,
	entity: Instance,
) {
	button.SetAttribute("On", false);

	button.ClickDetector.MouseClick.Connect(() => {
		print(button, component);
		const isOn = button.GetAttribute("On") as boolean;

		RemoteEvents.addComponentToEntityReference.fire(entity, component, !isOn, button);
	});

	button.AttributeChanged.Connect((attributeName) => {
		if (attributeName !== "On") return;

		const isOn = button.GetAttribute("On");

		button.Color = isOn === true ? Color3.fromRGB(5, 97, 36) : Color3.fromRGB(111, 36, 37);
	});
}
