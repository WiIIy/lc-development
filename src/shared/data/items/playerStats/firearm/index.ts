//src/shared/data/items/playerStats/firearm/index.ts
import assets from "shared/assets";
import { VAG73_STATS } from "./vag73";
import { R50_STATS } from "./r50";

export const GUN_STATS: Record<string, PlayerGunWeapon> = { [VAG73_STATS.id]: VAG73_STATS, [R50_STATS.id]: R50_STATS };

export const AKIMBO_ANIMS = {
	aimMiddle: assets["anims/character/item/guns/akimbo/aim_akimbo.rbxm"], // your new animation
	idle: assets["anims/character/item/guns/akimbo/idle_akimbo.rbxm"],
	magOut: assets["anims/character/item/guns/akimbo/magout_akimbo.rbxm"], //to change
};

export function getGunStats(id: string): PlayerGunWeapon | undefined {
	return GUN_STATS[id];
}

export function getGunAnims(id: string, hand: Hand) {
	const s = GUN_STATS[id];
	// print(s, id, hand)
	return s === undefined ? undefined : hand === "Left" ? s.animationsLeft : s.animationsRight;
}
