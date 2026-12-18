// shared/data/items/stats/ammoTypes.ts  (new)
//new ammmo? change AMMO_TYPES, AMMO_LABEL, get the asset in all.ts, update ammoType
export const AMMO_TYPES: AmmoType[] = ["45", "7.62", ".50"];
export const AMMO_LABEL: Record<AmmoType, string> = { "45": ".45 ACP", "7.62": "7.62 NATO", ".50": ".50 BMG" };
export const GUN_AMMO_TYPE: Record<string, AmmoType> = { Vag73: "7.62", R50: ".50" }; // add your other guns
export const INFINITE_AMMO_ATTRIBUTE = "InfiniteAmmo";
export const INFINITE_AMMO_COUNT = 99;
// attribute names can't contain "."
export const ammoAttribute = (t: AmmoType) => "Ammo_" + t.gsub("%.", "")[0];
