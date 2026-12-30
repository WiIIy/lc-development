// src/shared/data/settings/lightingRegions.ts
const rgb = (r: number, g: number, b: number) => Color3.fromRGB(r, g, b);

export interface LightingProps {
	Ambient: Color3;
	OutdoorAmbient: Color3;
	Brightness: number;
	ColorShift_Bottom: Color3;
	ColorShift_Top: Color3;
	EnvironmentDiffuseScale: number;
	EnvironmentSpecularScale: number;
	GlobalShadows: boolean;
	/** hours, 14.5 = 14:30. Leave out to follow the server's timeOfDay setting */
	ClockTime: number;
}

export interface ColorCorrectionProps {
	Enabled: boolean;
	Brightness: number;
	Contrast: number;
	Saturation: number;
	TintColor: Color3;
}

export interface DepthOfFieldProps {
	Enabled: boolean;
	FarIntensity: number;
	FocusDistance: number;
	InFocusRadius: number;
	NearIntensity: number;
}

export interface TerrainProps {
	WaterColor: Color3;
	WaterReflectance: number;
	WaterTransparency: number;
	WaterWaveSize: number;
	WaterWaveSpeed: number;
}

/** everything is optional: missing values come from DEFAULT_REGION */
export interface RegionSettings {
	Lighting?: Partial<LightingProps>;
	ColorCorrection?: Partial<ColorCorrectionProps>;
	DepthOfField?: Partial<DepthOfFieldProps>;
	Terrain?: Partial<TerrainProps>;
}

/** used whenever a player is not in any region */
export const DEFAULT_REGION: Required<RegionSettings> = {
	Lighting: {
		Ambient: rgb(70, 70, 70),
		OutdoorAmbient: rgb(70, 70, 70),
		Brightness: 3,
		ColorShift_Bottom: rgb(0, 0, 0),
		ColorShift_Top: rgb(0, 0, 0),
		EnvironmentDiffuseScale: 1,
		EnvironmentSpecularScale: 1,
		GlobalShadows: true,
	},
	// neutral values: looks the same as having no ColorCorrection, and lets it fade in and out
	ColorCorrection: {
		Enabled: true,
		Brightness: 0,
		Contrast: 0,
		Saturation: 0,
		TintColor: rgb(255, 255, 255),
	},
	DepthOfField: {
		Enabled: false,
		FarIntensity: 0.1,
		FocusDistance: 0.05,
		InFocusRadius: 30,
		NearIntensity: 0.75,
	},
	Terrain: {
		WaterColor: rgb(12, 84, 92),
		WaterReflectance: 1,
		WaterTransparency: 0.3,
		WaterWaveSize: 0.15,
		WaterWaveSpeed: 10,
	},
};

/** key = name of the BasePart(s) in Workspace.Regions */
export const LIGHTING_REGIONS: Record<string, RegionSettings> = {
	Sewer: {
		Lighting: {
			Ambient: rgb(39, 54, 40),
			OutdoorAmbient: rgb(69, 74, 55),
			Brightness: 1.91,
			ColorShift_Bottom: rgb(12, 21, 54),
			ColorShift_Top: rgb(0, 0, 0),
			ClockTime: 14.5,
		},
		ColorCorrection: {
			Brightness: 0.01,
			Contrast: 0.1,
			Saturation: 0,
			TintColor: rgb(255, 255, 255),
		},
		Terrain: {
			WaterColor: rgb(53, 57, 39),
			WaterReflectance: 0,
			WaterTransparency: 0.3,
			WaterWaveSize: 0.05,
			WaterWaveSpeed: 10,
		},
	},

	Lab: {
		Lighting: {
			ClockTime: 20.5,
		},
	},
};
