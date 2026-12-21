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
		transparency: 0,
		thickness: 0.07,
		startSize: 1, // diameter of a puddle poured right when you start tilting
		fullSize: 2.5, // diameter once you have been pouring for sizeRampTime
		sizeRampTime: 3,
		growMin: 0.3, // each puddle keeps growing by a random radius in this range...
		growMax: 0.7,
		growRate: 0.1, // ...at this many studs of radius per second
		growStep: 0.25, // seconds between size updates (keeps replication cheap)
		minTilt: 0.05,
		tiltCurve: 1.5,
		minDrain: 1,
		maxDrain: 6,
		minSpill: 1 / 0.08, // one puddle every 0.08s
		maxSpill: 1 / 0.08,

		capacity: 100,
		pourDistance: 3,
		maxParts: 400,
		lifetime: 90,
		connectGap: 0.75,
		chainDelay: 0.2,
		burnTime: 8,
		burnDuration: 3,
		ignitionRadius: 2,
		clickStep: 0.1,
		tiltRate: 0.6,
		holdDelay: 0.2,
		gripRollDeg: 65, // C1 X rotation at max tilt, 0 at no tilt
		armRaiseDeg: 0,
		poseSmoothing: 12,
	},
};
