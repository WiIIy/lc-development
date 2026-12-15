export interface CharacterExpression {
	imageSheets: string[]; // decal IDs (each a 4x4 grid)
	totalFrames: number; // total number of animation frames across all sheets
	frameSpeed: number; // time per frame in seconds
	looping: boolean; // Add the looping property here
}

// Define specific expression types for each character
export type ArveFaceState = "neutral" | "happy" | "sad" | "laughing" | "stupid";
export type MikaFaceState = "neutral" | "talking" | "angry";
// Add types for other characters here:
// export type DogFaceState = "neutral" | "barking" | "sleeping";

// Define specific expressions for Arve using the simplified names
export const ArveExpressions: Record<ArveFaceState, CharacterExpression> = {
	neutral: {
		// Use the direct string name "neutral"
		imageSheets: ["81915822898964", "117553006289518"],
		totalFrames: 23,
		frameSpeed: 0.3,
		looping: true,
	},
	sad: {
		imageSheets: ["106473403305645"],
		totalFrames: 2,
		frameSpeed: 0.8,
		looping: true,
	},
	happy: {
		imageSheets: ["104412925068879"],
		totalFrames: 2,
		frameSpeed: 0.8,
		looping: true,
	},
	laughing: {
		imageSheets: ["1234567890"],
		totalFrames: 5,
		frameSpeed: 0.2,
		looping: true,
	},

	stupid: {
		imageSheets: [
			"96361481390266",
			"92114991164864",
			"111341551908675",
			"98937891897435",
			"118132305806764",
			"96799384154858",
			"93645701473553",
			"119921217824034",
		],
		totalFrames: 118, // e.g., 2 full sheets (32) + 10 frames in 3rd
		frameSpeed: 0.12,
		looping: true,
	},
};

export const MikaExpressions: Record<MikaFaceState, CharacterExpression> = {
	neutral: {
		imageSheets: ["136579752145618", "125547595453766", "99836266893414", "102297214072045"],
		totalFrames: 61,
		frameSpeed: 0.15,
		looping: true,
	},
	angry: {
		imageSheets: ["106473403305645"],
		totalFrames: 2,
		frameSpeed: 0.8,
		looping: true,
	},
	talking: {
		imageSheets: ["137180004944353", "79198065073537"],
		totalFrames: 30,
		frameSpeed: 0.3,
		looping: false,
	},
};

// A registry to map character names to their set of expressions
// The key for the inner object is now directly the simple expression name (e.g., "neutral")
export const CharacterExpressionRegistry: Map<string, Record<string, CharacterExpression>> = new Map();
CharacterExpressionRegistry.set("Arve", ArveExpressions as Record<string, CharacterExpression>);
CharacterExpressionRegistry.set("Mika", MikaExpressions as Record<string, CharacterExpression>);

export function getCharacterExpression(characterName: string, expressionName: string): CharacterExpression | undefined {
	const expressionsMap = CharacterExpressionRegistry.get(characterName);

	if (!expressionsMap) {
		warn(`[FaceExpressions] No expression map found for character: '${characterName}'`);
		return undefined;
	}

	// Directly try to find the expression by its simple name
	const foundExpression = expressionsMap[expressionName];

	if (foundExpression) {
		return foundExpression;
	}

	warn(
		`[FaceExpressions] No expression found for character '${characterName}' with expression name '${expressionName}'.`,
	);
	return undefined;
}
