// src/server/services/commands/CommandService.ts
import { OnStart, Service } from "@flamework/core";
import { MemoryStoreService, Players, TextChatService } from "@rbxts/services";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import { ALL_ITEMS, ItemAliases } from "shared/data/items/all";
import { ITEM_ICON_MAP } from "shared/data/items/icons";
import { BASE_WEAPON_IDS } from "shared/data/npcs/weaponsData";
import { getSetting } from "shared/data/settings/serverSettings";
import { ADMIN_ATTRIBUTE, CommandInfo, COMMANDS, DEFAULT_ADMINS } from "shared/data/commands";
import {
	deleteNpc,
	getEnemyContainer,
	killNpc,
	NPC_DIFFICULTY_ATTRIBUTE,
	NPC_WEAPON_ATTRIBUTE,
	spawnNpc,
} from "shared/utils/ecs/spawnNpc";
import { InventoryService } from "../inventory/InventoryService";
import { parseDuration, resolvePlayers, tokenize } from "./commandParsing";
import { Effect, releaseTimeout, setEffect, startCharacterEffects, timeout } from "./characterEffects";
import { KEYBIND_CAUSE, StatCounterService } from "../player/StatCounterService";
import { AmmoReserveService } from "../inventory/AmmoReserveService";
import { listLandmarks, teleport } from "./teleport";

const DIFFICULTIES = ["easy", "normal", "hard"];
const MAX_SPAWN = 300;
const MAX_KICK_DELAY = 45 * 86400; // MemoryStore limit
export const FRIENDLY_ATTRIBUTE = "FriendlyToHostiles";

const isDefaultAdmin = (player: Player) =>
	DEFAULT_ADMINS.some((name) => name.lower() === player.Name.lower());

@Service({})
export class CommandService implements OnStart {
	private readonly admins = new Set<number>();
	private readonly kicked = new Map<number, number>(); // userId -> os.time() allowed back
	private readonly itemLookup = new Map<string, string>();

	constructor(
	private readonly inventoryService: InventoryService,
	private readonly statCounterService: StatCounterService,
	private readonly ammoReserves: AmmoReserveService,
	) {
		for (const item of ALL_ITEMS) this.itemLookup.set(item.lower(), item);
		for (const [alias, item] of pairs(ItemAliases)) this.itemLookup.set((alias as string).lower(), item as string);
	}

	onStart(): void {
		startCharacterEffects();
		Players.PlayerAdded.Connect((player) => this.onJoin(player));
		for (const player of Players.GetPlayers()) this.onJoin(player);

		const folder = new Instance("Folder");
		folder.Name = "ServerCommands";
		folder.Parent = TextChatService;

		for (const info of COMMANDS) {
			const command = new Instance("TextChatCommand");
			command.Name = info.name;
			command.PrimaryAlias = `/${info.name}`;
			if (info.aliases?.[0] !== undefined) command.SecondaryAlias = `/${info.aliases[0]}`;
			command.Parent = folder;
			command.Triggered.Connect((source, message) => {
				const player = Players.GetPlayerByUserId(source.UserId);
				if (player === undefined) return;
				if (info.admin && !this.isAdmin(player)) return this.reply(player, "you are not an admin");
				const args = tokenize(message);
				args.shift(); // the command itself
				const flag = args[0]?.lower();
				if (flag === "-h" || flag === "-help") return this.help(player, info);
				this.run(info.name, player, args);
			});
		}
	}

	// ---------- plumbing ----------
	public isAdmin(player: Player) {
		return isDefaultAdmin(player) || this.admins.has(player.UserId);
	}

	private reply(player: Player, text: string) {
		RemoteEvents.systemMessage.fire(player, text);
	}

	private announce(text: string) {
		RemoteEvents.systemMessage.broadcast(text);
	}

	private help(player: Player, info: CommandInfo) {
		const lines = [...info.syntax];
		if (this.isAdmin(player)) for (const line of info.adminSyntax ?? []) lines.push(line);
		if (info.name === "tp") {
			const names = listLandmarks();
			lines.push(`Landmarks: ${names.size() > 0 ? names.join(", ") : "none found"}`);
		}
		this.reply(player, lines.join("\n"));
	}

	private targets(caller: Player, query: string | undefined): Player[] | undefined {
		const result = resolvePlayers(caller, query);
		if (typeIs(result, "string")) {
			this.reply(caller, result);
			return undefined;
		}
		return result;
	}

	private onJoin(player: Player) {
		const Until = math.max(this.kicked.get(player.UserId) ?? 0, this.readKick(player.UserId));
		if (Until > os.time()) {
			player.Kick(`You can rejoin in ${Until - os.time()} seconds.`);
			return;
		}
		player.SetAttribute(ADMIN_ATTRIBUTE, this.isAdmin(player));
	}

	private readKick(userId: number): number {
		const [ok, value] = pcall(() => MemoryStoreService.GetHashMap("KickDelays").GetAsync(tostring(userId)));
		return ok && typeIs(value, "number") ? value : 0;
	}

	// ---------- dispatch ----------
	private run(name: string, caller: Player, args: string[]) {
		switch (name) {
			case "die":
				return this.die(caller, args);
			case "setAdmin":
				return this.setAdmin(caller, args);
			case "invisible":
				return this.toggle(caller, args, "invisible");
			case "invincible":
				return this.toggle(caller, args, "invincible");
			case "frog":
				return this.toggle(caller, args, "frog");
			case "friendlyHostiles":
				return this.friendlyHostiles(caller, args);
			case "timeout":
				return this.timeoutCommand(caller, args);
			case "kick":
				return this.kick(caller, args);
			case "tempban":
				return this.tempban(caller, args);
			case "spawnNpc":
				return this.spawn(caller, args);
			case "deleteNpc":
				return this.remove(caller, args);
			case "give":
				return this.give(caller, args);
			case "tp":
				return this.teleport(caller, args);
			case "infammo":
				return this.infAmmo(caller, args);
			case "spawnItem":
				return this.spawnItem(caller, args);
		}
	}

	// ---------- commands ----------
	private setAdmin(caller: Player, args: string[]) {
		if (args[0] === undefined) return this.reply(caller, "usage: /setAdmin [player/all] [false]");
		const targets = this.targets(caller, args[0]);
		if (targets === undefined) return;
		const grant = args[1]?.lower() !== "false";
		const everyone = args[0].lower() === "all";

		for (const player of targets) {
			if (!grant && isDefaultAdmin(player)) {
				this.announce(`${player.Name} is admin by default. access cannot be revoked`);
				continue;
			}
			if (!grant && everyone && player === caller) continue;
			if (grant) this.admins.add(player.UserId);
			else this.admins.delete(player.UserId);
			player.SetAttribute(ADMIN_ATTRIBUTE, this.isAdmin(player));
			this.announce(`${player.Name} is ${grant ? "now" : "no longer"} admin`);
		}
	}

	private toggle(caller: Player, args: string[], effect: Effect) {
		if (effect === "frog" && args[0] === undefined) return this.reply(caller, "usage: /frog [player/all] [false]");
		// "/invisible false" means self
		const selfOff = args[0]?.lower() === "false";
		const query = selfOff ? "self" : args[0];
		const targets = this.targets(caller, query);
		if (targets === undefined) return;
		const on = !selfOff && args[1]?.lower() !== "false";
		for (const player of targets) setEffect(player, effect, on);

		const everyone = query?.lower() === "all";
		const who = everyone ? "players" : targets[0].Name;
		if (effect === "invisible") {
			this.announce(on ? `turned ${who} invisible` : `turned ${who} visible`);
		} else if (effect === "frog") {
			this.announce(on ? `turned ${who} into a frog` : `${who} is no longer a frog`);
		} else if (everyone) {
			this.announce(on ? "players are now invincible" : "players are no longer invincible");
		} else {
			this.announce(on ? `nothing can now kill ${who}` : `${who} can be killed again`);
		}
	}

	private friendlyHostiles(caller: Player, args: string[]) {
		const selfOff = args[0]?.lower() === "false";
		const query = selfOff ? "self" : args[0];
		const targets = this.targets(caller, query);
		if (targets === undefined) return;
		const on = !selfOff && args[1]?.lower() !== "false";
		const everyone = query?.lower() === "all";
		// the global flag also covers people who join later
		if (everyone) TextChatService.SetAttribute(FRIENDLY_ATTRIBUTE, on);
		for (const player of targets) player.SetAttribute(FRIENDLY_ATTRIBUTE, on);
		const who = everyone ? "anyone" : targets[0].Name;
		this.announce(on ? `hostiles no longer attack ${who}` : `hostiles can attack ${who} again`);
	}

	private timeoutCommand(caller: Player, args: string[]) {
		const off = args[1]?.lower() === "false";
		const seconds = parseDuration(args[1]);
		if (args[0] === undefined || (!off && seconds === undefined)) {
			return this.reply(caller, "usage: /timeout [player/all] [30s/2m/1h/2d/false]");
		}
		const everyone = args[0].lower() === "all";
		for (const player of this.targets(caller, args[0]) ?? []) {
			if (everyone && player === caller) continue;
			if (off) releaseTimeout(player);
			else timeout(player, seconds!);
			this.announce(off ? `${player.Name} was released` : `${player.Name} is in timeout for ${args[1]}`);
		}
	}

	/** kick and tempban: one named player, never yourself or the default admin */
	private punishable(caller: Player, query: string | undefined): Player | undefined {
		if (query === undefined || query.lower() === "all") {
			this.reply(caller, "name one player");
			return undefined;
		}
		const target = this.targets(caller, query)?.[0];
		if (target === undefined) return undefined;
		if (target === caller || isDefaultAdmin(target)) {
			this.reply(caller, "you cannot do that to yourself or the default admin");
			return undefined;
		}
		return target;
	}

	private kick(caller: Player, args: string[]) {
		const target = this.punishable(caller, args[0]);
		if (target === undefined) return;
		const delay = parseDuration(args[1]);
		if (args[1] !== undefined && delay === undefined) return this.reply(caller, `bad duration "${args[1]}"`);

		if (delay !== undefined) {
			const seconds = math.min(delay, MAX_KICK_DELAY);
			const Until = os.time() + seconds;
			this.kicked.set(target.UserId, Until);
			const [ok, err] = pcall(() =>
				MemoryStoreService.GetHashMap("KickDelays").SetAsync(tostring(target.UserId), Until, seconds),
			);
			if (!ok) warn(`[kick] delay only applies to this server: ${err}`);
		}
		this.announce(`${target.Name} was kicked`);
		target.Kick(delay !== undefined ? `Kicked. You can rejoin in ${args[1]}.` : "Kicked.");
	}

	private tempban(caller: Player, args: string[]) {
		const [query, durationText, displayReason, privateReason, excludeAlts] = args;
		const duration = parseDuration(durationText);
		if (duration === undefined || displayReason === undefined || privateReason === undefined) {
			return this.reply(caller, `usage: /tempban [player] [30s/2m/3h/1d] "display" "private" [true/false]`);
		}
		const target = this.punishable(caller, query);
		if (target === undefined) return;

		const name = target.Name;
		const [ok, err] = pcall(() =>
			Players.BanAsync({
				UserIds: [target.UserId],
				Duration: duration,
				DisplayReason: displayReason.sub(1, 400),
				PrivateReason: privateReason.sub(1, 1000),
				ExcludeAltAccounts: excludeAlts?.lower() === "true",
				ApplyToUniverse: true,
			}),
		);
		if (!ok) return this.reply(caller, `ban failed: ${err}`);
		this.announce(`${name} was banned for ${durationText}`);
	}

	// ---------- death ----------
	private killPlayer(player: Player) {
		const humanoid = player.Character?.FindFirstChildOfClass("Humanoid");
		if (humanoid === undefined || humanoid.Health <= 0) return;
		setEffect(player, "invincible", false); // an explicit /die beats invincibility
		this.statCounterService.markDamageSource(player, KEYBIND_CAUSE); // same path as the killbind
		humanoid.Health = 0;
	}

	private killNpcs() {
		for (const model of getEnemyContainer().GetChildren()) {
			const e = ref.find(model);
			if (e !== undefined) killNpc(e);
			const humanoid = model.FindFirstChildOfClass("Humanoid");
			if (humanoid !== undefined) humanoid.Health = 0;
		}
	}

	private die(caller: Player, args: string[]) {
		const query = args[0]?.lower() ?? "self";
		if (query === "self" || query === "me") return this.killPlayer(caller);
		if (!this.isAdmin(caller)) return this.reply(caller, "only admins can use /die on others");

		if (query === "all") {
			const kind = args[1]?.lower();
			if (kind !== undefined && kind !== "npc" && kind !== "player") {
				return this.reply(caller, "usage: /die all [npc/player]");
			}
			if (kind !== "npc") for (const player of Players.GetPlayers()) this.killPlayer(player);
			if (kind !== "player") this.killNpcs();
			return;
		}
		for (const player of this.targets(caller, query) ?? []) this.killPlayer(player);
	}

	// ---------- npcs ----------
	/** "VAG73_hard" -> ["vag73", "hard"]; difficulty is undefined when not typed */
	private parseWeapon(text: string | undefined): [string, string | undefined] | undefined {
		if (text === undefined) return undefined;
		const query = text.lower();
		for (const id of BASE_WEAPON_IDS) {
			if (query === id.lower()) return [id, undefined];
			for (const difficulty of DIFFICULTIES) {
				if (query === `${id.lower()}_${difficulty}`) return [id, difficulty];
			}
		}
		return undefined;
	}

	private label(id: string) {
		return id.sub(1, 1).upper() + id.sub(2);
	}

	private spawn(caller: Player, args: string[]) {
		const parsed = this.parseWeapon(args[0]);
		const flag = args[2]?.lower() ?? "true";
		const count = args[1] === undefined ? 1 : tonumber(args[1]);
		if (parsed === undefined || count === undefined || count < 1 || count % 1 !== 0 || (flag !== "true" && flag !== "false")) {
			return this.reply(caller, `usage: /spawnNpc [weapon] [count] [reactive true/false]. weapons: ${BASE_WEAPON_IDS.join(", ")}`);
		}
		const root = caller.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root === undefined) return;

		const [id, typed] = parsed;
		const difficulty = typed ?? (getSetting("difficulty") as string);
		const total = math.min(count, MAX_SPAWN);
		const origin = root.CFrame;
		let spawned = 0;
		for (let i = 0; i < total; i++) {
			// grid of 10 wide, in front of the caller
			const offset = new CFrame(((i % 10) - 4.5) * 5, 1, -12 - math.floor(i / 10) * 5);
			if (spawnNpc(id, difficulty, origin.mul(offset), flag === "true") !== undefined) spawned++;
			if (i % 10 === 9) task.wait(); // spread big batches over frames
		}
		this.announce(`spawned ${spawned} ${this.label(id)} NPCs`);
	}

	private remove(caller: Player, args: string[]) {
		const parsed = this.parseWeapon(args[0]);
		const count = args[1] === undefined ? math.huge : tonumber(args[1]);
		if (parsed === undefined || count === undefined || count < 1) {
			return this.reply(caller, "usage: /deleteNpc [weapon](_difficulty) [count]");
		}
		const [id, difficulty] = parsed;
		let deleted = 0;
		for (const model of getEnemyContainer().GetChildren()) {
			if (deleted >= count) break;
			if (!model.IsA("Model") || model.GetAttribute(NPC_WEAPON_ATTRIBUTE) !== id) continue;
			if (difficulty !== undefined && model.GetAttribute(NPC_DIFFICULTY_ATTRIBUTE) !== difficulty) continue;
			deleteNpc(model);
			deleted++;
		}
		this.announce(`deleted ${deleted} ${this.label(id)} NPCs`);
	}

	// ---------- give (your existing matching) ----------
	private resolveItemName(rawInput: string): string | undefined {
		const query = rawInput.lower();
		const exact = this.itemLookup.get(query);
		if (exact !== undefined) return exact;

		let best: string | undefined;
		let bestRank = 99;
		for (const [key, item] of this.itemLookup) {
			let rank: number | undefined;
			if (key.sub(1, query.size()) === query) rank = 1;
			else if ([" ", "-", "_"].some((sep) => key.find(sep + query, 1, true)[0] !== undefined)) rank = 2;
			else if (query.size() >= 2 && key.find(query, 1, true)[0] !== undefined) rank = 3;

			if (rank === undefined) continue;
			if (rank < bestRank || (rank === bestRank && item.size() < (best?.size() ?? math.huge))) {
				best = item;
				bestRank = rank;
			}
		}
		return best;
	}

	/** "[item]" = yourself, "[player] [item]" = someone else */
	private parseItemArgs(caller: Player, args: string[], usage: string): [Player[], string] | undefined {
		if (args.size() === 0) {
			this.reply(caller, usage);
			return undefined;
		}

		// the whole text as an item first, so names with spaces still work
		const own = this.resolveItemName(args.join(" "));
		if (own !== undefined) return [[caller], own];

		const rest = args.filter((_, i) => i > 0).join(" ");
		const item = rest !== "" ? this.resolveItemName(rest) : undefined;
		if (item === undefined) {
			this.reply(caller, "item not found");
			return undefined;
		}
		const targets = this.targets(caller, args[0]);
		return targets !== undefined ? [targets, item] : undefined;
	}

	private give(caller: Player, args: string[]) {
		const parsed = this.parseItemArgs(caller, args, "usage: /give [item] or /give [player] [item]");
		if (parsed === undefined) return;
		const [targets, item] = parsed;
		const icon = ITEM_ICON_MAP[item];
		if (!icon) return this.reply(caller, "item not found");

		for (const player of targets) {
			if (!this.inventoryService.addItemToProfile(player, item, icon, undefined)) {
				this.reply(caller, `${player.Name}'s inventory is full`);
			} else if (player !== caller) {
				this.reply(caller, `Gave ${item} to ${player.Name}`);
			}
		}
	}

	private spawnItem(caller: Player, args: string[]) {
		const parsed = this.parseItemArgs(caller, args, "usage: /spawnItem [item] or /spawnItem [player] [item]");
		if (parsed === undefined) return;
		const [targets, item] = parsed;

		for (const player of targets) {
			const root = player.Character?.PrimaryPart;
			if (root === undefined) {
				this.reply(caller, `${player.Name}'s character is not loaded`);
				continue;
			}
			// same spot as a normal item drop
			const cframe = root.CFrame.mul(new CFrame(0, 0.5, -4));
			if (!this.inventoryService.spawnWorldItem(item, cframe)) {
				return this.reply(caller, `${item} can't be spawned`);
			}
			this.reply(caller, `Spawned ${item} in front of ${player.Name}`);
		}
	}

	// ---------- teleport ----------
	private teleport(caller: Player, args: string[]) {
		const result = teleport(caller, args);
		if (result.success) this.announce(result.message);
		else this.reply(caller, result.message);
	}

	private infAmmo(caller: Player, args: string[]) {
		const selfOff = args[0]?.lower() === "false";
		const query = selfOff ? "self" : args[0];
		const targets = this.targets(caller, query);
		if (targets === undefined) return;
		const on = !selfOff && args[1]?.lower() !== "false";
		for (const player of targets) this.ammoReserves.setInfiniteAmmo(player, on);
		const who = query?.lower() === "all" ? "everyone" : targets[0].Name;
		this.announce(on ? `${who} has infinite ammo` : `${who} no longer has infinite ammo`);
	}
}
