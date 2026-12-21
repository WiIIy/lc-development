// src/shared/utils/combat/hitbox.ts
// HEAD DAMAGE BUG: shots/pellets hit the accessory's Handle (a hat sits right over the Head),
// so hit.Instance.Name was "Handle", not "Head", and you got body damage (40 instead of 125).
// Fix 1: accessories can't be queried at all, rays/casts pass through to the Head underneath.
// Fix 2: resolveHitPart() maps any accessory hit back to the part it is welded to (safety net).

export function humanoidModelOf(inst: Instance): Model | undefined {
	let cur: Instance | undefined = inst;
	while (cur !== undefined) {
		if (cur.IsA("Model") && cur.FindFirstChildOfClass("Humanoid") !== undefined) return cur;
		cur = cur.Parent;
	}
	return undefined;
}

/** call on every player character and every npc, and again after an accessory is added */
export function lockAccessoryHitboxes(model: Model) {
	const lock = (d: Instance) => {
		if (d.IsA("BasePart") && d.FindFirstAncestorOfClass("Accessory") !== undefined) {
			d.CanQuery = false;
			d.CanTouch = false;
		}
	};
	for (const d of model.GetDescendants()) lock(d);
	model.DescendantAdded.Connect(lock);
}

/** use at the TOP of applyPlayerShotHit / any hit -> body part lookup */
export function resolveHitPart(inst: Instance): BasePart | undefined {
	if (!inst.IsA("BasePart")) return undefined;
	if (inst.FindFirstAncestorOfClass("Accessory") === undefined) return inst;
	const weld = inst.FindFirstChildOfClass("Weld");
	const other = weld !== undefined ? (weld.Part0 === inst ? weld.Part1 : weld.Part0) : undefined;
	return other !== undefined && other.IsA("BasePart") ? other : inst;
}