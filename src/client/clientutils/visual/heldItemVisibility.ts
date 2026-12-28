// src/client/clientutils/heldItemVisibility.ts
//on the server side, your equipped item is invis but it isn't invis on the client. maybe i should keep it that way.
import { Players } from "@rbxts/services";

//maybe just on third person?

//changes to make to enable:

// Then make three small edits in heldItem.ts.
// 1. Add the import:
// import { trackHeldModel } from "./heldItemVisibility";

// 2. In syncHeldModel, add one line just before held = { ... }:
// trackHeldModel(clone);

// 3. In syncOffhandModel, add the same line just before heldOff = { ... }:
// trackHeldModel(clone);

/** set on the Player by characterEffects.ts */
const INVISIBLE_ATTRIBUTE = "Invisible";
const ORIGINAL = "HeldOriginal";

const player = Players.LocalPlayer;
const tracked = new Set<Model>();

const isInvisible = () => player.GetAttribute(INVISIBLE_ATTRIBUTE) === true;

function setHidden(item: Instance, hidden: boolean) {
	if (item.IsA("BasePart") || item.IsA("Decal")) {
		const original = item.GetAttribute(ORIGINAL) as number | undefined;
		if (hidden) {
			if (original === undefined) item.SetAttribute(ORIGINAL, item.Transparency);
			item.Transparency = 1;
		} else if (original !== undefined) {
			item.Transparency = original;
			item.SetAttribute(ORIGINAL, undefined);
		}
	} else if (item.IsA("ParticleEmitter")) {
		// also covers Emit() bursts such as muzzle flashes
		item.LocalTransparencyModifier = hidden ? 1 : 0;
	} else if (item.IsA("Light")) {
		const original = item.GetAttribute(ORIGINAL) as number | undefined;
		if (hidden) {
			if (original === undefined) item.SetAttribute(ORIGINAL, item.Brightness);
			item.Brightness = 0;
		} else if (original !== undefined) {
			item.Brightness = original;
			item.SetAttribute(ORIGINAL, undefined);
		}
	}
}

/** call once for every held clone. It stays in sync until the clone is destroyed */
export function trackHeldModel(model: Model) {
	tracked.add(model);
	model.Destroying.Once(() => tracked.delete(model));
	model.DescendantAdded.Connect((item) => {
		if (isInvisible()) setHidden(item, true);
	});
	if (isInvisible()) for (const item of model.GetDescendants()) setHidden(item, true);
}

player.GetAttributeChangedSignal(INVISIBLE_ATTRIBUTE).Connect(() => {
	const hidden = isInvisible();
	for (const model of tracked) {
		for (const item of model.GetDescendants()) setHidden(item, hidden);
	}
});
