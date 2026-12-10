// src/client/controllers/SystemMessageController.ts
import { Controller, OnStart } from "@flamework/core";
import { TextChatService } from "@rbxts/services";
import { RemoteEvents } from "client/network";

@Controller({})
export class SystemMessageController implements OnStart {
	onStart(): void {
		RemoteEvents.systemMessage.connect((text) => {
			const channels = TextChatService.WaitForChild("TextChannels");
			const general = channels.WaitForChild("RBXGeneral") as TextChannel;
			general.DisplaySystemMessage(`[SYSTEM] ${text}`);
		});
	}
}
