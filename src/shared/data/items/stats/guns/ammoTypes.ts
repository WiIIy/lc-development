// shared/data/items/stats/ammoTypes.ts  (REPLACES old file)
// new ammo? add it to: global AmmoType, AMMO_TYPES, AMMO_LABEL, all.ts (AMMO_ITEM_NAMES + AMMO_BY_ITEM), a model in ItemAssets
export const SHELL_TYPES: AmmoType[] = ["dragon", "flechette", "buck", "bird", "beanbag"];
export const AMMO_TYPES: AmmoType[] = ["45", "5.56", "7.62", ".50", ...SHELL_TYPES];
export const AMMO_LABEL: Record<AmmoType, string> = {
	"45": ".45 ACP",
	"5.56": "5.56 NATO",
	"7.62": "7.62 NATO",
	".50": ".50 BMG",
	dragon: "Dragon's Breath",
	flechette: "Flechette",
	buck: "00 Buckshot",
	bird: "#4 Birdshot",
	beanbag: "Beanbag",
};

/** guns that take exactly ONE ammo type */
export const GUN_AMMO_TYPE: Record<string, AmmoType> = {
	Vag73: "7.62",
	Taurus: "7.62",
	R50: ".50",
	M10: "45",
	Serpent: "5.56",
};
/** guns that take SEVERAL ammo types. Each loaded round remembers its type (MagState.loaded) */
export const GUN_AMMO_ACCEPTS: Record<string, AmmoType[]> = {
	A300: SHELL_TYPES,
};
export const DEFAULT_SHELL: AmmoType = "buck"; // used to pad a shotgun that has no recorded queue

export function acceptedAmmo(gun: string): AmmoType[] {
	const multi = GUN_AMMO_ACCEPTS[gun];
	if (multi !== undefined) return multi;
	const single = GUN_AMMO_TYPE[gun];
	return single !== undefined ? [single] : [];
}
export const isMultiAmmo = (gun: string) => (GUN_AMMO_ACCEPTS[gun]?.size() ?? 0) > 1;
export const isShell = (t: string) => (SHELL_TYPES as string[]).includes(t);

export const INFINITE_AMMO_ATTRIBUTE = "InfiniteAmmo";
export const INFINITE_AMMO_COUNT = 99;
// attribute names can't contain "."
export const ammoAttribute = (t: AmmoType) => "Ammo_" + t.gsub("%.", "")[0];