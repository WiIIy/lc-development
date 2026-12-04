type Items = Folder & {
	Guns: Folder & {
		Vag73: Model & {
			magezine: MeshPart;
			AimPart: Part;
			handle: MeshPart & {
				Muzzle: Attachment;
				Eject: Attachment;
				body: Weld;
			};
			slide: MeshPart;
			trigger: MeshPart;
			body: MeshPart & {
				Part: Weld;
				slide: Motor6D;
				magezine: Motor6D;
				trigger: Motor6D;
			};
		};
		A300: Model & {
			barrel_full: MeshPart;
			bottom: MeshPart;
			["Cube.001"]: MeshPart;
			back: MeshPart;
			chocolate: MeshPart;
			handle: MeshPart;
			["Cube.004"]: MeshPart;
			top_full: MeshPart;
			["front thing"]: MeshPart;
		};
		Flare: Model & {
			handle: MeshPart;
			Reload: Sound;
		};
		Taurus: Model & {
			hammer: MeshPart;
			viewmodelweld: Motor6D;
			handle: MeshPart & {
				trigger: Weld;
				hammer: Motor6D;
				chamber: Motor6D;
				body: Weld;
			};
			trigger: MeshPart;
			bullets: MeshPart;
			chamber: MeshPart & {
				bullets: Weld;
			};
			body: MeshPart;
		};
		M10: Model & {
			lights: MeshPart;
			handle: MeshPart & {
				Muzzle: Attachment;
				lights: Weld;
				mag: Motor6D;
				scope: Weld;
				Eject: Attachment;
				body: Weld;
			};
			AimPart: Part;
			mag: MeshPart & {
				dongle: Weld;
			};
			scope: MeshPart;
			viewmodelweld: Motor6D;
			dongle: MeshPart;
			body: MeshPart & {
				AimPart: Weld;
			};
		};
		Serpent: Model & {
			stock: MeshPart;
			characterweld: Motor6D;
			mag: MeshPart & {
				["mag holder"]: Weld;
			};
			["mag holder"]: MeshPart;
			trigger: MeshPart;
			["top rail"]: MeshPart;
			muzzle: MeshPart;
			["ring thing"]: MeshPart;
			AimPart: Part;
			sights: MeshPart;
			handle: MeshPart & {
				stock: Weld;
				trigger: Weld;
				guard: Weld;
				top: Weld;
				["ring thing"]: Weld;
				["top rail"]: Weld;
				sights: Weld;
				AimPart: Weld;
				muzzle: Weld;
				Eject: Attachment;
				mag: Motor6D;
			};
			viewmodelweld: Motor6D;
			guard: MeshPart;
			top: MeshPart;
		};
		R50: Model & {
			magezine: MeshPart;
			glass: MeshPart;
			darkpart: MeshPart;
			scope: MeshPart;
			railthing: MeshPart;
			barrel: MeshPart;
			["rail bits"]: MeshPart;
			handle: MeshPart & {
				magezine: Motor6D;
				glass: Weld;
				darkpart: Weld;
				scope: Weld;
				railthing: Weld;
				Muzzle: Attachment;
				barrel: Weld;
				["rail bits"]: Weld;
				Eject: Attachment;
				suppressor: Weld;
			};
			viewmodelweld: Motor6D;
			suppressor: MeshPart;
		};
	};
	Scraps: Folder & {
		["Duct Tape"]: Model & {
			handle: UnionOperation;
		};
	};
	Medical: Folder & {
		Magnesium: Model & {
			Torso: MeshPart;
			Cap: MeshPart;
			Paint: MeshPart;
		};
		Cyn: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		Gauze: Model & {
			handle: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
			};
		};
		G: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		Tar: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		Abx: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		Splint: Model & {
			handle: MeshPart;
		};
		Hcl: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		Bandage: Model & {
			handle: MeshPart;
		};
		Hammer: Model & {
			handle: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
			};
		};
		Tpn: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		["15"]: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		IFAK: Model & {
			handle: MeshPart;
		};
		Stem: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		Tourniquet: Model & {
			handle: MeshPart;
		};
		Cs: Model & {
			handle: MeshPart & {
				WeldConstraint: WeldConstraint;
			};
			liquid: MeshPart;
		};
		Sandwich: Model & {
			handle: MeshPart;
		};
	};
	Throwable: Folder & {
		Brick: Model & {
			handle: UnionOperation;
		};
		Molotov: Model & {
			handle: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
				Cloth: Weld;
				light: Weld;
			};
			viewmodelweld: Motor6D;
			Cloth: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
			};
			light: Part & {
				bloom: ParticleEmitter;
				["the beutiful light"]: PointLight;
				embers: ParticleEmitter;
				particle2: ParticleEmitter;
			};
		};
	};
	Melee: Folder & {
		Fireaxe: Model & {
			Handle3: MeshPart;
			Handle2: MeshPart;
			characterweld: Motor6D;
			handle: MeshPart & {
				Handle2: Weld;
				Handle3: Weld;
				Head2: Weld;
				Head: Weld;
			};
			viewmodelweld: Motor6D;
			Head2: MeshPart;
			Head: MeshPart;
		};
		Katana: Model & {
			blade_light: MeshPart;
			wrap: MeshPart;
			handle: MeshPart & {
				blade_light: Weld;
				wrap: Weld;
				blade_dark: Weld;
				decor: Weld;
			};
			viewmodelweld: Motor6D;
			decor: MeshPart;
			blade_dark: MeshPart;
		};
		Jerrycan: Model & {
			handle: MeshPart & {
				pipe: Weld;
			};
			viewmodelweld: Motor6D;
			pipe: MeshPart;
		};
		Teeth: Model & {
			blade: MeshPart;
			chains1: MeshPart;
			detail: Part & {
				Decal: Decal;
			};
			["light gray"]: MeshPart;
			chains2: MeshPart;
			handle: MeshPart & {
				blade: Weld;
				guard: Weld;
				chains2: Weld;
				pipe: Weld;
				nocluewhythisholeishere: Weld;
				chains1: Weld;
				black: Weld;
				pull: Motor6D;
				Attachment: Attachment;
				orange: Weld;
				["light gray"]: Weld;
			};
			nocluewhythisholeishere: Part;
			pipe: MeshPart;
			black: MeshPart;
			guard: MeshPart;
			pull: MeshPart & {
				Beam: Beam;
				Attachment: Attachment;
			};
			viewmodelweld: Motor6D;
			orange: MeshPart;
			inferno: Part & {
				Decal: Decal;
			};
		};
		Sledgehammer: Model & {
			handle: MeshPart & {
				head: Weld;
				wrap: Weld;
			};
			viewmodelweld: Motor6D;
			wrap: MeshPart;
			head: MeshPart;
		};
		Knife: Model & {
			Handle: Part & {
				["Handle-to-Part Weld"]: Weld;
				Trail: Trail;
				UpperBlade_Attachment: Attachment;
				LowerBlade_Attachment: Attachment;
				Mesh: SpecialMesh;
			};
		};
		Scabbard: Model & {
			Handle: MeshPart;
		};
		Lighter: Model & {
			Cap: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
			};
			Igniter: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
			};
			handle: MeshPart & {
				Cap: Motor6D;
				Igniter: Weld;
				SurfaceAppearance: SurfaceAppearance;
				Weld: Weld;
				Safety: Weld;
			};
			Safety: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
			};
			light: Part & {
				particle2: ParticleEmitter;
				glow: PointLight;
				particle1: ParticleEmitter;
				WeldConstraint: WeldConstraint;
			};
		};
		Baseballbat: Model & {
			Main: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
				WeldConstraint: WeldConstraint;
			};
			characterweld: Motor6D;
			handle: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
			};
			viewmodelweld: Motor6D;
			Secondary: MeshPart & {
				SurfaceAppearance: SurfaceAppearance;
				WeldConstraint: WeldConstraint;
			};
		};
	};
};
