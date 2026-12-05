// src/server/services/EcsService.ts
import { Service, OnStart } from "@flamework/core";
import { Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";

@Service({})
export class EnvironmentService implements OnStart {
	onStart(): void {
		const disableSeat = (inst: Instance) => {
        if (inst.IsA("Seat")) inst.Disabled = true;
    };

    for (const inst of Workspace.GetDescendants()) disableSeat(inst);
    Workspace.DescendantAdded.Connect(disableSeat);
	
		RemoteEvents.requestSitUnsit.connect((player, seat) => {
			const character = player.Character;
			const humanoid = character?.FindFirstChildOfClass("Humanoid");
			const rootPart = character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
			if (!humanoid || !rootPart) return;

			// Unsit request (no seat sent) or already seated
			if (!seat) {
				if (humanoid.SeatPart) {
					humanoid.Sit = false; // Roblox removes the SeatWeld itself
				}
				return;
			}

			// Sit request
			if (humanoid.SeatPart) return; // already seated, ignore
			if (!seat.IsA("Seat") || !seat.Parent) return;
			if (seat.Occupant) return;
			if (rootPart.Position.sub(seat.Position).Magnitude > 12) return;

			seat.Disabled = false;
			seat.Sit(humanoid);
		});
	}
}
