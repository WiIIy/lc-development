export type ChipId = "igw" | "stag" | "cure" | "en" | "coll" | "pav";

export interface LineDef {
	text: string; // supports {placeholders}, e.g. {item}
	cooldown?: number; // seconds before this same line may repeat
}
export type Line = string | LineDef;
export type LineSet = Line | Line[];
export type ByChip = Partial<Record<ChipId, LineSet>>;

const by = (x: ByChip): ByChip => x; // typo-checks the chip keys

// All placeholder text, replace with real writing.
export const Assistant_Lines = {
	lore: {
		intro: by({
			pav: [
				{
					text: "Back again? Let's keep you in one piece.",
					cooldown: 240,
				},
				{ text: "First Aid training is something everybody should learn and know about", cooldown: 240 },
			],
			cure: "Oh good, you're awake! So many things to look at!",
		}),
		introFirstTime: by({
			pav: "Warm hellos, my student. Pediatric Assstant V is one of Sentinel's most loved engram line, guiding medical apprentinces since it's release in 2029.",
			cure: "CURE, version 0.4, stable! Mostly. Ask me anything!",
		}),
	},

	warning: {
		behind: by({
			pav: "Incoming harm behind you",
		}),
	},

	playerInjured: {
		needIfak: by({
			pav: [
				{ text: "You're hurt. Use a {item} right away.", cooldown: 60 },
				{ text: "That needs a {item}. Quickly now.", cooldown: 60 },
			],
		}),
		highlightHelp: by({ pav: { text: "You have no {item}. I've marked the closest one.", cooldown: 90 } }),
		noSupplies: by({
			pav: {
				text: "No {item} nearby. Extract, or reach another region's gateway and look for a store or practitioner.",
				cooldown: 120,
			},
		}),
		amputated: by({
			pav: {
				text: "That limb is unfortunately gone. I can show you the nearest medical terminal.",
				cooldown: 120,
			},
		}),
		critical: by({
			pav: {
				text: "You're under very alarming condition, disengage immediately and seek or give yourself medical help.",
			},
		}),
	},

	malpractice: {
		turnsOnYou: by({
			pav: "That was malpractice. Though the authorities are on the way, guide says I'm obligated to help you.",
		}),
	},

	kills: {
		innocent: by({ cure: { text: "That was completely unnecessary!", cooldown: 45 } }),
		tally: by({
			cure: {
				text: "So far you've taken {count} lives... that's at least {lifetimes} lifetimes of prison!",
				cooldown: 240,
			},
		}),
	},

	random: {
		tips: by({
			cure: [
				{ text: "Tip: placeholder tip 1.", cooldown: 300 },
				{ text: "Tip: placeholder tip 2.", cooldown: 300 },
				{ text: "Tip: placeholder tip 3.", cooldown: 300 },
				{ text: "Tip: placeholder tip 4.", cooldown: 300 },
			],
			pav: [
				{
					text: "Eating increases your saturation, which increases your healing rate don't forget to eat!",
					cooldown: 300,
				},
				{
					text: "Engrams are often equipped with a few status modifications. I increase your defense by about 12% passively and you have a bonus healing rate.",
					cooldown: 300,
				},
				{
					text: "I'm obligated to report any deliberate malpractice in bad faith.",
					cooldown: 300,
				},
				{
					text: "Epi temporarily stabilizes your aim significantly. Though misuse is highly discouraged.",
					cooldown: 300,
				},
			],
		}),
		funFacts: by({ en: [{ text: "Fun fact: placeholder.", cooldown: 300 }] }),
		banter: by({ stag: [{ text: "Placeholder banter.", cooldown: 300 }] }),
	},

	angered: by({ pav: "I'm done helping you.", cure: "I'm very disappointed in you." }),
};
