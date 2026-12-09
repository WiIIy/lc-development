type effects = Folder & {
	casings: Folder & {
		["45"]: MeshPart;
		["762"]: MeshPart;
	};
	particles: Folder & {
		Flame: Part & {
			Smoke3: ParticleEmitter;
			Fire2: ParticleEmitter;
			FireCore: ParticleEmitter;
			Smoke: ParticleEmitter;
			PointLight: PointLight;
			Glow: ParticleEmitter;
			Fire4: ParticleEmitter;
			Fire: ParticleEmitter;
			Smoke2: ParticleEmitter;
			Embers: ParticleEmitter;
		};
		Flash1: Part & {
			Muzzle: ParticleEmitter & {
				EmitCount: IntValue;
			};
			["FlashFX3[Front]"]: ParticleEmitter;
			["FlashFX3[Burst]"]: ParticleEmitter;
			OverHeat: ParticleEmitter;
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
