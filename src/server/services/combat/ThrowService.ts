//src/server/services/combat/ThrowService.ts
import { OnStart, Service } from "@flamework/core";
import { CollectionService, Players, ReplicatedStorage, RunService, Workspace } from "@rbxts/services";
import { Entity, Id, Name, pair, TagDiscriminator, Wildcard } from "@rbxts/jecs";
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
import { InventoryService } from "../inventory/InventoryService";
import { WorldItemService } from "../environment/WorldItemService";
import { OFFHAND_SLOT } from "shared/data/items/all";
import { setLighterCap } from "shared/utils/throwable/lighterCap";
import { FIRE } from "shared/data/settings/fireSettings";
import { igniteOilNear, pourOil } from "shared/utils/combat/fire/oil";
import { createFireZone } from "shared/utils/combat/fire/fireZones";
import { ignite } from "shared/utils/combat/fire/burning";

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
	private readonly soundOwner = new Map<Entity, Player>(); // walkman entity -> player whose inventory it's in

	// private readonly owners = new Map<Entity, Player>();
	// private readonly equipped = new Set<Entity>();
	// private elapsed = 0;

	private readonly fuel = new Map<Entity, number>();
	private readonly lastPour = new Map<Player, number>();
	private readonly tilt = new Map<Player, { v: number; at: number }>();
	private tiltOf(p: Player) {
		const t = this.tilt.get(p);
		return t !== undefined && os.clock() - t.at < 1 ? t.v : 0; // stale = upright
	}


	constructor(private readonly inventory: InventoryService, private readonly worldItemService: WorldItemService,) { }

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
				this.tiltOf(player) <= 0 &&
				!this.litLighters(player).some((i) => !i.offhand), // a lit offhand lighter may 
				
		);
		this.inventory.registerActionGuard((player, slots) => {
			if (this.busy.has(player) || this.tiltOf(player) > 0) return false;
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
				this.tiltOf(player) > 0 ||
				this.litLighters(player).some((i) => i.slot === slot),
		);
		this.inventory.registerSyncListener((player) => task.defer(() => this.publish(player)));

		const watch = (player: Player) => {
			player.CharacterAdded.Connect((character) => {
				const humanoid = character.WaitForChild("Humanoid") as Humanoid;
				humanoid.Died.Connect(() => this.onDied(player, character));
			});
		};

		this.inventory.registerSyncListener((player) => task.defer(() => this.refresh(player)));


		CollectionService.GetTagged("OilPuddle").forEach((p) => this.watchPuddle(p));
		CollectionService.GetInstanceAddedSignal("OilPuddle").Connect((p) => this.watchPuddle(p));


		Players.PlayerAdded.Connect(watch);
		Players.GetPlayers().forEach(watch);

		Players.PlayerRemoving.Connect((player) => {
			this.charges.delete(player);
			this.busy.delete(player);
			this.lighting.delete(player);
			
			for (const [e, o] of this.soundOwner) {
				if (o === player) { this.soundOwner.delete(e); this.stopMusic(e); }
			}
		});

		RemoteEvents.jerrycanPour.connect((player, tilt) => {
			if (!typeIs(tilt, "number") || tilt !== tilt) return;
			tilt = math.clamp(tilt, 0, 1);
			this.tilt.set(player, { v: tilt, at: os.clock() });

			const char = player.Character;	
			const item = this.held(player, false);
			if (char === undefined || item === undefined || item.name !== "Jerrycan") return;

			const now = os.clock();
			const dt = math.min(now - (this.lastPour.get(player) ?? now - 0.1), 0.25); // server owns dt
			this.lastPour.set(player, now);
			const left = pourOil({ character: char, tilt, dt, fuel: this.fuel.get(item.entity) ?? FIRE.oil.capacity });
			this.fuel.set(item.entity, left);
			char.SetAttribute("Fuel", left);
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
		const main = this.held(player, false);
		character.SetAttribute(
			"Fuel",
			main?.name === "Jerrycan" ? (this.fuel.get(main.entity) ?? FIRE.oil.capacity) : undefined,
		);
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
					const m = this.worldModels.get(entity);
					if (m !== undefined) {
						this.showEffects(m, true);
						if (item.name === "Lighter") {
							const handle = m.FindFirstChild("handle") as BasePart;
							createFireZone({ part: handle, radius: FIRE.lighter.radius, burnDuration: FIRE.lighter.stepBurnDuration,
								attacker, item: "Lighter", ignitesOil: true,
								isActive: () => world.has(entity, Components.Lit) && handle.Parent !== undefined });
						}
						if (item.name === "Lighter") setLighterCap(m, true, false);
						this.igniteOil(attacker, position);
					}
				}
			},
		});
	}

	private impact(attacker: Entity, itemName: string, stats: ThrowStats, charge: number, hit: RaycastResult) {
		if (stats.impact === "firepool") this.createFirePool(attacker, hit.Position, hit.Normal);

		const model = humanoidModelOf(hit.Instance);
		const humanoid = model?.FindFirstChildOfClass("Humanoid");
		if (model === undefined || humanoid === undefined || humanoid.Health <= 0) return;

		if (stats.impact === "firepool") ignite(model, FIRE.molotov.directHitBurn, attacker, itemName);
		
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

		model.Destroying.Connect(() => {
			this.worldModels.delete(entity);
			this.litWorld.delete(entity);
			this.shownEffects.delete(model);
		});
		this.repinCarrier(entity, model);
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
			this.refresh(player);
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
			if (lighter !== undefined) {
				setLighterCap(lighter, true);
				setEffects(lighter, true)};
		};
		let lit = false;
		const light = () => {
			if (lit) return;
			lit = true;
			click(); // never light the molotov without the lighter flame
			if (!world.contains(item.entity) || player.Character !== character) return;
			world.add(item.entity, Components.Lit);
			this.refresh(player);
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
		pool.Size = new Vector3(FIRE.molotov.poolRadius * 2, 0.2, FIRE.molotov.poolRadius * 2)
		pool.Color = new Color3(1, 0.3, 0);
		pool.Material = Enum.Material.Neon;
		pool.Transparency = 1;
		pool.Anchored = true;
		pool.CanCollide = false;
		pool.CanQuery = false;
		pool.CFrame = CFrame.lookAt(position, position.add(normal)).mul(CFrame.Angles(math.rad(-90), 0, 0));
		pool.Parent = getProjectileFolder();
		(pool.FindFirstChild("fire") as Sound | undefined)?.Play();
		(pool.FindFirstChild("glass") as Sound | undefined)?.Play();

		createFireZone({ part: pool, radius: FIRE.molotov.poolRadius, burnDuration: FIRE.molotov.burnDuration,
		attacker, item: "Molotov", lifetime: FIRE.molotov.poolDuration, ignitesOil: true, destroyPartOnEnd: true });

		// const burning = new Map<Model, number>(); // model -> burn end time
		// task.spawn(() => {
		// 	const started = os.clock();
		// 	while (os.clock() - started < FIRE_DURATION + BURN_LINGER) {
		// 		const now = os.clock();
		// 		if (now - started < FIRE_DURATION) {
		// 			for (const part of Workspace.GetPartBoundsInBox(pool.CFrame, new Vector3(10, 6, 10))) {
		// 				const model = humanoidModelOf(part);
		// 				if (model !== undefined) burning.set(model, now + BURN_LINGER);
		// 			}
		// 			this.igniteOil(attacker, pool.Position);
		// 		} else if (pool.Parent !== undefined) {
		// 			pool.Destroy();
		// 		}
		// 		for (const [model, endsAt] of burning) {
		// 			if (now > endsAt) burning.delete(model);
		// 			else this.burn(attacker, model, FIRE_DPS * FIRE_TICK);
		// 		}
		// 		task.wait(FIRE_TICK);
		// 	}
		// 	pool.Destroy();
		// });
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

	private igniteOil(attacker: Entity, position: Vector3, item = "Lighter") {
		igniteOilNear(position, FIRE.oil.ignitionRadius, attacker, item);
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
		this.soundOwner.set(item.entity, player);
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
		if (sound === undefined) return;
		if (sound.Parent !== parent) {
			const time = sound.TimePosition;
			sound.Parent = parent;
			sound.TimePosition = time;
		}
		const c = this.carriers.get(entity);
		if (c !== undefined && c !== parent) { c.Destroy(); this.carriers.delete(entity); }
	}

	// ------------------------------- per frame -------------------------------

	private showEffects(model: Model, lit: boolean) {
		if (this.shownEffects.get(model) === lit) return;
		this.shownEffects.set(model, lit);
		setEffects(model, lit);
	}

	private refresh(player: Player) {
		this.reconcile(player);
		this.publish(player);
	}

	/** Everything the old update() did, but only for ONE player and only when something changed. */
	private reconcile(player: Player) {
		const pe = ref.find(player);
		if (pe === undefined) return;
		const inv = world.get(pe, Components.Inventory) ?? [];
		const inInv = new Set<Entity>(inv);
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;

		const equipped = new Set<Entity>();
		for (const relation of [Components.CurrentlyEquipped, Components.OffhandEquipped]) {
			const e = world.target(pe, relation);
			if (e === undefined) continue;
			equipped.add(e);
			const model = world.get(e, Components.ItemModel);
			if (model === undefined) continue;
			const lit = world.has(e, Components.Lit);
			this.showEffects(model, lit);
			if (lit && world.get(e, Name) === "Lighter") this.igniteOil(pe, model.GetPivot().Position);
		}

		for (const e of inv) {
			this.litWorld.delete(e); // picked up
			if (!equipped.has(e) && world.has(e, Components.Lit)) world.remove(e, Components.Lit); // put away -> goes out

			const sound = this.sounds.get(e);
			if (sound === undefined) continue;
			this.soundOwner.set(e, player);
			if ((world.get(e, Components.InventoryItem)?.slot ?? "").sub(1, 1) === "B") {
				this.setMuffled(sound, true); // moved into backpack: keeps playing, quiet
			} else {
				if (sound.GetAttribute("Muffled") === true && sound.IsPlaying) this.silenceOthers(player, e);
				this.setMuffled(sound, false);
			}
			if (root !== undefined) this.moveSound(e, root);
		}

		// walkmans this player owned that are no longer in the inventory (dropped, thrown, deleted, respawned)
		for (const [e, owner] of this.soundOwner) {
			if (owner !== player || inInv.has(e)) continue;
			this.soundOwner.delete(e);
			const sound = this.sounds.get(e);
			if (sound === undefined || !world.contains(e)) { this.stopMusic(e); continue; }
			this.setMuffled(sound, false);
			const model = this.worldModels.get(e);
			const at = model !== undefined && model.Parent !== undefined ? model.GetPivot().Position : root?.Position;
			if (at !== undefined) this.carrierFor(e, at);
		}

		this.prune();
	}

	private prune() {
		for (const e of this.repeat) if (!world.contains(e)) this.repeat.delete(e);
		for (const [e] of this.lighterReadyAt) if (!world.contains(e)) this.lighterReadyAt.delete(e);
	}

	/** Oil ignites when a lit source is near it. Checked when the puddle appears and when something touches it. */
	private watchPuddle(part: Instance) {
		if (!part.IsA("BasePart")) return;
		part.CanTouch = true;
		part.Touched.Connect((other) => {
			const m = humanoidModelOf(other);
			const p = m !== undefined ? Players.GetPlayerFromCharacter(m) : undefined;
			const pe = p !== undefined ? ref.find(p) : undefined;
			if (p !== undefined && pe !== undefined && this.litLighters(p).size() > 0) this.igniteOil(pe, part.Position);
		});
		// lit sources that were already nearby when the puddle spawned
		for (const [e, attacker] of this.litWorld) {
			const m = this.worldModels.get(e);
			if (m !== undefined && m.Parent !== undefined && m.GetPivot().Position.sub(part.Position).Magnitude <= 10) {
				this.igniteOil(attacker, part.Position);
				return;
			}
		}
		for (const p of Players.GetPlayers()) {
			const pe = ref.find(p);
			if (pe === undefined) continue;
			for (const l of this.litLighters(p)) {
				const m = world.get(l.entity, Components.ItemModel);
				if (m !== undefined && m.GetPivot().Position.sub(part.Position).Magnitude <= 10) {
					this.igniteOil(pe, part.Position);
					return;
				}
			}
		}
	}

	/** A thrown item's sound carrier follows the flight (onStep), then gets pinned where it landed. */
	private repinCarrier(entity: Entity, model: Model) {
		const c = this.carriers.get(entity);
		if (c === undefined) return;
		c.Position = model.GetPivot().Position;
		task.delay(1.5, () => { // after the bounce settles
			if (model.Parent !== undefined && this.carriers.get(entity) === c) c.Position = model.GetPivot().Position;
		});
	}

}
