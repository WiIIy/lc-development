// src/shared/data/commands.ts  (the server registers from this, the client UI lists from this)
export const DEFAULT_ADMINS = ["WillysInPain", "Theawsomegirlgamerz", "Player1", "Player2"];
export const ADMIN_ATTRIBUTE = "IsAdmin";

export interface CommandInfo {
	name: string;
	/** extra slash names that run the same command, e.g. "teleport" for "tp" */
	aliases?: string[];
	/** false = everyone can run it (its own arguments may still need admin) */
	admin: boolean;
	/** one short line for the command list */
	summary: string;
	/** replaces summary when the viewer is an admin */
	adminSummary?: string;
	/** long text, shown by /command -h */
	syntax: string[];
	adminSyntax?: string[];
}

const T = "[self/player/all]";
const DURATION = "(30, 30s, 2m, 1h, 2d; bare number = seconds)";

export const COMMANDS: CommandInfo[] = [
	{
		name: "die",
		admin: false,
		summary: "/die - kill yourself",
		adminSummary: "/die [player/all] - kill yourself or others",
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
		summary: "/setAdmin [player] - gives or removes admin",
		syntax: [
			"/setAdmin [player/all] - give admin",
			"/setAdmin [player/all] false - remove admin (all = everyone but you)",
		],
	},
	{
		name: "invisible",
		admin: true,
		summary: "/invisible [player] - turns you or a player invisible",
		syntax: [`/invisible ${T} [false] - default: self; false = visible again`],
	},
	{
		name: "invincible",
		admin: true,
		summary: "/invincible [player] - makes you or a player unkillable",
		syntax: [`/invincible ${T} [false] - default: self; false = mortal again`],
	},
	{
		name: "friendlyHostiles",
		admin: true,
		summary: "/friendlyHostiles [player] - hostiles ignore the target",
		syntax: [`/friendlyHostiles ${T} [false] - default: self; false = hostiles attack again`],
	},
	{
		name: "timeout",
		admin: true,
		summary: "/timeout [player] [duration] - gives players timeout",
		syntax: [`/timeout [player/all] [duration/false] - anchor ${DURATION}; false = release`],
	},
	{
		name: "frog",
		admin: true,
		summary: "/frog [player] - turns you or a player into a frog",
		syntax: ["/frog [player/all] [false] - turn into a frog; false = turn back"],
	},
	{
		name: "kick",
		admin: true,
		summary: "/kick [player] - kicks a player",
		syntax: [`/kick [player] [rejoinDelay] - not yourself ${DURATION}`],
	},
	{
		name: "tempban",
		admin: true,
		summary: "/tempban [player] [duration] - bans a player for a while",
		syntax: [
			`/tempban [player] [duration] "[displayReason]" "[privateReason]" [excludeAlts true/false]`,
			`e.g. /tempban EvilWilly 2d "being evil" "exploiting" true - not yourself`,
		],
	},
	{
		name: "spawnNpc",
		admin: true,
		summary: "/spawnNpc [weapon] [count] - spawns NPCs",
		syntax: [
			"/spawnNpc [weapon] [count] [reactive true/false] - e.g. /spawnNpc vag73 10 false (default true)",
			"/spawnNpc [weapon]_[easy/normal/hard] [count] - e.g. /spawnNpc fists_easy",
		],
	},
	{
		name: "deleteNpc",
		admin: true,
		summary: "/deleteNpc [weapon] [count] - deletes NPCs",
		syntax: ["/deleteNpc [weapon](_difficulty) [count] - no count = all of them"],
	},
	{
		name: "give",
		admin: true,
		summary: "/give [player] [item] - gives you or a player an item",
		syntax: [
			"/give [item] - give yourself an item, e.g. /give vag73",
			"/give [player/all] [item] - give it to someone else",
			"Usernames can be shortened to a unique prefix; partial item names work",
		],
	},
	{
		name: "spawnItem",
		admin: true,
		summary: "/spawnItem [player] [item] - drops an item in front of you or a player",
		syntax: [
			"/spawnItem [item] - drop an item in front of you",
			"/spawnItem [player/all] [item] - drop it in front of someone else",
			"Usernames can be shortened to a unique prefix; partial item names work",
		],
	},
	{
		name: "tp",
		aliases: ["teleport"],
		admin: true,
		summary: "/tp [player] [destination] - teleports to a player or landmark",
		syntax: [
			"/tp [landmark] - teleport yourself to a landmark, e.g. /tp SilentRoom",
			"/tp [player] - teleport yourself to a player",
			"/tp [player] [landmark/player] - teleport someone else",
			"Usernames and landmark names can be shortened to a unique prefix",
			"/teleport works the same as /tp",
		],
	},
	{
		name: "infammo",
		admin: true,
		summary: "/infammo [player] - infinite ammo",
		syntax: [`/infammo ${T} [false] - default: self; reserve ammo stays at 99`],
	},
];
