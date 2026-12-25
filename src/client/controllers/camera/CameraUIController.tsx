// src/client/controllers/CameraUIController.tsx
import { Controller, OnStart } from "@flamework/core";
import Make from "@rbxts/make";
import React from "@rbxts/react";
import ReactRoblox from "@rbxts/react-roblox";
import { Players } from "@rbxts/services";
import { CameraFeed } from "client/ui/camera/CameraFeed";

@Controller({})
export class CameraUIController implements OnStart {
	onStart(): void {
		const root = Make("ScreenGui", {
			Name: "CameraRoot",
			ResetOnSpawn: false,
			IgnoreGuiInset: true,
			DisplayOrder: 20,
			Parent: Players.LocalPlayer.WaitForChild("PlayerGui"),
		});
		ReactRoblox.createRoot(root).render(<CameraFeed />);
	}
}
