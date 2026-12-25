// src/client/controllers/medical/BloodVisionController.ts
// Local-only grayscale from blood loss. Event driven: it only runs when the blood volume changes.
import { Controller, OnStart } from "@flamework/core";
import { subscribe } from "@rbxts/charm";
import { Lighting, TweenService } from "@rbxts/services";
import { bloodVolumeAtom } from "client/clientAtoms";
import { BLOOD_VOLUME_MIN } from "shared/data/medical/medicalDefaults";

const GRAY_START = 4.5; // liters where color starts to drain
const FADE = new TweenInfo(0.5, Enum.EasingStyle.Linear); // matches BLOOD_DRAIN_TICK

@Controller({})
export class BloodVisionController implements OnStart {
	onStart() {
		const effect = new Instance("ColorCorrectionEffect");
		effect.Name = "BloodLossColor";
		effect.Parent = Lighting;

		const apply = (volume: number) => {
			// 0 at GRAY_START, -1 (full gray) at BLOOD_VOLUME_MIN
			const loss = math.clamp((GRAY_START - volume) / (GRAY_START - BLOOD_VOLUME_MIN), 0, 1);
			TweenService.Create(effect, FADE, { Saturation: -loss }).Play();
		};

		subscribe(bloodVolumeAtom, apply);
		apply(bloodVolumeAtom());
	}
}
