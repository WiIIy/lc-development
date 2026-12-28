// src/server/services/commands/teleport.ts
import { Players, Workspace } from "@rbxts/services";

const LANDMARK_PREFIX = "Landmark_";

interface Destination {
	name: string; // username, or landmark name without "Landmark_"
	player?: Player;
	landmark?: BasePart;
}

function getPlayers(): Destination[] {
	return Players.GetPlayers().map((player): Destination => ({ name: player.Name, player }));
}

/** read on every use, so landmarks added later or moved are picked up */
function getLandmarks(): Destination[] {
	const found: Destination[] = [];
	const folder = Workspace.FindFirstChild("Area")?.FindFirstChild("Landmarks");
	for (const part of folder?.GetChildren() ?? []) {
		if (!part.IsA("BasePart") || part.Name.sub(1, LANDMARK_PREFIX.size()) !== LANDMARK_PREFIX) continue;
		found.push({ name: part.Name.sub(LANDMARK_PREFIX.size() + 1), landmark: part });
	}
	return found;
}

export function listLandmarks(): string[] {
	const names = getLandmarks().map((d) => d.name);
	names.sort();
	return names;
}

/** exact name wins, otherwise the prefix must match only one thing. Returns an error message on failure */
function find(caller: Player, query: string, candidates: Destination[], kind: string): Destination | string {
	let q = query.lower();
	if (q === "me" || q === "self") return { name: caller.Name, player: caller };

	// typing the full part name ("Landmark_ThePit") skips players, in case a username clashes
	const fullPrefix = LANDMARK_PREFIX.lower();
	if (q.sub(1, fullPrefix.size()) === fullPrefix) {
		q = q.sub(fullPrefix.size() + 1);
		candidates = candidates.filter((d) => d.landmark !== undefined);
	}

	// players come first in the list, so an exact username beats a landmark of the same name
	const exact = candidates.find((d) => d.name.lower() === q);
	if (exact !== undefined) return exact;

	const matches = candidates.filter((d) => d.name.lower().sub(1, q.size()) === q);
	if (matches.size() === 0) return `no ${kind} starts with "${query}"`;
	if (matches.size() > 1) {
		return `lacking prefix: "${query}" matches ${matches.map((d) => d.name).join(", ")}`;
	}
	return matches[0];
}

/** /tp [destination] or /tp [player] [destination] */
export function teleport(caller: Player, args: string[]): { success: boolean; message: string } {
	const fail = (message: string) => ({ success: false, message });
	if (args.size() < 1 || args.size() > 2) return fail("usage: /tp [destination] or /tp [player] [destination]. See /tp -h");

	let subject = caller;
	if (args.size() === 2) {
		const found = find(caller, args[0], getPlayers(), "player");
		if (typeIs(found, "string")) return fail(found);
		subject = found.player!;
	}

	const destination = find(caller, args[args.size() - 1], [...getPlayers(), ...getLandmarks()], "player or landmark");
	if (typeIs(destination, "string")) return fail(destination);
	if (destination.player === subject) return fail("that is the same player");

	const character = subject.Character;
	if (character === undefined) return fail("character not loaded");

	let goal: CFrame;
	const part = destination.landmark;
	if (part !== undefined) {
		// stand on top of the part, upright, facing the way the part faces
		const [, yaw] = part.CFrame.ToOrientation();
		goal = new CFrame(part.Position.add(new Vector3(0, part.Size.Y / 2 + 3, 0))).mul(CFrame.Angles(0, yaw, 0));
	} else {
		const root = destination.player!.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root === undefined) return fail("character not loaded");
		goal = root.CFrame.mul(new CFrame(0, 0, 4)); // 4 studs behind the destination
	}

	character.PivotTo(goal);
	return { success: true, message: `Teleported ${subject.Name} to ${destination.name}` };
}
