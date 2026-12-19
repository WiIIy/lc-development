//src/shared/definitions/players/profile/profileData.d.ts
type ProfileData = {
	Scrips: number;
	Items: ItemData[]; // The consolidated, single list of ALL inventory slots (Hotbar + Backpack)
	currentSlot: string;
	Ammo: Record<string, number>;

	dossiers: DossierData[];
	equippedDossier: DossierData;

	recycledDossierIDs: string[];

	TotalPlaytime: number; // seconds

	Deaths: DeathStats;
	Chips: Record<string, number>;

	ClientSettings: ClientSettingsData;
};

type MedicalIntervention = "ask" | "given";
type ReferredTo = "male" | "female" | "ambiguous";

type ClientSettingsData = {
	medicalIntervention: MedicalIntervention;
	highlightColor: string; // hex "RRGGBB", stored as a string because DataStore can't hold Color3
	referredTo: ReferredTo;
};

type DeathStats = { total: number; keybind: number; causes: Record<string, number> };

type SyncListener = (player: Player, profile: import("@rbxts/profile-store").Profile<ProfileData>) => void;
