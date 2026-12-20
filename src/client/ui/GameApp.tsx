//src/client/ui/GameApp.tsx
import React, { Element } from "@rbxts/react";
import { Inventory } from "./inventory/Inventory";
import { ItemStatDisplay } from "./inventory/ItemStatDisplay";
import { DialogueOverlay } from "./dialogue/DialogueOverlay";
import { PlayerStats } from "./playerstats/PlayerStats";
import { Monologue } from "./monologue/Monologue";
import { Crosshair } from "./inventory/Crosshair";
import { Antler } from "./antler/Antler";
import { useMedicalView } from "./hooks/useMedicalView";
import { medicalViewActive } from "client/clientAtoms";
import { useAtomValue } from "./hooks/useAtomValue";
import { MedicalMenu } from "./medical/MedicalMenu";
import { RightColumn } from "./rightcolumn/RightColumn";
import { AssistantSubtitle } from "./assistant/AssistantSubtitle";
import { InterventionPrompt } from "./medical/InverventionPrompt";
import { InterventionHint } from "./medical/InterventionHint";
import { InterventionStatus } from "./medical/InterventionStatus";

interface GameAppProps {
	previewMode?: boolean;
}

export function GameApp({ previewMode = false }: GameAppProps): Element {
	const medical = useAtomValue(medicalViewActive); 

	return (
		<frame
			key="GameApp"
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			Position={UDim2.fromScale(0.5, 0.5)}
			AnchorPoint={new Vector2(0.5, 0.5)}
		>
			{!medical && <Inventory previewMode={previewMode} />}
			{!medical && <PlayerStats previewMode={previewMode} />}
			<Monologue />
			<AssistantSubtitle />

			<RightColumn />
			<InterventionPrompt />
			{!medical && <InterventionStatus />}
			{/* {!medical && <InterventionHint />} */}

			{!medical && <Crosshair />}
			{medical && <MedicalMenu />}
			{/* <ItemStatDisplay /> */}
			{/* <DialogueOverlay /> */}
			{/* <Antler /> */}

			{/* <PlayerStats previewMode={previewMode} />
			<Monologue />
			<Crosshair /> */}
		</frame>
	);
}
