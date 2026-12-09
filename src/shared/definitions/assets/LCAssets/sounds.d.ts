type sounds = Folder & {
	ActionSounds: Folder & {
		dash: Folder & {
			dash2: Sound;
			dash3: Sound;
			dash1: Sound;
		};
		miss: Folder & {
			miss2: Sound;
			miss3: Sound;
			miss1: Sound;
		};
	};
	ItemSounds: Folder & {
		Throwable: Folder & {
			Rat: Folder & {
				equip: Sound;
			};
		};
		Firearm: Folder & {
			Vag73: Folder & {
				reload: Sound;
				fire: Sound;
			};
		};
		Melee: Folder & {
			Fists: Folder & {
				equip: Sound;
				dropping: Sound;
				parrying: Sound;
			};
			Hammer: Folder & {
				equip: Sound;
				dropping: Sound;
				parrying: Sound;
			};
		};
	};
	items: Folder & {
		placeholder: Folder & {
			equip: Sound;
		};
		chainsaw: Folder & {
			rev: Sound;
			running: Sound;
		};
		rat: Folder & {
			equip: Sound;
		};
	};
};
