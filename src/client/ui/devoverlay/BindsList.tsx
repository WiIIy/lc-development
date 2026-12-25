import { Element } from "@rbxts/react";
import React from "@rbxts/react";

// eslint-disable-next-line prettier/prettier
const every_bind_ever: string[] = [
	"Tab - Inventory",
	"Lmb - Use left/Fire/Light",
	"Rmb - Use Right/Aim/Heavy",
	"R - Parry/Insert Bullet",
	"E - Interact",
	"Q - Shove",
	"G - Drop Item",
	"X - Mag out",
	"C - Mag in",
	"T - Throw",
	"Y - Medical Menu",
	"Y (hold) - Ally Medical Menu",
	"V - Switch arms",
	"B - Yell",
	"Space - Dash",
	"Shift - Sprint",
	"Ctrl - Crouch",
	"P  - Third Person",
	"0 - KillBind",
	"Z - Mark",

	"K - Chat Commands",
	// "M   - GameMenu",
	// "C   - Commands",
	// "G   - Grenade",
	// "I   - View Actions",
	// "N   - Accesory",
	// "T   - Get Tracks",
	// "~   - Debug Menu",

	// "J   - Dossier Menu",
	// "L   - Loadout Selector",
];

export function BindsList(props: { visible: boolean }): Element {
	return (
		<frame
			Visible={props.visible}
			BackgroundTransparency={0.1}
			Size={UDim2.fromScale(1, 0)}
			BackgroundColor3={new Color3(1, 1, 1)}
			AutomaticSize={"Y"}
			Position={UDim2.fromScale(0.5,0.5)}
			AnchorPoint={new Vector2(0.5, 0.5)}
		>
			<uilistlayout HorizontalAlignment={"Center"} SortOrder={"LayoutOrder"} />
			{every_bind_ever.map((bind) => (
				<Label key={bind} text={bind} />
			))}
		</frame>
	);
}

export function Label(props: { text: string }): Element {
	return (
		<textlabel Text={props.text} Size={new UDim2(1, 0, 0, 10)} TextXAlignment={"Left"} BackgroundTransparency={1} />
	);
}
