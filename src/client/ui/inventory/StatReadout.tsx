import React, { Element } from "@rbxts/react";
import { useAtom } from "@rbxts/react-charm";
import { speedAtom, saturationAtom, healthRegenAtom } from "client/clientAtoms";

const fmt = (n: number) => tostring(math.round(n * 10) / 10);

function StatText(props: { text: string; color: Color3; order: number }): Element {
	return (
		<textlabel
			LayoutOrder={props.order}
			Text={props.text}
			TextColor3={props.color}
			TextStrokeTransparency={0.3}
			TextSize={9}
			TextXAlignment={"Left"}
			RichText={true}
			BackgroundTransparency={1}
			Size={new UDim2(1, 0, 0, 16)}
		/>
	);
}

export function StatReadout(props: { position: UDim2 }): Element {
	const speed = useAtom(speedAtom);
	const saturation = useAtom(saturationAtom);
	const healthRegen = useAtom(healthRegenAtom);

	return (
		<frame
			BackgroundTransparency={1}
			AnchorPoint={new Vector2(1, 1)}
			Position={props.position}
			Size={UDim2.fromScale(0.1, 0.1)}
		>
			<uilistlayout FillDirection={"Vertical"} SortOrder={"LayoutOrder"} VerticalAlignment={"Bottom"} />
			<StatText
				order={1}
				text={`${fmt(healthRegen)} hp/s  <br/> ${fmt(saturation)} sat`}
				color={new Color3(1, 0.9, 0.2)}
			/>
			<StatText order={2} text={`${fmt(speed)} stud/s`} color={new Color3(1, 1, 1)} />
		</frame>
	);
}