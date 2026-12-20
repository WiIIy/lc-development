type sounds = Folder & {
	ItemSounds: Folder & {
		Firearm: Folder & {
			Vag73: Folder & {
				reload: Sound;
				fire: Sound;
			};
			A300: Folder & {
				empty: Sound;
				equip: Sound;
				pump: Sound;
				fire: Sound;
				reload: Sound;
			};
			Taurus: Folder & {
				fire: Sound;
			};
			Serpent: Folder & {
				fire: Sound;
			};
			M10: Folder & {
				fire: Sound;
			};
			R50: Folder & {
				fire: Sound;
			};
			placeholder: Folder & {
				equip: Sound;
			};
		};
		Throwable: Folder & {
			Rat: Folder & {
				equip: Sound;
			};
		};
		Melee: Folder & {
			Hammer: Folder & {
				equip: Sound;
				dropping: Sound;
				parrying: Sound;
			};
			chainsaw: Folder & {
				rev: Sound;
				running: Sound;
			};
			Fists: Folder & {
				equip: Sound;
				dropping: Sound;
				parrying: Sound;
			};
		};
	};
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
};
