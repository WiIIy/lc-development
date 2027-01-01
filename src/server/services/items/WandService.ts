import { OnStart, OnTick, Service } from "@flamework/core";
import { CollectionService, Debris, Players, ReplicatedStorage, Workspace } from "@rbxts/services";
import { Entity, Id, Name, TagDiscriminator } from "@rbxts/jecs";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import world from "shared/world";
import Components from "shared/components";
import { server } from "shared/network";
import { BASE_WEAPON_IDS } from "shared/data/npcs/weaponsData";
import { deleteNpc, getEnemyContainer, spawnNpc } from "shared/utils/ecs/spawnNpc";
import { initMedicalStats } from "shared/utils/medical/medicalStats";
import { ragdollCharacter } from "shared/utils/npc/interaction/ragdollCharacter";
import { lockAccessoryHitboxes } from "shared/utils/combat/fire/hitbox";
import { WAND_NAME, WAND_RANGE, WandSpawnRequest, WAND_TAG, WAND_MAX_NPCS, NPC_CATEGORIES, NPC_DIFFICULTIES, NPC_FOLDERS } from "shared/data/items/wandData";
import { requestArchetypeCleanup } from "server/systems/npc/NpcDeathCleanupSystem";
import { ADMIN_ATTRIBUTE } from "shared/data/commands";

type Tag = Id<TagDiscriminator>;
type Grab = { model: Model; root: BasePart; entity: Entity; lift: number; tags: Tag[]; owner?: Player };
type Inspect = { model: Model; last: string };

const SPAWN_COOLDOWN = 0.2;
const INSPECT_INTERVAL = 0.2;
const CORPSE_LIFETIME = 30;
const HIDDEN_KEYS = new Set<string>(["AnimationQueue", "Path", "PathState"]); // too noisy for the panel

/** behavior is switched off by removing these, and on again by re-adding them */
const behaviorTags = () =>
	[
		Components.Tracking,
		Components.BodyTracking,
		Components.SightTracking,
		Components.Pathfinding,
		Components.Attacks,
		Components.Reactive,
	] as unknown as Tag[];

/** distance from the model's pivot down to its feet */
function liftOf(model: Model) {
	const [cf, size] = model.GetBoundingBox();
	return model.GetPivot().Position.Y - (cf.Position.Y - size.Y / 2);
}

function npcContainer(): Folder {
	const containers = getEnemyContainer().Parent!;
	let folder = containers.FindFirstChild("NpcContainer") as Folder | undefined;
	if (folder === undefined) {
		folder = new Instance("Folder");
		folder.Name = "NpcContainer";
		folder.Parent = containers;
	}
	return folder;
}

function format(value: unknown, depth = 0): string {
	if (typeIs(value, "number")) return value % 1 === 0 ? tostring(value) : string.format("%.2f", value);
	if (typeIs(value, "Vector3")) return string.format("%.1f, %.1f, %.1f", value.X, value.Y, value.Z);
	if (typeIs(value, "CFrame")) return format(value.Position);
	if (typeIs(value, "Instance")) return value.Name;
	if (typeIs(value, "table")) {
		if (depth >= 2) return "{…}";
		const parts: string[] = [];
		for (const [k, v] of pairs(value as Record<string, defined>)) {
			if (typeIs(v, "function")) continue;
			if (parts.size() >= 6) {
				parts.push("…");
				break;
			}
			parts.push(`${tostring(k)}=${format(v, depth + 1)}`);
		}
		return `{${parts.join(", ")}}`;
	}
	return tostring(value);
}

function snapshot(model: Model, e: Entity): [string, string][] {
	const rows: [string, string][] = [];
	for (const [key, component] of pairs(Components as unknown as Record<string, Entity>)) {
		if (HIDDEN_KEYS.has(key as string) || !world.has(e, component)) continue;
		const value = world.get(e, component as Entity<unknown>);
		rows.push([key as string, value === undefined ? "✓" : format(value)]);
	}
	// relations are pairs, so world.has on the plain component misses them
	const target = world.target(e, Components.Target);
	if (target !== undefined) rows.push(["Target", tostring(world.get(target, Name) ?? target)]);
	const item = world.target(e, Components.CurrentlyEquipped);
	if (item !== undefined) {
		const humanoidWeapon = model.GetAttribute("NpcWeaponId");
		rows.push(["CurrentlyEquipped", tostring(humanoidWeapon ?? world.get(item, Name) ?? item)]);
	}
	rows.sort((a, b) => a[0] < b[0]);
	rows.unshift(["Name", model.Name]);
	return rows;
}

@Service({})
export class WandService implements OnStart, OnTick {
	private readonly grabs = new Map<Player, Grab>();
	private readonly inspects = new Map<Player, Inspect>();
	private readonly lastSpawn = new Map<Player, number>();
	private inspectTimer = 0;

	onStart() {
		RemoteEvents.requestWandSpawn.connect((player, request, position) => this.spawn(player, request, position));
		RemoteEvents.requestWandDelete.connect((player, target) => this.remove(player, target));
		RemoteEvents.requestWandGrab.connect((player, target) => this.grab(player, target));
		RemoteEvents.requestWandMove.connect((player, position) => this.move(player, position));
		RemoteEvents.requestWandRelease.connect((player, position) => {
			if (position !== undefined) this.move(player, position);
			this.release(player);
		});
		RemoteEvents.requestWandInspect.connect((player, target) => {
			const found = target !== undefined && this.holdsWand(player) ? this.resolve(target) : undefined;
			if (found === undefined) return void this.inspects.delete(player);
			this.inspects.set(player, { model: found[0], last: "" });
		});
		Players.PlayerRemoving.Connect((player) => {
			this.release(player);
			this.inspects.delete(player);
			this.lastSpawn.delete(player);
		});
	}

	onTick(dt: number) {
		for (const [player, grab] of this.grabs) {
			if (!this.holdsWand(player) || grab.model.Parent === undefined || !world.contains(grab.entity)) {
				this.release(player);
			} else if (world.has(grab.entity, Components.Dead)) {
				this.release(player);
			}
		}

		this.inspectTimer += dt;
		if (this.inspectTimer < INSPECT_INTERVAL) return;
		this.inspectTimer = 0;
		for (const [player, inspect] of this.inspects) {
			const e = inspect.model.Parent !== undefined ? (ref.find(inspect.model) as Entity | undefined) : undefined;
			if (e === undefined || !world.contains(e) || world.has(e, Components.Dead)) {
				this.inspects.delete(player);
				RemoteEvents.wandInspect.fire(player, undefined, []);
				continue;
			}
			const rows = snapshot(inspect.model, e);
			const key = rows.map(([k, v]) => `${k}=${v}`).join(";");
			if (key === inspect.last) continue;
			inspect.last = key;
			RemoteEvents.wandInspect.fire(player, inspect.model, rows);
		}
	}

	// ------------------------------- checks -------------------------------

	private holdsWand(player: Player) {
		const pe = ref.find(player);
		if (pe === undefined) return false;
		const humanoid = player.Character?.FindFirstChildOfClass("Humanoid");
		if (humanoid === undefined || humanoid.Health <= 0) return false;
		const item = world.target(pe, Components.CurrentlyEquipped);
		return item !== undefined && world.get(item, Name) === WAND_NAME;
	}

	/** also rejects NaN */
	private inRange(player: Player, position: Vector3) {
		const root = player.Character?.PrimaryPart;
		return root !== undefined && root.Position.sub(position).Magnitude <= WAND_RANGE + 10;
	}

	/** a live npc (never a player) and its entity */
	private resolve(target: unknown): [Model, Entity] | undefined {
		if (!typeIs(target, "Instance") || !target.IsA("Model") || !target.IsDescendantOf(Workspace)) return;
		if (Players.GetPlayerFromCharacter(target) !== undefined) return;
		if (target.FindFirstChildOfClass("Humanoid") === undefined) return;
		const e = ref.find(target) as Entity | undefined;
		if (e === undefined || !world.contains(e)) return;
		return [target, e];
	}

	// ------------------------------- spawning -------------------------------

	private spawn(player: Player, request: WandSpawnRequest, position: Vector3) {
		if (!this.holdsWand(player) || !typeIs(position, "Vector3") || !this.inRange(player, position)) return;
		const now = os.clock();
		if (now - (this.lastSpawn.get(player) ?? 0) < SPAWN_COOLDOWN) return;
		if (CollectionService.GetTagged(WAND_TAG).size() >= WAND_MAX_NPCS) return;
		if (!NPC_CATEGORIES.includes(request.category) || !NPC_DIFFICULTIES.includes(request.difficulty)) return;

		const template = ReplicatedStorage.FindFirstChild("LCAssets")
			?.FindFirstChild("npcs")
			?.FindFirstChild(NPC_FOLDERS[request.category])
			?.FindFirstChild(request.model);
		if (template === undefined || !template.IsA("Model")) return;
		if (!template.FindFirstChild("HumanoidRootPart") || !template.FindFirstChildOfClass("Humanoid")) {
			warn(`[Wand] ${template.GetFullName()} needs a HumanoidRootPart and a Humanoid`);
			return;
		}
		this.lastSpawn.set(player, now);

		// spawn upright, facing the caster
		const casterAt = player.Character!.PrimaryPart!.Position;
		const at = position.add(new Vector3(0, liftOf(template), 0));
		const flat = new Vector3(casterAt.X, at.Y, casterAt.Z);
		const cframe = flat.sub(at).Magnitude > 0.1 ? CFrame.lookAt(at, flat) : new CFrame(at);

		let model: Model | undefined;
		if (request.category === "enemy") {
			const ids = BASE_WEAPON_IDS as readonly string[];
			if (!ids.includes(request.variant)) return;
			model = spawnNpc(request.variant, request.difficulty, cframe, request.reactive === true, template);
			if (model !== undefined) lockAccessoryHitboxes(model);
		} else {
			model = this.spawnPassive(template, cframe, request.category === "ally");
		}
		if (model === undefined) return;

		model.SetAttribute("NpcCategory", request.category);
		model.AddTag(WAND_TAG);
		const e = ref.find(model) as Entity | undefined;
		if (e !== undefined) world.add(e, Components.WandSpawned);
	}

	/** allies, merchants and benigns: no combat / ai components */
	private spawnPassive(template: Model, cframe: CFrame, isAlly: boolean): Model {
		const model = template.Clone();
		const hrp = model.FindFirstChild("HumanoidRootPart") as BasePart;
		const humanoid = model.FindFirstChildOfClass("Humanoid")!;
		model.PrimaryPart = hrp;
		humanoid.BreakJointsOnDeath = false;
		lockAccessoryHitboxes(model);
		hrp.Anchored = false;
		model.PivotTo(cframe);
		model.Parent = npcContainer();
		if (hrp.CanSetNetworkOwnership()[0]) hrp.SetNetworkOwner(undefined);

		const entity = world.entity();
		ref.set(model, entity);

		humanoid.Died.Once(() => {
			if (!world.contains(entity)) return;
			world.add(entity, Components.Dead);
			ragdollCharacter(model as Parameters<typeof ragdollCharacter>[0]);
			task.delay(0.5, () => {
				if (!world.contains(entity)) return;
				ref.delete(model);
				world.delete(entity);
				requestArchetypeCleanup();
				Debris.AddItem(model, CORPSE_LIFETIME);
			});
		});

		if (isAlly) {
			server.set_networked(entity);
			server.set_reliable(entity, Components.Ally);
			server.set_reliable(entity, Components.Health);
			server.set_reliable(entity, Components.ActiveStatusEffects);
			server.set_reliable(entity, Components.BloodPressure);
			server.set_reliable(entity, Components.BloodVolume);
			server.set_reliable(entity, Components.Saturation);
			server.set_reliable(entity, Components.HealthRegenRate);
		}

		world.set(entity, Name, model.Name);
		world.set(entity, Components.Transform, hrp.CFrame);
		world.set(entity, Components.Basepart, hrp);
		world.set(entity, Components.Humanoid, humanoid);
		const animator = humanoid.FindFirstChildOfClass("Animator");
		if (animator !== undefined) world.set(entity, Components.Animator, animator);

		if (isAlly) {
			initMedicalStats(entity);
			// same delay as FriendlyWilly, so the client has the model before the reference arrives
			task.delay(1, () => {
				if (!world.contains(entity)) return;
				world.set(entity, Components.Model, model);
				world.set(entity, Components.Ally, {
					displayName: template.Name,
					subtitle: "Ally",
					highlightColor: new Color3(0.43, 0.24, 0.13),
					wandSpawned: true,
					model,
				});
			});
		} else {
			world.set(entity, Components.Model, model);
		}
		return model;
	}

	// ------------------------------- deleting -------------------------------

	private remove(player: Player, target: Model) {
		if (!this.holdsWand(player) || !typeIs(target, "Instance") || !target.IsA("Model")) return;
		if (!target.IsDescendantOf(Workspace)) return;
		// only spawned npcs: the Workspace Willys and their button boards stay safe
		const isEnemy = target.Parent === getEnemyContainer();
		if (!isEnemy && !target.HasTag(WAND_TAG)) return;
		if (!this.inRange(player, target.GetPivot().Position)) return;

		for (const [other, grab] of this.grabs) if (grab.model === target) this.release(other);

		if (isEnemy) {
			deleteNpc(target); // also handles corpses whose entity is already gone
		} else {
			const e = ref.find(target) as Entity | undefined;
			if (e !== undefined) {
				ref.delete(target);
				if (world.contains(e)) world.delete(e);
			}
			target.Destroy();
		}
		requestArchetypeCleanup();
	}

	// ------------------------------- grabbing -------------------------------

	private grab(player: Player, target: Model) {
		if (!this.holdsWand(player) || this.grabs.has(player)) return;
		if (!typeIs(target, "Instance") || !target.IsA("Model") || !target.IsDescendantOf(Workspace)) return;

		const owner = Players.GetPlayerFromCharacter(target);
		if (owner === player) return;
		// if (owner !== undefined && player.GetAttribute(ADMIN_ATTRIBUTE) !== true) return; //disables it for non admins
		const e = ref.find(owner ?? target) as Entity | undefined;
		const humanoid = target.FindFirstChildOfClass("Humanoid");
		const root = target.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (e === undefined || !world.contains(e) || root === undefined) return;
		if (humanoid === undefined || humanoid.Health <= 0 || !this.inRange(player, root.Position)) return;
		if (owner !== undefined && root.Anchored) return; // something else is holding them
		for (const [, grab] of this.grabs) if (grab.model === target) return;

		// a seat weld would drag the seat along
		humanoid.SeatPart?.FindFirstChild("SeatWeld")?.Destroy();
		humanoid.Sit = false;

		const lift = liftOf(target);
		let tags: Tag[] = [];
		if (owner === undefined) {
			tags = behaviorTags().filter((tag) => world.has(e, tag));
			for (const tag of tags) world.remove(e, tag);
			world.remove(e, Components.Attacking);
			world.remove(e, Components.ActionRequest);
			world.remove(e, Components.ComboState);
			world.remove(e, Components.PathGoal);
			world.remove(e, Components.MemoryState);
		}

		target.PrimaryPart = root;
		root.Anchored = true;
		this.grabs.set(player, { model: target, root, entity: e, lift, tags, owner });
	}

	private move(player: Player, position: Vector3) {
		const grab = this.grabs.get(player);
		if (grab === undefined || !typeIs(position, "Vector3") || !this.inRange(player, position)) return;
		const rotation = grab.model.GetPivot().Rotation;
		grab.model.PivotTo(new CFrame(position.add(new Vector3(0, grab.lift, 0))).mul(rotation));
		if (world.contains(grab.entity)) world.set(grab.entity, Components.Transform, grab.root.CFrame);
	}

	private release(player: Player) {
		const grab = this.grabs.get(player);
		if (grab === undefined) return;
		this.grabs.delete(player);
		const { model, root, entity, tags } = grab;
		if (model.Parent === undefined) return;
		root.Anchored = false;
		root.AssemblyLinearVelocity = Vector3.zero;
		if (root.CanSetNetworkOwnership()[0]) root.SetNetworkOwner(grab.owner);
		if (!world.contains(entity) || world.has(entity, Components.Dead)) return;
		for (const tag of tags) world.add(entity, tag);
	}
}
