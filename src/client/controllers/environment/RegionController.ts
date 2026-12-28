// src/client/controllers/RegionController.ts
import { Controller, OnStart } from "@flamework/core";
import { Lighting, TweenService, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network"; // change to wherever your client remotes are
import { DEFAULT_REGION, LIGHTING_REGIONS } from "shared/data/settings/lightingRegions";
import { getSetting, onSettingChanged } from "shared/data/settings/serverSettings";

const TRANSITION = new TweenInfo(1);

@Controller({})
export class RegionController implements OnStart {
	private region?: string;
	private colorCorrection!: ColorCorrectionEffect;
	private depthOfField!: DepthOfFieldEffect;

	onStart(): void {
		this.colorCorrection = new Instance("ColorCorrectionEffect");
		this.colorCorrection.Name = "RegionColorCorrection";
		this.colorCorrection.Parent = Lighting;

		this.depthOfField = new Instance("DepthOfFieldEffect");
		this.depthOfField.Name = "RegionDepthOfField";
		this.depthOfField.Enabled = false;
		this.depthOfField.Parent = Lighting;

		RemoteEvents.regionChanged.connect((region) => {
			this.region = region;
			this.apply();
		});
		onSettingChanged("timeOfDay", () => task.defer(() => this.apply()));

		this.apply();
		RemoteEvents.requestRegionSync.fire();
	}

	private apply() {
		const settings = this.region !== undefined ? LIGHTING_REGIONS[this.region] : undefined;

		// default first, then whatever the region overrides
		const lighting = {
			ClockTime: getSetting("timeOfDay"),
			...DEFAULT_REGION.Lighting,
			...settings?.Lighting,
		};
		const color = { ...DEFAULT_REGION.ColorCorrection, ...settings?.ColorCorrection };
		const depth = { ...DEFAULT_REGION.DepthOfField, ...settings?.DepthOfField };
		const terrain = { ...DEFAULT_REGION.Terrain, ...settings?.Terrain };

		// set the on/off values right away, then take them out of the tween goals
		if (lighting.GlobalShadows !== undefined) Lighting.GlobalShadows = lighting.GlobalShadows;
		if (color.Enabled !== undefined) this.colorCorrection.Enabled = color.Enabled;
		if (depth.Enabled !== undefined) this.depthOfField.Enabled = depth.Enabled;
		lighting.GlobalShadows = undefined;
		color.Enabled = undefined;
		depth.Enabled = undefined;

		TweenService.Create(Lighting, TRANSITION, lighting).Play();
		TweenService.Create(this.colorCorrection, TRANSITION, color).Play();
		TweenService.Create(this.depthOfField, TRANSITION, depth).Play();
		TweenService.Create(Workspace.Terrain, TRANSITION, terrain).Play();
	}
}
