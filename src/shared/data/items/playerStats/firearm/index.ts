//src/shared/data/items/playerStats/firearm/index.ts
import assets from "shared/assets";
import { VAG73_STATS } from "./vag73";

export const GUN_STATS: Record<string, PlayerGunWeapon> = { [VAG73_STATS.id]: VAG73_STATS };

export const AKIMBO_ANIMS = {
	aimMiddle: assets["anims/character/item/guns/akimbo/aim_akimbo.rbxm"], // your new animation
	idle: assets["anims/character/item/guns/akimbo/idle_akimbo.rbxm"],
	magOut: assets["anims/character/item/guns/akimbo/magout_akimbo.rbxm"], //to change
};

export function getPlayerGunStats(id: string): PlayerGunWeapon | undefined {
	return GUN_STATS[id];
}

export function getGunAnims(id: string, hand: Hand) {
	const s = GUN_STATS[id];
	return s === undefined ? undefined : hand === "Left" ? s.animationsLeft : s.animationsRight;
}
