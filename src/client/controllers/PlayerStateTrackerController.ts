//src/client/controllers/PlayerStateTrackerController.ts
import { Controller, OnRender, OnStart } from "@flamework/core";
import { Players, Workspace } from "@rbxts/services";
import { observer, ref } from "@willy/jecs-utils";
import { atom, subscribe } from "@rbxts/charm";

import Components from "shared/components";
import {
	currentStaminaAtom,
	maxStaminaAtom,
	currentHealthAtom,
	maxHealthAtom,
	currentBloodAtom,
	maxBloodAtom,
	activeStatusEffectsAtom,
	playerActionAtom,
	playerListAtom,
	bloodPressureAtom,
	bloodVolumeAtom,
	speedAtom,
	healthRegenAtom,
	saturationAtom,
} from "client/clientAtoms";
import world, { replicator } from "shared/world";
import { ClientContext } from "shared/ClientContext";
import { RemoteEvents } from "client/network";
import { Entity, OnRemove, Wildcard, pair } from "@rbxts/jecs";
import { refreshColors } from "client/clientutils/buttonsetup/clientSetupFriendlyWilly";
import { getLocalPlayerEntity } from "client/clientutils/getLocalPlayerEntity";
import { getHighlightColor } from "shared/data/settings/clientSettings";
// import { getLocalPlayerEntity } from "client/clientutils/getLocalPlayerEntity";

type StateKey = keyof PlayerBehaviorState;
type StateListener<K extends StateKey> = (newState: PlayerBehaviorState[K], oldState: PlayerBehaviorState[K]) => void;

// Tweak to taste.
const MOVE_DEADZONE = 0.1; // MoveDirection magnitude under this counts as standing still
const FORWARD_THRESHOLD = 0.5; // forward/back component needed to count as advancing/retreating

function playerListEqual(a: PlayerListData[], b: PlayerListData[]): boolean {
	if (a.size() !== b.size()) return false;
	for (let i = 0; i < a.size(); i++) {
		const x = a[i];
		const y = b[i];
		if (
			x.username !== y.username ||
			x.name !== y.name ||
			x.health !== y.health ||
			x.scrips !== y.scrips ||
			x.highlightColor !== y.highlightColor ||
			x.statusEffects !== y.statusEffects
		) {
			return false;
		}
	}
	return true;
}

@Controller({})
export class PlayerStateController implements OnStart, OnRender {
	movementState: MovementState = "idle";
	environmentState: EnvironmentState = "plainsight";
	bodyState: BodyState = "standing";
	speedState: SpeedState = "walking";
	actionState: ActionState = "idle";

	private playerListDirty = false;

	private humanoid?: Humanoid;
	private listeners = new Map<StateKey, Set<(n: never, o: never) => void>>();

	private localEntity?: Entity;
	private syncAccum = 0;

	constructor() {
		ClientContext.PlayerStateController = this;
	}

	onStart(): void {
		const player = Players.LocalPlayer;
		if (player.Character) this.bindCharacter(player.Character);
		player.CharacterAdded.Connect((char) => this.bindCharacter(char));

		// const syncAll = (e: Entity) => {
		// 	syncStamina(e);
		// 	syncHealth(e);
		// 	syncBlood(e);
		// 	syncStatusEffects(e);
		// };

		// observer(world.query(Components.UserId), (e) => {
		// 	if (world.get(e, Components.UserId) === Players.LocalPlayer.UserId) {
		// 		ref.set(Players.LocalPlayer, e);
		// 		syncAll(e);
		// 	}
		// });

		const syncStamina = (e: Entity) => {
			if (e !== ref.find(Players.LocalPlayer)) return;
			const s = world.get(e, Components.Stamina);
			if (s === undefined) return;
			currentStaminaAtom(s.current);
			maxStaminaAtom(s.max);
		};

		const syncHealth = (e: Entity) => {
			if (e !== ref.find(Players.LocalPlayer)) return;
			const h = world.get(e, Components.Health);
			if (h === undefined) return;
			currentHealthAtom(h.current);
			maxHealthAtom(h.max);
		};

		const syncBlood = (e: Entity) => {
			if (e !== ref.find(Players.LocalPlayer)) return;
			const b = world.get(e, Components.Blood);
			if (b === undefined) return;
			currentBloodAtom(b.current);
			maxBloodAtom(b.max);
		};

		const syncStatusEffects = (e: Entity) => {
			if (e !== ref.find(Players.LocalPlayer)) return;
			const fx = world.get(e, Components.ActiveStatusEffects);
			if (fx === undefined) return;
			activeStatusEffectsAtom(fx);
			refreshColors();
		};

		// re-run everything for the local player entity

		observer(world.query(Components.Player), (e) => {
			if (world.get(e, Components.Player) === Players.LocalPlayer) {
				ref.set(Players.LocalPlayer, e);
				// syncAll(e); // the other components may have arrived first and been skipped
			}
		});
		observer(world.query(Components.Stamina), syncStamina);
		observer(world.query(Components.Health), syncHealth);
		observer(world.query(Components.Blood), syncBlood);
		observer(world.query(Components.ActiveStatusEffects), syncStatusEffects);

		// sweep for anything that arrived before the observers existed
		// const localEntity = getLocalPlayerEntity();
		// if (localEntity !== undefined) syncAll(localEntity);

		observer(world.query(Components.Player), () => this.markPlayerListDirty());
		observer(world.query(Components.Health), () => this.markPlayerListDirty());
		observer(world.query(Components.ActiveStatusEffects), () => this.markPlayerListDirty());
		// observer(world.query(Components.Ally), () => this.markPlayerListDirty());

		//ally reference setting
		const linked = new Map<Entity, Model>();
		const linkAlly = (e: Entity) => {
			const model = world.get(e, Components.Ally)?.model;
			if (model === undefined) return;
			linked.set(e, model);
			ref.set(model, e);
		};

		world.set(Components.Ally, OnRemove, (e: Entity) => {
			const model = linked.get(e);
			if (model !== undefined) ref.delete(model);
			linked.delete(e);
			this.markPlayerListDirty(); // deferred, so the entity is gone by the time it rebuilds
		});

		observer(world.query(Components.Ally), (e) => {
			linkAlly(e);
			this.markPlayerListDirty();
		});
		for (const [e] of world.query(Components.Ally)) linkAlly(e); // ones that arrived earlier

		//walkspeed syncing
		const syncFinalStats = (e: Entity) => {
			if (e !== ref.find(Players.LocalPlayer)) return;
			const stats = world.get(e, Components.FinalStats);
			if (stats === undefined || this.humanoid === undefined) return;
			this.humanoid.WalkSpeed = stats.speed;
		};

		observer(world.query(Components.FinalStats), syncFinalStats);

		const localOnly = (e: Entity) => e === ref.find(Players.LocalPlayer);
		observer(world.query(Components.Saturation), (e) => {
			if (localOnly(e)) saturationAtom(world.get(e, Components.Saturation) ?? 1);
		});
		observer(world.query(Components.HealthRegenRate), (e) => {
			if (localOnly(e)) healthRegenAtom(world.get(e, Components.HealthRegenRate) ?? 0);
		});

		Players.PlayerRemoving.Connect((leaving) => this.refreshPlayerList(leaving));

		subscribe(playerActionAtom, (now, prev) => {
			// print("wah");
			RemoteEvents.updatePlayerBehavior(now);
		});

		// end of onStart, after registering hooks/observers
		this.refreshPlayerList();
		// and after a short delay, to cover late initial sync
		task.delay(1, () => this.refreshPlayerList());
	}

	onRender(dt: number): void {
		this.updateMovementState();

		this.syncAccum += dt;
		//keep this for 100 health
		if (this.syncAccum >= 0.1) {
			this.syncAccum = 0;
			const e = getLocalPlayerEntity(); // requests a resync by itself when missing
			if (e !== undefined) this.syncAll(e);
		}
	}

	// ---------- Setters ----------

	setMovementState(state: MovementState) {
		this.set("movementState", state);
		this.updateAtomField("movementState", state);
	}

	setEnvironmentState(state: EnvironmentState) {
		this.set("environmentState", state);
		this.updateAtomField("environmentState", state);
	}

	setBodyState(state: BodyState) {
		this.set("bodyState", state);
		this.updateAtomField("bodyState", state);
	}

	setSpeedState(state: SpeedState) {
		this.set("speedState", state);
		this.updateAtomField("speedState", state);
	}

	setActionState(state: ActionState) {
		this.set("actionState", state);
		this.updateAtomField("actionState", state);
	}

	// ---------- Getters / helpers ----------

	isMeleeing(): boolean {
		return this.actionState !== "idle";
	}

	isStrafing(): boolean {
		return this.movementState === "strafingleft" || this.movementState === "strafingright";
	}

	/** Subscribe to changes of one state. Returns a disconnect function. */
	onChange<K extends StateKey>(key: K, listener: StateListener<K>): () => void {
		let set = this.listeners.get(key);
		if (!set) {
			set = new Set();
			this.listeners.set(key, set);
		}
		const fn = listener as unknown as (n: never, o: never) => void;
		set.add(fn);
		return () => set!.delete(fn);
	}

	// ---------- Internals ----------

	private set<K extends StateKey>(key: K, value: PlayerBehaviorState[K]) {
		const old = this[key] as PlayerBehaviorState[K];
		if (old === value) return;
		(this as unknown as PlayerBehaviorState)[key] = value;

		const set = this.listeners.get(key);
		if (set) {
			for (const fn of set) (fn as unknown as StateListener<K>)(value, old);
		}
	}

	/** Helper to keep atom updates dry across all property setters */
	private updateAtomField<K extends StateKey>(key: K, value: PlayerBehaviorState[K]) {
		const prev = playerActionAtom();
		if (prev[key] === value) return; // Prevent redundant atom updates if value is unchanged

		playerActionAtom({
			actionState: key === "actionState" ? (value as ActionState) : prev.actionState,
			bodyState: key === "bodyState" ? (value as BodyState) : prev.bodyState,
			movementState: key === "movementState" ? (value as MovementState) : prev.movementState,
			environmentState: key === "environmentState" ? (value as EnvironmentState) : prev.environmentState,
			speedState: key === "speedState" ? (value as SpeedState) : prev.speedState,
		});
	}

	private bindCharacter(char: Model) {
		this.humanoid = char.WaitForChild("Humanoid") as Humanoid;
		this.setMovementState("idle");
		this.setActionState("idle");

		this.humanoid.Running.Connect((s) => speedAtom(math.round(s)));
		this.humanoid.GetPropertyChangedSignal("WalkSpeed").Connect(() => speedAtom(this.humanoid!.WalkSpeed));
		// const localEntity = ref.find(Players.LocalPlayer);
		// const stats = localEntity !== undefined ? world.get(localEntity, Components.FinalStats) : undefined;
		// if (stats !== undefined) this.humanoid.WalkSpeed = stats.speed;
	}

	/** Flattens a vector onto the XZ plane and normalizes it. */
	private flatten(v: Vector3): Vector3 {
		const flat = new Vector3(v.X, 0, v.Z);
		return flat.Magnitude > 0 ? flat.Unit : Vector3.zero;
	}

	private updateMovementState() {
		const humanoid = this.humanoid;
		const cam = Workspace.CurrentCamera;
		if (!humanoid || !cam) return;

		const moveDir = humanoid.MoveDirection;
		if (moveDir.Magnitude < MOVE_DEADZONE) {
			this.setMovementState("idle");
			return;
		}

		const look = this.flatten(cam.CFrame.LookVector);
		const right = this.flatten(cam.CFrame.RightVector);
		const dir = this.flatten(moveDir);

		const forward = dir.Dot(look);
		const side = dir.Dot(right);

		if (forward >= FORWARD_THRESHOLD) {
			this.setMovementState("movingforward");
		} else if (forward <= -FORWARD_THRESHOLD) {
			this.setMovementState("movingbackward");
		} else {
			this.setMovementState(side > 0 ? "strafingright" : "strafingleft");
		}
	}

	private markPlayerListDirty() {
		if (this.playerListDirty) return;
		this.playerListDirty = true;
		task.defer(() => {
			this.playerListDirty = false;
			this.refreshPlayerList();
		});
	}
	public refreshPlayerList(exclude?: Player) {
		const list: PlayerListData[] = [];

		for (const [e, uid] of world.query(Components.UserId)) {
			if (uid === Players.LocalPlayer.UserId) continue;
			const plr = Players.GetPlayerByUserId(uid);
			if (plr === undefined || plr === exclude) continue;

			const health = world.get(e, Components.Health);
			const statusEffects = world.get(e, Components.ActiveStatusEffects);

			list.push({
				name: plr.DisplayName,
				username: plr.Name,
				highlightColor: getHighlightColor(plr),
				statusEffects: statusEffects ?? [],
				scrips: 0, // TODO: read from a replicated Scrips component once it exists
				health: health && health.max > 0 ? math.clamp(health.current / health.max, 0, 1) : 1,
			});
		}

		for (const [e, ally] of world.query(Components.Ally)) {
			const health = world.get(e, Components.Health);
			list.push({
				name: ally.displayName,
				username: ally.subtitle, // no "@", it's just a label
				highlightColor: ally.highlightColor,
				statusEffects: world.get(e, Components.ActiveStatusEffects) ?? [],
				scrips: 0,
				health: health && health.max > 0 ? math.clamp(health.current / health.max, 0, 1) : 1,
			});
		}

		list.sort((a, b) => a.username < b.username);

		if (!playerListEqual(list, playerListAtom())) {
			playerListAtom(list);
		}
	}

	private resolveLocalEntity(): Entity | undefined {
		if (this.localEntity !== undefined && world.contains(this.localEntity)) return this.localEntity;
		this.localEntity = undefined;
		for (const [e, uid] of world.query(Components.UserId)) {
			if (uid === Players.LocalPlayer.UserId) {
				this.localEntity = e;
				ref.set(Players.LocalPlayer, e);
				if (world.get(e, Components.Player) === undefined) {
					world.set(e, Components.Player, Players.LocalPlayer); // viewmodels / WCS rely on this
				}
				return e;
			}
		}
		return undefined;
	}

	// move syncAll out of onStart into a method so onRender can call it
	private syncAll(e: Entity) {
		const s = world.get(e, Components.Stamina);
		if (s) {
			currentStaminaAtom(s.current);
			maxStaminaAtom(s.max);
		}
		const h = world.get(e, Components.Health);
		if (h) {
			currentHealthAtom(h.current);
			maxHealthAtom(h.max);
		}
		const b = world.get(e, Components.Blood);
		if (b) {
			currentBloodAtom(b.current);
			maxBloodAtom(b.max);
		}
		const fx = world.get(e, Components.ActiveStatusEffects);
		if (fx) activeStatusEffectsAtom(fx);
		const bp = world.get(e, Components.BloodPressure);

		if (bp) bloodPressureAtom(bp);
		const bv = world.get(e, Components.BloodVolume);
		if (bv) bloodVolumeAtom(bv.current);
	}
}
