type effects = Folder & {
	casings: Folder & {
		["45"]: MeshPart;
		["762"]: MeshPart;
	};
	particles: Folder & {
		Flame: Part & {
			Smoke3: ParticleEmitter;
			glass: Sound;
			FireCore: ParticleEmitter;
			Smoke: ParticleEmitter;
			Glow: ParticleEmitter;
			Embers: ParticleEmitter;
			Fire4: ParticleEmitter;
			PointLight: PointLight;
			Fire2: ParticleEmitter;
			fire: Sound;
			Smoke2: ParticleEmitter;
			Fire: ParticleEmitter;
		};
		Flash1: Part & {
			Muzzle: ParticleEmitter & {
				EmitCount: IntValue;
			};
			["FlashFX3[Front]"]: ParticleEmitter;
			["FlashFX3[Burst]"]: ParticleEmitter;
			OverHeat: ParticleEmitter;
		};
		Incen: Part & {
			Aura_Attachment: Attachment & {
				bot: ParticleEmitter;
				topAura: ParticleEmitter;
			};
		};
		Poison: Part & {
			POISON: ParticleEmitter;
		};
		Explosion: Part & {
			ParticleEmitter: ParticleEmitter;
		};
		Venom: Part & {
			SPECKS: ParticleEmitter;
			GAS: ParticleEmitter;
		};
	};
	trails: Folder & {
		bulletFlash: Part & {
			BulletSmoke: Trail;
		};
		bulletTrail: Part & {
			Trail: Trail;
			Att1: Attachment;
			Att0: Attachment;
		};
	};
};
