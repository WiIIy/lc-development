//src/client/ui/devoverlay/Commands.tsx (currently bound to show on pressing K)
import React, { useEffect, useState } from "@rbxts/react";
import { Players, UserInputService } from "@rbxts/services";
import { ADMIN_ATTRIBUTE, COMMANDS } from "shared/data/commands";

const GROUP_SIZE = 7;

export function CmdList(): React.Element {
	const player = Players.LocalPlayer;
	const [visible, setVisible] = useState(false);
	const [isAdmin, setIsAdmin] = useState(player.GetAttribute(ADMIN_ATTRIBUTE) === true);

	useEffect(() => {
		const input = UserInputService.InputBegan.Connect((inp, processed) => {
			if (!processed && inp.KeyCode === Enum.KeyCode.K) setVisible((v) => !v);
		});
		const read = () => setIsAdmin(player.GetAttribute(ADMIN_ATTRIBUTE) === true);
		const changed = player.GetAttributeChangedSignal(ADMIN_ATTRIBUTE).Connect(read);
		read();
		return () => {
			input.Disconnect();
			changed.Disconnect();
		};
	}, []);

	const lines = ["Add -h to a command for details, ex: /tp -h"];
	let count = 0;
	for (const command of COMMANDS) {
		if (command.admin && !isAdmin) continue;
		if (count % GROUP_SIZE === 0) lines.push(""); // blank line between groups
		count++;
		const summary = isAdmin ? (command.adminSummary ?? command.summary) : command.summary;
		lines.push(`${count}. ${summary}`);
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
			<uipadding PaddingLeft={new UDim(0, 6)} PaddingTop={new UDim(0, 6)} PaddingBottom={new UDim(0, 6)} />
			<textlabel
				Text={lines.join("\n")}
				Size={new UDim2(1, -12, 0, 0)}
				AutomaticSize={"Y"}
				BackgroundTransparency={1}
				TextWrapped={true}
				TextXAlignment={"Left"}
				TextYAlignment={"Top"}
				TextSize={9}
				// Font={Enum.Font.Code}
			/>
		</scrollingframe>
	);
}