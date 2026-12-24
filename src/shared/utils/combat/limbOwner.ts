//src/shared/utils/combat/limbOwner.ts
export const LIMB_OWNER = "LimbOwner";

/** the character a part belongs to for damage, fire and targeting */
export function ownerModelOf(inst: Instance): Model | undefined {
	let cur: Instance | undefined = inst;
	while (cur !== undefined) {
		const tag = cur.FindFirstChild(LIMB_OWNER);
		if (tag?.IsA("ObjectValue") && tag.Value?.IsA("Model")) return tag.Value;
		if (cur.IsA("Model") && cur.FindFirstChildOfClass("Humanoid") !== undefined) return cur;
		cur = cur.Parent;
	}
	return undefined;
}
