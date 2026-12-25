//prime server-side testing ground file
//src/server/services/StartupService.ts
import { OnRender, OnStart, OnTick, Service } from "@flamework/core";
import world, { replicator } from "shared/world";
import { Players, RunService, Workspace } from "@rbxts/services";
import { Components } from "shared/components";
import { Entity, Id, Name, OnChange, OnRemove, pair, Tag, TagDiscriminator, Wildcard } from "@rbxts/jecs";
import Replecs from "@rbxts/replecs";
import { promiseR6 } from "@rbxts/promise-character";
import { Character } from "@rbxts/wcs";
import { RemoteEvents } from "server/network";
import Make from "@rbxts/make";
import { ref } from "@willy/jecs-utils";
import { carryRagdolledCharacter } from "shared/utils/npc/interaction/carryRagdollCharacter";
import { dragRagdolledCharacter } from "shared/utils/npc/interaction/dragRagdollCharacter";
import { dropCarriedCharacter } from "shared/utils/npc/interaction/dropRagdollCharacter";
import { ragdollCharacter } from "shared/utils/npc/interaction/ragdollCharacter";
import { setupJabby } from "shared/systems/jabby";
import { server } from "shared/network";
import { setupEvilWilly } from "shared/utils/ecs/setupEvilWilly";
import { setupFriendlyWilly } from "shared/utils/ecs/setupFriendlyWilly";
import { initMedicalStats } from "shared/utils/medical/medicalStats";
import { Dash, Mark } from "shared/skills";
import { InventoryService } from "./inventory/InventoryService";
import { Sprint } from "shared/skills/base/sprint";
import { reconcileArms } from "server/systems/medical/DisableArm";
import { lockAccessoryHitboxes } from "shared/utils/combat/fire/hitbox";

interface AnimationValue extends StringValue {
	WalkAnim: Animation;
}

interface RunValue extends StringValue {
	RunAnim: Animation;
}

// Combine them into a type for the script itself
interface AnimateScript extends LocalScript {
	walk: AnimationValue;
	run: RunValue;
}

@Service({})
class StartUpService implements OnStart {
	constructor(private readonly inventoryService: InventoryService) { }

	onStart() {
		setupJabby();
		//this is all it takes to put it in character's hand
		// world.set(character, pair(Components.CurrentlyEquipped, batEntity) as Id, "Baseballbat");

		Players.PlayerAdded.Connect((plr) => {
			const playerEntity = ref(plr); //creates entity with reference to player instance, returns the entity, not a component ig? (components are entities but entities arent always components)
			world.set(playerEntity, Name, plr.Name);
			// world.add(playerEntity, Replecs.networked as unknown as Id<TagDiscriminator>); //redundant
			server.set_networked(playerEntity);
			// server.set_pair(playerEntity, pair(Replecs.Relation, Components.CurrentlyEquipped));
			server.set_relation(playerEntity, Components.CurrentlyEquipped);

			//mark before setting value
			server.set_reliable(playerEntity, Components.Health);
			server.set_reliable(playerEntity, Components.Stamina);
			server.set_reliable(playerEntity, Components.Blood);
			server.set_relation(playerEntity, Components.OffhandEquipped);
			// server.set_reliable(playerEntity, Components.CurrentlyEquipped);

			server.set_reliable(playerEntity, Components.Player);
			server.set_reliable(playerEntity, Components.UserId);
			server.set_reliable(playerEntity, Components.ActiveStatusEffects);

			world.set(playerEntity, Components.Player, plr);
			world.set(playerEntity, Components.UserId, plr.UserId);

			server.set_reliable(playerEntity, Components.FinalStats);
			server.set_reliable(playerEntity, Components.BloodVolume);
			server.set_reliable(playerEntity, Components.BloodPressure);
			server.set_reliable(playerEntity, Components.Saturation);
			server.set_reliable(playerEntity, Components.HealthRegenRate);

			// server.set_reliable(playerEntity, Components.UserId);

			// world.set(playerEntity, Components.PlayerString, plr.Name);
			// print("set player string");

			// example of marking an entity as replicated, dont forget to put the component in sharedcomponents.ts
			// world.set(playerEntity, Components.Test, "test");
			// world.add(playerEntity, Replecs.networked as unknown as Id<TagDiscriminator>);
			// world.add(playerEntity, pair(Replecs.reliable, Components.Test) as unknown as Id<TagDiscriminator>);

			plr.CharacterAdded.Connect(async (character) => {
				// print("new new new");
				const charR6 = await promiseR6(character);
				// world.set(playerEntity, Components.Character, charR6); //i feel like ths is a ton of data to save and be iterated
				// world.set(playerEntity, Components.Model, charR6); //to fix

				//remove stale tags
				world.remove(playerEntity, Components.Dead);
				world.remove(playerEntity, Components.Attacking);
				world.remove(playerEntity, Components.Parrying);
				world.remove(playerEntity, Components.Stunned);

				world.set(playerEntity, Components.Transform, charR6.HumanoidRootPart.CFrame);
				world.set(playerEntity, Components.Player, plr);
				world.set(playerEntity, Components.UserId, plr.UserId);
				charR6.PrimaryPart = charR6.HumanoidRootPart;

				lockAccessoryHitboxes(charR6);

				// const rArmCollidePart = charR6["Right Arm"].Clone();
				// rArmCollidePart.Name = "Right Arm Collide Part";
				// rArmCollidePart.CanCollide = true;
				// rArmCollidePart.Transparency = 1;
				// rArmCollidePart.Parent = charR6;
				// const weld = Make("WeldConstraint", {
				// 	Parent: rArmCollidePart,
				// 	Part0: charR6["Right Arm"],
				// 	Part1: rArmCollidePart,
				// });
				// const lArmCollidePart = charR6["Left Arm"].Clone();
				// lArmCollidePart.Name = "Left Arm Collide Part";
				// lArmCollidePart.Parent = charR6;
				// lArmCollidePart.Transparency = 1;
				// lArmCollidePart.CanCollide = true;
				// const weld2 = Make("WeldConstraint", {
				// 	Parent: lArmCollidePart,
				// 	Part0: charR6["Left Arm"],
				// 	Part1: lArmCollidePart,
				// });

				const wcsCharacter = new Character(charR6);
				world.set(playerEntity, Components.Animator, charR6.Humanoid.Animator);
				world.set(playerEntity, Components.AnimationQueue, []);
				world.set(playerEntity, Components.WCSCharacter, wcsCharacter);
				world.set(playerEntity, Components.Humanoid, charR6.Humanoid);
				world.set(playerEntity, Components.Basepart, charR6.HumanoidRootPart);

				world.set(playerEntity, Components.Saturation, 1);

				world.set(playerEntity, Components.PlayerBehavior, {
					movementState: "idle",
					environmentState: "plainsight",
					bodyState: "standing",
					speedState: "walking",
					actionState: "idle",
				});

				// const eats = world.entity();
				// const apple = world.entity();
				// world.add(playerEntity, pair(eats, apple));
				// print("wah", world.target(playerEntity, eats), world.has(playerEntity, pair(eats, Wildcard)));

				if (!world.has(playerEntity, Components.Inventory)) {
					world.set(playerEntity, Components.Inventory, []); //not replicated, purely server side
				}

				const healthComp = world.set(playerEntity, Components.Health, {
					current: charR6.Humanoid.Health,
					max: charR6.Humanoid.MaxHealth,
				});

				//doesnt error
				const stamComp = world.set(playerEntity, Components.Stamina, {
					current: 100,
					max: 100,
				});

				const bloodComp = world.set(playerEntity, Components.Blood, {
					current: 100,
					max: 100,
				});

				// const fistsEntity = world.entity();
				// server.set_networked(fistsEntity);

				const defaultDebuffs: StatusEffect[] = [
					// {
					// 	id: "Fracture",
					// 	bodyPart: "Left Arm",
					// 	startTime: os.time(),
					// 	type: "debuff",
					// 	durationLeft: 1000,
					// 	wound: {
					// 		side: "Front",
					// 		y: 0.2,
					// 		deep: true,
					// 	},
					// },
					// {
					// 	id: "Fracture",
					// 	bodyPart: "Right Arm",
					// 	startTime: os.time(),
					// 	type: "debuff",
					// },
					// {
					// 	id: "Bleeding",
					// 	bodyPart: "Left Leg",
					// 	startTime: os.time(),
					// 	type: "debuff",
					// },
					// {
					// 	id: "Blindness",
					// 	bodyPart: "Left Eye", //commented for being annoying
					// 	startTime: os.time(),
					// },
					// {
					// 	id: "Shrapnel",
					// 	bodyPart: "Right Arm",
					// 	startTime: os.time(),
					// 	type: "debuff",
					// },
				];

				// print(world.get(playerEntity, Components.Blood));
				// task.delay(1, () => {
				//replicated components
				// world.set(playerEntity, Components.Player, plr); //doesnt need serdes. i dont think
				world.set(playerEntity, Components.Health, { current: 100, max: 100 });
				world.set(playerEntity, Components.Blood, { current: 100, max: 100 });
				world.set(playerEntity, Components.Stamina, { current: 100, max: 100 });
				world.set(playerEntity, Components.ActiveStatusEffects, defaultDebuffs);
				// world.set(playerEntity, Components.UserId, plr.UserId);

				//for disabling broken arms
				// const newArmWeld = Make("WeldConstraint", {
				// 	Name: "Lol",
				// 	Parent: charR6.Torso,
				// 	Part0: charR6.Torso,
				// 	Part1: charR6["Right Arm"],
				// });
				// charR6["Torso"]["Right Shoulder"].Enabled = false;

				// world.set(playerEntity, pair(Components.CurrentlyEquipped, fistsEntity ), "fists");
				// });

				new Dash(wcsCharacter);
				new Mark(wcsCharacter);
				new Sprint(wcsCharacter);
				// new MeleeLight(wcsCharacter);
				// new MeleeHeavy(wcsCharacter);
				// new MeleeBlock(wcsCharacter);
				// new MeleeShove(wcsCharacter);

				// new Crouch(wcsCharacter);

				const humanoid = charR6.Humanoid;
				humanoid.Died.Once(() => {
					wcsCharacter.Destroy();
					ragdollCharacter(charR6);
					world.remove(playerEntity, Components.Parrying);
				});

				// charR6.Humanoid.Seated.Connect((isSeated, seat) => {
				// 	const seatWeld = seat?.FindFirstChild("SeatWeld") as Weld;
				// 	if (isSeated) {
				// 		seatWeld.Part0 = seat;
				// 		seatWeld.Part1 = charR6.HumanoidRootPart;
				// 	}
				// });

				humanoid.BreakJointsOnDeath = false;
				humanoid.SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false);

				initMedicalStats(playerEntity);
				reconcileArms(playerEntity, charR6); // BaseStats exists now
				this.inventoryService.onCharacterReady(plr);

				// const lol = pair(Components.CurrentlyEquipped, Wildcard) as Id;

				// replicate components

				// print(
				// 	"replecs:",
				// 	Replecs.Global,
				// 	Replecs.Shared,
				// 	Replecs.Networked,
				// 	Replecs.Serdes,
				// 	Replecs.Reliable,
				// 	Replecs.Unreliable,
				// );
				// print(
				// 	"mine:",
				// 	Components.Player,
				// 	Components.CurrentlyEquipped,
				// 	Components.Blood,
				// 	Components.Health,
				// 	Components.Stamina,
				// 	Components.ActiveStatusEffects,
				// );

				const animateScript = character.WaitForChild("Animate", 10) as AnimateScript | undefined;

				if (!animateScript) {
					warn("Animate script not found for", plr.Name);
					return;
				}

				//TODO: make custom walk anim for enemies
				// const walkValue = animateScript.WaitForChild("walk") as AnimationValue;
				// const runValue = animateScript.WaitForChild("run") as RunValue;

				// const walkAnim = walkValue.WaitForChild("WalkAnim") as Animation;
				// const runAnim = runValue.WaitForChild("RunAnim") as Animation;

				// walkAnim.AnimationId = ASSET_ID_PREFIX + ANIMATION_IDS.noitem.walk;
				// runAnim.AnimationId = YOUR_ANIMATION_ID;

				// charR6.Humanoid.GetPropertyChangedSignal("MoveDirection").Connect(() => {
				// 	if (humanoid.MoveDirection.Magnitude > 0) {
				// 		AnimationUtils.loadAnim(charR6, "walk", ANIMATION_IDS.noitem.walk);
				// 	}
				// });

				// if (!humanoid || !plr) return;
				// humanoid.GetPropertyChangedSignal("WalkSpeed").Connect(() => {
				// 	const e = ref.find(plr); // Players.LocalPlayer on the client
				// 	const stats = e !== undefined ? world.get(e, Components.FinalStats) : undefined;
				// 	print(
				// 		RunService.IsServer() ? "SERVER" : "CLIENT",
				// 		"WalkSpeed",
				// 		humanoid.WalkSpeed,
				// 		"FinalStats",
				// 		stats?.speed,
				// 	);
				// });
			});

			// const hum = Workspace.FindFirstChild("WillysInPain")?.FindFirstChild("Humanoid") as Humanoid;
			// const plr = Players.FindFirstChild("WillysInPain") as Player;
			// print(hum, plr)

			plr.Chatted.Connect((msg) => {
				if (msg === "dance") {
					print("dance");
				}
			});
		});

		Players.PlayerRemoving.Connect((player: Player) => {
			const playerEntityId = ref.find(player);
			if (playerEntityId !== undefined) {
				// Remove playerEntity from world when player leaves
				ref.delete(player);
				world.delete(playerEntityId);
				print(`Removed playerEntity for player: ${player.Name}`);
			}
		});

		setupFriendlyWilly();
		setupEvilWilly();

		RemoteEvents.equipAccessoryOnHumanoid.connect((plr, humanoid: Humanoid, accessory: Accessory) => {
			humanoid.AddAccessory(accessory);
		});

		RemoteEvents.requestCarryRagdolledModel.connect(
			(plr, model: Model, carrier: Model, interactType: "carry" | "drag" | "drop") => {
				if (interactType === "carry" || interactType === "drag") {
					// 1. Transfer Network Ownership TO the player
					model.GetDescendants().forEach((desc) => {
						if (desc.IsA("BasePart")) {
							desc.Anchored = false; // Failsafe
							if (desc.CanSetNetworkOwnership()[0]) {
								desc.SetNetworkOwner(plr);
							}
						}
					});

					// 2. Apply constraints
					if (interactType === "carry") carryRagdolledCharacter(model, carrier);
					if (interactType === "drag") {
						dragRagdolledCharacter(model, carrier);
					}
				} else if (interactType === "drop") {
					// 1. Remove constraints
					dropCarriedCharacter(model, carrier);

					task.wait(0.5);

					// 2. Revert Network Ownership back to the server
					model.GetDescendants().forEach((desc) => {
						if (desc.IsA("BasePart") && desc.CanSetNetworkOwnership()[0]) {
							desc.SetNetworkOwner(undefined);
						}
					});
				}
			},
		);

		//ragdoll test
		// const l = Workspace.FindFirstChild("ragdoll1") as Model;
		// ragdollCharacter(l);
	}

	// onTick(dt: number): void {
	// 	const hum = Workspace.FindFirstChild("WillysInPain")?.FindFirstChild("Humanoid") as Humanoid;
	// 	const plr = Players.FindFirstChild("WillysInPain") as Player
	// 	// print(hum, plr)
	// 	if (!hum || !plr) return;
	// 	hum.GetPropertyChangedSignal("WalkSpeed").Connect(() => {
	// 		const e = ref.find(Players.LocalPlayer); // Players.LocalPlayer on the client
	// 		const stats = e !== undefined ? world.get(e, Components.FinalStats) : undefined;
	// 		print(RunService.IsServer() ? "SERVER" : "CLIENT", "WalkSpeed", hum.WalkSpeed, "FinalStats", stats?.speed);
	// 	});
	// }
}

export = StartUpService;
