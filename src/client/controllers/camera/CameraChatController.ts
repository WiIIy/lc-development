// src/client/controllers/CameraChatController.ts
import { Controller, OnStart } from "@flamework/core";
import { Players, TextChatService, Workspace } from "@rbxts/services";
import { CAMERA_CHAT_RANGE, CAMERA_FOLDER, viewedCameraOf } from "shared/data/camera/cameraData";

@Controller({})
export class CameraChatController implements OnStart {
	onStart(): void {
		const senderCamera = (message: TextChatMessage) => {
			const source = message.TextSource;
			const player = source ? Players.GetPlayerByUserId(source.UserId) : undefined;
			return player ? viewedCameraOf(player) : undefined;
		};

		// speak from the camera part
		TextChatService.MessageReceived.Connect((message) => {
			if (message.Status !== Enum.TextChatMessageStatus.Success) return;
			const part = senderCamera(message);
			if (part === undefined) return;
			const listener = Workspace.CurrentCamera!.CFrame.Position;
			if (listener.sub(part.Position).Magnitude > CAMERA_CHAT_RANGE) return;
			TextChatService.DisplayBubble(part, `[Camera]: ${message.Text}`);
		});

		// hide the normal bubble over the speaker's character, so it doesn't give them away
		TextChatService.OnBubbleAdded = (message, adornee) => {
			const folder = Workspace.FindFirstChild(CAMERA_FOLDER);
			if (adornee && folder && adornee.IsDescendantOf(folder)) return undefined;
			if (senderCamera(message) === undefined) return undefined;

			const hidden = new Instance("BubbleChatMessageProperties");
			hidden.Text = " ";
			hidden.BackgroundTransparency = 1;
			hidden.TailVisible = false;
			return hidden;
		};

		// name in the chat window
		TextChatService.OnIncomingMessage = (message) => {
			if (senderCamera(message) === undefined) return undefined;
			const props = new Instance("TextChatMessageProperties");
			props.PrefixText = "[Camera]:";
			return props;
		};
	}
}
