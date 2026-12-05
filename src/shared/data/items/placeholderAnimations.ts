// import assets from "shared/assets";

// type AnimationAction = "light" | "heavy" | "shove" | "block";

// /** used by any weapon that doesn't define its own clip for an action.
//  *  Swap these for dedicated generic clips later. Each swing needs a "hit" marker, block is a looped pose. */
// const PLACEHOLDER_RIGHT: PlayerAnimationSet = {
// 	light: assets["anims/character/item/fists/fistslight.rbxm"],
// 	heavy: assets["anims/character/item/fists/fistsheavy.rbxm"],
// 	shove: assets["anims/character/item/fists/fistsshove.rbxm"],
// 	block: assets["anims/character/item/fists/fistsblock.rbxm"],
// };

// /** mirror the right set with the Studio script, export, add to Asphalt, then fill this in */
// const PLACEHOLDER_LEFT: Partial<PlayerAnimationSet> = {
// 	// light: assets["anims/character/item/placeholder/lightleft.rbxm"],
// };

// const warned = new Set<string>();
// function warnOnce(msg: string) {
// 	if (warned.has(msg)) return;
// 	warned.add(msg);
// 	warn(msg);
// }

// export function resolveAnimationId(weapon: PlayerMeleeWeapon, handSide: Hand, action: AnimationAction): string {
// 	if (handSide === "Left") {
// 		const left = weapon.animationsLeft?.[action] ?? PLACEHOLDER_LEFT[action];
// 		if (left !== undefined) return left;
// 		// no mirrored clip anywhere: the right-hand clip is used on the left arm
// 		warnOnce(`[animations] no left-hand "${action}" clip for "${weapon.id}", using the right-hand clip`);
// 	}
// 	return weapon.animations?.[action] ?? PLACEHOLDER_RIGHT[action];
// }

// export function allAnimationIds(weapon: PlayerMeleeWeapon): string[] {
// 	const ids: string[] = [];
// 	for (const handSide of ["Right", "Left"] as Hand[]) {
// 		for (const action of ["light", "heavy", "shove", "block"] as AnimationAction[]) {
// 			ids.push(resolveAnimationId(weapon, handSide, action));
// 		}
// 	}
// 	return ids;
// }
