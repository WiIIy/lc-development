// src/client/ui/rightcolumn/RightColumn.tsx, render this in GameApp
import React, { Element, useEffect, useState } from "@rbxts/react";
import { UserInputService } from "@rbxts/services";
import { BindsList } from "../devoverlay/BindsList";
import { useCharacterAttribute } from "../hooks/useCharacterAttribute";
import assets from "shared/assets";

const ASSISTANT_IMAGES: Record<string, string> = {
	CURE: assets["img/assistants/CURE/paige.png"],
	STAG: assets["img/assistants/STAG/venison.png"],
	EN: assets["img/assistants/EN/hyde.png"],
	COLL: assets["img/assistants/COLL/break.png"],
	PAV: assets["img/assistants/PAV/carliss.png"],
	IGW: assets["img/assistants/IGW/will.png"],
}; // fill in your uploaded ids

export function AssistantPortrait(props: { image: string }): Element {
	return (
		<imagelabel
			Image={props.image}
			BackgroundTransparency={1}
			Size={UDim2.fromScale(0.6, 1)}
			ScaleType={"Fit"}
			Visible={props.image === "" ? false : true}
			AnchorPoint={new Vector2(0.5)}
			Position={UDim2.fromScale(0.5)}
			Transparency={0.2}
		>
			<uiaspectratioconstraint AspectRatio={2 / 3} AspectType={"ScaleWithParentSize"} DominantAxis={"Width"} />
		</imagelabel>
	);
}

export function RightColumn(): Element {
	const [bindsOpen, setBindsOpen] = useState(false);
	const chip = useCharacterAttribute("Chip", ""); // or your watchLoadout pattern
	// print(chip);
	// for the record, use character attribute is not a real hook yet
	useEffect(() => {
		const c = UserInputService.InputBegan.Connect((i, gp) => {
			if (!gp && i.KeyCode === Enum.KeyCode.L) setBindsOpen((v) => !v);
		});
		return () => c.Disconnect();
	}, []);

	return (
		<frame
			BackgroundTransparency={1}
			AnchorPoint={new Vector2(1, 0)}
			Position={UDim2.fromScale(0.99, 0.02)}
			Size={UDim2.fromScale(0.15, 1)}
			// AutomaticSize={"Y"}
		>
			<uilistlayout Padding={new UDim(0, 6)} SortOrder={"LayoutOrder"} />
			{/* <AssistantPortrait image={ASSISTANT_IMAGES.STAG} /> */}
			<BindsList visible={bindsOpen} />
			<AssistantPortrait image={ASSISTANT_IMAGES[chip.upper()] ?? ""} />
		</frame>
	);
}
