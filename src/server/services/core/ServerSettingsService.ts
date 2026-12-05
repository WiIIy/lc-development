// src/server/services/ServerSettingsService.ts
import { Service, OnStart } from "@flamework/core";
import { Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";

@Service({})
export class ServerSettingsService implements OnStart {
	onStart(): void {}
}
