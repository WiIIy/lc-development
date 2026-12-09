type LCAssets = {
	characters: Folder & {
		base: Model;
	};
	sounds: sounds;
	Items: Items;
	effects: effects;
};

type ItemAsset = Model & {
	handle: BasePart;
};
