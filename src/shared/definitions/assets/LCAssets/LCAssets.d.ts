type LCAssets = {
	characters: Folder & {
		base: Model;
	};
	sounds: Folder & {
		ItemSounds: Folder & {
			Melee: Folder & {
				Fists: MeleeItemSounds;
				Hammer: MeleeItemSounds;
			};
		};
		ActionSounds: Folder & {
			Dash: {
				dash1: Sound;
				dash2: Sound;
				dash3: Sound;
			};
		};
	};
	Items: Items;
};

type ItemAsset = Model & {
	handle: BasePart;
};
