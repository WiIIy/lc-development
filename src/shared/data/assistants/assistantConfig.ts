import { ChipId } from "./assistantLines";

export const ASSISTANT_STYLE: Record<ChipId, { color: Color3; stroke: Color3 }> = {
	cure: { color: Color3.fromRGB(85, 205, 140), stroke: Color3.fromRGB(10, 40, 25) },
	stag: { color: Color3.fromRGB(225, 130, 55), stroke: Color3.fromRGB(60, 25, 10) },
	en: { color: Color3.fromRGB(170, 170, 170), stroke: Color3.fromRGB(30, 30, 30) },
	coll: { color: Color3.fromRGB(15, 15, 15), stroke: Color3.fromRGB(230, 230, 230) },
	pav: { color: Color3.fromRGB(235, 215, 70), stroke: Color3.fromRGB(60, 50, 10) },
	igw: { color: Color3.fromRGB(110, 140, 230), stroke: Color3.fromRGB(15, 25, 60) },
};

export const TYPE_CPS = 30; // typed characters per second
export const MIN_TYPE_TIME = 0.5;
export const HOLD_BASE = 1.5; // seconds the finished line stays up
export const HOLD_PER_CHAR = 0.05; // plus this per character, so long lines linger
