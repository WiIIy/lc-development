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
} from "client/clientAtoms";
import world from "shared/world";
import { ClientContext } from "shared/ClientContext";
import { RemoteEvents } from "client/network";
import { Wildcard, pair } from "@rbxts/jecs";
import { refreshColors } from "client/clientutils/clientSetupFriendlyWilly";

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

// TODO: replace with a real source (dossier color, etc.)
function getHighlightColor(plr: Player): Color3 {
	return new Color3(0, 1, 0);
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

	constructor() {
		ClientContext.PlayerStateController = this;
	}

	onStart(): void {
		const player = Players.LocalPlayer;
		if (player.Character) this.bindCharacter(player.Character);
		player.CharacterAdded.Connect((char) => this.bindCharacter(char));

		const playerObserver = observer(world.query(Components.Player), (e) => {
			const player = world.get(e, Components.Player);

			if (player === Players.LocalPlayer) {
				ref.set(Players.LocalPlayer, e);
			}
		});

		const staminaObserver = observer(world.query(Components.Stamina), (e) => {
			if (e !== ref.find(Players.LocalPlayer)) return;

			// print("stamina observer")
			const currStam = world.get(e, Components.Stamina)?.current;
			const maxStam = world.get(e, Components.Stamina)?.max;
			if (currStam === undefined || maxStam === undefined) return;
			currentStaminaAtom(currStam);
			maxStaminaAtom(maxStam);
		});

		const healthObserver = observer(world.query(Components.Health), (e) => {
			if (e !== ref.find(Players.LocalPlayer)) return;

			// print("health observer")
			const currHealth = world.get(e, Components.Health)?.current;
			const maxHealth = world.get(e, Components.Health)?.max;
			if (currHealth === undefined || maxHealth === undefined) return;
			currentHealthAtom(currHealth);
			maxHealthAtom(maxHealth);
		});

		const bloodObserver = observer(world.query(Components.Blood), (e) => {
			if (e !== ref.find(Players.LocalPlayer)) return;

			// print("blood observer")
			const currBlood = world.get(e, Components.Blood)?.current;
			const maxBlood = world.get(e, Components.Blood)?.max;
			if (currBlood === undefined || maxBlood === undefined) return;
			currentBloodAtom(currBlood);
			maxBloodAtom(maxBlood);
		});

		const activeStatusEffectsObserver = observer(world.query(Components.ActiveStatusEffects), (e) => {
			if (e !== ref.find(Players.LocalPlayer)) return;

			const statusEffects = world.get(e, Components.ActiveStatusEffects);
			if (statusEffects === undefined) return;
			activeStatusEffectsAtom(statusEffects || []);
			refreshColors();
		});

		observer(world.query(Components.Player), () => this.markPlayerListDirty());
		observer(world.query(Components.Health), () => this.markPlayerListDirty());
		observer(world.query(Components.ActiveStatusEffects), () => this.markPlayerListDirty());
		observer(world.query(Components.Ally), () => this.markPlayerListDirty());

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
		// TODO: bodyState (crouch), speedState (sprint/dash), environmentState (hidden)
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

		for (const [e, plr] of world.query(Components.Player)) {
			if (plr === Players.LocalPlayer || plr === exclude) continue;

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
}
