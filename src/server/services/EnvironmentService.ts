// src/server/services/EcsService.ts
import { Service, OnStart } from "@flamework/core";
import { Workspace } from "@rbxts/services";
import { RemoteEvents } from "server/network";

@Service({})
export class EnvironmentService implements OnStart {
	onStart(): void {
		RemoteEvents.requestSitUnsit.connect((player, seat) => {
			const character = player.Character;
			const humanoid = character?.FindFirstChildOfClass("Humanoid");
			const rootPart = character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
			if (!humanoid || !rootPart) return;

			// Unsit if currently seated
			if (humanoid.Sit) {
				// print("server - seated");
				const currentSeat = humanoid.SeatPart;
				humanoid.Sit = false;

				const seatWeld = currentSeat?.FindFirstChild("SeatWeld") as Weld | undefined;
				seatWeld?.Destroy();

				if (currentSeat?.IsA("Seat")) {
					currentSeat.Disabled = true;
					task.delay(0.5, () => {
						if (currentSeat.Parent) {
							currentSeat.Disabled = false;
						}
					});
				}
				return;
			}
			// print("server - unseated");

			// Sit if valid Seat is passed and within reasonable reach
			if (!seat || !seat.IsA("Seat") || !seat.Parent) return;
			if (seat.Occupant) return;

			const distance = rootPart.Position.sub(seat.Position).Magnitude;
			if (distance > 12) return;

			seat.Disabled = false;
			seat.Sit(humanoid);
		});
	}
}
