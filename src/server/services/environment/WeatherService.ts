import { Service, OnStart } from "@flamework/core";
import { Lighting, TweenService, Workspace } from "@rbxts/services";
import { Weather, getSetting, onSettingChanged } from "shared/data/settings/serverSettings";

interface LightingPreset {
	brightness: number;
	fogEnd: number;
	fogColor: Color3;
	density: number; // Atmosphere
	haze: number;
	cloudCover: number; // Terrain Clouds
}

const TRANSITION = 5; // seconds

const PRESETS: Record<Weather, LightingPreset> = {
	sunny: { brightness: 3, fogEnd: 5000, fogColor: Color3.fromRGB(200, 215, 230), density: 0.25, haze: 0, cloudCover: 0.3 },
	rainy: { brightness: 1.5, fogEnd: 900, fogColor: Color3.fromRGB(120, 130, 140), density: 0.45, haze: 1.5, cloudCover: 0.85 },
	stormy: { brightness: 0.8, fogEnd: 500, fogColor: Color3.fromRGB(70, 75, 85), density: 0.55, haze: 2.5, cloudCover: 1 },
	snowy: { brightness: 2, fogEnd: 700, fogColor: Color3.fromRGB(220, 225, 235), density: 0.5, haze: 2, cloudCover: 0.8 },
};

@Service({})
export class WeatherService implements OnStart {
	/** one callback per weather. Put extra work here: sounds, thunder, wind, gameplay effects... */
	private readonly callbacks: Record<Weather, () => void> = {
		sunny: () => this.applyPreset(PRESETS.sunny),
		rainy: () => this.applyPreset(PRESETS.rainy),
		stormy: () => {
			this.applyPreset(PRESETS.stormy);
			// TODO: lightning flashes / thunder
		},
		snowy: () => this.applyPreset(PRESETS.snowy),
	};

	onStart(): void {
		onSettingChanged("weather", (weather) => this.callbacks[weather]());
		this.callbacks[getSetting("weather")]();
	}

	private applyPreset(preset: LightingPreset) {
		const info = new TweenInfo(TRANSITION);
		TweenService.Create(Lighting, info, {
			Brightness: preset.brightness,
			FogEnd: preset.fogEnd,
			FogColor: preset.fogColor,
		}).Play();

		let atmosphere = Lighting.FindFirstChildOfClass("Atmosphere");
		if (atmosphere === undefined) {
			atmosphere = new Instance("Atmosphere");
			atmosphere.Parent = Lighting;
		}
		TweenService.Create(atmosphere, info, { Density: preset.density, Haze: preset.haze }).Play();

		const clouds = Workspace.Terrain.FindFirstChildOfClass("Clouds");
		if (clouds !== undefined) TweenService.Create(clouds, info, { Cover: preset.cloudCover }).Play();
	}
}
