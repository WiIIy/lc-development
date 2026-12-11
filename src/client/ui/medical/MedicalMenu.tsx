// src/client/ui/medical/MedicalMenu.tsx
import React, { Element } from "@rbxts/react";
import { medicalViewActive, medicalSitting } from "client/clientAtoms";
import { useAtomValue } from "../hooks/useAtomValue";
import { UICONSTS } from "../Uistyle";

export interface MedicalMenuItem {
	name: string;
	icon?: string;
	amount?: number;
	onUse?: () => void; // later: called when a hand is released over this row
}

interface Props {
	items?: MedicalMenuItem[]; // you'll populate this
}

export function MedicalMenu({ items = [] }: Props): Element {
	const sitting = useAtomValue(medicalSitting);

	return (
		<frame
			key="MedicalMenu"
			Size={UDim2.fromScale(0.2, 0.9)}
			AnchorPoint={new Vector2(1, 0.5)}
			Position={UDim2.fromScale(0.985, 0.5)}
			BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
			BackgroundTransparency={0.15}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<uipadding
				PaddingTop={new UDim(0, 8)}
				PaddingBottom={new UDim(0, 8)}
				PaddingLeft={new UDim(0, 8)}
				PaddingRight={new UDim(0, 8)}
			/>

			{/* header: back + sit toggle */}
			<frame Size={new UDim2(1, 0, 0, 36)} BackgroundTransparency={1}>
				<uilistlayout FillDirection="Horizontal" Padding={new UDim(0, 6)} />
				<textbutton
					Size={new UDim2(0.5, -3, 1, 0)}
					Text="Back"
					TextColor3={new Color3(1, 1, 1)}
					BackgroundColor3={UICONSTS.color.custom_color_mid}
					Event={{ MouseButton1Click: () => medicalViewActive(false) }}
				>
					<uicorner CornerRadius={new UDim(0, 4)} />
				</textbutton>
				<textbutton
					Size={new UDim2(0.5, -3, 1, 0)}
					Text={sitting ? "Stand" : "Sit"}
					TextColor3={new Color3(1, 1, 1)}
					BackgroundColor3={UICONSTS.color.custom_color_mid}
					Event={{ MouseButton1Click: () => medicalSitting(!medicalSitting()) }}
				>
					<uicorner CornerRadius={new UDim(0, 4)} />
				</textbutton>
			</frame>

			{/* scrolling item list */}
			<scrollingframe
				Size={new UDim2(1, 0, 1, -44)}
				Position={new UDim2(0, 0, 0, 44)}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				CanvasSize={new UDim2()}
				AutomaticCanvasSize={Enum.AutomaticSize.Y}
				ScrollBarThickness={4}
				ScrollingDirection={Enum.ScrollingDirection.Y}
			>
				<uilistlayout Padding={new UDim(0, 6)} SortOrder={Enum.SortOrder.LayoutOrder} />
				{items.map((item, i) => (
					<textbutton
						key={`MedItem_${item.name}`}
						// name={item.name}
						LayoutOrder={i}
						Size={new UDim2(1, -6, 0, 56)}
						Text={item.amount !== undefined ? `${item.name}  x${item.amount}` : item.name}
						TextColor3={new Color3(1, 1, 1)}
						BackgroundColor3={UICONSTS.color.custom_color_mid}
						AutoButtonColor={false}
					>
						<uicorner CornerRadius={new UDim(0, 4)} />
					</textbutton>
				))}
			</scrollingframe>
		</frame>
	);
}
