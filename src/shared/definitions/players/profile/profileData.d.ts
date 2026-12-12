//src/shared/definitions/players/profile/profileData.ts
type ProfileData = {
	Scrips: number;
	Items: ItemData[]; // The consolidated, single list of ALL inventory slots (Hotbar + Backpack)
	currentSlot: string;

	dossiers: DossierData[];
	equippedDossier: DossierData;

	recycledDossierIDs: string[];

	TotalPlaytime: number; // seconds

	Deaths: DeathStats;
};

type DeathStats = { total: number; keybind: number; causes: Record<string, number> };

type SyncListener = (player: Player, profile: import("@rbxts/profile-store").Profile<ProfileData>) => void;
