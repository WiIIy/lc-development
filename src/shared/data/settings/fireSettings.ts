// src/shared/data/settings/fireSettings.ts
// EVERY fire knob lives here. Durations are seconds, distances are studs.
export const FIRE = {
	burn: {
		tickInterval: 0.5, // seconds between damage ticks
		damagePerSecond: 6, // one burn only, never stacks
		maxDuration: 15, // hard clamp on any ignite
		selfBurn: true, // your own molotov/oil can burn you (risky = fun)
		showNumbers: false, // floating damage numbers for npc burn ticks
	},
	zone: {
		scanInterval: 0.2, // how often ground fire checks who is standing in it
		feetOffset: 3, // HumanoidRootPart -> feet (R6)
		reachBelow: 1.5, // feet may be this far under the zone surface
		reachAbove: 2.5, // feet higher than this = you jumped over it
		edgePad: 0.75, // forgiveness added to the zone radius
	},
	molotov: { burnDuration: 5, directHitBurn: 5, poolRadius: 5, poolDuration: 10 },
	lighter: { stepBurnDuration: 3, radius: 1.2 }, // thrown, lit lighter lying in the world
	flare: {
		speed: 130, // bullets are ~250
		gravity: 18, // studs/s^2, slight fall off
		maxDistance: 300,
		hitRadius: 1.2, // projectile is "big": humanoids within this of the path are hit
		impactDamage: 4,
		burnDuration: 8, // on enemy hit
		groundSize: 3, // flare part on the floor
		groundDuration: 12, // puts itself out
		groundBurnDuration: 5, // burn given to anyone standing on it
		glowRange: 22,
		glowBrightness: 3,
	},
	oil: {
		transparency: 0, // keep 0 while debugging, raise later
		thickness: 0.2,
		minSize: 2, // puddle diameter at min tilt
		maxSize: 5, // at full tilt
		minTilt: 0.05, // below this nothing pours
		tiltCurve: 1.5, // >1 = fine control at low tilt
		minDrain: 1, // fuel/s at min tilt
		maxDrain: 6, // fuel/s at full tilt
		minSpill: 2, // puddles/s at min tilt
		maxSpill: 8, // puddles/s at full tilt
		capacity: 100, // fuel in a full jerrycan
		pourDistance: 3, // studs in front of the player
		spacing: 0.7, // min gap between puddles as a fraction of diameter
		maxParts: 400, // oldest puddle is deleted past this
		lifetime: 90, // seconds before an unlit puddle dries up (0 = never)
		connectGap: 0.75, // puddles closer than this edge-to-edge are "connected"
		chainDelay: 0.2, // time before a lit puddle lights its neighbours
		burnTime: 8, // how long a burning puddle lasts
		burnDuration: 3, // burn given to someone standing in burning oil
		ignitionRadius: 2, // lit lighter / flare / fire pool this close to oil lights it

		clickStep: 0.1, // tilt added/removed by a tap
		tiltRate: 0.6, // tilt per second while held
		holdDelay: 0.2, // seconds before a press becomes a hold
	},
};
