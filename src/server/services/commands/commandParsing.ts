// src/server/services/commands/commandParsing.ts
import { Players } from "@rbxts/services";

/** splits on spaces, keeps "quoted text" together */
export function tokenize(message: string): string[] {
	const tokens: string[] = [];
	let current = "";
	let quoted = false;
	let started = false;
	for (let i = 1; i <= message.size(); i++) {
		const c = message.sub(i, i);
		if (c === `"`) {
			quoted = !quoted;
			started = true;
		} else if (c === " " && !quoted) {
			if (started) tokens.push(current);
			current = "";
			started = false;
		} else {
			current += c;
			started = true;
		}
	}
	if (started) tokens.push(current);
	return tokens;
}

/** "30s", "2m", "1h", "2d", or a bare number (seconds) */
export function parseDuration(text: string | undefined): number | undefined {
	if (text === undefined) return undefined;
	const [amount, unit] = text.lower().match("^(%d+)([smhd]?)$");
	const n = amount !== undefined ? tonumber(amount) : undefined;
	if (n === undefined || n <= 0) return undefined;
	const scale = unit === "m" ? 60 : unit === "h" ? 3600 : unit === "d" ? 86400 : 1;
	return n * scale;
}

/** self / all / a username prefix, case-insensitive. Returns the players, or an error message */
export function resolvePlayers(caller: Player, query: string | undefined): Player[] | string {
	const q = (query ?? "self").lower();
	if (q === "self" || q === "me") return [caller];
	if (q === "all") return Players.GetPlayers();

	const matches: Player[] = [];
	for (const player of Players.GetPlayers()) {
		const name = player.Name.lower();
		if (name === q) return [player];
		if (name.sub(1, q.size()) === q) matches.push(player);
	}
	if (matches.size() === 0) return `no player matches "${query}"`;
	if (matches.size() > 1) return `"${query}" matches: ${matches.map((p) => p.Name).join(", ")}`;
	return matches;
}
