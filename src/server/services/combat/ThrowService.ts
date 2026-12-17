//src/server/services/combat/ThrowService.ts
import { OnStart, Service } from "@flamework/core";
import { CollectionService, Players, ReplicatedStorage, RunService, Workspace } from "@rbxts/services";
import { Entity, Name } from "@rbxts/jecs";
import { ref } from "@willy/jecs-utils";
import { RemoteEvents } from "server/network";
import world from "shared/world";
import Components from "shared/components";
import { ItemAssets } from "shared/data/items/modelassets";
import { HELD_HAND_ATTRIBUTE, prepareItemModel, weldItemToHand } from "shared/data/items/weldItems";
import { isThrowable, THROWABLE_STATS, ThrowStats } from "shared/data/items/playerStats/throwable";
import { WALKMAN_TRACKS } from "shared/data/items/walkmanTracks";
import { getProjectileFolder, setEffects, simulate, throwVelocity } from "shared/utils/throwable/projectile";
import { canDamage } from "shared/data/settings/settingRules";
import { damageNpc, rollStatusEffects, showDamageNumber } from "shared/utils/combat/damage";
import { applyNpcDamage } from "shared/utils/npc/attack/damagePlayerTarget";
import { InventoryService } from "../player/InventoryService";
import { WorldItemService } from "../environment/WorldItemService";
import { OFFHAND_SLOT } from "shared/data/items/all";
import { setLighterCap } from "shared/utils/throwable/lighterCap";

type Charge = { entity: Entity; started: number; offhand: boolean };

const LIGHT_IGNITE_AT = 0.6;
const LIGHT_FALLBACK = 2; // must be after the "light" marker
const LIGHT_DURATION = 3; // must be longer than the molotov light animation
const FIRE_DURATION = 10;
const FIRE_DPS = 10;
const FIRE_TICK = 0.5;
const BURN_LINGER = 3;
const UPDATE_INTERVAL = 0.1;
const litQuery = world.query(Components.Lit).cached();

type Held = { entity: Entity; name: string; slot: string; offhand: boolean };
// type Charge = { entity: Entity; started: number };

const soundName = (e: Entity) => `WalkmanMusic_${e}`;
const LIGHTER_COOLDOWN = 1.3;

function humanoidModelOf(inst: Instance): Model | undefined {
	let cur: Instance | undefined = inst;
	while (cur !== undefined) {
		if (cur.IsA("Model") && cur.FindFirstChildOfClass("Humanoid") !== undefined) return cur;
		cur = cur.Parent;
	}
	return undefined;
}

@Service({})
export class ThrowService implements OnStart {
	private readonly charges = new Map<Player, Charge>();
	private readonly busy = new Set<Player>();
	private readonly worldModels = new Map<Entity, Model>();
	private readonly sounds = new Map<Entity, Sound>();
	private readonly carriers = new Map<Entity, BasePart>();
	private readonly litWorld = new Map<Entity, Entity>(); // lit item in the world -> who threw it
	private readonly shownEffects = new Map<Model, boolean>();
	private readonly lighting = new Map<Player, { click: () => void; light: () => void }>();
	private readonly repeat = new Set<Entity>();
	private readonly lighterReadyAt = new Map<Entity, number>();

	private readonly owners = new Map<Entity, Player>();
	private readonly equipped = new Set<Entity>();
	private elapsed = 0;

	constructor(private readonly inventory: InventoryService, private readonly worldItemService: WorldItemService,) {}

	onStart() {
		// RemoteEvents.throwStart.connect((player) => this.startCharge(player));
		RemoteEvents.throwCancel.connect((player) => this.charges.delete(player));
		RemoteEvents.throwRelease.connect((player, direction, charge) => this.release(player, direction, charge));
		// RemoteEvents.itemUse.connect((player) => this.useItem(player));
		// RemoteEvents.walkmanControl.connect((player, action, track) => this.walkman(player, action, track));
		RemoteEvents.lightMarker.connect((player, marker) => {
			const l = this.lighting.get(player);
			if (marker === "click") l?.click();
			else if (marker === "light") l?.light();
		});

		RemoteEvents.throwStart.connect((player, offhand) => this.startCharge(player, offhand === true));
		RemoteEvents.itemUse.connect((player, offhand) => this.useItem(player, offhand === true));
		RemoteEvents.walkmanControl.connect((player, action, value, offhand) => this.walkman(player, action, value, offhand === true));


		// lit molotov / lighting animation: the item cannot be switched, moved or dropped
		this.inventory.registerSlotSwitchGuard(
			(player) =>
				!this.busy.has(player) &&
				this.litMolotov(player) === undefined &&
				!this.litLighters(player).some((i) => !i.offhand), // a lit offhand lighter may stay
		);
		this.inventory.registerActionGuard((player, slots) => {
			if (this.busy.has(player)) return false;
			const lit = this.litMolotov(player);
			if (lit !== undefined && slots.includes(lit.slot)) return false;
			for (const l of this.litLighters(player)) {
				if (!slots.includes(l.slot)) continue;
				const toOffhand = !l.offhand && slots.includes(OFFHAND_SLOT); // main -> offhand keeps it lit
				if (!toOffhand) return false;
			}
			return true;
		});
		this.inventory.registerDropInterceptor(
			(player, _e, slot) =>
				this.busy.has(player) ||
				this.litMolotov(player)?.slot === slot ||
				this.litLighters(player).some((i) => i.slot === slot),
		);
		this.inventory.registerSyncListener((player) => task.defer(() => this.publish(player)));

		const watch = (player: Player) => {
			player.CharacterAdded.Connect((character) => {
				const humanoid = character.WaitForChild("Humanoid") as Humanoid;
				humanoid.Died.Connect(() => this.onDied(player, character));
			});
		};
		Players.PlayerAdded.Connect(watch);
		Players.GetPlayers().forEach(watch);
		Players.PlayerRemoving.Connect((player) => {
			this.charges.delete(player);
			this.busy.delete(player);
			this.lighting.delete(player);
		});

		RunService.Heartbeat.Connect((dt) => {
			this.elapsed += dt;
			if (this.elapsed < UPDATE_INTERVAL) return;
			this.elapsed = 0;
			this.update();
		});
	}

	// ------------------------------- queries -------------------------------

	private held(player: Player, offhand: boolean): Held | undefined {
		const playerEntity = ref.find(player);
		if (playerEntity === undefined) return;
		const relation = offhand ? Components.OffhandEquipped : Components.CurrentlyEquipped;
		const entity = world.target(playerEntity, relation);
		if (entity === undefined) return;
		const name = world.get(entity, Name);
		const slot = world.get(entity, Components.InventoryItem)?.slot;
		if (name === undefined || slot === undefined) return;
		return { entity, name, slot, offhand };
	}

	private litLighters(player: Player): Held[] {
		const out: Held[] = [];
		for (const offhand of [false, true]) {
			const i = this.held(player, offhand);
			if (i?.name === "Lighter" && world.has(i.entity, Components.Lit)) out.push(i);
		}
		return out;
	}

	private litMolotov(player: Player): Held | undefined {
		for (const offhand of [false, true]) {
			const item = this.held(player, offhand);
			if (item?.name === "Molotov" && world.has(item.entity, Components.Lit)) return item;
		}
		return undefined;
	}

	/** lit molotov first (either hand), otherwise the main hand item. Unlit molotovs are never thrown. */
	private throwTarget(player: Player, offhand: boolean): Held | undefined {
		if (offhand && player.Character?.GetAttribute("OffhandRole") !== "Akimbo") return undefined;
		const item = this.held(player, offhand);
		if (item === undefined || !isThrowable(item.name)) return undefined;
		if (item.name === "Molotov" && !world.has(item.entity, Components.Lit)) return undefined;
		return item;
	}

	private hasLighter(player: Player) {
		return this.inventory.getProfile(player)?.Data.Items.some((i) => i.name === "Lighter") === true;
	}

	private publish(player: Player) {
		const character = player.Character;
		if (character === undefined) return;
		for (const offhand of [false, true]) {
			const item = this.held(player, offhand);
			character.SetAttribute(offhand ? "LitOff" : "LitMain", item !== undefined && world.has(item.entity, Components.Lit));
			character.SetAttribute(
				offhand ? "WalkmanOff" : "WalkmanMain",
				item !== undefined && item.name === "Walkman" && this.sounds.has(item.entity) ? soundName(item.entity) : undefined,
			);
		}
	}

	// ------------------------------- throwing -------------------------------

	private startCharge(player: Player, offhand: boolean) {
		if (this.busy.has(player)) return;
		const item = this.throwTarget(player, offhand);
		if (item !== undefined) this.charges.set(player, { entity: item.entity, started: os.clock(), offhand });
	}

	private release(player: Player, direction: Vector3, clientCharge: number) {
		const state = this.charges.get(player);
		this.charges.delete(player);
		if (state === undefined || this.busy.has(player)) return;
		if (!typeIs(direction, "Vector3") || !typeIs(clientCharge, "number") || clientCharge !== clientCharge) return;
		if (!(direction.Magnitude > 0.5 && direction.Magnitude < 1.5)) return;

		const item = this.throwTarget(player, state.offhand);
		const character = player.Character;
		const head = character?.FindFirstChild("Head") as BasePart | undefined;
		const attacker = ref.find(player);
		if (item === undefined || item.entity !== state.entity) return;
		if (character === undefined || head === undefined || attacker === undefined) return;

		const stats = THROWABLE_STATS[item.name]!;
		// never more than the server saw being held (+ a little latency slack)
		const charge = math.clamp(math.min(clientCharge, (os.clock() - state.started + 0.2) / stats.chargeTime), 0, 1);
		const lit = world.has(item.entity, Components.Lit);
		world.remove(item.entity, Components.Lit);

		const entity = this.inventory.takeOne(player, item.slot, !stats.consumed);
		const origin = head.Position;
		const velocity = throwVelocity(item.name, direction, charge);
		RemoteEvents.throwVisual.except(player, player.UserId, item.name, origin, velocity, lit);
		this.publish(player);

		let carrier: BasePart | undefined;
		if (entity !== undefined && this.sounds.has(entity)) carrier = this.carrierFor(entity, origin);

		simulate({
			origin,
			velocity,
			gravity: stats.gravity,
			exclude: [character],
			onStep: (position) => {
				if (carrier !== undefined) carrier.Position = position;
			},
			onEnd: (hit, position, v) => {
				if (hit !== undefined) this.impact(attacker, item.name, stats, charge, hit);
				if (entity === undefined) return;
				this.spawnWorldItem(entity, item.name, stats, hit, position, v, lit);
				if (lit) {
					world.add(entity, Components.Lit);
					this.litWorld.set(entity, attacker);
				}
			},
		});
	}

	private impact(attacker: Entity, itemName: string, stats: ThrowStats, charge: number, hit: RaycastResult) {
		if (stats.impact === "firepool") this.createFirePool(attacker, hit.Position, hit.Normal);

		const model = humanoidModelOf(hit.Instance);
		const humanoid = model?.FindFirstChildOfClass("Humanoid");
		if (model === undefined || humanoid === undefined || humanoid.Health <= 0) return;

		const victimPlayer = Players.GetPlayerFromCharacter(model);
		if (stats.impact === "stain" && victimPlayer !== undefined) RemoteEvents.screenStain.fire(victimPlayer);

		const victim = ref.find(victimPlayer ?? model);
		if (stats.damage <= 0 || victim === undefined || !canDamage(attacker, victim)) return;

		const headshot = hit.Instance.Name === "Head";
		const multiplier = 1 + (stats.maxChargeMultiplier - 1) * charge;
		const damage = math.floor(stats.damage * multiplier * (headshot ? stats.headMultiplier : 1) + 0.5);

		if (victimPlayer !== undefined) {
			applyNpcDamage(attacker, victim, humanoid, damage, "shot", itemName);
			return;
		}
		const remaining = damageNpc(victim, model, damage, { attacker, item: itemName });
		if (remaining === undefined) return;
		showDamageNumber(model, `-${damage}  (${remaining})`);

		const effects = {
			bleedChance: stats.bleedChance * charge,
			fractureChance: stats.fractureChance * charge,
		} as Parameters<typeof rollStatusEffects>[1];
		// full power headshot with a bleeding item = profuse bleeding (several wounds)
		const rolls = headshot && charge >= 0.99 && stats.bleedChance > 0 ? 3 : 1;
		for (let i = 0; i < rolls; i++) rollStatusEffects(victim, effects, hit.Instance.Name);
	}

	// ------------------------------- world items -------------------------------

	private spawnWorldItem(
		entity: Entity,
		itemName: string,
		stats: ThrowStats,
		hit: RaycastResult | undefined,
		position: Vector3,
		velocity: Vector3,
		lit = false,
	) {
		const template = ItemAssets[itemName];
		if (template === undefined) return;
		const model = template.Clone();
		prepareItemModel(model);
		setEffects(model, false);
		if (itemName === "Lighter") setLighterCap(model, lit, false);
		const handle = model.FindFirstChild("handle") as BasePart;
		model.PrimaryPart = handle;

		const forward = velocity.Magnitude > 0.1 ? velocity.Unit : new Vector3(0, -1, 0);
		const offset = stats.embed || hit === undefined ? new Vector3() : hit.Normal.mul(handle.Size.Magnitude / 2);
		const at = position.add(offset);
		model.PivotTo(CFrame.lookAt(at, at.add(forward)).mul(stats.rotationOffset));
		model.Parent = Workspace;

		if (stats.embed && hit !== undefined) {
			if (humanoidModelOf(hit.Instance) !== undefined || !hit.Instance.Anchored) {
				const weld = new Instance("WeldConstraint");
				weld.Part0 = hit.Instance;
				weld.Part1 = handle;
				weld.Parent = handle;
			} else {
				handle.Anchored = true;
			}
		} else {
			handle.CanCollide = true;
			handle.Massless = false;
			handle.AssemblyLinearVelocity =
				hit !== undefined
					? velocity.sub(hit.Normal.mul(2 * velocity.Dot(hit.Normal))).mul(stats.bounce)
					: velocity;
		}

		// setLighterCap(model, true, false)?

		ref.set(model, entity);
		this.worldItemService.adopt(entity, model);
		world.add(entity, Components.WorldItem);
		world.set(entity, Components.Transform, model.GetPivot());
		this.worldModels.set(entity, model);
	}

	// ------------------------------- lighter / molotov -------------------------------

	private useItem(player: Player, offhand: boolean) {
		if (this.busy.has(player)) return;
		if (offhand && player.Character?.GetAttribute("OffhandRole") !== "Akimbo") return;
		const item = this.held(player, offhand);
		if (item?.name === "Lighter") {
			const now = os.clock();

			//stop spamming
			if (now < (this.lighterReadyAt.get(item.entity) ?? 0) - 0.1) return; // 0.1 = latency slack
			this.lighterReadyAt.set(item.entity, now + LIGHTER_COOLDOWN);

			if (world.has(item.entity, Components.Lit)) world.remove(item.entity, Components.Lit);
			else world.add(item.entity, Components.Lit);
			this.publish(player);
		} else if (item?.name === "Molotov" && !world.has(item.entity, Components.Lit) && this.hasLighter(player)) {
			this.lightMolotov(player, item);
		}
	}

	/** the lighter takes over the other hand for the length of the animation */
	private lightMolotov(player: Player, item: Held) {
		//"click" - turn on lighter
		//"light" - light molotov
		const character = player.Character;
		if (character === undefined) return;
		this.busy.add(player);
		this.charges.delete(player);

		const mainHand = (character.GetAttribute(HELD_HAND_ATTRIBUTE) as Hand | undefined) ?? "Right";
		const molotovHand: Hand = item.offhand ? (mainHand === "Right" ? "Left" : "Right") : mainHand;
		const lighterHand: Hand = molotovHand === "Right" ? "Left" : "Right";

		const other = this.held(player, !item.offhand);
		const otherModel = other !== undefined ? world.get(other.entity, Components.ItemModel) : undefined;
		const hidden = new Map<BasePart, number>();
		for (const d of otherModel?.GetDescendants() ?? []) {
			if (d.IsA("BasePart")) {
				hidden.set(d, d.Transparency);
				d.Transparency = 1;
			}
		}

		const lighter = ItemAssets["Lighter"]?.Clone();
		if (lighter !== undefined) {
			prepareItemModel(lighter);
			setEffects(lighter, false);
			lighter.Parent = character;
			weldItemToHand(lighter, character, lighterHand);
		}

		character.SetAttribute("LightingHand", lighterHand);

		let clicked = false;
		const click = () => {
			if (clicked) return;
			clicked = true;
			if (lighter !== undefined) setEffects(lighter, true);
		};
		let lit = false;
		const light = () => {
			if (lit) return;
			lit = true;
			click(); // never light the molotov without the lighter flame
			if (!world.contains(item.entity) || player.Character !== character) return;
			world.add(item.entity, Components.Lit);
			this.publish(player);
		};
		this.lighting.set(player, { click, light });

		task.delay(LIGHT_FALLBACK, light);
		task.delay(LIGHT_DURATION, () => {
			this.lighting.delete(player);
			lighter?.Destroy();
			for (const [part, transparency] of hidden) part.Transparency = transparency;
			character.SetAttribute("LightingHand", undefined);
			this.busy.delete(player);
		});
	}

	private onDied(player: Player, character: Model) {
		this.charges.delete(player);
		const lit = this.litMolotov(player);
		const root = character.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const attacker = ref.find(player);
		if (lit === undefined || root === undefined || attacker === undefined) return;
		world.remove(lit.entity, Components.Lit);
		this.inventory.takeOne(player, lit.slot, false);
		this.createFirePool(attacker, root.Position.sub(new Vector3(0, 3, 0)), new Vector3(0, 1, 0));
	}

	// ------------------------------- fire -------------------------------

	private createFirePool(attacker: Entity, position: Vector3, normal: Vector3) {
		const pool = ReplicatedStorage.LCAssets.effects.particles.Flame.Clone();
		pool.Name = "FirePool";
		pool.Size = new Vector3(10, 0.2, 10);
		pool.Color = new Color3(1, 0.3, 0);
		pool.Material = Enum.Material.Neon;
		pool.Transparency = 1;
		pool.Anchored = true;
		pool.CanCollide = false;
		pool.CanQuery = false;
		pool.CFrame = CFrame.lookAt(position, position.add(normal)).mul(CFrame.Angles(math.rad(-90), 0, 0));
		pool.Parent = getProjectileFolder();
		(pool.FindFirstChild("fire") as Sound|undefined)?.Play();
		(pool.FindFirstChild("glass") as Sound|undefined)?.Play();


		const burning = new Map<Model, number>(); // model -> burn end time
		task.spawn(() => {
			const started = os.clock();
			while (os.clock() - started < FIRE_DURATION + BURN_LINGER) {
				const now = os.clock();
				if (now - started < FIRE_DURATION) {
					for (const part of Workspace.GetPartBoundsInBox(pool.CFrame, new Vector3(10, 6, 10))) {
						const model = humanoidModelOf(part);
						if (model !== undefined) burning.set(model, now + BURN_LINGER);
					}
					this.igniteOil(attacker, pool.Position);
				} else if (pool.Parent !== undefined) {
					pool.Destroy();
				}
				for (const [model, endsAt] of burning) {
					if (now > endsAt) burning.delete(model);
					else this.burn(attacker, model, FIRE_DPS * FIRE_TICK);
				}
				task.wait(FIRE_TICK);
			}
			pool.Destroy();
		});
	}

	private burn(attacker: Entity, model: Model, damage: number) {
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		if (humanoid === undefined || humanoid.Health <= 0) return;
		const victimPlayer = Players.GetPlayerFromCharacter(model);
		const victim = ref.find(victimPlayer ?? model);
		if (victim === undefined || !canDamage(attacker, victim)) return;
		if (victimPlayer !== undefined) applyNpcDamage(attacker, victim, humanoid, damage, "shot", "Molotov");
		else damageNpc(victim, model, damage, { attacker, item: "Molotov" });
	}

	private igniteOil(attacker: Entity, position: Vector3) {
		for (const part of CollectionService.GetTagged("OilPuddle")) {
			if (!part.IsA("BasePart") || part.Position.sub(position).Magnitude > 10) continue;
			CollectionService.RemoveTag(part, "OilPuddle");
			const normal = (part.GetAttribute("SurfaceNormal") as Vector3 | undefined) ?? new Vector3(0, 1, 0);
			const at = part.Position;
			part.Destroy();
			this.createFirePool(attacker, at, normal);
		}
	}

	// ------------------------------- walkman -------------------------------

	private walkman(player: Player, action: "select" | "toggle" | "seek" | "repeat", value: number, offhand: boolean) {
		if (this.busy.has(player)) return;
		if (!typeIs(value, "number") || value !== value) return;
		if (offhand && player.Character?.GetAttribute("OffhandRole") !== "Akimbo") return;
		const item = this.held(player, offhand);
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (item === undefined || item.name !== "Walkman" || root === undefined) return;

		let sound = this.sounds.get(item.entity);
		if (action === "toggle") {
			if (sound === undefined) return;
			if (sound.IsPlaying) sound.Pause();
			else {
				this.silenceOthers(player, item.entity);
				sound.Resume();
			}
			return;
		}
		if (action === "seek") {
			if (sound !== undefined) sound.TimePosition = math.clamp(value, 0, sound.TimeLength);
			return;
		}
		if (action === "repeat") {
			if (this.repeat.has(item.entity)) this.repeat.delete(item.entity);
			else this.repeat.add(item.entity);
			if (sound !== undefined) sound.Looped = this.repeat.has(item.entity);
			return;
		}

		const entry = WALKMAN_TRACKS[value];
		if (entry === undefined) return;
		this.silenceOthers(player, item.entity); // one track per player
		sound?.Destroy();
		sound = new Instance("Sound");
		sound.Name = soundName(item.entity);
		sound.SoundId = entry.soundId;
		sound.PlaybackSpeed = entry.playbackSpeed ?? 1;
		sound.Volume = entry.volume ?? 0.5;
		sound.SetAttribute("BaseVolume", sound.Volume);
		sound.Looped = this.repeat.has(item.entity);
		sound.RollOffMaxDistance = 60;
		sound.Parent = root;
		const created = sound;
		created.Ended.Connect(() => this.stopMusic(item.entity, created));
		created.Play();
		this.sounds.set(item.entity, created);
		this.publish(player);
	}

	/** hotbar walkmans of this player pause, backpack ones are stopped */
	private silenceOthers(player: Player, except: Entity) {
		const playerEntity = ref.find(player);
		if (playerEntity === undefined) return;
		for (const e of world.get(playerEntity, Components.Inventory) ?? []) {
			if (e === except) continue;
			const sound = this.sounds.get(e);
			if (sound === undefined) continue;
			if ((world.get(e, Components.InventoryItem)?.slot ?? "").sub(1, 1) === "B") this.stopMusic(e);
			else sound.Pause();
		}
	}

	private setMuffled(sound: Sound, on: boolean) {
		if ((sound.GetAttribute("Muffled") === true) === on) return;
		sound.SetAttribute("Muffled", on);
		let fx = sound.FindFirstChild("Muffle") as EqualizerSoundEffect | undefined;
		if (fx === undefined) {
			fx = new Instance("EqualizerSoundEffect");
			fx.Name = "Muffle";
			fx.LowGain = 0;
			fx.MidGain = -25;
			fx.HighGain = -80;
			fx.Parent = sound;
		}
		fx.Enabled = on;
		sound.Volume = ((sound.GetAttribute("BaseVolume") as number | undefined) ?? 0.5) * (on ? 0.3 : 1);
		sound.RollOffMaxDistance = on ? 20 : 60;
	}

	private stopMusic(entity: Entity, sound = this.sounds.get(entity)) {
		sound?.Destroy();
		if (this.sounds.get(entity) !== sound) return;
		this.sounds.delete(entity);
		this.carriers.get(entity)?.Destroy();
		this.carriers.delete(entity);
	}

	/** invisible part that holds the music while the walkman is out in the world */
	private carrierFor(entity: Entity, position: Vector3): BasePart {
		let carrier = this.carriers.get(entity);
		if (carrier === undefined || carrier.Parent === undefined) {
			carrier = new Instance("Part");
			carrier.Name = "SoundCarrier";
			carrier.Size = new Vector3(0.2, 0.2, 0.2);
			carrier.Transparency = 1;
			carrier.Anchored = true;
			carrier.CanCollide = false;
			carrier.CanQuery = false;
			carrier.Position = position;
			carrier.Parent = getProjectileFolder();
			this.carriers.set(entity, carrier);
		}
		this.moveSound(entity, carrier);
		return carrier;
	}

	private moveSound(entity: Entity, parent: Instance) {
		const sound = this.sounds.get(entity);
		if (sound === undefined || sound.Parent === parent) return;
		const time = sound.TimePosition;
		sound.Parent = parent;
		sound.TimePosition = time;
	}

	// ------------------------------- per frame -------------------------------

	private showEffects(model: Model, lit: boolean) {
		if (this.shownEffects.get(model) === lit) return;
		this.shownEffects.set(model, lit);
		setEffects(model, lit);
	}

	private update() {
		const owners = this.owners;
		const equipped = this.equipped;
		owners.clear();
		equipped.clear();

		for (const player of Players.GetPlayers()) {
			const playerEntity = ref.find(player);
			if (playerEntity === undefined) continue;
			for (const e of world.get(playerEntity, Components.Inventory) ?? []) owners.set(e, player);

			for (const relation of [Components.CurrentlyEquipped, Components.OffhandEquipped]) {
				const e = world.target(playerEntity, relation);
				if (e === undefined) continue;
				equipped.add(e);
				const model = world.get(e, Components.ItemModel);
				if (model === undefined) continue;
				const lit = world.has(e, Components.Lit);
				this.showEffects(model, lit);
				if (lit && world.get(e, Name) === "Lighter") this.igniteOil(playerEntity, model.GetPivot().Position);
			}
		}

		// a lighter that is put away goes out. Collect first: don't change components mid-query
		const putAway: Entity[] = [];
		for (const [e] of litQuery) {
			if (owners.has(e) && !equipped.has(e)) putAway.push(e);
		}
		for (const e of putAway) world.remove(e, Components.Lit);

		for (const [e, attacker] of this.litWorld) {
			const model = this.worldModels.get(e);
			if (!world.contains(e) || owners.has(e) || model === undefined || model.Parent === undefined) {
				this.litWorld.delete(e);
				continue;
			}
			if (this.shownEffects.get(model) !== true) {
				this.showEffects(model, true);
				if (model.Name === "Lighter") setLighterCap(model, true, false);
			}
			this.igniteOil(attacker, model.GetPivot().Position);
		}

		for (const [e, sound] of this.sounds) {
			if (!world.contains(e)) {
				this.stopMusic(e);
				continue;
			}
			const owner = owners.get(e);
			if (owner !== undefined) {
				const slot = world.get(e, Components.InventoryItem)?.slot ?? "";
				if (slot.sub(1, 1) === "B") {
					this.setMuffled(sound, true); // keeps playing, quiet
				} else {
					// pulled back out of the backpack while playing: it takes over from any other hotbar walkman
					if (sound.GetAttribute("Muffled") === true && sound.IsPlaying) this.silenceOthers(owner, e);
					this.setMuffled(sound, false);
				}
				const root = owner.Character?.FindFirstChild("HumanoidRootPart");
				if (root !== undefined) this.moveSound(e, root);
				continue;
			}
			this.setMuffled(sound, false);
			const model = this.worldModels.get(e);
			if (model !== undefined && model.Parent !== undefined) {
				const position = model.GetPivot().Position;
				this.carrierFor(e, position).Position = position;
			}
		}

		for (const [model] of this.shownEffects) if (model.Parent === undefined) this.shownEffects.delete(model);
		for (const [e, model] of this.worldModels) if (model.Parent === undefined) this.worldModels.delete(e);

		// these two were never cleared, so they grew for the life of the server
		for (const e of this.repeat) if (!world.contains(e)) this.repeat.delete(e);
		for (const [e] of this.lighterReadyAt) if (!world.contains(e)) this.lighterReadyAt.delete(e);
	}
}
