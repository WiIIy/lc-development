import { Controller, OnRender, OnStart } from "@flamework/core";
import { Players, Workspace } from "@rbxts/services";
import { Weather, getSetting, onSettingChanged } from "shared/data/settings/serverSettings";

interface EmitterPreset {
	rate: number;
	speed: number;
	size: number;
	lifetime: number;
}

// only weathers that precipitate. Tweak freely; set Texture on the emitter for nicer visuals
const EMITTERS: Partial<Record<Weather, EmitterPreset>> = {
	rainy: { rate: 250, speed: 70, size: 0.15, lifetime: 0.9 },
	stormy: { rate: 500, speed: 90, size: 0.18, lifetime: 0.8 },
	snowy: { rate: 120, speed: 10, size: 0.25, lifetime: 5 },
};

const HEIGHT = 25; // studs above the camera
const COVER_CHECK_INTERVAL = 0.25;

@Controller({})
export class WeatherController implements OnStart, OnRender {
	private readonly part = new Instance("Part");
	private readonly emitter = new Instance("ParticleEmitter");
	private weather: Weather = "sunny";
	private covered = false;
	private sinceCheck = 0;

	onStart(): void {
		this.part.Name = "WeatherEmitter";
		this.part.Anchored = true;
		this.part.CanCollide = false;
		this.part.CanQuery = false;
		this.part.CanTouch = false;
		this.part.Transparency = 1;
		this.part.Size = new Vector3(40, 1, 40);
		this.part.Parent = Workspace;

		this.emitter.EmissionDirection = Enum.NormalId.Bottom;
		this.emitter.Orientation = Enum.ParticleOrientation.VelocityParallel;
		this.emitter.Enabled = false;
		this.emitter.Parent = this.part;

		this.setWeather(getSetting("weather"));
		onSettingChanged("weather", (w) => this.setWeather(w));
	}

	private setWeather(weather: Weather) {
		this.weather = weather;
		const preset = EMITTERS[weather];
		if (preset !== undefined) {
			this.emitter.Rate = preset.rate;
			this.emitter.Speed = new NumberRange(preset.speed);
			this.emitter.Size = new NumberSequence(preset.size);
			this.emitter.Lifetime = new NumberRange(preset.lifetime);
		}
		this.refresh();
	}

	private refresh() {
		this.emitter.Enabled = EMITTERS[this.weather] !== undefined && !this.covered;
	}

	onRender(dt: number): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		this.part.Position = camera.CFrame.Position.add(new Vector3(0, HEIGHT, 0));

		this.sinceCheck += dt;
		if (this.sinceCheck < COVER_CHECK_INTERVAL) return;
		this.sinceCheck = 0;

		// roof check: anything solid above the head means we're indoors
		const head = Players.LocalPlayer.Character?.FindFirstChild("Head");
		if (head === undefined || !head.IsA("BasePart")) return;
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = [Players.LocalPlayer.Character!, this.part];
		params.RespectCanCollide = true;
		const covered = Workspace.Raycast(head.Position, new Vector3(0, 120, 0), params) !== undefined;
		if (covered !== this.covered) {
			this.covered = covered;
			this.refresh();
		}
	}
}
