//src/client/ui/stories/PlayerList.story.tsx
import React from "@rbxts/react";
import { ReflexProvider } from "@rbxts/react-reflex";
import ReactRoblox from "@rbxts/react-roblox";
import { GameRouter } from "../GameRouter";
import { PlayerList } from "../inventory/PlayerList";

export = (frame: Frame) => {
	const root = ReactRoblox.createRoot(frame);
	root.render(
		<ReflexProvider producer={GameRouter.gameProducer}>
			<PlayerList previewMode={true}/>
		</ReflexProvider>,
	);

	return () => {
		root.unmount();
	};
};
