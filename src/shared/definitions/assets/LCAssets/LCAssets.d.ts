type LCAssets = {
	characters: Folder & {
		base: Model;
	};
	sounds: sounds;
	Items: Items;
	effects: effects;
	accessories: accessories;
};

type ItemAsset = Model & {
	handle: BasePart;
};
