// src/client/ui/medical/TourniquetSpin.tsx
import React, { Element } from "@rbxts/react";
import { tourniquetSpinAtom } from "client/clientAtoms";
import { WINDLASS_GRIP, WINDLASS_SIZE } from "client/clientutils/medical/TourniquetTool";
import { useAtomValue } from "../hooks/useAtomValue";

const GRIP_COLOR = Color3.fromRGB(255, 255, 255);

function Grip({ side }: { side: 0 | 1 }): Element {
	return (
		<frame
			AnchorPoint={new Vector2(side, 0)}
			Position={UDim2.fromScale(side, 0)}
			Size={UDim2.fromScale(WINDLASS_GRIP, 1)}
			BackgroundColor3={GRIP_COLOR}
			BorderSizePixel={0}
            BackgroundTransparency={0.9}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
		</frame>
	);
}

export function TourniquetSpin(): Element | undefined {
	const spin = useAtomValue(tourniquetSpinAtom);
	if (spin === undefined) return undefined;

	return (
		<frame key="TourniquetSpin" Position={UDim2.fromOffset(spin.x, spin.y)} Size={UDim2.fromOffset(0, 0)} BackgroundTransparency={1}>
			<frame
				key="Bar"
				AnchorPoint={new Vector2(0.5, 0.5)}
				Size={UDim2.fromOffset(WINDLASS_SIZE.X, WINDLASS_SIZE.Y)}
				Rotation={math.deg(spin.angle)}
				BackgroundColor3={Color3.fromRGB(45, 45, 45)}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(0, 6)} />
				<uistroke Thickness={2} Color={new Color3(1, 1, 1)} />
				<Grip side={0} />
				<Grip side={1} />
			</frame>
			<frame key="Pivot" AnchorPoint={new Vector2(0.5, 0.5)} Size={UDim2.fromOffset(14, 14)} BackgroundColor3={new Color3(1, 1, 1)} ZIndex={2}>
				<uicorner CornerRadius={new UDim(1, 0)} />
				<uistroke Thickness={2} Color={new Color3(0, 0, 0)} />
			</frame>
			<textlabel
				AnchorPoint={new Vector2(0.5, 0)}
				Position={UDim2.fromOffset(0, WINDLASS_SIZE.X / 2 + 8)}
				Size={UDim2.fromOffset(60, 24)}
				BackgroundTransparency={1}
				TextColor3={new Color3(1, 1, 1)}
				TextStrokeTransparency={0.4}
				TextSize={18}
				Text={`${spin.turns}/${spin.goal}`}
			/>
		</frame>
	);
}