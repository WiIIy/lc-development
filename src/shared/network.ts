//src/shared/network.ts
import world, { replicator } from "./world";
import { Networking } from "@flamework/networking";
import Log from "@rbxts/log";
import Replecs from "@rbxts/replecs";
import Net, { Route } from "@rbxts/yetanothernet";
import { t } from "t";
import { SkillConstructor } from "@rbxts/wcs";
import { Entity, Id, TagDiscriminator } from "@rbxts/jecs";
import { WandSpawnRequest } from "./data/items/wandData";

export const server = replicator.server;
export const client = replicator.client;

// ---- flamework remotes ----//
interface ClientToServerEvents {
	// Inventory System Remotes
	requestMoveOrSwapItem: (draggedSlot: string, targetSlot: string) => boolean;
	requestDropItem: (itemSlot: string) => void;
	requestDropAmmo: (ammoType: string, amount: number) => void;
	requestPickUpItem: (item: Instance) => void; //erm, secure these remotes
	requestEquipItem: (itemSlot: string) => void;
	requestSetCurrentSlot: (slotNumber: string) => void;

	//dossier remotes
	requestCreateDossier: (buildData: DossierData) => void;
	requestSaveDossier: (updatedDossier: DossierData) => void;
	requestDeleteDossier: (dossierID: string) => void;

	// Combat Remotes
	requestMeleeHit: (hitInstance: BasePart, hitPosition: Vector3) => void;
	// requestMeleeHit: () => void; //secured, TODO add a debounce so client cant infinitely fire
	setNetworkOwner: (inst: Instance | undefined) => void;

	fireWeapon: (origin: Vector3, direction: Vector3) => void;

	dialogueEndedSignal(dialogueEnded: boolean): void;
	requestEquipLoadout: (dossierName: string) => void;

	neckMovement: Networking.Unreliable<(neckC0: CFrame, rightShC0?: CFrame, leftShC0?: CFrame) => void>;

	//enemy stuff
	requestSpawnEnemy(position: Vector3, enemyType: EnemyType): void;
	requestSpawnStimulus(
		stimulusType: StimulusType,
		position: Vector3,
		channel: StimulusChannel,
		strength: number,
		sender?: Player,
	): void;
	requestDeleteEnemy(enemy: Model): void;

	equipAccessoryOnHumanoid(humanoid: Humanoid, accessory: Accessory): void;
	requestCarryRagdolledModel(ragdoll: Model, carrier: Model, interactType: "carry" | "drag" | "drop"): void;

	shatterGlass(glassModel: Model, hitPosition: Vector3, origin: Vector3): void;
	requestFirearmHit: (
		hitInstance: BasePart | undefined,
		hitPosition: Vector3,
		weaponName: string,
		origin: Vector3,
	) => void;

	doorInteract(doorModel: Model, doorState: "Close" | "Open" | "Physics", cfGoal: CFrame): void;
	ventInteract(ventModel: Model, cfGoal: CFrame): void;

	//antler debug
	subscribeToEntity(entityRef: Instance): NpcData;
	unsubscribeFromEntity(): void;

	addComponentToEntityReference(
		enityRef: Instance,
		component: Id<TagDiscriminator>,
		add: boolean,
		part: BasePart,
	): void; //add true = add component, add false = remove component

	updatePlayerBehavior(newState: PlayerBehaviorState): void;

	requestRespawnEvilWilly(config: EvilWillyConfig): void;
	requestSetModelPosition(model: Model, position: Vector3): void;
	requestUpdateComponentValue(model: Model, update: ComponentUpdate): void;
	requestEquipWeapon(model: Model, weaponId: string): void;

	requestProfileSync: () => void;
	requestKeybindDeath: () => void;
	requestMedicalAction: (action: MedicalAction) => void;

	requestMedicalLogHistory: () => void;
	selectMedicalButton: (button: BasePart, effect: DebuffId, bodyPart: DebuffBodyPart, target: MedicalTarget) => void;
	requestSetHand: (hand: "Right" | "Left") => void;
	requestSitUnsit: (seat?: Seat) => void;
	requestKillLogHistory: () => void;
	setMedicalView: (active: boolean, sitting: boolean) => void;
	requestTreatWound: (item: string, effect: string, bodyPart: string) => void;

	// throwStart(): void;
	throwCancel(): void;
	throwRelease(direction: Vector3, charge: number): void;
	itemUse(): void;
	walkmanControl(action: "select" | "toggle", track: number): void;
	lightMarker(event: string): void;

	itemUse(offhand: boolean): void;
	throwStart(offhand: boolean): void;
	walkmanControl(action: "select" | "toggle" | "seek" | "repeat", value: number, offhand: boolean): void;

	requestToggleCrutch(slot: string): void;
	requestSpareToSlot(name: string, amount: number, slot: string): void;
	requestSlotToSpare(slot: string): void;

	requestSetClientSettings(s: Partial<ClientSettingsData>): void;

	requestRespawnFriendlyWilly(): void;
	requestSetClientSettings(s: Partial<ClientSettingsData>): void;
	requestMedicalIntervention(target: Model): void;
	respondMedicalIntervention(healer: Player, accept: boolean): void;
	requestEndIntervention(): void;
	requestMedicalProp(item: string | undefined, hand: Hand): void;
	requestGuide(model: Model, on: boolean): void;
	requestPatientPose(limb: string | undefined): void;

	requestSetAmmoPriority: (order: string[]) => void;

	jerrycanPour: (tilt: number) => void;
	switchLeftArm: (target: Model) => void;

	requestPlaceSplint: (bodyPart: string, side: string) => void;
	requestAbortSplint: (cancelled: boolean) => void;
	requestTourniquet: (bodyPart: string, y: number) => void;
	requestRemoveTourniquet: () => void;
	requestSuture: (bodyPart: string, accuracy: number) => void;

	requestAmputate: (limb: string) => void;
	requestPrepareAmputation: (limb: string) => void;
	requestCancelAmputation: () => void;
	requestReattach: (limbId: string) => void;
	requestApplyStem: (limb: string) => void;
	requestPickUpLimb: (part: Instance) => void;

	requestViewCamera: (part: BasePart | undefined, laptop: Model | undefined) => void;
	requestPanCamera: (direction: number) => void;

	requestRegionSync: () => void;

	//wand
	requestWandSpawn: (request: WandSpawnRequest, position: Vector3) => void;
	requestWandDelete: (target: Model) => void;
	requestWandGrab: (target: Model) => void;
	requestWandMove: (position: Vector3) => void;
	requestWandRelease: (position?: Vector3) => void;
	requestWandInspect: (target: Model | undefined) => void;

}

interface ServerToClientEvents {
	inventorySync: (inventory: ItemData[], currentSlot: string) => void;
	confirmEquip: (itemName: string) => void;
	dialogueRemote(dialogueTree: Instance, params?: DialogueParams): void;
	continueDialoguePrompt(): void;
	visualsRemote(shooter: Player, origin: Vector3, hit: Vector3, casingName?: string): void;
	startSkill(skill: SkillConstructor): void;
	dossierRemote(dossierData: DossierData[]): void;
	equipAccessoryOnViewmodel(accessoryString: string): void;
	makeLocallyTransparent(item: Model | Accessory): void;

	deleteAccessoriesFromPlayerViewmodel(): void;
	statisticsSync: (timePlayed: number) => void; //send other statistics data here
	dossierSync: (dossierData: DossierData[]) => void;

	broadcastDamageNumber(damageAmount: number, displayPosition: Vector3): void; //not sure if this will be used. this renders damage numbers from the server. need client side rendering responsiveness
	attachDamageDisplayCallbackToCharacter(model: Model): void;

	//menu
	sendClientServerRegion(region: string): void;

	//antler debug
	syncEntityData(targetInstance: Instance, npcData: NpcData): void;
	// syncEntityCounts: (data: WorldEntityData) => void;
	profileSync: (data: ProfileData) => void;
	medicalLogEntry: (entry: MedicalLogEntry) => void;
	medicalLogHistory: (entries: MedicalLogEntry[]) => void;

	killLogEntry: (entry: KillLogEntry) => void;
	killLogHistory: (entries: KillLogEntry[]) => void;
	systemMessage: (text: string) => void;

	throwVisual(userId: number, itemName: string, origin: Vector3, velocity: Vector3, lit: boolean): void;
	screenStain(): void;

	assistantEvent(kind: string, count?: number): void;

	medicalInterventionPrompt(healer: Player): void;
	medicalInterventionStarted(patient: Model, healer: Player): void;
	medicalInterventionEnded(): void;

	//requester feedback
	medicalInterventionStatus(status: "pending" | "denied" | "timeout"): void;
	medicalInterventionPromptClosed(): void; // dismisses the patient's prompt when it times out
	patientPose(limb: string | undefined): void;
	medicalInterventionCooldown(patientUserId: number, seconds: number): void;

	//grappling hook
	hookStart(userId: number, target: BasePart, offset: Vector3, travel: number, hand: Hand): void;
	hookStop(userId: number, retract: number, caught: boolean): void;

	regionChanged: (region?: string) => void;

	//wand
	wandInspect: (model: Model | undefined, rows: [string, string][]) => void;
}

interface ClientToServerFunctions {
	getEntityCounts: () => WorldEntityData;
	fetchViewportAccessoryOrFace: (accessoryId: number) => Accessory | SpecialMesh | undefined;
}

interface ServerToClientFunctions {}

export const GlobalEvents = Networking.createEvent<ClientToServerEvents, ServerToClientEvents>();
export const GlobalFunctions = Networking.createFunction<ClientToServerFunctions, ServerToClientFunctions>();

// ---- replecs shi ---- //
// note to self. DO NOT MOVE THIS TO A SEPARATE ROUTING FILE. IT WILL BREAK REPLICATION. I DONT KNOW WHY

const ReplecsReliableRoute = new Route<[buffer, Array<Array<unknown>>?]>();
const ReplecsUnreliableRoute = new Route<[buffer, Array<Array<unknown>>?]>();
const ReplecsInitialSyncRoute = new Route<[buffer, Array<Array<unknown>>?]>();

export const NetworkRoutes = {
	ReplecsInitialSyncRoute,
	ReplecsReliableRoute,
	ReplecsUnreliableRoute,
};

export const [beginNetworkFrame, endNetworkFrame] = Net.createHook(NetworkRoutes);

Log.Debug("[Network] Setting up logging middleware");
for (const [name, route] of pairs(NetworkRoutes)) {
	route.addIncomingMiddleware((args) => {
		// Log.Debug(`[Network] Incoming ${name} with args: ${tostring(args)}`);
		return args;
	});
	route.addOutgoingMiddleware((args) => {
		// Log.Debug(`[Network] Outgoing ${name} with args: ${tostring(args)}`);
		return args as unknown;
	});
}
