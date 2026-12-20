import React, { Element } from "@rbxts/react";
import { interventionRequestFrom } from "client/clientAtoms";
import { RemoteEvents } from "client/network";
import { useAtomValue } from "../hooks/useAtomValue";
import { UICONSTS } from "../Uistyle";

export function InterventionPrompt(): Element {
	const from = useAtomValue(interventionRequestFrom);
	if (from === undefined) return <frame Visible={false} Size={UDim2.fromOffset(0, 0)} />;
	const answer = (ok: boolean) => {
		interventionRequestFrom(undefined);
		RemoteEvents.respondMedicalIntervention.fire(from, ok);
	};
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0)}
			Position={UDim2.fromScale(0.5, 0.08)}
			Size={UDim2.fromOffset(320, 70)}
			BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
			BackgroundTransparency={0.2}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<textlabel
				Size={UDim2.fromScale(1, 0.55)}
				BackgroundTransparency={1}
				TextColor3={new Color3(1, 1, 1)}
				Text={`${from.DisplayName} is requesting to heal you  [Y] / [N]`}
				TextSize={13}
			/>
			<textbutton
				Text="[ Y ]"
				Position={UDim2.fromScale(0.15, 0.58)}
				Size={UDim2.fromScale(0.3, 0.35)}
				BackgroundColor3={Color3.fromRGB(5, 97, 36)}
				TextColor3={new Color3(1, 1, 1)}
				Event={{ MouseButton1Click: () => answer(true) }}
			/>
			<textbutton
				Text="[ N ]"
				Position={UDim2.fromScale(0.55, 0.58)}
				Size={UDim2.fromScale(0.3, 0.35)}
				BackgroundColor3={Color3.fromRGB(111, 36, 37)}
				TextColor3={new Color3(1, 1, 1)}
				Event={{ MouseButton1Click: () => answer(false) }}
			/>
		</frame>
	);
}
