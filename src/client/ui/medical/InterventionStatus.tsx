import React, { Element } from "@rbxts/react";
import { interventionStatus } from "client/clientAtoms";
import { useAtomValue } from "../hooks/useAtomValue";
import { UICONSTS } from "../Uistyle";

const TEXT = {
	pending: "Pending answer...",
	denied: "Intervention request denied",
	timeout: "Intervention request timed out",
} as const;
const COLOR = {
	pending: new Color3(1, 1, 1),
	denied: Color3.fromRGB(255, 110, 110),
	timeout: Color3.fromRGB(240, 190, 90),
} as const;

export function InterventionStatus(): Element {
	const status = useAtomValue(interventionStatus);
	if (status === undefined) return <frame key="StatusOff" Size={UDim2.fromOffset(0, 0)} BackgroundTransparency={1} Visible={false} />;

	return (
		<frame
			key="InterventionStatus"
			AnchorPoint={new Vector2(0.5, 0)}
			Position={UDim2.fromScale(0.5, 0.66)}
			Size={UDim2.fromOffset(240, 30)}
			BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
			BackgroundTransparency={0.3}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<textlabel
				Size={UDim2.fromScale(1, 1)}
				BackgroundTransparency={1}
				Text={TEXT[status]}
				TextColor3={COLOR[status]}
				TextSize={13}
			/>
		</frame>
	);
}
