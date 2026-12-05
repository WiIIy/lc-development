import { Element } from "@rbxts/react";
import React from "@rbxts/react";

// eslint-disable-next-line prettier/prettier
const every_bind_ever: string[] = [
	"Tab - Inventory",
	"Lmb - Light/Fire/Throw",
	"Rmb - Heavy/Aim/Throwmode",
	"R - Parry/Reload",
	"E - Interact",
	"Q - Shove",
	"G - Drop",
	"X - Mag out",
	"V - Switch arms",
	"Space - Dash",
	"Shift - Sprint",
	"Ctrl - Crouch",
	"Backspace - Drop Item",
	"P  - Third Person",
	"0 - KillBind",
	"Z - Mark",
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

export function BindsList(): Element {
	return (
		<frame
			BackgroundTransparency={0.1}
			Position={UDim2.fromScale(0.8)}
			Size={UDim2.fromScale(0.15, 0)}
			BackgroundColor3={new Color3(1, 1, 1)}
			AutomaticSize={"Y"}
		>
			<uilistlayout HorizontalAlignment={"Center"} />
			{every_bind_ever.map((bind) => (
				<Label text={bind} />
			))}
		</frame>
	);
}

export function Label(props: { text: string }): Element {
	return (
		<textlabel Text={props.text} Size={new UDim2(1, 0, 0, 10)} TextXAlignment={"Left"} BackgroundTransparency={1} />
	);
}
