import React, { Element, useEffect, useState } from "@rbxts/react";
import { interventionCandidate, interventionCooldown, interventionHold } from "client/clientAtoms";
import { useAtomValue } from "../hooks/useAtomValue";
import { UICONSTS } from "../Uistyle";
import { cooldownLeft } from "client/controllers/medical/InterventionController";

export function InterventionHint(): Element {
	const candidate = useAtomValue(interventionCandidate);
	const hold = useAtomValue(interventionHold);

	const cd = useAtomValue(interventionCooldown);
	const [, setTick] = useState(0);
	const counting = candidate !== undefined && cd !== undefined;
	useEffect(() => {
		if (counting) {
			let alive = true;
			task.spawn(() => {
				while (alive) {
					task.wait(0.25);
					setTick((t) => t + 1);
				}
			});
			return () => {
				alive = false;
			};
		}
		return undefined;
	}, [counting]);
	const left = cooldownLeft(candidate);

	if (candidate === undefined)
		return <frame key="HintOff" Size={UDim2.fromOffset(0, 0)} BackgroundTransparency={1} Visible={false} />;

	return (
		<frame
			key="InterventionHint"
			AnchorPoint={new Vector2(0.5, 0)}
			Position={UDim2.fromScale(0.5, 0.58)}
			Size={UDim2.fromOffset(220, 46)}
			BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
			BackgroundTransparency={0.3}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<textlabel
				Size={UDim2.fromScale(1, 0.6)}
				BackgroundTransparency={1}
				RichText
				Text={
					left > 0
						? `<b>Cooldown</b> ${math.ceil(left)}s\n<font size="11">${candidate.Name}</font>`
						: `<b>[Y]</b> medical intervention\n<font size="11">${candidate.Name}</font>`
				}
				TextColor3={new Color3(1, 1, 1)}
				TextSize={13}
			/>
			<frame
				Size={new UDim2(1, -16, 0, 5)}
				Position={new UDim2(0, 8, 1, -11)}
				BackgroundColor3={new Color3(0, 0, 0)}
				BackgroundTransparency={0.4}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(1, 0)} />
				<frame
					Size={UDim2.fromScale(left > 0 ? 0 : hold, 1)}
					BackgroundColor3={Color3.fromRGB(110, 220, 140)}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(1, 0)} />
				</frame>
			</frame>
		</frame>
	);
}
