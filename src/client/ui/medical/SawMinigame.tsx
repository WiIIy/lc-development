import React, { Element } from "@rbxts/react";
import { sawAtom, stumpAtom } from "client/clientAtoms";
import { BONESAW_IMAGE, BONESAW_TRAVEL } from "shared/data/medical/amputationData";
import { useAtomValue } from "../hooks/useAtomValue";

function Circle(props: { x: number; y: number; size: number; transparency: number }): Element {
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromOffset(props.x, props.y)}
			Size={UDim2.fromOffset(props.size, props.size)}
			BackgroundColor3={new Color3(1, 1, 1)}
			BackgroundTransparency={props.transparency}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(1, 0)} />
			<uistroke Thickness={2} Color={new Color3(0, 0, 0)} />
		</frame>
	);
}

export function SawMinigame(): Element {
	const saw = useAtomValue(sawAtom);
	const stump = useAtomValue(stumpAtom);

	return (
		<frame key="SawMinigame" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			{stump !== undefined && <Circle key="Stump" x={stump.X} y={stump.Y} size={60} transparency={0.6} />}
			{saw !== undefined && (
				<frame key="SawGame" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
					<Circle key="Joint" x={saw.x} y={saw.y} size={70} transparency={0} />
					<imagelabel
						key="Saw"
						AnchorPoint={new Vector2(0.5, 1)}
						Position={UDim2.fromOffset(saw.x + saw.offset, saw.y + 12)}
						Size={UDim2.fromOffset(300, 90)}
						Image={BONESAW_IMAGE}
						ScaleType={Enum.ScaleType.Fit}
						BackgroundColor3={Color3.fromRGB(150, 150, 150)}
						BackgroundTransparency={BONESAW_IMAGE === "" ? 0.2 : 1}
						ZIndex={3}
					>
						{BONESAW_IMAGE === "" && (
							<textlabel Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} Text="BONESAW" TextSize={20} ZIndex={4} />
						)}
					</imagelabel>
					<textlabel
						key="Count"
						AnchorPoint={new Vector2(0.5, 0)}
						Position={UDim2.fromOffset(saw.x, saw.y + BONESAW_TRAVEL / 2)}
						Size={UDim2.fromOffset(100, 24)}
						BackgroundTransparency={1}
						TextColor3={new Color3(1, 1, 1)}
						TextStrokeTransparency={0.4}
						TextSize={18}
						Text={`${saw.cycles}/${saw.goal}`}
					/>
				</frame>
			)}
		</frame>
	);
}
