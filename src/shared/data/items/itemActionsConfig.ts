//src/shared/data/items/itemActionsConfig.ts
import { Action } from "../profile/defaultKeybinds";
import { ALL_FIREARMS, ALL_MELEE_WEAPONS, ALL_THROWABLES } from "./all";

// --- BASE ACTIONS ---

const magIn = (ctx: ActionStateContext) => !ctx.isMagOut;
const magOut = (ctx: ActionStateContext) => ctx.isMagOut === true;

export const FIREARM_BASE_ACTIONS: ItemActionDefinition[] = [
	{ trigger: { type: "Action", action: Action.FireGun }, description: "Shoot", condition: magIn },
	{ trigger: { type: "Action", action: Action.AimGun }, description: "Aim" },
	{ trigger: { type: "Action", action: Action.Parry }, description: "Parry", condition: magIn },
	{ trigger: { type: "Action", action: Action.TakeoutMagezine }, description: "Mag Out", condition: magIn },

	{ trigger: { type: "Action", action: Action.CockGun }, description: "Mag in", condition: magOut },
	{
		trigger: { type: "Action", action: Action.QuickReload },
		description: "Insert bullet",
		condition: (ctx) => ctx.isMagOut === true && ctx.magManual === true,
	},
];

export const MELEE_BASE_ACTIONS: ItemActionDefinition[] = [
	// Hide standard attacks if the player is currently winding up a throw
	{
		trigger: { type: "Action", action: Action.LightAttack },
		description: "Light Attack",
		condition: (ctx) => !ctx.isThrowMode,
	},
	{
		trigger: { type: "Action", action: Action.HeavyAttack },
		description: "Heavy Attack",
		condition: (ctx) => !ctx.isThrowMode,
	},
];

export const THROWABLE_BASE_ACTIONS: ItemActionDefinition[] = [
	{ trigger: { type: "Raw", key: "T (hold)" }, description: "Throw" },
];

// --- SPECIFIC OVERRIDES & ADDITIONS ---

export const SPECIFIC_ITEM_ACTIONS: Record<string, ItemActionDefinition[]> = {
	Droneremote: [
		{
			trigger: { type: "Action", action: Action.DroneDeployPickUp },
			description: "Deploy Drone",
			condition: (ctx) => !ctx.isDroneDeployed,
		},
		{
			trigger: { type: "Action", action: Action.DroneDeployPickUp },
			description: "Pickup Drone",
			condition: (ctx) => ctx.isDroneDeployed && !ctx.isDroneFocused,
		},
		{
			trigger: { type: "Raw", key: "LMB" },
			description: "Focus Feed",
			condition: (ctx) => ctx.isDroneDeployed && !ctx.isDroneFocused,
		},
		{
			trigger: { type: "Raw", key: "X" },
			description: "Unfocus",
			condition: (ctx) => ctx.isDroneFocused,
		},
		{
			trigger: { type: "Raw", key: "W/S" },
			description: "Move",
			condition: (ctx) => ctx.isDroneFocused,
		},
		{
			trigger: { type: "Raw", key: "A/D" },
			description: "Turn",
			condition: (ctx) => ctx.isDroneFocused,
		},
		{
			trigger: { type: "Raw", key: "Space/Shift" },
			description: "Elevation",
			condition: (ctx) => ctx.isDroneFocused,
		},
		{
			trigger: { type: "Raw", key: "Q/E" },
			description: "Look Up/Down",
			condition: (ctx) => ctx.isDroneFocused,
		},
		{
			trigger: { type: "Raw", key: "Scroll" },
			description: "Flight Speed",
			condition: (ctx) => ctx.isDroneFocused,
		},
	],
	Jerrycan: [
		{ trigger: { type: "Action", action: Action.PourOil }, description: "Tilt Jerrycan Down" },
		{ trigger: { type: "Action", action: Action.StopPourOil }, description: "Tilt Jerrycan Up" },
	],
	Teeth: [{ trigger: { type: "Action", action: Action.Chainsaw }, description: "Rev / Stop Chainsaw" }],
	Molotov: [{ trigger: { type: "Action", action: Action.ItemUse }, description: "Light (needs lighter)" }],
	Lighter: [{ trigger: { type: "Action", action: Action.ItemUse }, description: "Open / Close" }],
	Walkman: [{ trigger: { type: "Action", action: Action.ItemUse }, description: "Choose Track" }],
	Tablet: [{ trigger: { type: "Action", action: Action.TabletOpen }, description: "Open Feed" }],
	Wand: [
		{ trigger: { type: "Raw", key: "MMB/F" }, description: "Open menu" },
		{ trigger: { type: "Raw", key: "LMB" }, description: "Spawn entity" },
		{ trigger: { type: "Raw", key: "LMB (on entity)" }, description: "View stats" },
		{ trigger: { type: "Raw", key: "LMB (hold)" }, description: "Drag entity" },
		{ trigger: { type: "Raw", key: "RMB" }, description: "Delete entity" },
	],
};

const A = (
	action: Action,
	description: string,
	condition?: ItemActionDefinition["condition"],
): ItemActionDefinition => ({ trigger: { type: "Action", action }, description, condition });
const K = (key: string, description: string, condition?: ItemActionDefinition["condition"]): ItemActionDefinition => ({
	trigger: { type: "Raw", key },
	description,
	condition,
});
const gunLeft = (ctx: ActionStateContext) => ctx.gunHand === "Left";
const gunRight = (ctx: ActionStateContext) => ctx.gunHand === "Right";

const UTIL_TAP: Record<string, string> = {
	Lighter: "Toggle lighter",
	Molotov: "Light molotov",
	Walkman: "Choose song",
};
const isUtil = (n: string | undefined) => n !== undefined && UTIL_TAP[n] !== undefined;

/** tap/hold lines for a util item sitting in that physical hand */
function utilHand(side: "Left" | "Right"): ItemActionDefinition[] {
	const out: ItemActionDefinition[] = [];
	const action = side === "Left" ? Action.LeftHandUse : Action.RightHandUse;
	const key = side === "Left" ? "LMB (hold)" : "RMB (hold)";
	for (const [name, tap] of pairs(UTIL_TAP)) {
		const cond = (ctx: ActionStateContext) => (side === "Left" ? ctx.leftItem : ctx.rightItem) === name;
		out.push(A(action, tap, cond));
		out.push(K(key, `Throw ${name.lower()}`, cond));
	}
	return out;
}

/** the non-util hand: gun fire or melee, depending on the mode */
function weaponHand(
	side: "Left" | "Right",
	isWeapon: (n: string | undefined) => boolean,
	label: string,
	holdLabel?: string,
): ItemActionDefinition[] {
	const cond = (ctx: ActionStateContext) => isWeapon(side === "Left" ? ctx.leftItem : ctx.rightItem);
	const out = [A(side === "Left" ? Action.LeftHandUse : Action.RightHandUse, label, cond)];
	if (holdLabel !== undefined) out.push(K(side === "Left" ? "LMB (hold)" : "RMB (hold)", holdLabel, cond));
	return out;
}

const isGunItem = (n: string | undefined) => n !== undefined && ALL_FIREARMS.includes(n);
const isMeleeItem = (n: string | undefined) => n !== undefined && (ALL_MELEE_WEAPONS as readonly string[]).includes(n);
const isFistsOrMelee = (n: string | undefined) => !isUtil(n); // empty hand = fists

export const AKIMBO_ACTIONS: Partial<Record<LoadoutMode, ItemActionDefinition[]>> = {
	GunGun: [
		A(Action.LeftHandUse, "Fire left gun"),
		A(Action.RightHandUse, "Fire right gun"),
		A(Action.Parry, "Block", magIn),
		A(Action.Shove, "Shove"),
		A(Action.AimMiddle, "Aim"),
		A(Action.DualEjectEmptiest, "Eject emptiest"),
		K("X (hold)", "Eject both"),
		A(Action.CockGun, "Reinsert"),
		K("T (hold)", "Throw (main, then offhand)", (ctx) => !ctx.isThrowMode),
	],
	MeleeMelee: [
		A(Action.LeftHandUse, "Left: light (hold heavy)"),
		A(Action.RightHandUse, "Right: light (hold heavy)"),
		A(Action.Parry, "Block"),
		A(Action.Shove, "Shove"),
		K("T (hold)", "Throw (main, then offhand)", (ctx) => !ctx.isThrowMode),
	],
	GunMelee: [
		A(Action.LeftHandUse, "Fire left gun", gunLeft),
		A(Action.RightHandUse, "Light (hold heavy)", gunLeft),
		A(Action.LeftHandUse, "Light (hold heavy)", gunRight),
		A(Action.RightHandUse, "Fire right gun", gunRight),
		A(Action.Parry, "Block / refill ammo"),
		A(Action.Shove, "Shove (right hand)", gunLeft),
		A(Action.Shove, "Shove (left hand)", gunRight),
		A(Action.AimMiddle, "Aim"),
		A(Action.TakeoutMagezine, "Take out mag"),
		A(Action.CockGun, "Reinsert mag"),
		K("T (hold)", "Throw (main, then offhand)", (ctx) => !ctx.isThrowMode),
	],
	FistsGun: [
		A(Action.FireGun, "Shoot"),
		A(Action.AimGun, "Aim"),
		A(Action.Shove, "Shove"),
		A(Action.TakeoutMagezine, "Mag Out"),
		K("T (hold)", "Throw (main, then offhand)", (ctx) => !ctx.isThrowMode),
	],
	UtilGun: [
		...utilHand("Left"),
		...utilHand("Right"),
		...weaponHand("Left", isGunItem, "Fire"),
		...weaponHand("Right", isGunItem, "Fire"),
		A(Action.AimMiddle, "Aim"),
		A(Action.TakeoutMagezine, "Mag out", magIn),
		A(Action.CockGun, "Mag in", magOut),
		A(Action.Parry, "Parry", magIn),
		A(Action.QuickReload, "Insert bullet", (ctx) => ctx.isMagOut === true && ctx.magManual === true),
		K("T (hold)", "Throw main hand", (ctx) => !ctx.isThrowMode),
	],
	UtilMelee: [
		...utilHand("Left"),
		...utilHand("Right"),
		...weaponHand("Left", isMeleeItem, "Light attack", "Heavy attack"),
		...weaponHand("Right", isMeleeItem, "Light attack", "Heavy attack"),
		A(Action.Parry, "Block"),
		A(Action.Shove, "Shove"),
		K("T (hold)", "Throw main hand", (ctx) => !ctx.isThrowMode),
	],
	UtilFists: [
		...utilHand("Left"),
		...utilHand("Right"),
		...weaponHand("Left", isFistsOrMelee, "Light attack", "Heavy attack"),
		...weaponHand("Right", isFistsOrMelee, "Light attack", "Heavy attack"),
		A(Action.Parry, "Block"),
		A(Action.Shove, "Shove"),
		K("T (hold)", "Throw main hand", (ctx) => !ctx.isThrowMode),
	],
	UtilUtil: [...utilHand("Left"), ...utilHand("Right")],
};

export const MAG_OUT_ACTIONS: ItemActionDefinition[] = [
	A(Action.CockGun, "Mag in"),
	A(Action.QuickReload, "Insert bullet", (ctx) => ctx.magManual === true),
];
