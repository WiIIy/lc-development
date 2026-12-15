type Action = ValueOf<typeof import("../../data/profile/defaultKeybinds").Action>;

type LoadoutMode =
	| "Single"
	| "Crutch"
	| "FistsGun"
	| "GunMelee"
	| "MeleeMelee"
	| "GunGun"
	| "UtilFists"
	| "UtilMelee"
	| "UtilGun"
	| "UtilUtil";

type OffhandRole = "None" | "Crutch" | "Akimbo";

type Kind = "Gun" | "Melee" | "Other";

type ActionStateContext = {
	isAiming: boolean;
	isDroneFocused: boolean;
	isDroneDeployed: boolean; // Added for Drone context
	isThrowMode: boolean; // Added for Throwing context
	loadoutMode: LoadoutMode;
	gunHand?: Hand;
	magManual?: boolean;
	leftItem?: string;
	rightItem?: string;
	isMagOut?: boolean; // anyMagOut()
	// magManual?: boolean;
};

type ItemActionDefinition = {
	trigger: ActionTrigger;
	description: string;
	condition?: (context: ActionStateContext) => boolean;
};

type ActionTrigger = { type: "Action"; action: Action } | { type: "Raw"; key: string };
