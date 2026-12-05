type PlayerListData = {
	name: string;
	username: string;
	highlightColor: Color3;
	statusEffects: StatusEffect[];
	scrips: number;
	health: number; // 0-1
};

interface DetachedItem {
	entity: import("@rbxts/jecs").Entity;
	data: ItemData;
}
