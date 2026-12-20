//src/shared/data/items/playerStats/firearm/index.ts (REPLACES)
import assets from "shared/assets";
import { VAG73_STATS } from "./vag73";
import { R50_STATS } from "./r50";
import { M10_STATS } from "./m10";
import { SERPENT_STATS } from "./serpent";
import { A300_STATS } from "./a300";

export const GUN_STATS: Record<string, PlayerGunWeapon> = {
	[VAG73_STATS.id]: VAG73_STATS,
	[R50_STATS.id]: R50_STATS,
	[M10_STATS.id]: M10_STATS,
	[SERPENT_STATS.id]: SERPENT_STATS,
	[A300_STATS.id]: A300_STATS,
};

export const AKIMBO_ANIMS = {
	aimMiddle: assets["anims/character/item/guns/akimbo/aim_akimbo.rbxm"],
	idle: assets["anims/character/item/guns/akimbo/idle_akimbo.rbxm"],
	magOut: assets["anims/character/item/guns/akimbo/magout_akimbo.rbxm"],
};

export function getGunStats(id: string): PlayerGunWeapon | undefined {
	return GUN_STATS[id];
}

export function getGunAnims(id: string, hand: Hand) {
	const s = GUN_STATS[id];
	return s === undefined ? undefined : hand === "Left" ? s.animationsLeft : s.animationsRight;
}
