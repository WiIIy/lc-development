type sounds = Folder & {
	ItemSounds: Folder & {
		Firearm: Folder & {
			Vag73: Folder & {
				reload: Sound;
				fire: Sound;
			};
			placeholder: Folder & {
				equip: Sound;
			};
			R50: Folder & {
				fire1: Sound;
			};
			A300: Folder & {
				shoot: Sound;
				equip: Sound;
				pump: Sound;
				empty: Sound;
				reload: Sound;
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
