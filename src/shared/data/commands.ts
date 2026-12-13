// src/shared/data/commands.ts  (the server registers from this, the client UI lists from this)
export const DEFAULT_ADMINS = ["WillysInPain", "Theawsomegirlgamerz"];
export const ADMIN_ATTRIBUTE = "IsAdmin";

export interface CommandInfo {
	name: string;
	/** extra slash names that run the same command, e.g. "teleport" for "tp" */
	aliases?: string[];
	/** false = everyone can run it (its own arguments may still need admin) */
	admin: boolean;
	syntax: string[];
	adminSyntax?: string[];
}

const T = "[self/player/all]";
const DURATION = "(30, 30s, 2m, 1h, 2d; bare number = seconds)";

export const COMMANDS: CommandInfo[] = [
	{
		name: "die",
		admin: false,
		syntax: ["/die - kill self"],
		adminSyntax: [
			"/die [player] - kill a player",
			"/die all - kill every player and NPC",
			"/die all player - kill every player",
			"/die all npc - kill every spawned NPC",
		],
	},
	{
		name: "setAdmin",
		admin: true,
		syntax: [
			"/setAdmin [player/all] - give admin",
			"/setAdmin [player/all] false - remove admin (all = everyone but you)",
		],
	},
	{ name: "invisible", admin: true, syntax: [`/invisible ${T} [false] - default: self; false = visible again`] },
	{ name: "invincible", admin: true, syntax: [`/invincible ${T} [false] - default: self; false = mortal again`] },
	{ name: "friendlyHostiles", admin: true, syntax: [`/friendlyHostiles ${T} [false] - hostiles ignore the target`] },
	{ name: "timeout", admin: true, syntax: [`/timeout [player/all] [duration/false] - anchor ${DURATION}`] },
	{ name: "frog", admin: true, syntax: ["/frog [player/all] [false] - turn into a frog; false = turn back"] },
	{ name: "kick", admin: true, syntax: [`/kick [player] [rejoinDelay] - not yourself ${DURATION}`] },
	{
		name: "tempban",
		admin: true,
		syntax: [
			`/tempban [player] [duration] "[displayReason]" "[privateReason]" [excludeAlts true/false]`,
			`   e.g. /tempban EvilWilly 2d "being evil" "exploiting" true - not yourself`,
		],
	},
	{
		name: "spawnNpc",
		admin: true,
		syntax: [
			"/spawnNpc [weapon] [count] [reactive true/false] - e.g. /spawnNpc vag73 10 false (default true)",
			"/spawnNpc [weapon]_[easy/normal/hard] [count] - e.g. /spawnNpc fists_easy",
		],
	},
	{ name: "deleteNpc", admin: true, syntax: ["/deleteNpc [weapon](_difficulty) [count] - no count = all of them"] },
	{ name: "give", admin: true, syntax: ["/give [item] - give yourself an item (partial names work)"] },
	{
		name: "tp",
		aliases: ["teleport"],
		admin: true,
		syntax: [
			"/tp [player] - teleport yourself to a player (partial names work)",
			"/tp [player1] [player2] - teleport player1 to player2, e.g. /tp wi th",
			"/teleport works the same as /tp",
		],
	},
	{ name: "infammo", admin: true, syntax: [`/infammo ${T} [false] - default: self; reserve ammo stays at 99`] },
];
