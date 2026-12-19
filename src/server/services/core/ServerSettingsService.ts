//src/server/services/core/ServerSettingsService.ts
import { Service, OnStart } from "@flamework/core";
import { Entity } from "@rbxts/jecs";
import { Lighting, ReplicatedStorage, RunService, Workspace } from "@rbxts/services";
import Components from "shared/components";
import world from "shared/world";
import {
	BooleanSettingKey,
	DIFFICULTIES,
	Difficulty,
	SETTING_DEFAULTS,
	ServerSettings,
	SettingKey,
	WEATHERS,
	getSetting,
	onSettingChanged,
} from "shared/data/settings/serverSettings";

const ON_COLOR = Color3.fromRGB(5, 97, 36);
const OFF_COLOR = Color3.fromRGB(111, 36, 37);
const NEUTRAL_COLOR = Color3.fromRGB(70, 70, 80);

/** the clickable part for each boolean setting. Its own TextLabel shows the value */
const TOGGLES: { key: BooleanSettingKey; part: string }[] = [
	{ key: "friendlyFire", part: "FriendlyFireBool" },
	{ key: "playerGriefing", part: "PlayerGriefingBool" },
	{ key: "malpractice", part: "MalpracticeBool" },
	{ key: "keepInventory", part: "KeepInventoryBool" },
	{ key: "gravestones", part: "GravestonesBool" },
];

const TIME_PRESETS: { name: string; hours: number }[] = [
	{ name: "Dawn", hours: 6 },
	{ name: "Noon", hours: 12 },
	{ name: "Afternoon", hours: 15 },
	{ name: "Evening", hours: 18 },
	{ name: "Midnight", hours: 0 },
];

const capitalize = (s: string) => s.sub(1, 1).upper() + s.sub(2);

@Service({})
export class ServerSettingsService implements OnStart {
	onStart(): void {
		// write defaults once so clients always read real values
		for (const [key, value] of pairs(SETTING_DEFAULTS)) {
			if (ReplicatedStorage.GetAttribute(key) === undefined) ReplicatedStorage.SetAttribute(key, value);
		}

		onSettingChanged("difficulty", (value) => this.applyDifficulty(value));
		onSettingChanged("timeOfDay", (value) => this.applyTimeOfDay(value));
		this.applyTimeOfDay(getSetting("timeOfDay"));

		task.defer(() => this.setupButtons());
	}

	public get<K extends SettingKey>(key: K): ServerSettings[K] {
		return getSetting(key);
	}

	public set<K extends SettingKey>(key: K, value: ServerSettings[K]) {
		ReplicatedStorage.SetAttribute(key, value as unknown as AttributeValue);
	}

	/** TODO: swap for your real admin check (group rank, allowlist...) */
	private canEdit(player: Player): boolean {
		// return RunService.IsStudio() || player.UserId === game.CreatorId;
		return true; //everyone can do this for now
	}

	// ---------- applying settings ----------

	private applyDifficulty(value: Difficulty) {
		const targets: Entity[] = [];
		for (const [e] of world.query(Components.Difficulty)) targets.push(e);
		for (const e of targets) world.set(e, Components.Difficulty, value);
	}

	private applyTimeOfDay(hours: number) {
		Lighting.ClockTime = hours % 24; // moves the sun; tilt its path with Lighting.GeographicLatitude if wanted
	}

	// ---------- buttons ----------

	private setupButtons() {
		const folder = Workspace.WaitForChild("Buttons", 10)?.WaitForChild("serverSettingButtons", 10);
		if (folder === undefined) {
			warn("[ServerSettings] Workspace.Buttons.serverSettingButtons not found, buttons disabled");
			return;
		}

		for (const toggle of TOGGLES) {
			this.bindButton(
				folder,
				toggle.part,
				() => this.set(toggle.key, !getSetting(toggle.key)),
				() => {
					const on = getSetting(toggle.key);
					// print(toggle.key, "to, ", getSetting(toggle.key))
					return [tostring(on), on]; // green when true, red when false
				},
			);
		}

		this.bindButton(
			folder,
			"Easy/Normal/Hard",
			() => {
				const i = DIFFICULTIES.indexOf(getSetting("difficulty"));
				this.set("difficulty", DIFFICULTIES[(i + 1) % DIFFICULTIES.size()]);
			},
			() => [capitalize(getSetting("difficulty")), undefined],
		);

		this.bindButton(
			folder,
			"Sunny/Rainy/Stormy/Snowy",
			() => {
				const i = WEATHERS.indexOf(getSetting("weather"));
				this.set("weather", WEATHERS[(i + 1) % WEATHERS.size()]);
			},
			() => [capitalize(getSetting("weather")), undefined],
		);

		this.bindButton(
			folder,
			"Dawn/Noon/Afternoon/Evening/Midnight",
			() => {
				const current = getSetting("timeOfDay");
				const i = TIME_PRESETS.findIndex((p) => p.hours === current);
				this.set("timeOfDay", TIME_PRESETS[(i + 1) % TIME_PRESETS.size()].hours);
			},
			() => {
				const current = getSetting("timeOfDay");
				const preset = TIME_PRESETS.find((p) => p.hours === current);
				return [preset?.name ?? `${current}h`, undefined];
			},
		);
	}

	private bindButton(
		folder: Instance,
		name: string,
		onClick: () => void,
		render: () => [string, boolean | undefined],
	) {
		const part = folder.FindFirstChild(name);
		if (part === undefined || !part.IsA("BasePart")) {
			warn(`[ServerSettings] missing button part "${name}"`);
			return;
		}
		const label = part.FindFirstChild("SurfaceGui")?.FindFirstChild("Frame")?.FindFirstChild("TextLabel");

		const paint = () => {
			const [text, on] = render();
			if (label !== undefined && label.IsA("TextLabel")) label.Text = text;
			part.Color = on === undefined ? NEUTRAL_COLOR : on ? ON_COLOR : OFF_COLOR;
		};
		paint();
		ReplicatedStorage.AttributeChanged.Connect(paint); // any setting change repaints, so labels never go stale

		const detector = part.FindFirstChildOfClass("ClickDetector");
		if (detector === undefined) {
			warn(`[ServerSettings] "${name}" has no ClickDetector`);
			return;
		}
		detector.MouseClick.Connect((player) => {
			if (this.canEdit(player)) onClick();
		});
	}
}
