// //src/shared/data/npcs/stats/npcWeaponsData.ts
// import assets from "shared/assets";
// import { createDifficultyVariants } from "shared/utils/ecs/createDifficultyVariants.";
// import { defineNpcWeapon } from "shared/utils/npc/attack/defineNpcWeapon";
// import { NPC_DIFFICULTY_OVERRIDES } from "./difficultyOverrides";
// import { FIST_BOX } from "./blockcasts";

// const fistMoves = {
// 	light: { damage: 10, bleedChance: 0.07, fractureChance: 0.07, blockcast: FIST_BOX },
// 	heavy: { damage: 25, bleedChance: 0.15, fractureChance: 0.15, blockcast: FIST_BOX },
// };

// const fistAnimations = {
// 	moves: {
// 		light: assets["anims/character/item/fists/fistslight.rbxm"], // event: hit
// 		heavy: assets["anims/character/item/fists/fistsheavy.rbxm"], // event: hit
// 	},
// 	parry: assets["anims/character/item/fists/fistsblock.rbxm"],
// 	shove: assets["anims/character/item/fists/fistsshove.rbxm"], // event: hit
// 	// stagger: omitted, uses the default
// };

// export const baseWeapons = {
// 	/** parries and shoves */
// 	fists: defineNpcWeapon({
// 		id: "fists",
// 		moves: fistMoves,
// 		movesets: [
// 			{ combo: ["light", "light", "heavy"], weight: 5 },
// 			{ combo: ["heavy", "heavy"], weight: 3 },
// 			{ combo: ["parry"], weight: 5 },
// 			{ combo: ["shove"] },
// 		],
// 		moveDelay: 0.3,
// 		movesetDelay: 0.5,
// 		parryBehavior: { reactionTime: 0.15, minLength: 0.8, maxLength: 2, stacking: true, timeout: 2 },
// 		shoveBehavior: { reactionTime: 0.15, disableParryLength: 4, blockcast: FIST_BOX },
// 		reactive: {
// 			rules: [
// 				// listed first so it wins ties against the movement rules below
// 				{ when: ["any", "parrying"], responses: [{ movement: "advance", actions: ["shove"], weight: 8 }] },
// 				{
// 					when: ["advancing", "any"],
// 					responses: [{ movement: "backtrack", actions: ["parry"], weight: 7 }],
// 				},
// 				{
// 					when: ["retreating", "any"],
// 					responses: [{ movement: "advance", actions: ["heavy", "light"], weight: 8 }],
// 				},
// 				{
// 					when: ["strafingleft", "any"],
// 					responses: [{ movement: "advanceright", actions: ["idle", "parry", "light"], weight: 3 }], //by default, weight is 1
// 				},
// 				{
// 					when: ["strafingright", "any"],
// 					responses: [{ movement: "advanceleft", actions: ["idle", "parry", "light"], weight: 3 }], //by default, weight is 1
// 				},
// 				{
// 					when: ["still", "any"],
// 					responses: [{ movement: "advance", actions: ["heavy", "light"], weight: 5 }],
// 				},
// 			],
// 		},
// 		animations: fistAnimations,
// 		dashStunnable: true,
// 	}),

// 	/** same moves and callbacks, never parries or shoves */
// 	fistsAggressive: defineNpcWeapon({
// 		id: "fistsAggressive",
// 		moves: fistMoves,
// 		movesets: [
// 			{ combo: ["light", "light", "heavy"], weight: 5 },
// 			{ combo: ["heavy", "heavy"], weight: 3 },
// 			{ combo: ["shove"] },
// 		],
// 		moveDelay: 0.3,
// 		movesetDelay: 0.5,
// 		shoveBehavior: { reactionTime: 0.15, disableParryLength: 4, blockcast: FIST_BOX },
// 		reactive: {
// 			rules: [
// 				{
// 					when: ["retreating", "any"],
// 					responses: [{ movement: "advance", actions: ["heavy", "light"], weight: 5 }],
// 				},
// 				{
// 					when: ["still", "any"],
// 					responses: [{ movement: "advance", actions: ["heavy", "light"], weight: 5 }],
// 				},
// 				{
// 					when: ["advancing", "any"],
// 					responses: [{ movement: "advance", actions: ["heavy", "light"], weight: 5 }],
// 				},
// 			],
// 		},
// 		animations: fistAnimations,
// 	}),
// };

// export const NpcMeleeWeaponsData = {
// 	...createDifficultyVariants(baseWeapons, NPC_DIFFICULTY_OVERRIDES),
// };

// export const BASE_WEAPON_IDS: string[] = (() => {
// 	const ids: string[] = [];
// 	for (const [id] of pairs(baseWeapons)) ids.push(id as string);
// 	ids.sort();
// 	return ids;
// })();
