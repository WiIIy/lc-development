import { Service, OnStart } from "@flamework/core";
import { RemoteEvents } from "server/network";
import { ServerContext } from "shared/ServerContext";
import { CLIENT_SETTING_DEFAULTS, SETTING_ATTR } from "shared/data/settings/clientSettings";
import { InventoryService } from "./InventoryService";

const isHex = (s: unknown): s is string => typeIs(s, "string") && s.match("^%x%x%x%x%x%x$")[0] !== undefined;

@Service({})
export class ClientSettingsService implements OnStart {
	constructor(private readonly inventoryService: InventoryService){}
	onStart() {
		this.inventoryService.registerProfileLoadedListener((player, profile) => {
			this.publish(player, profile.Data.ClientSettings ?? CLIENT_SETTING_DEFAULTS);
		});

		RemoteEvents.requestSetClientSettings.connect((player, req) => {
			const profile = ServerContext.InventoryService?.getProfile(player);
			if (!profile || !typeIs(req, "table")) return;
			const cur = profile.Data.ClientSettings;
			if (req.medicalIntervention === "ask" || req.medicalIntervention === "given")
				cur.medicalIntervention = req.medicalIntervention;
			if (isHex(req.highlightColor)) cur.highlightColor = req.highlightColor.upper();
			if (req.referredTo === "male" || req.referredTo === "female" || req.referredTo === "ambiguous")
				cur.referredTo = req.referredTo;
			this.publish(player, cur);
		});
	}

	// attributes replicate to every client, so the Mark skill and the intervention service read them without remotes
	private publish(player: Player, s: ClientSettingsData) {
		player.SetAttribute(SETTING_ATTR.medicalIntervention, s.medicalIntervention);
		player.SetAttribute(SETTING_ATTR.highlightColor, s.highlightColor);
		player.SetAttribute(SETTING_ATTR.referredTo, s.referredTo);
	}
}
