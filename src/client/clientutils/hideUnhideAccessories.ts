//src/client/clientUtils/hideUnhideAccessories.ts
import { beingTreatedBy, cameraViewAtom, interventionPatient, isThirdPerson } from "client/clientAtoms";

//accessories that checkChild flagged as head/face/hair gear
const trackedAccessories = new Set<Accessory>();

const shouldHide = () => {
	if (cameraViewAtom() !== undefined) return false; // tablet/laptop feed: show everything
	return interventionPatient() !== undefined || (!isThirdPerson() && beingTreatedBy() === undefined);
};

function applyAccessoryTransparency(accessory: Accessory, hidden: boolean) {
	const value = hidden ? 1 : 0;
	for (const descendant of accessory.GetDescendants()) {
		if (descendant.IsA("BasePart")) {
			descendant.LocalTransparencyModifier = value;
		}
	}
}

/** Start tracking an accessory. It is hidden or shown immediately to match the current camera mode. */
export function registerAccessory(accessory: Accessory) {
	if (trackedAccessories.has(accessory)) return;
	trackedAccessories.add(accessory);
	accessory.Destroying.Connect(() => trackedAccessories.delete(accessory));
	applyAccessoryTransparency(accessory, shouldHide());
}

const trackedParts = new Set<BasePart>();
const partConns = new Map<BasePart, RBXScriptConnection>();

const FACE_ATTACHMENTS = [
	"HatAttachment",
	"FaceFrontAttachment",
	"HairAttachment",
	"BodyFrontAttachment",
	"FaceCenterAttachment",

	//rid of torso stuff too cause they can block your view
	"BodyBackAttachment",
	"BodyFrontAttachment",
	"LeftCollarAttachment",
	"NeckAttachment",
	"RightCollarAttachment",
	"WaistBackAttachment",
	"WaistCenterAttachment",
	"WaistFrontAttachment",
];

function isHeadGear(accessory: Accessory): boolean {
	const handle = accessory.FindFirstChild("Handle");
	if (!handle) return false;
	return FACE_ATTACHMENTS.some((n) => handle.FindFirstChild(n) !== undefined);
}

function trackPart(part: BasePart) {
	if (trackedParts.has(part)) return;
	trackedParts.add(part);

	const apply = () => {
		part.LocalTransparencyModifier = shouldHide() ? 1 : 0;
	};
	apply();

	// Roblox resets this property from time to time; re-assert only when it actually changes
	partConns.set(
		part,
		part.GetPropertyChangedSignal("LocalTransparencyModifier").Connect(() => {
			const want = shouldHide() ? 1 : 0;
			if (part.LocalTransparencyModifier !== want) part.LocalTransparencyModifier = want;
		}),
	);

	part.Destroying.Connect(() => {
		trackedParts.delete(part);
		partConns.get(part)?.Disconnect();
		partConns.delete(part);
	});
}

function trackAccessory(accessory: Accessory) {
	for (const d of accessory.GetDescendants()) if (d.IsA("BasePart")) trackPart(d);
	// parts that stream in later
	accessory.DescendantAdded.Connect((d) => {
		if (d.IsA("BasePart")) trackPart(d);
	});
}

/** Call once per character. Returns a cleanup function. */
export function watchCharacter(character: Model): () => void {
	const conns: RBXScriptConnection[] = [];

	const consider = (inst: Instance) => {
		if (!inst.IsA("Accessory")) return;
		// attachments may not be parented yet, so check now and again when they appear
		if (isHeadGear(inst)) {
			trackAccessory(inst);
			return;
		}
		const handle = inst.FindFirstChild("Handle");
		const check = () => {
			if (isHeadGear(inst)) trackAccessory(inst);
		};
		if (handle) {
			conns.push(handle.ChildAdded.Connect(check));
		} else {
			conns.push(
				inst.ChildAdded.Connect((c) => {
					if (c.Name === "Handle") {
						check();
						conns.push(c.ChildAdded.Connect(check));
					}
				}),
			);
		}
	};

	conns.push(character.ChildAdded.Connect(consider));
	for (const c of character.GetChildren()) consider(c);

	return () => {
		for (const c of conns) c.Disconnect();
		for (const [, c] of partConns) c.Disconnect();
		partConns.clear();
		trackedParts.clear();
	};
}

export function hideUnhideAccessories(hide: boolean) {
	const v = hide ? 1 : 0;
	for (const part of trackedParts) part.LocalTransparencyModifier = v;
}
