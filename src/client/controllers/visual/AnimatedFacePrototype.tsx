// import { Controller, OnStart } from "@flamework/core";
// import { Players, Workspace } from "@rbxts/services";
// import ReactRoblox from "@rbxts/react-roblox";
// import React from "@rbxts/react";
// import { AnimatedFaceSprite } from "../../ui/faces/AnimatedFaceUI";
// import { ArveExpressions } from "client/ui/faces/expressions";

// const lp = Players.LocalPlayer;

// interface FaceEntry {
// 	surfaceGui: SurfaceGui;
// 	root: ReactRoblox.Root;
// 	setExpression: (name: string) => void;
// }

// @Controller()
// export class AnimatedFaces implements OnStart {
// 	private faces = new Map<string, FaceEntry>();
// 	// Expressions requested before the face finished mounting
// 	private pending = new Map<string, string>();
// 	private mounting = new Set<string>();

// 	onStart(): void {
// 		// Mount whatever characters exist; add more names here
// 		this.mountFace("Arve");
// 		this.mountFace("Mika");
// 		this.setFaceExpression("Arve", "stupid");
// 	}

// 	/** Mounts an animated face UI on Workspace.Characters[characterName].face_plane */
// 	mountFace(characterName: string, initialExpression = "neutral"): void {
// 		if (this.faces.has(characterName) || this.mounting.has(characterName)) return;
// 		this.mounting.add(characterName);

// 		task.spawn(() => {
// 			const characters = Workspace.WaitForChild("Characters", 10);
// 			const character = characters?.WaitForChild(characterName, 10);
// 			if (!character) {
// 				warn(`[AnimatedFaces] Character '${characterName}' not found in Workspace.Characters`);
// 				this.mounting.delete(characterName);
// 				return;
// 			}

// 			const facePlane = character.WaitForChild("face_plane", 10);
// 			if (!facePlane || !facePlane.IsA("BasePart")) {
// 				const names = character
// 					.GetChildren()
// 					.map((c) => `"${c.Name}"`)
// 					.join(", ");
// 				warn(`[AnimatedFaces] '${characterName}' has no 'face_plane' part, skipping face. Children: ${names}`);
// 				this.mounting.delete(characterName);
// 				return;
// 			}

// 			const pgui = lp.WaitForChild("PlayerGui") as PlayerGui;

// 			const surfaceGui = new Instance("SurfaceGui");
// 			surfaceGui.Name = `${characterName}FaceSurfaceGui`;
// 			surfaceGui.AlwaysOnTop = false;
// 			surfaceGui.Brightness = 1;
// 			surfaceGui.LightInfluence = 0;
// 			surfaceGui.Face = Enum.NormalId.Front;
// 			surfaceGui.Adornee = facePlane;
// 			surfaceGui.Parent = pgui;

// 			const root = ReactRoblox.createRoot(surfaceGui);
// 			const entry: FaceEntry = { surfaceGui, root, setExpression: () => {} };

// 			const startExpression = this.pending.get(characterName) ?? initialExpression;
// 			this.pending.delete(characterName);

// 			root.render(
// 				<AnimatedFaceSprite
// 					characterName={characterName}
// 					initialExpression={startExpression}
// 					register={(setter) => {
// 						entry.setExpression = setter;
// 					}}
// 				/>,
// 			);

// 			this.faces.set(characterName, entry);
// 			this.mounting.delete(characterName);
// 		});
// 	}

// 	/** Public API: change a character's face expression */
// 	setFaceExpression(characterName: string, expression: string): void {
// 		const entry = this.faces.get(characterName);
// 		if (entry) {
// 			entry.setExpression(expression);
// 			return;
// 		}
// 		// Not mounted yet: remember the expression and make sure a mount is underway
// 		this.pending.set(characterName, expression);
// 		this.mountFace(characterName, expression);
// 	}

// 	/** Optional cleanup */
// 	removeFace(characterName: string): void {
// 		const entry = this.faces.get(characterName);
// 		if (!entry) return;
// 		entry.root.unmount();
// 		entry.surfaceGui.Destroy();
// 		this.faces.delete(characterName);
// 	}
// }
