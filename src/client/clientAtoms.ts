//src/client/clientAtoms.ts
import { atom } from "@rbxts/charm";
import { DossierStore } from "./ui/stores/DossierStore";
import { CameraView } from "shared/data/camera/cameraData";

export const pointedItem = atom<string | undefined>("");

export const pointedInstance = atom<Instance | undefined>();
export const isHoldingPistol = atom<boolean>(false);
export const isThirdPerson = atom<boolean>(false);
export const isDragging = atom<boolean>(false);

//purely visual. if you modify it from the client itd change the display but not the real stat on the server lol
export const maxHealthAtom = atom<number>(100);
export const maxBloodAtom = atom<number>(100);
export const maxStaminaAtom = atom<number>(100);
export const currentHealthAtom = atom<number>(80);
export const currentBloodAtom = atom<number>(80);
export const currentStaminaAtom = atom<number>(80);

export const saturationAtom = atom(1);
export const healthRegenAtom = atom(0);

export const bloodPressureAtom = atom<BloodPressureData>({ systolic: 120, diastolic: 80 });
export const bloodVolumeAtom = atom(5);
export const inventoryOpenAtom = atom(false); // true while Tab is held

export const activeStatusEffectsAtom = atom<StatusEffect[]>([]); //not to be confused with wcs statuseffect
export const hideViewmodel = atom<boolean>(false);

//misc
export const hideServerInfo = atom<boolean>(false);
export const regionAtom = atom<string>("unknown");
export const clientPing = atom<string>("00");

export const custom_color_dark = atom<Color3>(new Color3(0, 0, 0));
export const custom_color_mid_dark = atom<Color3>(new Color3(0.25, 0.25, 0.25));
export const custom_color_mid = atom<Color3>(new Color3(0.5, 0.5, 0.5));
export const custom_color_mid_light = atom<Color3>(new Color3(0.75, 0.75, 0.75));
export const custom_color_light = atom<Color3>(new Color3(1, 1, 1));

export const speedAtom = atom(0);

export const playerActionAtom = atom<PlayerBehaviorState>({
	movementState: "idle",
	environmentState: "plainsight",
	bodyState: "standing",
	speedState: "walking",
	actionState: "idle",
});

export const playerListAtom = atom<PlayerListData[]>([]);

//npc state
export const updateNpcUiState = atom<NpcData>({
	entity: "100",
	npcType: "Civilian",
	outfit: "Office",
	ai: "lol",
	tags: [],
	state: "idle",
	dialogue: "Dialogue1",

	visibleInteractableEntities: [],
	alertness: 10,
	alertnessMultiplier: 1,
	morale: 0,
	moraleMultiplier: 1,
	hearingRange: 40,

	perks: [],
	statusEffects: [],
	systemsAtWork: ["System1", "System2", "System3"],
	displayPathfinding: false,
	highlighted: true,
	hostile: true,
});

export const updateEntityCounter = atom<WorldEntityData>();
export const currentlySelectedNpcCF = atom<CFrame>();
export const entityCountData = atom<WorldEntityData>();

export const equippedDossier = atom<DossierData>(); //currently equipped. you will spawn with this
export const equippedDossierActivePage = atom<"1" | "2">("1");
export const selectedPreviewDossier = atom<DossierData>(DossierStore.getEquipped()); //current selected. this build's data will be displayed
//havent figured out a way to select. probably just slap another button
export const currentlyEditedDossierData = atom<DossierData>(); //currently edited only
export const currentlyEditedDossierActivePage = atom<"1" | "2">("1");

// === medical ================
export const medicalViewActive = atom<boolean>(false);
export const medicalSitting = atom<boolean>(false); // false = standing (default)

export const medicalLookAround = atom<boolean>(false);
export const medicalResetNonce = atom<number>(0);
export const medicalDragItem = atom<string | undefined>(undefined);
export const bandageSpinAtom = atom<{ x: number; y: number; laps: number; goal: number } | undefined>(undefined);

export const interventionPatient = atom<Model | undefined>(undefined); // healer side
export const beingTreatedBy = atom<Player | undefined>(undefined); // patient side
export const interventionRequestFrom = atom<Player | undefined>(undefined); // patient prompt
export const interventionHold = atom(0); // 0..1 for a hold ring
export const interventionCandidate = atom<Model | undefined>(undefined);
export const interventionStatus = atom<"pending" | "denied" | "timeout" | undefined>(undefined); //healer prompt
export const interventionCooldown = atom<{ userId: number; until: number } | undefined>(undefined);

export const medicalWarningAtom = atom<string | undefined>(undefined);
export const unsecuredAtom = atom<string | undefined>(undefined); // warning text
export const tourniquetBusyAtom = atom(false);
export const tourniquetSpinAtom = atom<
	{ x: number; y: number; angle: number; turns: number; goal: number } | undefined
>(undefined);
export const sutureBusyAtom = atom(false);
export const sutureAtom = atom<
	| {
			id: number;
			points: Vector2[];
			stitches: { position: Vector2; hit: boolean; passed: boolean }[];
			progress: number;
	  }
	| undefined
>(undefined);

export const sawBusyAtom = atom(false);
export const sawAtom = atom<{ x: number; y: number; offset: number; cycles: number; goal: number } | undefined>(undefined);
export const stumpAtom = atom<Vector2 | undefined>(undefined);
export const severedLimbItemsAtom = atom<{ id: string; name: string; icon: string }[]>([]);

export const cameraViewAtom = atom<CameraView | undefined>(undefined);
