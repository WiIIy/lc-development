import { Controller, OnStart } from "@flamework/core";
import { Players, RunService, Workspace } from "@rbxts/services";
import { ClientContext } from "shared/ClientContext";
import { ALL_ITEMS } from "shared/data/items/all";

//note: do NOT PUT MIRRORS WHERE the back is an actual area because the back of the mirror is meant to be occupied for reflections.

//make sure mirror's front faces the player/renderpart
//basepart attributes:
//MirrorFix (boolean)         : rotates 180 if its the wrong way round
//MirrorTransparent (boolean) : hides the ORIGINAL part (use this for map parts you want invisible but reflected)
//MirrorIgnore (boolean)      : part is never reflected at all (use on floors etc. if you don't want them mirrored)

const MIRROR_WAIT_TIMEOUT = 10;

// These names are only hidden when the part belongs to a character/rig (anything under a model with a Humanoid).
// Previously this applied to the WHOLE workspace, so any map part named "Part" (the Roblox default, e.g. your floor)
// was made invisible on the client.
const RIG_HIDDEN_NAMES = new Set<string>([
	"HumanoidRootPart",
	"Part",
	"AimPart",
	"boiledOne", //the boiled one does not appear in the mirror
	"creature",
]);

type ToggleEffect = ParticleEmitter | Fire | Smoke | Sparkles | Trail | Light;

function isToggleEffect(i: Instance): i is ToggleEffect {
	return (
		i.IsA("ParticleEmitter") ||
		i.IsA("Fire") ||
		i.IsA("Smoke") ||
		i.IsA("Sparkles") ||
		i.IsA("Trail") ||
		i.IsA("Light") // PointLight / SpotLight / SurfaceLight
	);
}

// Items whose reflection is facing the wrong way. Matches the item's Tool/Model/Accessory name
// (or any ancestor's name up to the character), so every part inside gets flipped.
const MIRROR_FIX_ITEMS = new Set<string>(["ComicallyHugeKnife", "Knife", "Hammer"]);

function needsMirrorFix(part: BasePart): boolean {
	let current: Instance | undefined = part;
	while (current && current !== Workspace) {
		// stop once we reach the character/ragdoll so a body part never inherits a fix from it
		if (current.IsA("Model") && current.FindFirstChildWhichIsA("Humanoid")) break;
		if (current.GetAttribute("MirrorFix") === true || MIRROR_FIX_ITEMS.has(current.Name)) return true;
		current = current.Parent;
	}
	return false;
}

function isRigPart(part: BasePart): boolean {
	let current = part.Parent;
	while (current && current !== Workspace) {
		if (current.FindFirstChildWhichIsA("Humanoid")) return true;
		current = current.Parent;
	}
	return false;
}

@Controller({})
export class MirrorController implements OnStart {
	forcedMirrorParts = new Set<BasePart>();

	constructor() {
		ClientContext.MirrorController = this;
	}

	private destroyMirrorConnection: (() => void) | undefined;
	private effectLinks = new Map<ToggleEffect, ToggleEffect>(); // original effect -> clone effect

	onStart() {
		//the mirror is optional: if the map doesn't have one, quietly do nothing.
		//timeouts also stop the "infinite yield possible" warnings.
		const mirror = Workspace.WaitForChild("Mirror", MIRROR_WAIT_TIMEOUT) as Model | undefined;
		if (!mirror) return;

		const glass = mirror.WaitForChild("Glass", MIRROR_WAIT_TIMEOUT) as Model | undefined;
		const mirrorPart = glass?.WaitForChild("Fake1", MIRROR_WAIT_TIMEOUT) as BasePart | undefined;
		const renderPart = mirror.WaitForChild("RenderPart", MIRROR_WAIT_TIMEOUT) as BasePart | undefined;

		if (!glass || !mirrorPart || !renderPart) {
			warn("MirrorController: Mirror found but missing Glass/Fake1/RenderPart, mirror disabled");
			return;
		}

		const reflectionFolder = new Instance("Folder");
		reflectionFolder.Name = "ReflectionFolder";
		reflectionFolder.Parent = mirror;

		const clonesMap = new Map<BasePart, BasePart>();
		const mirrorModels = new Map<Model, Model>();
		const clonedAccessories = new Map<Accessory, Accessory>();

		const overlapParams = new OverlapParams();
		overlapParams.FilterType = Enum.RaycastFilterType.Exclude;
		overlapParams.FilterDescendantsInstances = [mirror];

		let renderConnection: RBXScriptConnection | undefined;
		let touchConnection: RBXScriptConnection | undefined;
		let destroyed = false;

		const processMirrorLogic = () => {
			// One spatial query per frame, reused for both the "is anyone here" check and the reflection list.
			const nearbyParts = Workspace.GetPartBoundsInBox(renderPart.CFrame, renderPart.Size, overlapParams);

			const partsToReflect = new Set<BasePart>();
			const charactersInRoom = new Set<Model>();
			let playerInRoom = false;

			for (const part of nearbyParts) {
				if (!part.IsA("BasePart")) continue;
				if (part.GetAttribute("MirrorIgnore") === true) continue;

				partsToReflect.add(part);

				const ancestorModel = part.FindFirstAncestorWhichIsA("Model");
				if (ancestorModel && ancestorModel.FindFirstChildWhichIsA("Humanoid")) {
					charactersInRoom.add(ancestorModel);
					if (!playerInRoom && Players.GetPlayerFromCharacter(ancestorModel)) {
						playerInRoom = true;
					}
				}
			}

			// --- SLEEP TRIGGER ---
			if (!playerInRoom) {
				this.clearClones(clonesMap, mirrorModels, clonedAccessories, reflectionFolder);
				if (renderConnection) {
					renderConnection.Disconnect();
					renderConnection = undefined;
				}
				return;
			}

			const mirrorNormal = mirrorPart.CFrame.LookVector;
			const flatNormal = mirrorNormal.mul(new Vector3(1, 0, 1));
			if (flatNormal.Magnitude < 0.001) return; // mirror facing straight up/down, can't reflect horizontally
			const horizontalNormal = flatNormal.Unit;
			const mirrorSurface = mirrorPart.Position.add(horizontalNormal.mul(mirrorPart.Size.Z / 2));

			// Detect carried or dragged ragdolls linked to the characters currently in the room
			for (const character of [...charactersInRoom]) {
				const hrp = character.FindFirstChild("HumanoidRootPart");
				if (!hrp) continue;

				for (const child of hrp.GetChildren()) {
					let attachedPart: Instance | undefined;

					if (child.IsA("AlignPosition") && child.Attachment0) {
						attachedPart = child.Attachment0.Parent; // Target Torso
					} else if (child.IsA("RopeConstraint") && child.Attachment1) {
						attachedPart = child.Attachment1.Parent; // Target Torso
					}

					if (attachedPart && attachedPart.IsA("BasePart")) {
						const ragdollModel = attachedPart.FindFirstAncestorWhichIsA("Model");

						if (
							ragdollModel &&
							ragdollModel !== character &&
							ragdollModel.GetAttribute("ragdolled") === true
						) {
							charactersInRoom.add(ragdollModel);

							for (const desc of ragdollModel.GetDescendants()) {
								if (desc.IsA("BasePart")) partsToReflect.add(desc);
							}
						}
					}
				}
			}

			// Tools, item Models, and item Accessories attached to characters in the room
			for (const character of charactersInRoom) {
				for (const child of character.GetChildren()) {
					const isItemModel = child.IsA("Model") || child.IsA("Tool");
					const isItemAccessory = child.IsA("Accessory") && ALL_ITEMS.includes(child.Name);

					if (isItemModel || isItemAccessory) {
						for (const desc of child.GetDescendants()) {
							if (desc.IsA("BasePart")) partsToReflect.add(desc);
						}
					}
				}
			}

			for (const forced of this.forcedMirrorParts) {
				if (forced.IsDescendantOf(Workspace)) partsToReflect.add(forced);
			}

			const currentFrameParts = new Set<BasePart>();
			const currentFrameModels = new Set<Model>();

			const reflectVector = (v: Vector3) => v.sub(horizontalNormal.mul(2 * v.Dot(horizontalNormal)));

			for (const part of partsToReflect) {
				// Hide originals. Name based hiding only applies to rig parts so map parts called "Part" survive.
				const shouldHide =
					part.GetAttribute("MirrorTransparent") === true ||
					((RIG_HIDDEN_NAMES.has(part.Name) || part.IsA("Seat")) && isRigPart(part));
				if (shouldHide && part.Transparency !== 1) {
					part.Transparency = 1;
				}

				const parent = part.Parent;
				const ancestorModel = part.FindFirstAncestorWhichIsA("Model");
				const humanoid = ancestorModel?.FindFirstChildWhichIsA("Humanoid");

				let targetParent: Instance = reflectionFolder;

				if (ancestorModel && humanoid) {
					currentFrameModels.add(ancestorModel);

					let mirrorModel = mirrorModels.get(ancestorModel);
					if (!mirrorModel) {
						mirrorModel = this.createMirrorCharacter(ancestorModel, humanoid, reflectionFolder);
						mirrorModels.set(ancestorModel, mirrorModel);
					}
					targetParent = mirrorModel;

					// Standard apparel (hats/hair) is handled by clonedAccessories below.
					// Item accessories fall through and are cloned like normal parts.
					if (parent && parent.IsA("Accessory") && !ALL_ITEMS.includes(parent.Name)) {
						continue;
					}
				}

				currentFrameParts.add(part);
				let clone = clonesMap.get(part);

				if (!clone) {
					clone = part.Clone();
					if (!clone) continue;
					this.stripSounds(clone);

					// link effects original -> clone (must be before the child BaseParts are destroyed)
					const origDesc = part.GetDescendants();
					const cloneDesc = clone.GetDescendants();
					for (let i = 0; i < origDesc.size(); i++) {
						const o = origDesc[i];
						const c = cloneDesc[i];
						if (isToggleEffect(o) && c !== undefined && isToggleEffect(c)) {
							this.effectLinks.set(o, c);
						}
					}

					// Remove child BaseParts from the clone so sub-assemblies don't duplicate
					for (const child of clone.GetChildren()) {
						if (child.IsA("BasePart")) child.Destroy();
					}

					this.stripPhysics(clone);
					this.makeNonSolid(clone);

					for (const child of clone.GetChildren()) {
						if (child.IsA("Decal") || child.IsA("Texture")) child.Transparency = 0;
					}

					clone.Anchored = true;
					clone.CanCollide = false;
					clone.CanTouch = false;
					clone.CanQuery = false;
					clone.Massless = true;
					clone.Parent = targetParent;
					if (needsMirrorFix(part)) clone.SetAttribute("MirrorFix", true);
					clonesMap.set(part, clone);
				}

				// Horizontal reflection math
				const pos = part.Position;
				const distance = pos.sub(mirrorSurface).Dot(horizontalNormal);
				const reflectedPos = pos.sub(horizontalNormal.mul(2 * distance));

				const rLook = reflectVector(part.CFrame.LookVector);
				const rUp = reflectVector(part.CFrame.UpVector);

				clone.CFrame = CFrame.lookAt(reflectedPos, reflectedPos.add(rLook), rUp);

				if (clone.GetAttribute("MirrorFix") === true) {
					clone.CFrame = clone.CFrame.mul(CFrame.Angles(0, math.pi, 0));
				}
			}

			// Accessories: done once per character AFTER the limbs exist (previously nested inside the per-part loop).
			for (const model of currentFrameModels) {
				const mirrorModel = mirrorModels.get(model);
				if (!mirrorModel) continue;

				for (const accessory of model.GetChildren()) {
					if (!accessory.IsA("Accessory")) continue;
					if (ALL_ITEMS.includes(accessory.Name)) continue;
					if (clonedAccessories.has(accessory)) continue;

					const clone = accessory.Clone();
					if (!clone) continue;

					this.stripSounds(clone);
					this.stripScriptsOnly(clone);

					const handle = clone.FindFirstChild("Handle") as BasePart | undefined;
					const weld = handle?.FindFirstChild("AccessoryWeld") as Weld | undefined;
					if (!handle || !weld) {
						clone.Destroy();
						continue;
					}

					const limbName = weld.Part1?.Name;
					const limb =
						limbName !== undefined
							? (mirrorModel.FindFirstChild(limbName) as BasePart | undefined)
							: undefined;
					if (!limb) {
						clone.Destroy(); // limb not mirrored yet, retry next frame
						continue;
					}

					const isLegAccessory =
						handle.FindFirstChild("LeftFootAttachment") !== undefined ||
						handle.FindFirstChild("RightFootAttachment") !== undefined;

					if (isLegAccessory) {
						//sometimes things that should appear on the outer leg appear on the inner leg instead. this fixes it
						const c0 = weld.C0;
						weld.C0 = new CFrame(new Vector3(-c0.X, c0.Y, c0.Z)).mul(c0.Rotation);
					}

					weld.Part1 = limb;
					this.makeNonSolid(clone);
					clone.Parent = mirrorModel;
					clonedAccessories.set(accessory, clone);
				}
			}

			for (const [orig, copy] of this.effectLinks) {
				if (copy.Parent === undefined || !orig.IsDescendantOf(Workspace)) {
					this.effectLinks.delete(orig);
					continue;
				}
				if (copy.Enabled !== orig.Enabled) copy.Enabled = orig.Enabled;
			}

			// Cleanup parts and characters that left the area
			for (const [original, clone] of clonesMap) {
				if (!currentFrameParts.has(original) || !original.IsDescendantOf(Workspace)) {
					clone.Destroy();
					clonesMap.delete(original);
				}
			}

			for (const [originalAcc, clonedAcc] of clonedAccessories) {
				const accModel = originalAcc.FindFirstAncestorWhichIsA("Model");
				const handle = clonedAcc.FindFirstChild("Handle") as BasePart | undefined;
				const weld = handle?.FindFirstChild("AccessoryWeld") as Weld | undefined;
				const isLimbIntact = weld && weld.Part1 && weld.Part1.Parent !== undefined;

				if (
					!accModel ||
					!currentFrameModels.has(accModel) ||
					!originalAcc.IsDescendantOf(Workspace) ||
					!isLimbIntact
				) {
					clonedAcc.Destroy();
					clonedAccessories.delete(originalAcc);
				}
			}

			for (const [originalModel, mirrorModel] of mirrorModels) {
				if (!currentFrameModels.has(originalModel) || !originalModel.IsDescendantOf(Workspace)) {
					mirrorModel.Destroy();
					mirrorModels.delete(originalModel);
				}
			}
		};

		const destroyMirror = () => {
			if (destroyed) return;
			destroyed = true;

			this.clearClones(clonesMap, mirrorModels, clonedAccessories, reflectionFolder);

			renderConnection?.Disconnect();
			renderConnection = undefined;

			touchConnection?.Disconnect();
			touchConnection = undefined;
		};

		this.destroyMirrorConnection = destroyMirror;

		// Also clean up if the mirror is removed from the world some other way
		mirror.Destroying.Connect(destroyMirror);

		touchConnection = renderPart.Touched.Connect((hit) => {
			if (destroyed) return;
			if (renderConnection?.Connected) return;

			const character = hit.FindFirstAncestorWhichIsA("Model");
			if (character && Players.GetPlayerFromCharacter(character)) {
				renderConnection = RunService.Heartbeat.Connect(processMirrorLogic);
			}
		});
	}

	// Safe to call even when there is no mirror in the map.
	destroyMirror = () => {
		this.destroyMirrorConnection?.();
	};

	private createMirrorCharacter(ancestorModel: Model, humanoid: Humanoid, reflectionFolder: Folder): Model {
		const mirrorModel = new Instance("Model");
		mirrorModel.Name = ancestorModel.Name + "_Mirror";
		mirrorModel.Parent = reflectionFolder;

		const humClone = humanoid.Clone();
		this.stripScriptsOnly(humClone);
		humClone.Parent = mirrorModel;

		for (const child of ancestorModel.GetChildren()) {
			if (
				child.IsA("Shirt") ||
				child.IsA("Pants") ||
				child.IsA("ShirtGraphic") ||
				child.IsA("BodyColors") ||
				child.IsA("CharacterMesh")
			) {
				child.Clone().Parent = mirrorModel;
			}
		}

		return mirrorModel;
	}

	private clearClones(
		clonesMap: Map<BasePart, BasePart>,
		mirrorModels: Map<Model, Model>,
		clonedAccessories: Map<Accessory, Accessory>,
		folder: Folder,
	) {
		if (clonesMap.size() === 0 && mirrorModels.size() === 0) return;
		folder.ClearAllChildren();
		clonesMap.clear();
		mirrorModels.clear();
		clonedAccessories.clear();
		this.effectLinks.clear();
	}

	private stripPhysics(clone: Instance) {
		for (const child of clone.GetDescendants()) {
			if (
				child.IsA("Weld") ||
				child.IsA("Motor6D") ||
				child.IsA("WeldConstraint") ||
				child.IsA("ManualWeld") ||
				child.IsA("Script") ||
				child.IsA("LocalScript") ||
				child.IsA("BodyMover") ||
				child.IsA("Constraint") ||
				child.IsA("Beam")
			) {
				child.Destroy();
			}
		}
	}

	// Separate stripper for accessories/humanoids so we don't destroy attachments/welds the engine needs.
	private stripScriptsOnly(clone: Instance) {
		for (const child of clone.GetDescendants()) {
			if (child.IsA("Script") || child.IsA("LocalScript")) child.Destroy();
		}
	}

	private stripSounds(root: Instance) {
		for (const desc of root.GetDescendants()) {
			if (desc.IsA("Sound") || desc.IsA("SoundGroup")) {
				desc.Destroy();
			}
		}
	}

	private makeNonSolid(root: Instance) {
		for (const d of root.GetDescendants()) {
			if (d.IsA("BasePart")) {
				d.CanCollide = false;
				d.CanQuery = false;
				d.CanTouch = false;
				d.Massless = true;
			}
		}
		if (root.IsA("BasePart")) {
			root.CanCollide = false;
			root.CanQuery = false;
			root.CanTouch = false;
		}
	}
}
