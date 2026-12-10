import React, { useEffect, useState } from "@rbxts/react";
import { Players, UserInputService } from "@rbxts/services";
import { ADMIN_ATTRIBUTE, COMMANDS } from "shared/data/commands";

export function CmdList(): React.Element {
	const player = Players.LocalPlayer;
	const [visible, setVisible] = useState(false);
	const [isAdmin, setIsAdmin] = useState(player.GetAttribute(ADMIN_ATTRIBUTE) === true);

	useEffect(() => {
		const input = UserInputService.InputBegan.Connect((inp, processed) => {
			if (!processed && inp.KeyCode === Enum.KeyCode.C) setVisible((v) => !v);
		});
		const read = () => setIsAdmin(player.GetAttribute(ADMIN_ATTRIBUTE) === true);
		const changed = player.GetAttributeChangedSignal(ADMIN_ATTRIBUTE).Connect(read);
		read();
		return () => {
			input.Disconnect();
			changed.Disconnect();
		};
	}, []);

	const lines: string[] = [];
	for (const command of COMMANDS) {
		if (command.admin && !isAdmin) continue;
		for (const line of command.syntax) lines.push(line);
		if (isAdmin) for (const line of command.adminSyntax ?? []) lines.push(line);
	}

	return (
		<scrollingframe
			Visible={visible}
			BackgroundTransparency={0.1}
			BackgroundColor3={new Color3(1, 1, 1)}
			Position={UDim2.fromScale(0.2, 0.1)}
			Size={UDim2.fromScale(0.4, 0.4)}
			CanvasSize={new UDim2()}
			AutomaticCanvasSize={"Y"}
			ScrollingDirection={"Y"}
		>
			<uilistlayout SortOrder={"LayoutOrder"} Padding={new UDim(0, 1)} />
			{lines.map((line, i) => (
				<textlabel
					key={line}
					LayoutOrder={i}
					Text={line}
					Size={new UDim2(1, -12, 0, 0)}
					AutomaticSize={"Y"}
					BackgroundTransparency={1}
					TextWrapped={true}
					TextXAlignment={"Left"}
					TextSize={9}
					// Font={Enum.Font.Code}
				/>
			))}
		</scrollingframe>
	);
}
