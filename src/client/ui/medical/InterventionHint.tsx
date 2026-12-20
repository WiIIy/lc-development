import React, { Element } from "@rbxts/react";
import { interventionCandidate, interventionHold } from "client/clientAtoms";
import { useAtomValue } from "../hooks/useAtomValue";
import { UICONSTS } from "../Uistyle";
import { cooldownLeft } from "client/controllers/medical/InterventionController";

export function InterventionHint(): Element {
	const candidate = useAtomValue(interventionCandidate);
	const hold = useAtomValue(interventionHold);

	// hold is only > 0 while Y is physically down (cancelHold resets it to 0)
	if (candidate === undefined || hold <= 0 || cooldownLeft(candidate) > 0)
		return <frame key="HintOff" Size={UDim2.fromOffset(0, 0)} BackgroundTransparency={1} Visible={false} />;

	return (
		<frame
			key="InterventionHint"
			AnchorPoint={new Vector2(0.5, 0)}
			Position={UDim2.fromScale(0.5, 0.58)}
			Size={UDim2.fromOffset(160, 32)}
			BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
			BackgroundTransparency={0.3}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<textlabel
				Size={UDim2.fromScale(1, 0.6)}
				BackgroundTransparency={1}
				Text={candidate.Name}
				TextColor3={new Color3(1, 1, 1)}
				TextSize={12}
			/>
			<frame
				Size={new UDim2(1, -16, 0, 5)}
				Position={new UDim2(0, 8, 1, -9)}
				BackgroundColor3={new Color3(0, 0, 0)}
				BackgroundTransparency={0.4}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(1, 0)} />
				<frame
					Size={UDim2.fromScale(hold, 1)}
					BackgroundColor3={Color3.fromRGB(110, 220, 140)}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(1, 0)} />
				</frame>
			</frame>
		</frame>
	);
}
