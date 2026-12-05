type DamageSource = {
	attacker: import("@rbxts/jecs").Entity;
	item?: string; // weapon id, e.g. "fists", "Hammer"
};

type KillReport = {
	victim: import("@rbxts/jecs").Entity;
	killer?: import("@rbxts/jecs").Entity;
	item?: string;
	assists: import("@rbxts/jecs").Entity[];
	cause?: string; // only used when nobody is credited with the kill
};
